import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Prüft die echten Datenbankfunktionen des PV-Kontos aus Migration 0114 (Abschnitt „pv-credit-functions“).
const MIGRATION = "drizzle/migrations/0114_elmi_pv_credit.sql";
const sql = readFileSync(MIGRATION, "utf8");
const functions = sql.slice(sql.indexOf("-- >>> pv-credit-functions"), sql.indexOf("-- <<< pv-credit-functions"));
const saveSetup = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.save_station_energy_setup"));
const CP = "00000000-0000-0000-0000-0000000000c1";
const LOC = "00000000-0000-0000-0000-0000000000d1";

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
    CREATE TABLE charge_points (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, location_id uuid, name text, data_source text, loxone_integration_id uuid, loxone_bindings jsonb);
    CREATE TABLE locations (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, grid_fuse_a numeric);
    CREATE TABLE energy_storages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, name text, device_template text,
      pv_credit_enabled boolean NOT NULL DEFAULT false, pv_credit_validity_hours integer, pv_credit_last_booked_at timestamptz,
      pv_credit_deduct_vehicle boolean NOT NULL DEFAULT false, capacity_kwh numeric NOT NULL DEFAULT 0, efficiency_pct numeric NOT NULL DEFAULT 90,
      location_id uuid, charge_point_id uuid, created_at timestamptz NOT NULL DEFAULT now(), setpoint_send_factor numeric, heartbeat_mode text, cp_power_unit text,
      setpoint_integration_id uuid, setpoint_control_uuid text, heartbeat_control_uuid text, zero_ref_meter_id uuid, zero_buffer_kw numeric, min_soc_pct numeric,
      has_battery boolean, station_limit_a numeric, ems_margin_kw numeric, ems_schedule jsonb, ems_pv_min_kw numeric, ems_pv_buffer_kw numeric, ems_priority text,
      min_setpoint_kw numeric DEFAULT 5, min_setpoint_confirmed_at timestamptz, min_setpoint_confirmed_by uuid, min_setpoint_guard_since timestamptz,
      house_measure_mode text NOT NULL DEFAULT 'total', house_phase_bindings jsonb NOT NULL DEFAULT '{}', register_bindings jsonb);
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
  await db.exec(`INSERT INTO locations VALUES ('${LOC}', '${T}', 63);
    INSERT INTO charge_points VALUES ('${CP}', '${T}', '${LOC}', 'ELMI', 'loxone', NULL, '{}');
    UPDATE energy_storages SET charge_point_id = '${CP}', location_id = '${LOC}' WHERE id = '${S}';`);
  await db.exec(functions);
  await db.exec(saveSetup);
  await db.exec(`CREATE TRIGGER arbitrage_strategies_reject_elmi BEFORE INSERT OR UPDATE OF storage_id ON arbitrage_strategies
    FOR EACH ROW EXECUTE FUNCTION public.reject_elmi_storage_external_control();`);
}, 30000);
afterAll(() => db.close());
beforeEach(() => db.exec(`
  DELETE FROM storage_pv_credit_lots; DELETE FROM storage_pv_credit_hourly; DELETE FROM audit_logs;
  UPDATE energy_storages SET pv_credit_enabled = true, pv_credit_validity_hours = NULL, pv_credit_last_booked_at = NULL,
    pv_credit_deduct_vehicle = false, capacity_kwh = 0, efficiency_pct = 90;`));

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

describe("save_station_energy_setup mit PV-Konto", () => {
  const window = (mode: string) => ({ start: "22:00", end: "06:00", days: [], mode, power_mode: "max", power_kw: null, target_soc_pct: 100 });
  const save = (storage: Record<string, unknown>) => db.query(
    `SELECT public.save_station_energy_setup('${CP}', '${T}', '{"email":"admin@example.org"}'::jsonb, '{"data_source":"loxone","loxone_bindings":{}}'::jsonb, $1::jsonb, 63)`,
    [JSON.stringify({
      heartbeat_mode: "counter", zero_buffer_kw: 0.5, min_soc_pct: 10, has_battery: true, ems_margin_kw: 2, ems_priority: "storage", register_bindings: {},
      ems_schedule: { default_mode: "idle", windows: [window("zero_grid")] }, ...storage,
    })]);
  const stored = async () => (await db.query<Record<string, unknown>>(
    `SELECT pv_credit_enabled AS on, pv_credit_validity_hours AS hours, pv_credit_deduct_vehicle AS vehicle, capacity_kwh::float AS cap, efficiency_pct::float AS eff,
       pv_credit_last_booked_at IS NULL AS fresh, ems_schedule->'windows'->0->>'mode' AS mode FROM energy_storages WHERE id = '${S}'`)).rows[0];
  const pv = { pv_credit_enabled: true, pv_credit_validity_hours: 48, pv_credit_deduct_vehicle: true, capacity_kwh: 40, efficiency_pct: 92 };

  it("speichert PV-Konto, Kapazität und Wirkungsgrad samt Betriebsart und schreibt sie ins Audit-Protokoll", async () => {
    await db.exec(`UPDATE energy_storages SET pv_credit_enabled = false, pv_credit_last_booked_at = now() WHERE id = '${S}'`);
    await save({ ...pv, ems_schedule: { default_mode: "idle", windows: [window("pv_zero_grid")] } });
    // Neu eingeschaltet: der letzte Buchungszeitpunkt wird geleert, es wird nichts nachgebucht.
    expect(await stored()).toEqual({ on: true, hours: 48, vehicle: true, cap: 40, eff: 92, fresh: true, mode: "pv_zero_grid" });
    const audit = (await db.query<{ after: Record<string, unknown> }>(`SELECT after FROM audit_logs WHERE action = 'station_energy_setup.update'`)).rows[0].after;
    expect(audit).toMatchObject({ pv_credit_enabled: true, pv_credit_validity_hours: 48, capacity_kwh: 40, efficiency_pct: 92 });
  });

  it("lässt die gespeicherten Werte stehen, wenn die Angaben fehlen (ältere Oberfläche)", async () => {
    await save(pv);
    await save({});
    expect(await stored()).toMatchObject({ on: true, hours: 48, vehicle: true, cap: 40, eff: 92 });
  });

  it("lehnt die Betriebsart ohne eingeschaltetes Konto und Werte außerhalb der Grenzen ab", async () => {
    const pvWindow = { ems_schedule: { default_mode: "idle", windows: [window("pv_zero_grid")] } };
    await expect(save({ ...pv, pv_credit_enabled: false, ...pvWindow })).rejects.toThrow(/pv_credit_required/);
    await db.exec(`UPDATE energy_storages SET pv_credit_enabled = false WHERE id = '${S}'`);
    await expect(save(pvWindow)).rejects.toThrow(/pv_credit_required/);
    await expect(save({ ...pv, efficiency_pct: 40 })).rejects.toThrow(/pv_efficiency_invalid/);
    await expect(save({ ...pv, pv_credit_validity_hours: 200 })).rejects.toThrow(/pv_validity_invalid/);
    await expect(save({ ...pv, capacity_kwh: -5 })).rejects.toThrow(/capacity_invalid/);
    expect((await stored()).on).toBe(false);
  });
});
