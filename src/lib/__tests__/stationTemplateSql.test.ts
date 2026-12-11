import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { STATION_TEMPLATES } from "../../../supabase/functions/_shared/stationTemplates";

// Prüft die echte Migration 0127 (Vorlagen, Rückfüllung, Schutz der Vorlage, Korrektur durch Portal-Admins)
// zusammen mit der Sperre aus Migration 0115 (markierter Eintrag bleibt gesperrt).
const sql = readFileSync("drizzle/migrations/0127_station_templates.sql", "utf8");
const m0115 = readFileSync("drizzle/migrations/0115_charging_modes_usage_type.sql", "utf8");
const fn = (name: string) => {
  const start = m0115.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  return m0115.slice(start, m0115.indexOf("$$;", start) + 3);
};

const db = new PGlite();
const TA = "00000000-0000-0000-0000-0000000000a1";
const TB = "00000000-0000-0000-0000-0000000000a2";
const ADMIN_A = "00000000-0000-0000-0000-000000000011";
const PORTAL = "00000000-0000-0000-0000-000000000031";
const STATION = "00000000-0000-0000-0000-0000000000c1"; // Modbus-ELMI mit Speicher (Tenant A)
const OLD_OCPP = "00000000-0000-0000-0000-0000000000c2"; // markierter OCPP-Eintrag derselben Station
const TWIN = "00000000-0000-0000-0000-0000000000c3"; // OCPP-ELMI im selben Tenant, nicht markiert
const WALLBOX = "00000000-0000-0000-0000-0000000000c4";
const MODBUS_BOX = "00000000-0000-0000-0000-0000000000c5";
const ELMI_OCPP_B = "00000000-0000-0000-0000-0000000000c6"; // OCPP-ELMI in Tenant B ohne Modbus-Eintrag
const NAMED = "00000000-0000-0000-0000-0000000000c7"; // heißt „ELMI“, ist aber eine Wallbox anderer Bauart

const as = async (uid: string | null, run: () => Promise<unknown>) => {
  await db.exec(`SELECT set_config('test.uid', '${uid ?? ""}', false)`);
  try { return await run(); } finally { await db.exec(`SELECT set_config('test.uid', '', false)`); }
};
const tpl = async (id: string) => (await db.query<{ t: string | null }>(`SELECT station_template AS t FROM charge_points WHERE id = '${id}'`)).rows[0].t;

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION public.can_portal_write(_uid uuid, _area text) RETURNS boolean LANGUAGE sql AS $$ SELECT _uid = '${PORTAL}'::uuid AND _area = 'technical' $$;
    CREATE TABLE charge_points (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, name text, vendor text, model text, ocpp_id text,
      data_source text NOT NULL DEFAULT 'ocpp', ocpp_link text NOT NULL DEFAULT 'aicono', controlled_by_charge_point_id uuid);
    CREATE TABLE energy_storages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid, device_template text);
    CREATE TABLE wallbox_modbus_templates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vendor text, model text);
    CREATE TABLE pending_ocpp_commands (id serial PRIMARY KEY, charge_point_ocpp_id text, command text, payload jsonb);
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, tenant_id uuid, action text, entity_type text, entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb);
    INSERT INTO charge_points (id, tenant_id, name, vendor, model, ocpp_id, data_source, ocpp_link, controlled_by_charge_point_id) VALUES
      ('${STATION}', '${TA}', 'Station Hof', 'Hersteller', 'Modell', 'lox-1', 'loxone', 'external', NULL),
      ('${OLD_OCPP}', '${TA}', 'ELMI alt', 'ELMIPOWER', 'All-in-one', 'ELMI-OLD', 'ocpp', 'aicono', '${STATION}'),
      ('${TWIN}', '${TA}', 'ELMI zweiter Eintrag', 'ELMI Power', 'All-in-One 360', 'ELMI-TWIN', 'ocpp', 'aicono', NULL),
      ('${WALLBOX}', '${TA}', 'Mennekes', 'Mennekes', 'Amedio', 'CP1', 'ocpp', 'aicono', NULL),
      ('${MODBUS_BOX}', '${TA}', 'Vestel', 'Vestel', 'EVC10', 'lox-2', 'loxone', 'none', NULL),
      ('${ELMI_OCPP_B}', '${TB}', 'ELMI B', 'ELMI Power', 'All-in-One 180', 'ELMI-B', 'ocpp', 'aicono', NULL),
      ('${NAMED}', '${TB}', 'ELMI Parkplatz', 'ABB', 'Terra', 'CP2', 'ocpp', 'aicono', NULL);
    INSERT INTO energy_storages (charge_point_id, device_template) VALUES ('${STATION}', 'elmi_aio');
    INSERT INTO wallbox_modbus_templates (vendor, model) VALUES ('ELMI Power', 'All-in-One'), ('Vestel', 'EVC10');`);
  await db.exec(fn("charge_point_modbus_controlled"));
  await db.exec(fn("reject_power_command_for_station_controlled"));
  await db.exec(`CREATE TRIGGER trg_reject BEFORE INSERT ON pending_ocpp_commands FOR EACH ROW EXECUTE FUNCTION public.reject_power_command_for_station_controlled();`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Vorlagen-Tabelle", () => {
  it("station_templates und stationTemplates.ts stimmen überein", async () => {
    const rows = (await db.query<any>(`SELECT key, name, allowed_connections, modbus_control, single_ocpp_profile, ocpp_profile_unit, ocpp_profile_stack_level FROM station_templates ORDER BY key`)).rows;
    const ts = [...STATION_TEMPLATES].sort((a, b) => a.key.localeCompare(b.key)).map((t) => ({
      key: t.key, name: t.name, allowed_connections: t.connections, modbus_control: t.modbusControl, single_ocpp_profile: t.singleOcppProfile,
      ocpp_profile_unit: t.ocppProfileUnit, ocpp_profile_stack_level: t.ocppProfileStackLevel,
    }));
    expect(rows).toEqual(ts);
  });
  it("die Gerätevorlage der ELMI verweist auf die Stationsvorlage", async () => {
    const rows = (await db.query<{ vendor: string; t: string | null }>(`SELECT vendor, station_template AS t FROM wallbox_modbus_templates ORDER BY vendor`)).rows;
    expect(rows).toEqual([{ vendor: "ELMI Power", t: "elmi_aio_360" }, { vendor: "Vestel", t: null }]);
  });
});

describe("Rückfüllung", () => {
  it("stuft die Modbus-ELMI über den verknüpften Speicher ein, Wallboxen als Standard", async () => {
    expect(await tpl(STATION)).toBe("elmi_aio_360");
    expect(await tpl(WALLBOX)).toBe("ocpp_generic");
    expect(await tpl(MODBUS_BOX)).toBe("modbus_generic");
    expect(await tpl(ELMI_OCPP_B)).toBe("elmi_aio_360");
    // „ELMI“ nur im Namen zählt nicht.
    expect(await tpl(NAMED)).toBe("ocpp_generic");
  });
  it("lässt einen OCPP-Eintrag derselben Station unverändert (nie „Nur OCPP“)", async () => {
    expect(await tpl(OLD_OCPP)).toBeNull();
    expect(await tpl(TWIN)).toBeNull();
  });
  it("ist wiederholbar: zweiter Lauf fehlerfrei, Werte unverändert", async () => {
    const before = (await db.query(`SELECT id, station_template FROM charge_points ORDER BY id`)).rows;
    await db.exec(sql);
    expect((await db.query(`SELECT id, station_template FROM charge_points ORDER BY id`)).rows).toEqual(before);
  });
  it("der markierte Eintrag ist auch nach Teil C für Leistungsbefehle gesperrt", async () => {
    await expect(db.exec(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload) VALUES ('ELMI-OLD', 'SetChargingProfile', '{}')`)).rejects.toThrow(/ocpp_power_command_station_controlled/);
    await db.exec(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload) VALUES ('ELMI-OLD', 'ClearChargingProfile', '{}'), ('CP1', 'SetChargingProfile', '{}')`);
  });
});

describe("Schutz der Vorlage", () => {
  it("direktes Ändern wird abgelehnt – auch für Portal-Admins ohne die Funktion", async () => {
    await expect(as(ADMIN_A, () => db.exec(`UPDATE charge_points SET station_template = 'elmi_aio_360' WHERE id = '${WALLBOX}'`))).rejects.toThrow(/station_template_protected/);
    await expect(as(PORTAL, () => db.exec(`UPDATE charge_points SET station_template = NULL WHERE id = '${STATION}'`))).rejects.toThrow(/station_template_protected/);
    await expect(db.exec(`UPDATE charge_points SET station_template = 'elmi_aio_360' WHERE id = '${OLD_OCPP}'`)).rejects.toThrow(/station_template_protected/);
  });
  it("eine Anbindung, die die Vorlage nicht kann, wird abgelehnt", async () => {
    await expect(db.exec(`INSERT INTO charge_points (tenant_id, name, data_source, ocpp_link, station_template) VALUES ('${TA}', 'X', 'loxone', 'none', 'ocpp_generic')`)).rejects.toThrow(/station_template_connection/);
    await expect(db.exec(`INSERT INTO charge_points (tenant_id, name, station_template) VALUES ('${TA}', 'X', 'gibt_es_nicht')`)).rejects.toThrow();
  });
  it("die ELMI kann alle vier Anbindungen wechseln", async () => {
    for (const [source, link] of [["loxone", "none"], ["loxone", "aicono"], ["ocpp", "aicono"], ["loxone", "external"]]) {
      await db.exec(`UPDATE charge_points SET data_source = '${source}', ocpp_link = '${link}' WHERE id = '${STATION}'`);
      expect(await tpl(STATION)).toBe("elmi_aio_360");
    }
  });
  it("neue Ladepunkte ohne Angabe bekommen die Standard-Vorlage; die Standard-Vorlagen folgen der Regelquelle", async () => {
    const id = (await db.query<{ id: string }>(`INSERT INTO charge_points (tenant_id, name) VALUES ('${TA}', 'Neu') RETURNING id`)).rows[0].id;
    expect(await tpl(id)).toBe("ocpp_generic");
    await db.exec(`UPDATE charge_points SET data_source = 'loxone', ocpp_link = 'none' WHERE id = '${id}'`);
    expect(await tpl(id)).toBe("modbus_generic");
    const elmi = (await db.query<{ id: string }>(`INSERT INTO charge_points (tenant_id, name, data_source, ocpp_link, station_template) VALUES ('${TA}', 'Neue ELMI', 'loxone', 'external', 'elmi_aio_360') RETURNING id`)).rows[0].id;
    expect(await tpl(elmi)).toBe("elmi_aio_360");
  });
});

describe("correct_station_template", () => {
  const call = (id: string, t: string, reason = "Falsch angelegt") => db.query(`SELECT public.correct_station_template('${id}', '${t}', $1) AS r`, [reason]);
  it("Tenant-Admin und Unangemeldete werden abgelehnt", async () => {
    await expect(as(ADMIN_A, () => call(WALLBOX, "elmi_aio_360"))).rejects.toThrow(/forbidden/);
    await expect(call(WALLBOX, "elmi_aio_360")).rejects.toThrow(/forbidden/);
  });
  it("Portal-Admin darf korrigieren; Audit-Eintrag mit Begründung", async () => {
    await as(PORTAL, () => call(WALLBOX, "elmi_aio_360", "ELMI als Wallbox angelegt"));
    expect(await tpl(WALLBOX)).toBe("elmi_aio_360");
    const audit = (await db.query<any>(`SELECT actor_user_id, before, after, metadata FROM audit_logs WHERE action = 'charge_point.station_template' ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(audit).toMatchObject({ actor_user_id: PORTAL, before: { station_template: "ocpp_generic" }, after: { station_template: "elmi_aio_360" }, metadata: { reason: "ELMI als Wallbox angelegt" } });
    // Danach ist das direkte Ändern wieder gesperrt.
    await expect(as(PORTAL, () => db.exec(`UPDATE charge_points SET station_template = 'ocpp_generic' WHERE id = '${WALLBOX}'`))).rejects.toThrow(/station_template_protected/);
    // Ohne verknüpften Speicher geht es zurück.
    await as(PORTAL, () => call(WALLBOX, "ocpp_generic"));
    expect(await tpl(WALLBOX)).toBe("ocpp_generic");
  });
  it("ELMI mit verknüpftem Speicher wird abgelehnt", async () => {
    await expect(as(PORTAL, () => call(STATION, "modbus_generic"))).rejects.toThrow(/station_template_storage_linked/);
    expect(await tpl(STATION)).toBe("elmi_aio_360");
  });
  it("ein markierter Eintrag bekommt nie eine Vorlage; Begründung ist Pflicht; die Anbindung muss passen", async () => {
    await expect(as(PORTAL, () => call(OLD_OCPP, "elmi_aio_360"))).rejects.toThrow(/station_template_marked_entry/);
    await expect(as(PORTAL, () => call(WALLBOX, "elmi_aio_360", " "))).rejects.toThrow(/reason_required/);
    await expect(as(PORTAL, () => call(WALLBOX, "modbus_generic"))).rejects.toThrow(/station_template_connection/);
    await expect(as(PORTAL, () => call(WALLBOX, "gibt_es_nicht"))).rejects.toThrow(/station_template_unknown/);
  });
});
