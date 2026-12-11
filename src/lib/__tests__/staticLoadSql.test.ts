import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Prüft die echte Migration 0126: Spalte, Speicherfunktion und Trigger des statischen Lastmanagements.
const sql = readFileSync("drizzle/migrations/0126_static_load_management.sql", "utf8");
const T = "00000000-0000-0000-0000-0000000000a1";
const S = "00000000-0000-0000-0000-0000000000b1";
const CP = "00000000-0000-0000-0000-0000000000c1";
const LOC = "00000000-0000-0000-0000-0000000000d1";
const db = new PGlite();

const storage = (p: Record<string, unknown> = {}) => ({
  heartbeat_mode: "counter", zero_buffer_kw: 0.5, min_soc_pct: 10, has_battery: true, station_limit_a: 63, ems_margin_kw: 2,
  ems_schedule: { default_mode: "idle", windows: [{ start: "10:00", end: "14:00", mode: "grid_charge", power_mode: "max", target_soc_pct: 90 }] },
  ems_priority: "storage", register_bindings: {}, ...p,
});
const save = (p: Record<string, unknown>) => db.query(
  `SELECT public.save_station_energy_setup('${CP}', '${T}', '{"email":"admin@example.org"}'::jsonb, '{"data_source":"loxone","loxone_bindings":{}}'::jsonb, $1::jsonb, 63)`,
  [JSON.stringify(p)]);
const mode = async () => (await db.query<{ m: string }>(`SELECT load_management_mode AS m FROM energy_storages WHERE id = '${S}'`)).rows[0].m;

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
    CREATE TABLE storage_control_log (id serial PRIMARY KEY, storage_id uuid);
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, actor_email text, actor_role text, tenant_id uuid, action text, entity_type text,
      entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb);
    INSERT INTO locations VALUES ('${LOC}', '${T}', 63);
    INSERT INTO charge_points VALUES ('${CP}', '${T}', '${LOC}', 'ELMI', 'loxone', NULL, '{}');
    INSERT INTO energy_storages (id, tenant_id, name, device_template, charge_point_id, location_id) VALUES ('${S}', '${T}', 'ELMI', 'elmi_aio', '${CP}', '${LOC}');`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Migration 0126 – statisches Lastmanagement", () => {
  it("bestehende Stationen bleiben dynamisch; die Migration ist wiederholbar", async () => {
    expect(await mode()).toBe("dynamic");
    await db.exec(sql);
    expect(await mode()).toBe("dynamic");
  });
  it("statisch ohne Zähler am Hausanschluss wird gespeichert und protokolliert", async () => {
    await save(storage({ load_management_mode: "static" }));
    expect(await mode()).toBe("static");
    const audit = (await db.query<{ b: string; a: string }>(`SELECT before->>'load_management_mode' AS b, after->>'load_management_mode' AS a FROM audit_logs ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(audit).toEqual({ b: "dynamic", a: "static" });
  });
  it("fehlt die Angabe (ältere Oberfläche), bleibt der gespeicherte Wert", async () => {
    await save(storage());
    expect(await mode()).toBe("static");
  });
  it("statisch nach L1/L2/L3 braucht keine Zuordnung am Hausanschluss", async () => {
    await save(storage({ load_management_mode: "static", house_measure_mode: "phase", house_phase_bindings: {} }));
    expect((await db.query<{ m: string }>(`SELECT house_measure_mode AS m FROM energy_storages WHERE id = '${S}'`)).rows[0].m).toBe("phase");
    await expect(save(storage({ load_management_mode: "dynamic", house_measure_mode: "phase", house_phase_bindings: {} }))).rejects.toThrow(/phase_power_required/);
  });
  it("statisch mit Nullregelung oder PV-Überschuss im Zeitplan wird abgelehnt", async () => {
    for (const m of ["zero_grid", "pv_surplus"]) {
      await expect(save(storage({ load_management_mode: "static", ems_schedule: { default_mode: "idle", windows: [{ start: "22:00", end: "06:00", mode: m }] } })))
        .rejects.toThrow(/static_mode_needs_meter/);
    }
    await expect(save(storage({ load_management_mode: "static", has_battery: false, ems_schedule: { default_mode: "pv_surplus", windows: [] } }))).rejects.toThrow(/static_mode_needs_meter/);
    expect(await mode()).toBe("static");
  });
  it("auch ein direktes Update kann die Regel nicht umgehen", async () => {
    await expect(db.exec(`UPDATE energy_storages SET pv_credit_enabled = true WHERE id = '${S}'`)).rejects.toThrow(/static_mode_needs_meter/);
    await expect(db.exec(`UPDATE energy_storages SET ems_schedule = '{"default_mode":"idle","windows":[{"mode":"zero_grid"}]}' WHERE id = '${S}'`)).rejects.toThrow(/static_mode_needs_meter/);
    await expect(db.exec(`UPDATE energy_storages SET load_management_mode = 'sonstwas' WHERE id = '${S}'`)).rejects.toThrow(/load_management_mode_check/);
  });
  it("zurück auf dynamisch erlaubt die Betriebsarten wieder", async () => {
    await save(storage({ load_management_mode: "dynamic", ems_schedule: { default_mode: "idle", windows: [{ start: "22:00", end: "06:00", mode: "zero_grid" }] } }));
    expect(await mode()).toBe("dynamic");
    await expect(save(storage({ load_management_mode: "quatsch" }))).rejects.toThrow(/load_mode_invalid/);
  });
});
