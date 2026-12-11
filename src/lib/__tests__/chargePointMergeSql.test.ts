import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const sql = readFileSync(process.env.M0119 ?? "drizzle/migrations/0119_charge_point_merge_preview.sql", "utf8");
const sql0120 = readFileSync(process.env.M0120 ?? "drizzle/migrations/0120_charge_point_merge_sample_count.sql", "utf8");
const sql0121 = readFileSync(process.env.M0121 ?? "drizzle/migrations/0121_charge_point_merge_meter_stats.sql", "utf8");
const sql0122 = readFileSync(process.env.M0122 ?? "drizzle/migrations/0122_charge_point_merge_timeouts.sql", "utf8");
const sql0123 = readFileSync(process.env.M0123 ?? "drizzle/migrations/0123_charge_point_merge_execution_timeout.sql", "utf8");
const sql0124 = readFileSync(process.env.M0124 ?? "drizzle/migrations/0124_charge_point_merge_report.sql", "utf8");
const sql0130 = readFileSync(process.env.M0130 ?? `drizzle/migrations/${readdirSync("drizzle/migrations").find((f) => f.startsWith("0130_"))}`, "utf8");
const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const S = "00000000-0000-0000-0000-0000000000c1";
const D = "00000000-0000-0000-0000-0000000000c2";
const SM = "00000000-0000-0000-0000-0000000000d1";
const DM = "00000000-0000-0000-0000-0000000000d2";
const SESSION = "00000000-0000-0000-0000-0000000000e1";
const INVOICE = "00000000-0000-0000-0000-0000000000f1";
const one = async <R,>(q: string) => (await db.query<R>(q)).rows[0];
const preview = async () => (await one<{ p: any }>(`SELECT charge_point_merge_preview('${S}', '${D}') AS p`)).p;
const approvedPreview = async () => {
  const p = await preview();
  p.counts.meter_samples = Number((await one<{ n: number }>(`SELECT charge_point_merge_sample_count('${S}', '${D}') AS n`)).n);
  const stats = (await one<{ s: any }>(`SELECT charge_point_merge_meter_stats('${S}', '${D}') AS s`)).s;
  p.counts = { ...p.counts, ...stats };
  p.can_merge = p.can_merge && stats.cumulative_conflicts === 0 && stats.power_conflicts === 0;
  return p;
};

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE charge_points(id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text, status text DEFAULT 'available', data_source text,
      controlled_by_charge_point_id uuid, ocpp_id text UNIQUE, linked_meter_id uuid, location_id uuid, group_id uuid,
      connection_protocol text DEFAULT 'wss', auth_required boolean DEFAULT true, certificate_required boolean DEFAULT false,
      certificate_type text, supports_charging_profile boolean, supports_change_configuration boolean DEFAULT true,
      supports_connector_lock boolean, eichrecht_enabled boolean DEFAULT false, meter_public_key text, meter_format text DEFAULT 'NONE',
      firmware_version text, last_heartbeat timestamptz, last_ws_pong_at timestamptz, ws_connected boolean DEFAULT false,
      ocpp_password text, ocpp_password_set boolean DEFAULT false, ocpp_link text, updated_at timestamptz DEFAULT now());
    CREATE TABLE meters(id uuid PRIMARY KEY, is_archived boolean DEFAULT false);
    CREATE TABLE charging_sessions(id uuid PRIMARY KEY, tenant_id uuid, charge_point_id uuid, connector_id int, transaction_id int,
      id_tag text, start_time timestamptz, stop_time timestamptz, status text, energy_kwh numeric DEFAULT 0, source text DEFAULT 'ocpp');
    CREATE TABLE charging_invoice_sessions(invoice_id uuid, session_id uuid);
    CREATE TABLE charging_invoices(id uuid PRIMARY KEY, session_id uuid, sender_snapshot jsonb, status text);
    CREATE TABLE charging_session_meter_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid);
    CREATE TABLE charging_access_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid);
    CREATE TABLE ocpp_meter_samples(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid, sampled_at timestamptz DEFAULT now());
    CREATE TABLE ocpp_message_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id text);
    CREATE TABLE meter_cumulative_readings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), meter_id uuid, tenant_id uuid, reading_at timestamptz, UNIQUE(meter_id, reading_at));
    CREATE TABLE meter_power_readings_5min(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), meter_id uuid, tenant_id uuid, bucket timestamptz,
      resolution_minutes smallint DEFAULT 5, UNIQUE(meter_id, bucket, resolution_minutes));
    CREATE TABLE charge_point_active_profile(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid, connector_id int,
      profile_purpose text, source text, current_limit_w numeric);
    CREATE TABLE pending_ocpp_commands(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_ocpp_id text, command text,
      payload jsonb DEFAULT '{}', status text DEFAULT 'pending', created_at timestamptz DEFAULT now());
    CREATE TABLE charge_point_capabilities(charge_point_id uuid PRIMARY KEY, raw_config jsonb DEFAULT '{}');
    CREATE TABLE charge_point_ocpp_credentials(charge_point_id uuid PRIMARY KEY, password_hash text);
    CREATE TABLE charge_point_connectors(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid, connector_id int,
      status text, last_status_at timestamptz, connector_type text DEFAULT 'Type2', max_power_kw numeric DEFAULT 360, name text,
      updated_at timestamptz DEFAULT now(), UNIQUE(charge_point_id, connector_id));
    CREATE TABLE energy_storages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid);
    CREATE TABLE adhoc_payment_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid);
    CREATE TABLE roaming_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_point_id uuid);
    CREATE TABLE audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, tenant_id uuid, action text,
      entity_type text, entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb,
      created_at timestamptz DEFAULT now(), actor_email text);
    CREATE TABLE profiles(user_id uuid, email text);
  `);
  await db.exec(sql);
  await db.exec(sql0120);
  await db.exec(sql0121);
  await db.exec(sql0122);
  await db.exec(sql0123);
  await db.exec(sql0124);
  await db.exec(`
    CREATE TABLE charge_point_sample_moves(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, source_charge_point_id uuid,
      target_charge_point_id uuid, status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'paused', 'completed', 'reverted')),
      expected_total bigint, moved_total bigint DEFAULT 0, step_count int DEFAULT 0, sample_first_at timestamptz, sample_last_at timestamptz,
      created_at timestamptz DEFAULT now(), updated_at timestamptz, finished_at timestamptz);
    CREATE TABLE charge_point_sample_move_steps(move_id uuid, step_no int, ok boolean, duration_ms int);
  `);
  await db.exec(sql0130);
  await db.exec(sql0130);
}, 30000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec(`
    DELETE FROM audit_logs; DELETE FROM pending_ocpp_commands; DELETE FROM charge_point_active_profile;
    DELETE FROM charge_point_ocpp_credentials; DELETE FROM charge_point_capabilities;
    DELETE FROM charging_invoice_sessions; DELETE FROM charging_invoices; DELETE FROM charging_sessions;
    DELETE FROM ocpp_meter_samples; DELETE FROM ocpp_message_log; DELETE FROM meter_cumulative_readings; DELETE FROM meter_power_readings_5min;
    DELETE FROM charge_point_connectors; DELETE FROM meters; DELETE FROM charge_points;
    INSERT INTO charge_points(id, tenant_id, name, data_source, controlled_by_charge_point_id, ocpp_id, linked_meter_id, location_id,
      ocpp_password, ocpp_password_set, ocpp_link, updated_at)
    VALUES('${D}', '${T}', 'ELMi AiO360', 'loxone', NULL, 'lox-elmi', '${DM}', '00000000-0000-0000-0000-000000000001', NULL, false, 'external', '2026-12-11 09:00+00');
    INSERT INTO charge_points(id, tenant_id, name, data_source, controlled_by_charge_point_id, ocpp_id, linked_meter_id, location_id,
      ocpp_password, ocpp_password_set, ocpp_link, eichrecht_enabled, updated_at)
    VALUES('${S}', '${T}', 'ELMI alt', 'ocpp', '${D}', 'ELMI-OCPP', '${SM}', '00000000-0000-0000-0000-000000000001',
      'stored:secret-marker', true, 'aicono', true, '2026-12-11 09:00+00');
    INSERT INTO meters VALUES('${SM}', false), ('${DM}', false);
    INSERT INTO charge_point_connectors(charge_point_id, connector_id, status) VALUES('${S}', 1, 'Available'), ('${S}', 2, 'Available'), ('${D}', 1, 'unconfigured'), ('${D}', 2, 'unconfigured');
    INSERT INTO charge_point_ocpp_credentials VALUES('${S}', repeat('a', 64));
    INSERT INTO charge_point_capabilities VALUES('${S}', '{"MeterValueSampleInterval":"30"}');
    INSERT INTO charging_sessions(id, tenant_id, charge_point_id, connector_id, transaction_id, id_tag, start_time, stop_time, status, energy_kwh)
    VALUES('${SESSION}', '${T}', '${S}', 2, 42, 'RFID1', '2026-12-01 10:00+00', '2026-12-01 11:00+00', 'completed', 12.5);
    INSERT INTO charging_invoices VALUES('${INVOICE}', '${SESSION}', '{"sender":"frozen"}', 'issued');
    INSERT INTO ocpp_meter_samples(charge_point_id, sampled_at) VALUES('${S}', '2026-12-01 10:00+00');
    INSERT INTO ocpp_message_log(charge_point_id) VALUES('${S}');
    INSERT INTO meter_cumulative_readings(meter_id, tenant_id, reading_at) VALUES('${SM}', '${T}', '2026-12-01 10:00+00');
    INSERT INTO meter_power_readings_5min(meter_id, tenant_id, bucket) VALUES('${SM}', '${T}', '2026-12-01 10:00+00');
  `);
});

describe("Migration 0119: Vorschau", () => {
  it("listet Vorgänge, Zähler und Rechnungen rein lesend und erlaubt den geprüften Fall", async () => {
    const before = (await approvedPreview()).counts;
    const p = await approvedPreview();
    expect(p.can_merge).toBe(true);
    expect(p.counts).toEqual(before);
    expect(p.counts.sessions).toBe(1);
    expect(Number(p.counts.energy_kwh)).toBe(12.5);
    expect(p.counts.direct_invoices).toBe(1);
    expect(p.sessions[0].id_tag).toBe("RFID1");
    expect(p.sessions[0].invoice_linked).toBe(true);
    expect(p.target.ocpp_link).toBe("external");
  });

  it("offene Vorgänge, offene Befehle und Zählerkonflikte sperren", async () => {
    await db.exec(`UPDATE charging_sessions SET status='active', stop_time=NULL WHERE id='${SESSION}'`);
    expect((await preview()).can_merge).toBe(false);
    await db.exec(`UPDATE charging_sessions SET status='completed', stop_time=now() WHERE id='${SESSION}'`);
    await db.exec(`INSERT INTO pending_ocpp_commands(charge_point_ocpp_id, command) VALUES('ELMI-OCPP', 'Reset')`);
    expect((await preview()).can_merge).toBe(false);
    await db.exec(`DELETE FROM pending_ocpp_commands`);
    await db.exec(`INSERT INTO meter_cumulative_readings(meter_id, tenant_id, reading_at) VALUES('${DM}', '${T}', '2026-12-01 10:00+00')`);
    const p = await approvedPreview();
    expect(p.counts.cumulative_conflicts).toBe(1);
    expect(p.can_merge).toBe(false);
  });
});

describe("Migration 0122: begrenzte Admin-Ausnahme", () => {
  it("gilt nur für die Zusammenführungsfunktionen, nicht global", async () => {
    const rows = (await db.query<{ proconfig: string[] }>(`SELECT proconfig FROM pg_proc WHERE proname IN ('charge_point_merge_sample_count','charge_point_merge_meter_stats','merge_charge_point_into_station') ORDER BY proname`)).rows;
    expect(rows).toHaveLength(3);
    expect(rows.flatMap((r) => r.proconfig)).toEqual(expect.arrayContaining([
      'statement_timeout=30s', 'statement_timeout=15min', 'lock_timeout=10s',
    ]));
  });
});

describe("Migration 0119: Zusammenführen", () => {
  it("übernimmt Daten und Zähler, archiviert die Quelle und lässt ausgestellte Rechnungen unverändert", async () => {
    const p = await approvedPreview();
    await db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)]);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM charging_sessions WHERE charge_point_id='${D}'`)).n).toBe(1);
    // Rohmesswerte ziehen nicht um: sie bleiben am archivierten Eintrag
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM ocpp_meter_samples WHERE charge_point_id='${D}'`)).n).toBe(0);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM ocpp_meter_samples WHERE charge_point_id='${S}'`)).n).toBe(1);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM ocpp_message_log WHERE charge_point_id='${D}'`)).n).toBe(1);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM meter_cumulative_readings WHERE meter_id='${DM}'`)).n).toBe(1);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM meter_power_readings_5min WHERE meter_id='${DM}'`)).n).toBe(1);
    const target = await one<any>(`SELECT * FROM charge_points WHERE id='${D}'`);
    expect(target.ocpp_id).toBe("ELMI-OCPP");
    expect(target.linked_meter_id).toBe(DM);
    expect(target.ocpp_link).toBe("external");
    expect(target.ocpp_password).toBe("stored:secret-marker");
    expect(target.ocpp_password_set).toBe(true);
    expect(target.eichrecht_enabled).toBe(true);
    const source = await one<any>(`SELECT * FROM charge_points WHERE id='${S}'`);
    expect(source.status).toBe("archived");
    expect(source.ocpp_id).toBeNull();
    expect(source.controlled_by_charge_point_id).toBeNull();
    expect(source.linked_meter_id).toBeNull();
    expect((await one<{ a: boolean }>(`SELECT is_archived a FROM meters WHERE id='${SM}'`)).a).toBe(true);
    expect((await one<{ h: string }>(`SELECT password_hash h FROM charge_point_ocpp_credentials WHERE charge_point_id='${D}'`)).h).toBe("a".repeat(64));
    expect((await one<any>(`SELECT * FROM charging_invoices WHERE id='${INVOICE}'`)).sender_snapshot).toEqual({ sender: "frozen" });
    expect((await one<any>(`SELECT * FROM charging_invoices WHERE id='${INVOICE}'`)).status).toBe("issued");
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM audit_logs WHERE action='charge_point.merged_into_station'`)).n).toBe(1);
  });

  it("eine veraltete Vorschau bricht ohne jede Änderung ab", async () => {
    const p = await approvedPreview();
    await db.exec(`INSERT INTO ocpp_meter_samples(charge_point_id) VALUES('${S}')`);
    await expect(db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)])).rejects.toThrow(/merge_preview_stale/);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM charging_sessions WHERE charge_point_id='${S}'`)).n).toBe(1);
    expect((await one<{ s: string }>(`SELECT status s FROM charge_points WHERE id='${S}'`)).s).toBe("available");
  });

  it("bekannte Profile erzeugen je einen Clear-Befehl und keinen Merkeintrag", async () => {
    await db.exec(`INSERT INTO charge_point_active_profile(charge_point_id, connector_id, profile_purpose, source, current_limit_w)
      VALUES('${S}', 0, 'TxDefaultProfile', 'power_limit', 10000), ('${S}', 2, 'TxProfile', 'pv_surplus', 8000)`);
    const p = await approvedPreview();
    await db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)]);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM pending_ocpp_commands WHERE command='ClearChargingProfile' AND status='pending'`)).n).toBe(2);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM charge_point_active_profile WHERE charge_point_id='${S}'`)).n).toBe(0);
  });

  it("ein blockierter Fall ändert nichts und ein zweiter Lauf wird abgelehnt", async () => {
    await db.exec(`UPDATE charging_sessions SET status='active' WHERE id='${SESSION}'`);
    const blocked = await approvedPreview();
    await expect(db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(blocked)])).rejects.toThrow(/merge_manual_review/);
    expect((await one<{ s: string }>(`SELECT status s FROM charge_points WHERE id='${S}'`)).s).toBe("available");
    await db.exec(`UPDATE charging_sessions SET status='completed' WHERE id='${SESSION}'`);
    const p = await approvedPreview();
    await db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)]);
    await expect(db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)])).rejects.toThrow(/merge_source_archived/);
  });

  it("fremde oder nicht berechtigte Tenants werden abgelehnt", async () => {
    await db.exec(`CREATE OR REPLACE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$`);
    await expect(preview()).rejects.toThrow(/forbidden/);
    await db.exec(`CREATE OR REPLACE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$`);
    await db.exec(`UPDATE charge_points SET tenant_id='00000000-0000-0000-0000-0000000000ff' WHERE id='${S}'`);
    await expect(preview()).rejects.toThrow(/forbidden/);
  });
});

describe("Migration 0124: Abschlussbericht", () => {
  const reports = async () => (await one<{ r: any[] }>(`SELECT charge_point_merge_reports('${D}') AS r`)).r;

  it("hält Quelle, Ziel, verschobene Zeilen und bestandene Prüfungen fest", async () => {
    await db.exec(`INSERT INTO charging_sessions(id, tenant_id, charge_point_id, connector_id, status, energy_kwh, source)
      VALUES('00000000-0000-0000-0000-0000000000e9', '${T}', '${D}', 1, 'completed', 7.25, 'modbus')`);
    const p = await approvedPreview();
    await db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)]);
    const list = await reports();
    expect(list).toHaveLength(1);
    const r = list[0].report;
    expect(list[0].source_name).toBe("ELMI alt");
    expect(r.source_before.ocpp_id).toBe("ELMI-OCPP");
    expect(r.source_before.status).toBe("available");
    expect(r.target_before.sessions).toBe(1);
    expect(r.moved).toMatchObject({ sessions: 1, meter_samples: 0, message_logs: 1, cumulative_readings: 1, power_readings: 1, credentials: 1, capabilities: 1 });
    expect(r.after.source).toMatchObject({ status: "archived", sessions: 0, meter_samples: 1, meter_archived: true });
    expect(r.samples_kept_at_source).toBe(true);
    expect(r.checks.find((c: any) => c.key === "meter_samples_kept")).toMatchObject({ expected: 1, actual: 1, ok: true });
    expect(r.checks.some((c: any) => c.key === "meter_samples_moved")).toBe(false);
    expect(r.after.target).toMatchObject({ sessions: 2, modbus_sessions: 1, ocpp_id: "ELMI-OCPP", ocpp_link: "external" });
    expect(Number(r.after.target.moved_energy_kwh)).toBe(12.5);
    expect(r.checks).toHaveLength(18);
    expect(r.checks.every((c: any) => c.ok === true)).toBe(true);
    expect(r.all_passed).toBe(true);
    expect(r.after.invoices.count).toBe(1);
    expect(JSON.stringify(r.sessions)).not.toContain("RFID1");
  });

  it("ein beendeter Teil-Umzug: Werte am Ziel und an der Quelle bleiben, wo sie sind, und der Bericht weist ihn aus", async () => {
    await db.exec(`
      INSERT INTO ocpp_meter_samples(charge_point_id, sampled_at) VALUES('${D}', '2026-11-01 10:00+00'), ('${D}', '2026-11-02 10:00+00');
      INSERT INTO charge_point_sample_moves(tenant_id, source_charge_point_id, target_charge_point_id, status, expected_total, moved_total, step_count)
        VALUES('${T}', '${S}', '${D}', 'paused', 3, 2, 2);
    `);
    const id = (await one<{ id: string }>(`SELECT id FROM charge_point_sample_moves`)).id;
    const stopped = (await one<{ r: any }>(`SELECT charge_point_sample_move_stop('${id}') AS r`)).r;
    expect(stopped.status).toBe("stopped");
    expect(stopped.finished_at).not.toBeNull();
    // Wiederholung ändert nichts und schreibt keinen zweiten Audit-Eintrag
    await db.query(`SELECT charge_point_sample_move_stop('${id}')`);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM audit_logs WHERE action='charge_point.sample_move_stopped'`)).n).toBe(1);
    const p = await approvedPreview();
    await db.query(`SELECT merge_charge_point_into_station('${S}', '${D}', $1)`, [JSON.stringify(p)]);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM ocpp_meter_samples WHERE charge_point_id='${D}'`)).n).toBe(2);
    expect((await one<{ n: number }>(`SELECT count(*)::int n FROM ocpp_meter_samples WHERE charge_point_id='${S}'`)).n).toBe(1);
    const list = await reports();
    expect(list[0].report.all_passed).toBe(true);
    expect(list[0].sample_move).toMatchObject({ status: "stopped", expected_total: 3, moved_total: 2 });
    await db.exec(`DELETE FROM charge_point_sample_moves`);
  });

  it("ein laufender Umzug lässt sich nicht endgültig beenden, nur ein angehaltener", async () => {
    await db.exec(`INSERT INTO charge_point_sample_moves(tenant_id, source_charge_point_id, target_charge_point_id, status, expected_total)
      VALUES('${T}', '${S}', '${D}', 'running', 3)`);
    const id = (await one<{ id: string }>(`SELECT id FROM charge_point_sample_moves`)).id;
    await expect(db.query(`SELECT charge_point_sample_move_stop('${id}')`)).rejects.toThrow(/sample_move_action_not_allowed/);
    const acl = await one<{ a: boolean }>(`SELECT has_function_privilege('authenticated', 'charge_point_sample_move_stop(uuid)', 'EXECUTE') AS a`);
    expect(acl.a).toBe(false);
    await db.exec(`DELETE FROM charge_point_sample_moves`);
  });

  it("Berichte sind nur für berechtigte Admins lesbar und die Zeitlimits bleiben erhalten", async () => {
    await db.exec(`CREATE OR REPLACE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$`);
    await expect(reports()).rejects.toThrow(/forbidden/);
    await db.exec(`CREATE OR REPLACE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$`);
    const cfg = (await one<{ proconfig: string[] }>(`SELECT proconfig FROM pg_proc WHERE proname='merge_charge_point_into_station'`)).proconfig;
    expect(cfg).toEqual(expect.arrayContaining(["statement_timeout=15min", "lock_timeout=10s"]));
  });
});
