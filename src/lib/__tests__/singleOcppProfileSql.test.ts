import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { singleProfileCommand } from "../../../supabase/functions/_shared/singleProfileLimit";

// Prüft die echte Migration 0128 (ein gemeinsames OCPP-Profil, statische Grenze, Reihenfolge beim Wechsel der Anbindung)
// zusammen mit der Sperre aus Migration 0115: Stationen mit Modbus-Regelung und markierte Einträge bleiben gesperrt.
const file = process.env.M0128 ?? `drizzle/migrations/${readdirSync("drizzle/migrations").find((f) => f.startsWith("0128_"))}`;
const sql = readFileSync(file, "utf8");
const m0115 = readFileSync("drizzle/migrations/0115_charging_modes_usage_type.sql", "utf8");
const fn = (name: string) => {
  const start = m0115.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  return m0115.slice(start, m0115.indexOf("$$;", start) + 3);
};

const db = new PGlite();
const ELMI_OCPP = "00000000-0000-0000-0000-0000000000c1"; // ELMI nur mit OCPP an AICONO
const ELMI_MODBUS = "00000000-0000-0000-0000-0000000000c2"; // ELMI mit Modbus + OCPP an AICONO
const MARKED = "00000000-0000-0000-0000-0000000000c3"; // markierter Eintrag derselben Station (ELMI-Vorlage zur Probe)
const WALLBOX = "00000000-0000-0000-0000-0000000000c4";
const STORAGE = "00000000-0000-0000-0000-0000000000e1";

const set = (ocppId: string, payload: unknown) => db.query(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload) VALUES ($1, 'SetChargingProfile', $2)`, [ocppId, JSON.stringify(payload)]);
const txProfile = (unit: string, limit: number, stackLevel = 0) => ({
  connectorId: 0,
  csChargingProfiles: { chargingProfileId: 1, stackLevel, chargingProfilePurpose: "TxDefaultProfile", chargingProfileKind: "Recurring", chargingSchedule: { chargingRateUnit: unit, chargingSchedulePeriod: [{ startPeriod: 0, limit }] } },
});

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE station_templates (key text PRIMARY KEY, single_ocpp_profile boolean NOT NULL, ocpp_profile_unit text, ocpp_profile_stack_level integer);
    INSERT INTO station_templates VALUES ('elmi_aio_360', true, 'W', 0), ('ocpp_generic', false, NULL, NULL), ('modbus_generic', false, NULL, NULL);
    CREATE TABLE charge_points (id uuid PRIMARY KEY, name text, ocpp_id text, data_source text NOT NULL DEFAULT 'ocpp', ocpp_link text NOT NULL DEFAULT 'aicono',
      station_template text, controlled_by_charge_point_id uuid);
    CREATE TABLE charge_point_active_profile (id serial PRIMARY KEY, charge_point_id uuid, connector_id integer, profile_purpose text, source text);
    CREATE TABLE energy_storages (id uuid PRIMARY KEY, charge_point_id uuid, heartbeat_enabled boolean DEFAULT false, control_mode text DEFAULT 'monitor_only', last_setpoint_kw numeric DEFAULT 0);
    CREATE TABLE pending_ocpp_commands (id serial PRIMARY KEY, charge_point_ocpp_id text, command text, payload jsonb);
    INSERT INTO charge_points (id, name, ocpp_id, data_source, ocpp_link, station_template, controlled_by_charge_point_id) VALUES
      ('${ELMI_OCPP}', 'ELMI OCPP', 'ELMI-OCPP', 'ocpp', 'aicono', 'elmi_aio_360', NULL),
      ('${ELMI_MODBUS}', 'ELMI Modbus', 'ELMI-MB', 'loxone', 'aicono', 'elmi_aio_360', NULL),
      ('${MARKED}', 'ELMI alt', 'ELMI-OLD', 'ocpp', 'aicono', 'elmi_aio_360', '${ELMI_MODBUS}'),
      ('${WALLBOX}', 'Wallbox', 'CP1', 'ocpp', 'aicono', 'ocpp_generic', NULL);`);
  await db.exec(fn("charge_point_modbus_controlled"));
  await db.exec(fn("reject_power_command_for_station_controlled"));
  await db.exec(`CREATE TRIGGER trg_reject_power_command_station_controlled BEFORE INSERT ON pending_ocpp_commands FOR EACH ROW EXECUTE FUNCTION public.reject_power_command_for_station_controlled();`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Migration 0128 ist wiederholbar", () => {
  it("zweiter Lauf fehlerfrei", async () => {
    await db.exec(sql);
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'charge_points_ocpp_static_limit_check'`);
    expect(rows[0].n).toBe(1);
  });
});

describe("Ein-Profil-Station ohne Modbus: nur das eine gemeinsame Profil", () => {
  it("das gemeinsame Profil aus singleProfileLimit.ts wird angenommen", async () => {
    const cmd = singleProfileCommand(36000, { unit: "W", stackLevel: 0 })!;
    await expect(set("ELMI-OCPP", cmd.payload)).resolves.toBeTruthy();
  });
  it("Profile der einzelnen Regler (Leistungsgrenze in A, Lastmanagement Stufe 2/3, § 14a Stufe 5, Anschluss 1) werden abgelehnt", async () => {
    await expect(set("ELMI-OCPP", txProfile("A", 16))).rejects.toThrow(/ocpp_single_profile_only/);
    await expect(set("ELMI-OCPP", txProfile("W", 11000))).rejects.toThrow(/ocpp_single_profile_only/);
    const own = singleProfileCommand(36000, { unit: "W", stackLevel: 0 })!.payload as any;
    await expect(set("ELMI-OCPP", { ...own, connectorId: 1 })).rejects.toThrow(/ocpp_single_profile_only/);
    await expect(set("ELMI-OCPP", { ...own, csChargingProfiles: { ...own.csChargingProfiles, stackLevel: 5 } })).rejects.toThrow(/ocpp_single_profile_only/);
    await expect(set("ELMI-OCPP", { ...own, csChargingProfiles: { ...own.csChargingProfiles, chargingProfileId: 140 } })).rejects.toThrow(/ocpp_single_profile_only/);
  });
  it("leistungsbezogene Konfigurationsänderung wird abgelehnt; Löschen, Starten und Abfragen bleiben erlaubt", async () => {
    await expect(db.query(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload) VALUES ('ELMI-OCPP', 'ChangeConfiguration', '{"key":"MaxChargingCurrent","value":"16"}')`)).rejects.toThrow(/ocpp_single_profile_only/);
    for (const c of ["ClearChargingProfile", "RemoteStartTransaction", "RemoteStopTransaction", "UnlockConnector", "GetConfiguration", "TriggerMessage"]) {
      await expect(db.query(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload) VALUES ('ELMI-OCPP', $1, '{}')`, [c])).resolves.toBeTruthy();
    }
  });
  it("eine normale Wallbox ist nicht betroffen", async () => {
    await expect(set("CP1", txProfile("A", 16, 2))).resolves.toBeTruthy();
  });
});

describe("Sperre für Stationen mit Modbus-Regelung bleibt bestehen", () => {
  it("ELMI mit Modbus (auch mit OCPP an AICONO) und markierter Eintrag: jedes Ladeprofil wird abgelehnt, auch das gemeinsame", async () => {
    const own = singleProfileCommand(36000, { unit: "W", stackLevel: 0 })!.payload;
    for (const id of ["ELMI-MB", "ELMI-OLD"]) {
      await expect(set(id, own)).rejects.toThrow(/ocpp_power_command_station_controlled/);
      await expect(set(id, txProfile("A", 16))).rejects.toThrow(/ocpp_power_command_station_controlled/);
      await expect(db.query(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload) VALUES ($1, 'ClearChargingProfile', '{}')`, [id])).resolves.toBeTruthy();
    }
  });
});

describe("Statische Grenze am Ladepunkt", () => {
  const save = (v: unknown) => db.query(`UPDATE charge_points SET ocpp_static_limit = $1 WHERE id = '${ELMI_OCPP}'`, [v === null ? null : JSON.stringify(v)]);
  it("gültige Werte werden gespeichert", async () => {
    await expect(save({ enabled: true, fuse_a: 63, reserve_kw: 3 })).resolves.toBeTruthy();
    await expect(save({ enabled: false, fuse_a: null, reserve_kw: null })).resolves.toBeTruthy();
    await expect(save(null)).resolves.toBeTruthy();
  });
  it("eingeschaltet ohne Absicherung, außerhalb des Bereichs oder Reserve ≥ Absicherung wird abgelehnt", async () => {
    await expect(save({ enabled: true, fuse_a: null, reserve_kw: 0 })).rejects.toThrow(/ocpp_static_limit_check/);
    await expect(save({ enabled: true, fuse_a: 0, reserve_kw: 0 })).rejects.toThrow(/ocpp_static_limit_check/);
    await expect(save({ enabled: true, fuse_a: 16, reserve_kw: 12 })).rejects.toThrow(/ocpp_static_limit_check/);
    await expect(save({ enabled: "yes", fuse_a: 63 })).rejects.toThrow(/ocpp_static_limit_check/);
    await expect(save({ enabled: true, fuse_a: "63" })).rejects.toThrow(/ocpp_static_limit_check/);
  });
});

describe("Wechsel der Anbindung: Reihenfolge auf jedem Weg", () => {
  it("„Nur OCPP“ → mit Modbus wird abgelehnt, solange ein Ladeprofil von AICONO gemerkt ist; danach bleibt kein Restprofil", async () => {
    await db.exec(`INSERT INTO charge_point_active_profile (charge_point_id, connector_id, profile_purpose, source) VALUES ('${ELMI_OCPP}', 0, 'ChargePointMaxProfile', 'single_limit')`);
    await expect(db.exec(`UPDATE charge_points SET data_source = 'loxone', ocpp_link = 'external' WHERE id = '${ELMI_OCPP}'`)).rejects.toThrow(/ocpp_profiles_active/);
    await db.exec(`DELETE FROM charge_point_active_profile WHERE charge_point_id = '${ELMI_OCPP}'`);
    await db.exec(`UPDATE charge_points SET data_source = 'loxone', ocpp_link = 'external' WHERE id = '${ELMI_OCPP}'`);
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM charge_point_active_profile WHERE charge_point_id = '${ELMI_OCPP}'`);
    expect(rows[0].n).toBe(0);
    // Jetzt mit Modbus: auch das gemeinsame Profil wird abgelehnt.
    await expect(set("ELMI-OCPP", singleProfileCommand(36000, { unit: "W", stackLevel: 0 })!.payload)).rejects.toThrow(/ocpp_power_command_station_controlled/);
  });
  it("mit Modbus → „Nur OCPP“ wird abgelehnt, solange Heartbeat, Automatik oder ein Sollwert aktiv sind", async () => {
    await db.exec(`INSERT INTO energy_storages (id, charge_point_id, heartbeat_enabled, control_mode, last_setpoint_kw) VALUES ('${STORAGE}', '${ELMI_OCPP}', true, 'zero_grid', 12)`);
    const toOcpp = `UPDATE charge_points SET data_source = 'ocpp', ocpp_link = 'aicono' WHERE id = '${ELMI_OCPP}'`;
    await expect(db.exec(toOcpp)).rejects.toThrow(/station_control_active/);
    await db.exec(`UPDATE energy_storages SET heartbeat_enabled = false WHERE id = '${STORAGE}'`);
    await expect(db.exec(toOcpp)).rejects.toThrow(/station_control_active/);
    await db.exec(`UPDATE energy_storages SET control_mode = 'monitor_only' WHERE id = '${STORAGE}'`);
    await expect(db.exec(toOcpp)).rejects.toThrow(/station_control_active/);
    await db.exec(`UPDATE energy_storages SET last_setpoint_kw = 0 WHERE id = '${STORAGE}'`);
    await db.exec(toOcpp);
  });
  it("danach lässt sich weder Heartbeat noch Automatik wieder einschalten, solange die Station nur per OCPP angebunden ist", async () => {
    await expect(db.exec(`UPDATE energy_storages SET heartbeat_enabled = true WHERE id = '${STORAGE}'`)).rejects.toThrow(/station_ocpp_only_no_modbus_control/);
    await expect(db.exec(`UPDATE energy_storages SET control_mode = 'zero_grid' WHERE id = '${STORAGE}'`)).rejects.toThrow(/station_ocpp_only_no_modbus_control/);
    // Andere Felder bleiben änderbar.
    await db.exec(`UPDATE energy_storages SET last_setpoint_kw = 0 WHERE id = '${STORAGE}'`);
  });
  it("eine normale Wallbox mit verknüpftem Speicher ist von der Sperre am Speicher nicht betroffen", async () => {
    await db.exec(`INSERT INTO energy_storages (id, charge_point_id, heartbeat_enabled, control_mode) VALUES ('00000000-0000-0000-0000-0000000000e2', '${WALLBOX}', true, 'zero_grid')`);
  });
});
