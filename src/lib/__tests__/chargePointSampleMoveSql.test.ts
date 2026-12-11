import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const sql = readFileSync(process.env.M0125 ?? "drizzle/migrations/0125_charge_point_sample_move.sql", "utf8");
const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const S = "00000000-0000-0000-0000-0000000000c1";
const D = "00000000-0000-0000-0000-0000000000c2";
const one = async <R,>(q: string) => (await db.query<R>(q)).rows[0];
const count = async (cp: string) => Number((await one<{ n: number }>(`SELECT count(*) AS n FROM ocpp_meter_samples WHERE charge_point_id='${cp}'`)).n);
const fingerprint = async () => (await one<{ f: string }>(`SELECT md5(string_agg(id::text||value::text||sampled_at::text||measurand, ',' ORDER BY id)) AS f FROM ocpp_meter_samples`)).f;
const start = async () => (await one<{ r: any }>(`SELECT charge_point_sample_move_start('${S}', '${D}') AS r`)).r;
const step = async (id: string) => (await one<{ r: any }>(`SELECT charge_point_sample_move_step('${id}') AS r`)).r;
const move = async (id: string) => one<any>(`SELECT * FROM charge_point_sample_moves WHERE id='${id}'`);
const runAll = async (id: string, max = 50) => {
  let r: any;
  for (let i = 0; i < max; i++) { r = await step(id); if (r.status !== "running") break; }
  return r;
};

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE charge_points(id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text, status text DEFAULT 'available',
      data_source text, controlled_by_charge_point_id uuid);
    CREATE TABLE ocpp_meter_samples(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, charge_point_id uuid NOT NULL,
      measurand text DEFAULT 'Power.Active.Import', value double precision NOT NULL, sampled_at timestamptz NOT NULL);
    CREATE TABLE audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, tenant_id uuid, action text,
      entity_type text, entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb,
      created_at timestamptz DEFAULT now(), actor_email text);
    CREATE TABLE profiles(user_id uuid, email text);
  `);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec(`
    DROP TRIGGER IF EXISTS break_step ON ocpp_meter_samples;
    DELETE FROM charge_point_sample_moves; DELETE FROM audit_logs; DELETE FROM ocpp_meter_samples; DELETE FROM charge_points;
    INSERT INTO charge_points VALUES('${D}', '${T}', 'ELMi AiO360', 'available', 'loxone', NULL);
    INSERT INTO charge_points VALUES('${S}', '${T}', 'ELMI alt', 'available', 'ocpp', '${D}');
    INSERT INTO ocpp_meter_samples(tenant_id, charge_point_id, value, sampled_at)
    SELECT '${T}', '${S}', g * 1.25, timestamptz '2026-11-01 00:00+00' + g * interval '30 seconds' FROM generate_series(1, 2600) g;
  `);
});

describe("Migration 0125: Messwerte in Teilschritten", () => {
  it("zieht alle Werte in geprüften Schritten um und schließt mit exakter Zählung ab", async () => {
    const before = await fingerprint();
    const s = await start();
    expect(s.expected_total).toBe(2600);
    const first = await step(s.move_id);
    expect(first.rows).toBe(1000);
    expect(await count(S)).toBe(1600);
    expect(await count(D)).toBe(1000);
    const last = await runAll(s.move_id);
    expect(last.status).toBe("completed");
    expect(await count(S)).toBe(0);
    expect(await count(D)).toBe(2600);
    expect(await fingerprint()).toBe(before);
    const m = await move(s.move_id);
    expect(Number(m.moved_total)).toBe(2600);
    const steps = (await db.query<any>(`SELECT * FROM charge_point_sample_move_steps WHERE move_id='${s.move_id}' ORDER BY step_no`)).rows;
    expect(steps.every((x) => x.ok)).toBe(true);
    expect(steps.reduce((a, x) => a + x.rows_moved, 0)).toBe(2600);
    expect(Number(steps[0].source_remaining_checked)).toBe(1600);
    expect((await one<{ n: number }>(`SELECT count(*) AS n FROM audit_logs WHERE action='charge_point.sample_move_completed'`)).n).toBe(1);
  });

  it("zieht die ältesten Werte zuerst um und verschiebt nichts doppelt", async () => {
    const s = await start();
    await step(s.move_id);
    const r = await one<{ mx: string; mn: string }>(`SELECT (SELECT max(sampled_at) FROM ocpp_meter_samples WHERE charge_point_id='${D}') AS mx,
      (SELECT min(sampled_at) FROM ocpp_meter_samples WHERE charge_point_id='${S}') AS mn`);
    expect(new Date(r.mx).getTime()).toBeLessThan(new Date(r.mn).getTime());
  });

  it("nach Pause geht es genau an der offenen Stelle weiter", async () => {
    const s = await start();
    await step(s.move_id);
    await db.exec(`SELECT charge_point_sample_move_control('${s.move_id}', 'pause')`);
    expect((await step(s.move_id)).rows).toBe(0);
    expect(await count(D)).toBe(1000);
    await db.exec(`SELECT charge_point_sample_move_control('${s.move_id}', 'resume')`);
    expect((await runAll(s.move_id)).status).toBe("completed");
    expect(await count(D)).toBe(2600);
  });

  it("ein fehlerhafter Schritt wird allein zurückgenommen und hält den Lauf an", async () => {
    const s = await start();
    await step(s.move_id);
    await db.exec(`
      CREATE OR REPLACE FUNCTION break_step() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.value := NEW.value + 1; RETURN NEW; END $$;
      CREATE TRIGGER break_step BEFORE UPDATE ON ocpp_meter_samples FOR EACH ROW EXECUTE FUNCTION break_step();`);
    const before = await fingerprint();
    const r = await step(s.move_id);
    expect(r.status).toBe("paused");
    expect(r.reason).toContain("fingerprint_mismatch");
    expect(await count(D)).toBe(1000);
    expect(await fingerprint()).toBe(before);
    const m = await move(s.move_id);
    expect(m.status).toBe("paused");
    expect(Number(m.moved_total)).toBe(1000);
    await db.exec(`DROP TRIGGER break_step ON ocpp_meter_samples; SELECT charge_point_sample_move_control('${s.move_id}', 'resume')`);
    expect((await runAll(s.move_id)).status).toBe("completed");
  });

  it("neue Messwerte am alten Eintrag halten den Lauf an", async () => {
    const s = await start();
    await step(s.move_id);
    await db.exec(`INSERT INTO ocpp_meter_samples(tenant_id, charge_point_id, value, sampled_at) VALUES('${T}', '${S}', 1, '2026-12-10 00:00+00')`);
    const r = await step(s.move_id);
    expect(r).toMatchObject({ status: "paused", reason: "new_samples_at_source", rows: 0 });
    expect(await count(D)).toBe(1000);
  });

  it("eine fehlende Zeile fällt bei der Gegenzählung auf", async () => {
    const s = await start();
    await db.exec(`DELETE FROM ocpp_meter_samples WHERE id IN (SELECT id FROM ocpp_meter_samples WHERE charge_point_id='${S}' ORDER BY sampled_at DESC LIMIT 1)`);
    const r = await step(s.move_id);
    expect(r).toMatchObject({ status: "paused", reason: "invariant_mismatch" });
  });

  it("lässt sich in Teilschritten vollständig zurücknehmen", async () => {
    const before = await fingerprint();
    const s = await start();
    await step(s.move_id);
    await step(s.move_id);
    await db.exec(`SELECT charge_point_sample_move_control('${s.move_id}', 'revert')`);
    expect((await runAll(s.move_id)).status).toBe("reverted");
    expect(await count(S)).toBe(2600);
    expect(await count(D)).toBe(0);
    expect(await fingerprint()).toBe(before);
  });

  it("startet nur für markierte Quellen, nie doppelt und nicht bei eigenen Werten des Ziels im Zeitraum", async () => {
    await db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = NULL WHERE id='${S}'`);
    await expect(start()).rejects.toThrow(/sample_move_source_not_marked/);
    await db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = '${D}' WHERE id='${S}'`);
    await db.exec(`INSERT INTO ocpp_meter_samples(tenant_id, charge_point_id, value, sampled_at) VALUES('${T}', '${D}', 1, '2026-11-01 01:00+00')`);
    await expect(start()).rejects.toThrow(/sample_move_overlap/);
    await db.exec(`DELETE FROM ocpp_meter_samples WHERE charge_point_id='${D}'`);
    await start();
    await expect(start()).rejects.toThrow();
  });

  it("die Quelle kann während eines offenen Umzugs nicht archiviert werden", async () => {
    const s = await start();
    await step(s.move_id);
    await expect(db.exec(`UPDATE charge_points SET status='archived' WHERE id='${S}'`)).rejects.toThrow(/merge_sample_move_open/);
    await runAll(s.move_id);
    await db.exec(`UPDATE charge_points SET status='archived' WHERE id='${S}'`);
  });

  it("die Migration ist wiederholbar, verschiebt selbst nichts und Schrittfunktionen sind für Nutzer gesperrt", async () => {
    await db.exec(sql);
    expect(await count(S)).toBe(2600);
    const acl = await one<{ step: boolean; status: boolean; tbl: boolean }>(`SELECT
      has_function_privilege('authenticated', 'charge_point_sample_move_step(uuid)', 'EXECUTE') AS step,
      has_function_privilege('authenticated', 'charge_point_sample_move_status(uuid)', 'EXECUTE') AS status,
      has_table_privilege('authenticated', 'charge_point_sample_moves', 'SELECT') AS tbl`);
    expect(acl).toEqual({ step: false, status: true, tbl: false });
    const s = await start();
    await step(s.move_id);
    const st = (await one<{ r: any }>(`SELECT charge_point_sample_move_status('${D}') AS r`)).r;
    expect(st).toMatchObject({ status: "running", expected_total: 2600, moved_total: 1000 });
  });
});
