import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Prüft die echten Datenbankfunktionen des PV-Kontos aus Migration 0114 (Abschnitt „pv-credit-functions“).
const MIGRATION = "drizzle/migrations/0114_elmi_pv_credit.sql";
const sql = readFileSync(MIGRATION, "utf8");
const functions = sql.slice(sql.indexOf("-- >>> pv-credit-functions"), sql.indexOf("-- <<< pv-credit-functions"));

const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const S = "00000000-0000-0000-0000-0000000000b1";
const OTHER = "00000000-0000-0000-0000-0000000000b2";
const BOOK = "public.book_storage_pv_credit(uuid, timestamptz, timestamptz, numeric, numeric, numeric)";

type Booking = { booked: boolean; balance_kwh: number; credited_kwh: number; withdrawn_kwh: number; expired_kwh: number; capped_kwh: number };
const lastBooked = async () => (await db.query<{ t: string | null }>(`SELECT pv_credit_last_booked_at::text AS t FROM energy_storages WHERE id = '${S}'`)).rows[0].t;
/** Bucht mit dem aktuell gespeicherten letzten Buchungszeitpunkt (wie der Regler nach dem Lesen der Station). */
async function book(now: string, credit: number, debit: number, cap: number | null = null, expected?: string | null): Promise<Booking> {
  const exp = expected === undefined ? await lastBooked() : expected;
  const r = await db.query<{ r: Booking }>(`SELECT public.book_storage_pv_credit($1, $2::timestamptz, $3::timestamptz, $4, $5, $6) AS r`, [S, exp, now, credit, debit, cap]);
  return r.rows[0].r;
}
const hourlySum = async () => Number((await db.query<{ v: string }>(
  `SELECT COALESCE(sum(credited_kwh - withdrawn_kwh - expired_kwh - capped_kwh - reset_kwh), 0) AS v FROM storage_pv_credit_hourly WHERE storage_id = '${S}'`)).rows[0].v);
const balance = async () => Number((await db.query<{ v: string }>(`SELECT COALESCE(sum(credited_kwh - used_kwh), 0) AS v FROM storage_pv_credit_lots WHERE storage_id = '${S}'`)).rows[0].v);

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE energy_storages (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text, device_template text,
      pv_credit_enabled boolean NOT NULL DEFAULT false, pv_credit_validity_hours integer, pv_credit_last_booked_at timestamptz);
    CREATE TABLE storage_pv_credit_lots (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, storage_id uuid NOT NULL,
      hour_start timestamptz NOT NULL, credited_kwh numeric NOT NULL DEFAULT 0, used_kwh numeric NOT NULL DEFAULT 0, UNIQUE (storage_id, hour_start));
    CREATE TABLE storage_pv_credit_hourly (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, storage_id uuid NOT NULL,
      hour_start timestamptz NOT NULL, credited_kwh numeric NOT NULL DEFAULT 0, withdrawn_kwh numeric NOT NULL DEFAULT 0, expired_kwh numeric NOT NULL DEFAULT 0,
      capped_kwh numeric NOT NULL DEFAULT 0, reset_kwh numeric NOT NULL DEFAULT 0, balance_kwh numeric NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (storage_id, hour_start));
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, actor_email text, actor_role text, tenant_id uuid, action text, entity_type text,
      entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb);
    CREATE TABLE arbitrage_strategies (id serial PRIMARY KEY, storage_id uuid);
    INSERT INTO energy_storages (id, tenant_id, name, device_template) VALUES ('${S}', '${T}', 'ELMI', 'elmi_aio'), ('${OTHER}', '${T}', 'Speicher', NULL);`);
  await db.exec(functions);
  await db.exec(`CREATE TRIGGER arbitrage_strategies_reject_elmi BEFORE INSERT OR UPDATE OF storage_id ON arbitrage_strategies
    FOR EACH ROW EXECUTE FUNCTION public.reject_elmi_storage_external_control();`);
}, 30000);
afterAll(() => db.close());
beforeEach(() => db.exec(`
  DELETE FROM storage_pv_credit_lots; DELETE FROM storage_pv_credit_hourly; DELETE FROM audit_logs;
  UPDATE energy_storages SET pv_credit_enabled = true, pv_credit_validity_hours = NULL, pv_credit_last_booked_at = NULL;`));

describe("book_storage_pv_credit", () => {
  it("verbraucht die älteste Einzahlung zuerst", async () => {
    await book("2026-12-10 10:10+00", 1, 0);
    await book("2026-12-10 11:10+00", 0.5, 0);
    const r = await book("2026-12-10 11:13+00", 0, 1.2);
    expect(r).toMatchObject({ booked: true, withdrawn_kwh: 1.2, balance_kwh: 0.3 });
    const lots = (await db.query<{ h: string; free: string }>(`SELECT to_char(hour_start AT TIME ZONE 'UTC', 'HH24') AS h, (credited_kwh - used_kwh) AS free FROM storage_pv_credit_lots`)).rows;
    expect(lots.map((l) => [l.h, Number(l.free)])).toEqual([["11", 0.3]]);
  });

  it("zieht nie mehr ab, als auf dem Konto liegt", async () => {
    await book("2026-12-10 10:10+00", 0.4, 0);
    const r = await book("2026-12-10 10:13+00", 0, 5);
    expect(r).toMatchObject({ withdrawn_kwh: 0.4, balance_kwh: 0 });
    expect(await hourlySum()).toBeCloseTo(0, 6);
  });

  it("zwei gleichzeitige Buchungen für denselben Zeitraum ergeben genau eine", async () => {
    await book("2026-12-10 10:10+00", 0, 0);
    const seen = await lastBooked();
    const first = await book("2026-12-10 10:13+00", 0.5, 0, null, seen);
    const second = await book("2026-12-10 10:13+01", 0.5, 0, null, seen);
    expect(first.booked).toBe(true);
    expect(second).toMatchObject({ booked: false, balance_kwh: 0.5, credited_kwh: 0 });
    expect(await balance()).toBe(0.5);
  });

  it("lässt Einzahlungen nach der eingestellten Zeit verfallen – „bis verbraucht“ verfällt nie", async () => {
    await book("2026-12-10 08:30+00", 1, 0);
    await book("2026-12-12 08:30+00", 0, 0);
    expect(await balance()).toBe(1);
    await db.exec(`UPDATE energy_storages SET pv_credit_validity_hours = 2 WHERE id = '${S}'`);
    // Ablauf ab Stundenbeginn (08:00): um 09:59 noch gültig, um 10:00 verfallen.
    await db.exec(`UPDATE storage_pv_credit_lots SET hour_start = '2026-12-12 08:00+00'`);
    expect(await book("2026-12-12 09:59+00", 0, 0)).toMatchObject({ expired_kwh: 0, balance_kwh: 1 });
    expect(await book("2026-12-12 10:00+00", 0, 0)).toMatchObject({ expired_kwh: 1, balance_kwh: 0 });
  });

  it("streicht Guthaben über der Obergrenze; ohne Obergrenze bleibt es stehen", async () => {
    await book("2026-12-10 10:10+00", 2, 0);
    expect(await book("2026-12-10 10:13+00", 0, 0, null)).toMatchObject({ capped_kwh: 0, balance_kwh: 2 });
    expect(await book("2026-12-10 10:16+00", 0, 0, 0.5)).toMatchObject({ capped_kwh: 1.5, balance_kwh: 0.5 });
  });

  it("bucht nichts bei ausgeschaltetem Konto", async () => {
    await db.exec(`UPDATE energy_storages SET pv_credit_enabled = false WHERE id = '${S}'`);
    expect(await book("2026-12-10 10:10+00", 1, 0)).toMatchObject({ booked: false, balance_kwh: 0 });
    expect(await balance()).toBe(0);
  });

  it("ist nur für service_role ausführbar", async () => {
    const can = async (role: string, fn: string) => (await db.query<{ ok: boolean }>(`SELECT has_function_privilege('${role}', '${fn}', 'EXECUTE') AS ok`)).rows[0].ok;
    for (const fn of [BOOK, "public.reset_storage_pv_credit(uuid, uuid, jsonb)"]) {
      expect(await can("authenticated", fn)).toBe(false);
      expect(await can("anon", fn)).toBe(false);
      expect(await can("service_role", fn)).toBe(true);
    }
  });
});

describe("Stundenwerte für das Diagramm", () => {
  it("eingezahlt − entnommen − verfallen = Änderung des Guthabens – auch nach Ablauf, Obergrenze und Zurücksetzen", async () => {
    await db.exec(`UPDATE energy_storages SET pv_credit_validity_hours = 3 WHERE id = '${S}'`);
    await book("2026-12-10 08:10+00", 1, 0);
    await book("2026-12-10 09:10+00", 2, 0.3);
    expect(await hourlySum()).toBeCloseTo(await balance(), 6);
    await book("2026-12-10 11:05+00", 0.5, 0.2); // Einzahlung von 08 Uhr läuft ab
    expect(await hourlySum()).toBeCloseTo(await balance(), 6);
    await book("2026-12-10 11:08+00", 0, 0, 1); // Obergrenze
    expect(await balance()).toBe(1);
    expect(await hourlySum()).toBeCloseTo(1, 6);

    const reset = (await db.query<{ r: { reset_kwh: number; balance_kwh: number } }>(
      `SELECT public.reset_storage_pv_credit('${S}', '${T}', '{"email":"admin@example.org"}'::jsonb) AS r`)).rows[0].r;
    expect(reset).toEqual({ reset_kwh: 1, balance_kwh: 0 });
    expect(await balance()).toBe(0);
    expect(await hourlySum()).toBeCloseTo(0, 6);
    const kinds = (await db.query<{ e: string; c: string; r: string }>(
      `SELECT sum(expired_kwh) AS e, sum(capped_kwh) AS c, sum(reset_kwh) AS r FROM storage_pv_credit_hourly`)).rows[0];
    expect([Number(kinds.e), Number(kinds.c), Number(kinds.r)]).toEqual([0.7, 1.3, 1]);
    const audit = (await db.query<{ action: string; before: { balance_kwh: number } }>(`SELECT action, before FROM audit_logs`)).rows;
    expect(audit).toEqual([{ action: "storage_pv_credit.reset", before: { balance_kwh: 1 } }]);
  });

  it("lehnt das Zurücksetzen für einen fremden Tenant ab", async () => {
    await expect(db.query(`SELECT public.reset_storage_pv_credit('${S}', '00000000-0000-0000-0000-0000000000a9', '{}'::jsonb)`)).rejects.toThrow(/storage_not_found/);
  });
});

describe("ELMI-Sperre für Stromhandel und Lastspitzenkappung", () => {
  it("lehnt eine ELMI-Station ab und lässt andere Speicher zu", async () => {
    await expect(db.query(`INSERT INTO arbitrage_strategies (storage_id) VALUES ('${S}')`)).rejects.toThrow(/elmi_storage_not_allowed/);
    await db.query(`INSERT INTO arbitrage_strategies (storage_id) VALUES ('${OTHER}')`);
    await expect(db.query(`UPDATE arbitrage_strategies SET storage_id = '${S}'`)).rejects.toThrow(/elmi_storage_not_allowed/);
  });
});
