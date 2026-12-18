import { PGlite } from "@electric-sql/pglite";
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Prüft die echte Migration 0115 (Lademodi je Anschluss, privat/öffentlich, Markierung „geregelt durch Station“).
const MIGRATION = "drizzle/migrations/0115_charging_modes_usage_type.sql";
const sql = existsSync(MIGRATION) ? readFileSync(MIGRATION, "utf8") : "";

const db = new PGlite();
const TA = "00000000-0000-0000-0000-0000000000a1";
const TB = "00000000-0000-0000-0000-0000000000a2";
const ADMIN_A = "00000000-0000-0000-0000-000000000011";
const USER_A = "00000000-0000-0000-0000-000000000012";
const ADMIN_B = "00000000-0000-0000-0000-000000000021";
const PORTAL = "00000000-0000-0000-0000-000000000031";
// Dieselben IDs wie in Staging, damit die Migration die Markierung setzt.
const STATION = "8ae1e377-7f97-497a-b2d1-389e42ef3d50";
const OLD_OCPP = "d760b327-9454-4537-9867-9be394c49b1d";
const WALLBOX = "00000000-0000-0000-0000-0000000000c1";
const NO_PROFILE = "00000000-0000-0000-0000-0000000000c2";
const FOREIGN = "00000000-0000-0000-0000-0000000000c3";

const as = async (uid: string | null, fn: () => Promise<unknown>) => {
  await db.exec(`SELECT set_config('test.uid', '${uid ?? ""}', false)`);
  try { return await fn(); } finally { await db.exec(`SELECT set_config('test.uid', '', false)`); }
};
const asRole = async (uid: string, fn: () => Promise<unknown>) => {
  await db.exec(`SELECT set_config('test.uid', '${uid}', false); SET ROLE authenticated;`);
  try { return await fn(); } finally { await db.exec(`RESET ROLE; SELECT set_config('test.uid', '', false)`); }
};
const conn = async (cp: string, n = 1) => (await db.query<{ id: string; charging_mode: string }>(
  `SELECT id, charging_mode FROM charge_point_connectors WHERE charge_point_id = $1 AND connector_id = $2`, [cp, n])).rows[0];
const one = async <T,>(q: string) => (await db.query<T>(q)).rows[0];

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
    CREATE TYPE public.app_role AS ENUM ('admin', 'user', 'super_admin', 'portal_technical');
    CREATE TABLE profiles (user_id uuid PRIMARY KEY, tenant_id uuid);
    CREATE TABLE user_roles (user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
      $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
    CREATE FUNCTION public.get_user_tenant_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS
      $$ SELECT tenant_id FROM public.profiles WHERE user_id = auth.uid() $$;
    CREATE FUNCTION public.can_portal_write(_uid uuid, _area text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
      $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND (role = 'super_admin' OR (role = 'portal_technical' AND _area IN ('technical', 'roadmap')))) $$;
    CREATE TABLE charge_points (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text, ocpp_id text, data_source text NOT NULL DEFAULT 'ocpp',
      supports_charging_profile boolean, cheap_charging_schedule jsonb, energy_settings jsonb);
    CREATE TABLE charge_point_connectors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid NOT NULL REFERENCES charge_points(id),
      connector_id integer NOT NULL, charging_mode text NOT NULL DEFAULT 'immediate', name text, UNIQUE (charge_point_id, connector_id));
    ALTER TABLE charge_point_connectors ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, UPDATE, DELETE ON charge_point_connectors TO authenticated;
    GRANT SELECT ON charge_points TO authenticated;
    CREATE POLICY "Admins can manage connectors" ON charge_point_connectors FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
    CREATE TABLE charge_point_active_profile (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid NOT NULL, connector_id integer NOT NULL DEFAULT 0,
      profile_purpose text NOT NULL, source text NOT NULL, current_limit_a numeric,
      CONSTRAINT charge_point_active_profile_charge_point_id_connector_id_pr_key UNIQUE (charge_point_id, connector_id, profile_purpose),
      CONSTRAINT charge_point_active_profile_source_check CHECK (source IN ('power_limit', 'dlm', 'pv_surplus', 'cheap_charging', 'manual')));
    CREATE TABLE pending_ocpp_commands (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_ocpp_id text NOT NULL, command text NOT NULL, payload jsonb, status text);
    CREATE TABLE solar_charging_config (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, min_charge_power_w integer NOT NULL DEFAULT 1400, safety_buffer_w integer NOT NULL DEFAULT 200);
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, tenant_id uuid, action text NOT NULL, entity_type text NOT NULL, entity_id uuid,
      entity_label text, before jsonb, after jsonb, metadata jsonb);
    INSERT INTO profiles VALUES ('${ADMIN_A}', '${TA}'), ('${USER_A}', '${TA}'), ('${ADMIN_B}', '${TB}'), ('${PORTAL}', NULL);
    INSERT INTO user_roles VALUES ('${ADMIN_A}', 'admin'), ('${USER_A}', 'user'), ('${ADMIN_B}', 'admin'), ('${PORTAL}', 'portal_technical');
    INSERT INTO solar_charging_config (id, tenant_id, min_charge_power_w) VALUES ('00000000-0000-0000-0000-0000000000e1', '${TA}', 1400);
    INSERT INTO charge_points (id, tenant_id, name, ocpp_id, data_source, supports_charging_profile) VALUES
      ('${STATION}', '${TA}', 'ELMi AiO360', 'lox-elmi', 'loxone', NULL),
      ('${OLD_OCPP}', '${TA}', 'ELMI alt', 'ELMI-OCPP', 'ocpp', NULL),
      ('${WALLBOX}', '${TA}', 'Wallbox', 'WB-1', 'ocpp', true),
      ('${NO_PROFILE}', '${TA}', 'Wallbox ohne Profile', 'WB-2', 'ocpp', false),
      ('${FOREIGN}', '${TB}', 'Fremde Wallbox', 'WB-3', 'ocpp', true);
    INSERT INTO charge_point_connectors (charge_point_id, connector_id)
      SELECT id, n FROM charge_points, generate_series(1, 2) n;`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());
beforeEach(() => db.exec(`
  RESET ROLE; SELECT set_config('test.uid', '', false); SELECT set_config('aicono.merge_charge_point', '', false);
  ALTER TABLE charge_points DISABLE TRIGGER USER; ALTER TABLE charge_point_connectors DISABLE TRIGGER USER;
  UPDATE charge_point_connectors SET charging_mode = 'immediate';
  UPDATE charge_points SET usage_type = 'private', cheap_charging_schedule = NULL, energy_settings = NULL;
  UPDATE charge_points SET controlled_by_charge_point_id = CASE WHEN id = '${OLD_OCPP}' THEN '${STATION}'::uuid END;
  ALTER TABLE charge_points ENABLE TRIGGER USER; ALTER TABLE charge_point_connectors ENABLE TRIGGER USER;
  DELETE FROM audit_logs; DELETE FROM pending_ocpp_commands; DELETE FROM charge_point_active_profile;`));

describe("Migration 0115", () => {
  it("liegt vor", () => expect(sql.length).toBeGreaterThan(1000));

  it("setzt die Markierung für den alten OCPP-Eintrag und läuft ein zweites Mal fehlerfrei, Wert unverändert", async () => {
    const before = await one<{ c: string }>(`SELECT controlled_by_charge_point_id AS c FROM charge_points WHERE id = '${OLD_OCPP}'`);
    expect(before.c).toBe(STATION);
    await db.exec(sql);
    const after = await one<{ c: string }>(`SELECT controlled_by_charge_point_id AS c FROM charge_points WHERE id = '${OLD_OCPP}'`);
    expect(after.c).toBe(STATION);
  });

  it("läuft ohne die Staging-Zeilen fehlerfrei und markiert nichts", async () => {
    const other = new PGlite();
    await other.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
      CREATE TYPE public.app_role AS ENUM ('admin');
      CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.get_user_tenant_id() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
      CREATE FUNCTION public.can_portal_write(_uid uuid, _area text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE TABLE charge_points (id uuid PRIMARY KEY, tenant_id uuid, name text, ocpp_id text, data_source text, supports_charging_profile boolean, cheap_charging_schedule jsonb, energy_settings jsonb);
      CREATE TABLE charge_point_connectors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid, connector_id integer, charging_mode text NOT NULL DEFAULT 'immediate');
      ALTER TABLE charge_point_connectors ENABLE ROW LEVEL SECURITY;
      CREATE TABLE charge_point_active_profile (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid, connector_id integer, profile_purpose text, source text);
      CREATE TABLE pending_ocpp_commands (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_ocpp_id text, command text, payload jsonb);
      CREATE TABLE solar_charging_config (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), min_charge_power_w integer);
      CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, tenant_id uuid, action text, entity_type text, entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb);
      INSERT INTO charge_points (id, tenant_id, data_source) VALUES ('${WALLBOX}', '${TA}', 'ocpp');`);
    await other.exec(sql);
    await other.exec(sql);
    const r = await other.query<{ n: number }>(`SELECT count(*)::int AS n FROM charge_points WHERE controlled_by_charge_point_id IS NOT NULL`);
    expect(r.rows[0].n).toBe(0);
    await other.close();
  }, 30000);
});

describe("Lademodus je Anschluss", () => {
  it("Tenant-Admin setzt den Modus über die Funktion, mit Audit-Eintrag", async () => {
    const c = await conn(WALLBOX);
    await as(ADMIN_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]));
    expect((await conn(WALLBOX)).charging_mode).toBe("pv_priority");
    const a = await one<{ action: string; actor_user_id: string; after: { charging_mode: string }; metadata: { connector_id: number } }>(`SELECT * FROM audit_logs`);
    expect(a).toMatchObject({ action: "charge_point_connector.charging_mode", actor_user_id: ADMIN_A, after: { charging_mode: "pv_priority" }, metadata: { connector_id: 1 } });
  });

  it("Portal-Admin mit Schreibrecht im technischen Bereich darf umschalten", async () => {
    const c = await conn(WALLBOX);
    await as(PORTAL, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_surplus_only')`, [c.id]));
    expect((await conn(WALLBOX)).charging_mode).toBe("pv_surplus_only");
  });

  it("lehnt Nicht-Admin, fremden Tenant und nicht angemeldete Aufrufer ab", async () => {
    const c = await conn(WALLBOX);
    await expect(as(USER_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]))).rejects.toThrow(/forbidden/);
    await expect(as(ADMIN_B, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]))).rejects.toThrow(/forbidden/);
    await expect(as(null, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]))).rejects.toThrow(/forbidden/);
    expect((await conn(WALLBOX)).charging_mode).toBe("immediate");
  });

  it("lehnt einen ungültigen Modus ab", async () => {
    const c = await conn(WALLBOX);
    await expect(as(ADMIN_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'turbo')`, [c.id]))).rejects.toThrow(/charging_mode_invalid/);
  });

  it("Wallbox ohne Ladeprofile lehnt „PV-Überschuss“ ab, „Min + PV“ bleibt möglich", async () => {
    const c = await conn(NO_PROFILE);
    await expect(as(ADMIN_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_surplus_only')`, [c.id]))).rejects.toThrow(/needs_charging_profile/);
    await as(ADMIN_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]));
    expect((await conn(NO_PROFILE)).charging_mode).toBe("pv_priority");
  });

  it("lehnt den Wechsel an einer ELMI (Modbus) und am markierten Eintrag ab, auch per direktem Update", async () => {
    for (const cp of [STATION, OLD_OCPP]) {
      const c = await conn(cp);
      await expect(as(ADMIN_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]))).rejects.toThrow(/station_controlled/);
      await expect(db.query(`UPDATE charge_point_connectors SET charging_mode = 'pv_priority' WHERE id = $1`, [c.id])).rejects.toThrow(/station_controlled/);
    }
  });

  it("Tenant-Admin A kann Anschlüsse von Tenant B nicht direkt ändern, eigene schon", async () => {
    const foreign = await conn(FOREIGN);
    const own = await conn(WALLBOX);
    await asRole(ADMIN_A, async () => {
      await db.query(`UPDATE charge_point_connectors SET name = 'x' WHERE id = $1`, [foreign.id]);
      await db.query(`UPDATE charge_point_connectors SET name = 'eigen' WHERE id = $1`, [own.id]);
    });
    const names = (await db.query<{ id: string; name: string | null }>(`SELECT id, name FROM charge_point_connectors WHERE id IN ($1, $2)`, [foreign.id, own.id])).rows;
    expect(names.find((r) => r.id === foreign.id)?.name).toBeNull();
    expect(names.find((r) => r.id === own.id)?.name).toBe("eigen");
  });
});

describe("Nutzung privat / öffentlich", () => {
  it("bestehende Ladepunkte sind privat", async () => {
    const r = await db.query<{ usage_type: string }>(`SELECT DISTINCT usage_type FROM charge_points`);
    expect(r.rows).toEqual([{ usage_type: "private" }]);
  });

  it("Wechsel auf öffentlich setzt Anschlüsse auf Sofortladen, schaltet Günstig-Laden aus und schreibt das Protokoll", async () => {
    const c = await conn(WALLBOX);
    await as(ADMIN_A, async () => {
      await db.query(`SELECT public.set_connector_charging_mode($1, 'pv_surplus_only')`, [c.id]);
      await db.exec(`UPDATE charge_points SET cheap_charging_schedule = '{"enabled": true, "limit_kw": 11}', energy_settings = '{"cheap_charging_mode": true, "pv_surplus_charging": true}' WHERE id = '${WALLBOX}'`);
      await db.query(`SELECT public.set_charge_point_usage_type($1, 'public')`, [WALLBOX]);
    });
    expect((await conn(WALLBOX)).charging_mode).toBe("immediate");
    const cp = await one<{ cheap_charging_schedule: Record<string, unknown>; energy_settings: Record<string, unknown> }>(`SELECT cheap_charging_schedule, energy_settings FROM charge_points WHERE id = '${WALLBOX}'`);
    expect(cp.cheap_charging_schedule).toMatchObject({ enabled: false, limit_kw: 11 });
    expect(cp.energy_settings).toMatchObject({ cheap_charging_mode: false, pv_surplus_charging: true });
    const actions = (await db.query<{ action: string }>(`SELECT action FROM audit_logs ORDER BY id`)).rows.map((r) => r.action);
    expect(actions).toContain("charge_point.usage_type");
  });

  it("direktes Update von usage_type auf öffentlich hinterlässt keinen PV-Modus", async () => {
    await db.exec(`UPDATE charge_point_connectors SET charging_mode = 'pv_priority' WHERE charge_point_id = '${WALLBOX}'`);
    await db.exec(`UPDATE charge_points SET usage_type = 'public' WHERE id = '${WALLBOX}'`);
    const r = await db.query<{ charging_mode: string }>(`SELECT DISTINCT charging_mode FROM charge_point_connectors WHERE charge_point_id = '${WALLBOX}'`);
    expect(r.rows).toEqual([{ charging_mode: "immediate" }]);
  });

  it("öffentlicher Anschluss lehnt PV-Modi ab, über die Funktion und per direktem Update", async () => {
    await db.exec(`UPDATE charge_points SET usage_type = 'public' WHERE id = '${WALLBOX}'`);
    const c = await conn(WALLBOX);
    await expect(as(ADMIN_A, () => db.query(`SELECT public.set_connector_charging_mode($1, 'pv_priority')`, [c.id]))).rejects.toThrow(/public_immediate_only/);
    await expect(db.query(`UPDATE charge_point_connectors SET charging_mode = 'pv_surplus_only' WHERE id = $1`, [c.id])).rejects.toThrow(/public_immediate_only/);
  });

  it("Günstig-Laden lässt sich an einem öffentlichen Ladepunkt nicht wieder einschalten", async () => {
    await db.exec(`UPDATE charge_points SET usage_type = 'public' WHERE id = '${WALLBOX}'`);
    await db.exec(`UPDATE charge_points SET cheap_charging_schedule = '{"enabled": true}' WHERE id = '${WALLBOX}'`);
    const cp = await one<{ cheap_charging_schedule: { enabled: boolean } }>(`SELECT cheap_charging_schedule FROM charge_points WHERE id = '${WALLBOX}'`);
    expect(cp.cheap_charging_schedule.enabled).toBe(false);
  });

  it("zurück auf privat lässt Sofortladen stehen", async () => {
    await db.exec(`UPDATE charge_points SET usage_type = 'public' WHERE id = '${WALLBOX}'`);
    await db.exec(`UPDATE charge_points SET usage_type = 'private' WHERE id = '${WALLBOX}'`);
    expect((await conn(WALLBOX)).charging_mode).toBe("immediate");
  });

  it("lehnt Nicht-Admin, fremden Tenant und ungültigen Wert ab", async () => {
    await expect(as(USER_A, () => db.query(`SELECT public.set_charge_point_usage_type($1, 'public')`, [WALLBOX]))).rejects.toThrow(/forbidden/);
    await expect(as(ADMIN_B, () => db.query(`SELECT public.set_charge_point_usage_type($1, 'public')`, [WALLBOX]))).rejects.toThrow(/forbidden/);
    await expect(as(ADMIN_A, () => db.query(`SELECT public.set_charge_point_usage_type($1, 'halb')`, [WALLBOX]))).rejects.toThrow(/usage_type_invalid/);
  });
});

describe("Markierung „geregelt durch Station“", () => {
  it("Tenant-Admin kann sie per direktem Update weder leeren noch setzen", async () => {
    await expect(as(ADMIN_A, () => db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = NULL WHERE id = '${OLD_OCPP}'`))).rejects.toThrow(/controlled_by_forbidden/);
    await expect(as(ADMIN_A, () => db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = '${STATION}' WHERE id = '${WALLBOX}'`))).rejects.toThrow(/controlled_by_forbidden/);
    await expect(db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = NULL WHERE id = '${OLD_OCPP}'`)).rejects.toThrow(/controlled_by_forbidden/);
  });

  it("Portal-Admin darf sie ändern, aber nicht auf sich selbst und nur auf eine Modbus-Station", async () => {
    await expect(as(PORTAL, () => db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = '${WALLBOX}' WHERE id = '${WALLBOX}'`))).rejects.toThrow(/controlled_by_self/);
    await expect(as(PORTAL, () => db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = '${NO_PROFILE}' WHERE id = '${WALLBOX}'`))).rejects.toThrow(/needs_modbus_station/);
    await as(PORTAL, () => db.exec(`UPDATE charge_points SET controlled_by_charge_point_id = '${STATION}' WHERE id = '${WALLBOX}'`));
    const a = await one<{ action: string }>(`SELECT action FROM audit_logs ORDER BY id DESC LIMIT 1`);
    expect(a.action).toBe("charge_point.controlled_by");
  });

  it("das Zusammenführen darf die Markierung ändern", async () => {
    await db.exec(`BEGIN; SELECT set_config('aicono.merge_charge_point', '1', true); UPDATE charge_points SET controlled_by_charge_point_id = NULL WHERE id = '${OLD_OCPP}'; COMMIT;`);
    const r = await one<{ c: string | null }>(`SELECT controlled_by_charge_point_id AS c FROM charge_points WHERE id = '${OLD_OCPP}'`);
    expect(r.c).toBeNull();
  });

  it("andere Änderungen am markierten Ladepunkt bleiben möglich", async () => {
    await as(ADMIN_A, () => db.exec(`UPDATE charge_points SET name = 'ELMI alt (umbenannt)' WHERE id = '${OLD_OCPP}'`));
  });
});

describe("Zentrale Sperre auf pending_ocpp_commands", () => {
  const insert = (ocppId: string, command: string, payload: Record<string, unknown> = {}) =>
    db.query(`INSERT INTO pending_ocpp_commands (charge_point_ocpp_id, command, payload, status) VALUES ($1, $2, $3, 'pending')`, [ocppId, command, JSON.stringify(payload)]);

  it("lehnt Ladeprofile und leistungsbezogene Konfiguration für ELMI und markierten Eintrag ab", async () => {
    for (const id of ["lox-elmi", "ELMI-OCPP"]) {
      await expect(insert(id, "SetChargingProfile", { connectorId: 1 })).rejects.toThrow(/station_controlled/);
      await expect(insert(id, "ChangeConfiguration", { key: "MaxChargingCurrent", value: "16" })).rejects.toThrow(/station_controlled/);
    }
  });

  it("lässt Löschen, Starten, Stoppen, Entriegeln und Abfragen zu", async () => {
    for (const command of ["ClearChargingProfile", "RemoteStartTransaction", "RemoteStopTransaction", "UnlockConnector", "GetConfiguration", "TriggerMessage", "Reset"]) {
      await insert("ELMI-OCPP", command);
    }
    await insert("ELMI-OCPP", "ChangeConfiguration", { key: "MeterValueSampleInterval", value: "30" });
    const r = await one<{ n: number }>(`SELECT count(*)::int AS n FROM pending_ocpp_commands`);
    expect(r.n).toBe(8);
  });

  it("betrifft eine Wallbox ohne Markierung nicht", async () => {
    await insert("WB-1", "SetChargingProfile", { connectorId: 1 });
    await insert("WB-1", "ChangeConfiguration", { key: "MaxChargingCurrent", value: "16" });
    await insert("UNBEKANNT", "SetChargingProfile");
  });
});

describe("Merkeinträge und Mindestleistung", () => {
  it("PV, Lastmanagement und Leistungsgrenze bestehen am selben Ladepunkt nebeneinander", async () => {
    for (const source of ["pv_surplus", "dlm", "dlm_realtime", "power_limit", "cheap_charging", "grid_curtailment"]) {
      await db.query(`INSERT INTO charge_point_active_profile (charge_point_id, connector_id, profile_purpose, source, current_limit_a) VALUES ($1, 0, 'TxDefaultProfile', $2, 10)`, [WALLBOX, source]);
    }
    await expect(db.query(`INSERT INTO charge_point_active_profile (charge_point_id, connector_id, profile_purpose, source) VALUES ($1, 0, 'TxDefaultProfile', 'dlm')`, [WALLBOX])).rejects.toThrow(/duplicate|unique/i);
  });

  it("Mindestleistung unter 6 A wird abgelehnt, alte Einstellungen bleiben speicherbar", async () => {
    await expect(db.exec(`INSERT INTO solar_charging_config (tenant_id, min_charge_power_w) VALUES ('${TA}', 1400)`)).rejects.toThrow(/below_6a/);
    await expect(db.exec(`UPDATE solar_charging_config SET min_charge_power_w = 3000`)).rejects.toThrow(/below_6a/);
    await db.exec(`UPDATE solar_charging_config SET safety_buffer_w = 300`);
    await db.exec(`UPDATE solar_charging_config SET min_charge_power_w = 4140`);
  });
});
