import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkOcppPassword } from "../../../supabase/functions/_shared/ocppPassword";

// Prüft die echte Migration 0118 (OCPP-Passwort nur noch als Prüfwert).
const sql = readFileSync(process.env.M0118 ?? "drizzle/migrations/0118_ocpp_password_hash.sql", "utf8");

const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const A = "00000000-0000-0000-0000-0000000000c1";
const B = "00000000-0000-0000-0000-0000000000c2";
const USER = "00000000-0000-0000-0000-0000000000e1";
const one = async <R,>(q: string) => (await db.query<R>(q)).rows[0];
const cp = (id: string) => one<{ pw: string | null; set: boolean }>(`SELECT ocpp_password AS pw, ocpp_password_set AS set FROM charge_points WHERE id = '${id}'`);
const hash = async (id: string) => (await one<{ h: string } | undefined>(`SELECT password_hash AS h FROM charge_point_ocpp_credentials WHERE charge_point_id = '${id}'`))?.h ?? null;
const sha = async (pw: string) => (await one<{ h: string }>(`SELECT encode(sha256(convert_to('${pw}', 'UTF8')), 'hex') AS h`)).h;

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE TABLE _uid (v uuid); INSERT INTO _uid VALUES (NULL);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT v FROM _uid $$;
    CREATE TABLE charge_points (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, name text, ocpp_password text, auth_required boolean DEFAULT true);
    CREATE FUNCTION charge_points_clear_password_when_no_auth() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.auth_required = false THEN NEW.ocpp_password := NULL; END IF; RETURN NEW; END $$;
    CREATE TRIGGER trg_charge_points_clear_password BEFORE INSERT OR UPDATE ON charge_points FOR EACH ROW EXECUTE FUNCTION charge_points_clear_password_when_no_auth();
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, tenant_id uuid, action text NOT NULL, entity_type text NOT NULL, entity_id uuid,
      entity_label text, before jsonb, after jsonb, metadata jsonb);
    INSERT INTO charge_points (id, tenant_id, name, ocpp_password) VALUES ('${A}', '${T}', 'Wallbox A', 'geheim-alt'), ('${B}', '${T}', 'Wallbox B', NULL);`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Migration 0118: OCPP-Passwort als Prüfwert", () => {
  it("stellt bestehende Passwörter um: Prüfwert gespeichert, Klartext nicht mehr lesbar", async () => {
    const a = await cp(A);
    expect(a.set).toBe(true);
    expect(a.pw).toMatch(/^stored:/);
    expect(a.pw).not.toContain("geheim-alt");
    expect(await hash(A)).toBe(await sha("geheim-alt"));
    expect((await cp(B)).set).toBe(false);
    expect(await hash(B)).toBeNull();
  });

  it("zweiter Lauf der Migration ändert nichts", async () => {
    const before = await cp(A);
    await db.exec(sql);
    expect(await cp(A)).toEqual(before);
    expect(await hash(A)).toBe(await sha("geheim-alt"));
  });

  it("ein neues Passwort wird sofort zum Prüfwert und steht nirgends im Klartext", async () => {
    await db.exec(`UPDATE charge_points SET ocpp_password = 'neu-123' WHERE id = '${A}'`);
    const a = await cp(A);
    expect(a.pw).toMatch(/^stored:/);
    expect(await hash(A)).toBe(await sha("neu-123"));
    const leak = await one<{ n: number }>(`SELECT count(*)::int AS n FROM charge_points WHERE ocpp_password = 'neu-123'`);
    expect(leak.n).toBe(0);
  });

  it("ein neuer Ladepunkt mit Passwort bekommt den Prüfwert, ohne Passwort keinen", async () => {
    await db.exec(`INSERT INTO charge_points (id, tenant_id, ocpp_password) VALUES ('00000000-0000-0000-0000-0000000000c3', '${T}', 'start-pw')`);
    expect(await hash("00000000-0000-0000-0000-0000000000c3")).toBe(await sha("start-pw"));
    expect((await cp("00000000-0000-0000-0000-0000000000c3")).pw).toMatch(/^stored:/);
    await db.exec(`INSERT INTO charge_points (id, tenant_id, ocpp_password_set) VALUES ('00000000-0000-0000-0000-0000000000c4', '${T}', true)`);
    expect((await cp("00000000-0000-0000-0000-0000000000c4")).set).toBe(false);
  });

  it("der zurückgeschriebene Platzhalter ändert den Prüfwert nicht", async () => {
    const a = await cp(A);
    await db.exec(`UPDATE charge_points SET ocpp_password = '${a.pw}', name = 'Wallbox A2' WHERE id = '${A}'`);
    expect(await hash(A)).toBe(await sha("neu-123"));
  });

  it("ohne Anmeldung oder mit geleertem Passwort wird der Prüfwert gelöscht", async () => {
    await db.exec(`UPDATE charge_points SET auth_required = false WHERE id = '${A}'`);
    expect(await hash(A)).toBeNull();
    expect(await cp(A)).toEqual({ pw: null, set: false });
    await db.exec(`UPDATE charge_points SET auth_required = true, ocpp_password = 'drittes' WHERE id = '${A}'`);
    expect(await hash(A)).toBe(await sha("drittes"));
    await db.exec(`UPDATE charge_points SET ocpp_password = NULL WHERE id = '${A}'`);
    expect(await hash(A)).toBeNull();
    expect((await cp(A)).set).toBe(false);
  });

  it("„Passwort gesetzt“ lässt sich nicht von Hand setzen", async () => {
    await db.exec(`UPDATE charge_points SET ocpp_password_set = true WHERE id = '${A}'`);
    expect((await cp(A)).set).toBe(false);
  });

  it("direkte Änderung durch einen Nutzer wird protokolliert, ohne das Passwort", async () => {
    await db.exec(`UPDATE _uid SET v = '${USER}'`);
    await db.exec(`UPDATE charge_points SET ocpp_password = 'viertes' WHERE id = '${A}'`);
    await db.exec(`UPDATE _uid SET v = NULL`);
    const rows = (await db.query<{ action: string; all: string }>(`SELECT action, row_to_json(audit_logs)::text AS all FROM audit_logs WHERE entity_id = '${A}'`)).rows;
    expect(rows.map((r) => r.action)).toContain("charge_point.ocpp_password_set");
    expect(rows.some((r) => r.all.includes("viertes"))).toBe(false);
    expect((await one<{ u: string }>(`SELECT rotated_by AS u FROM charge_point_ocpp_credentials WHERE charge_point_id = '${A}'`)).u).toBe(USER);
  });

  it("Browser-Rollen dürfen die Prüfwerte nicht lesen", async () => {
    const g = await one<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.role_table_grants
      WHERE table_name = 'charge_point_ocpp_credentials' AND grantee IN ('anon', 'authenticated', 'PUBLIC')`);
    expect(g.n).toBe(0);
    const rls = await one<{ r: boolean }>(`SELECT relrowsecurity AS r FROM pg_class WHERE relname = 'charge_point_ocpp_credentials'`);
    expect(rls.r).toBe(true);
  });

  it("der Server nimmt genau das Passwort an, dessen Prüfwert die Datenbank gebildet hat", async () => {
    const id = "00000000-0000-0000-0000-0000000000c5";
    await db.exec(`INSERT INTO charge_points (id, tenant_id, ocpp_password) VALUES ('${id}', '${T}', 'Kreuz-Probe-9xY')`);
    const state = { authRequired: true, passwordSet: (await cp(id)).set, passwordHash: await hash(id), legacyPassword: null };
    expect(state.passwordSet).toBe(true);
    expect(await checkOcppPassword(state, `Basic ${btoa("CP5:Kreuz-Probe-9xY")}`)).toBe("accepted");
    expect(await checkOcppPassword(state, `Basic ${btoa("CP5:Kreuz-Probe-9xZ")}`)).toBe("rejected");
    // Der Platzhalter aus der Spalte öffnet nichts.
    expect(await checkOcppPassword(state, `Basic ${btoa(`CP5:${(await cp(id)).pw}`)}`)).toBe("rejected");
  });
});
