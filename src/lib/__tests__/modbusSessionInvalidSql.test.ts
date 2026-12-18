import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const file = process.env.M0129 ?? `drizzle/migrations/${readdirSync("drizzle/migrations").find((f) => f.startsWith("0129_"))}`;
const sql = readFileSync(file, "utf8");
const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const CP = "00000000-0000-0000-0000-0000000000c1";
const NO_MAX = "00000000-0000-0000-0000-0000000000c2";
const one = async <R,>(q: string) => (await db.query<R>(q)).rows[0];
const session = (id: string) => one<any>(`SELECT * FROM charging_sessions WHERE id='00000000-0000-0000-0000-0000000000${id}'`);

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE FUNCTION can_admin_charge_point(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE charge_points(id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text, max_power_kw numeric);
    CREATE TABLE charging_sessions(id uuid PRIMARY KEY, tenant_id uuid, charge_point_id uuid, connector_id int, source text,
      status text, start_time timestamptz, stop_time timestamptz, energy_kwh numeric NOT NULL DEFAULT 0, energy_source text,
      peak_power_kw numeric, modbus_state jsonb);
    CREATE TABLE audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, tenant_id uuid, action text NOT NULL,
      entity_type text NOT NULL, entity_id uuid, entity_label text, before jsonb, after jsonb, metadata jsonb, created_at timestamptz DEFAULT now());
    CREATE TABLE charge_point_sample_moves(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, source_charge_point_id uuid,
      target_charge_point_id uuid, status text, direction text, pause_reason text, expected_total bigint, moved_total bigint,
      batch_size int, step_count int, created_at timestamptz DEFAULT now(), updated_at timestamptz, finished_at timestamptz);
    CREATE TABLE charge_point_sample_move_steps(move_id uuid, step_no int, ok boolean, duration_ms int);
    INSERT INTO charge_points VALUES('${CP}', '${T}', 'ELMi AiO360', 360), ('${NO_MAX}', '${T}', 'Ohne Nennleistung', NULL);
    INSERT INTO charging_sessions VALUES
      ('00000000-0000-0000-0000-000000000001', '${T}', '${CP}', 2, 'modbus', 'completed', '2026-12-11 08:14+00', '2026-12-11 08:26+00', 60773.322, 'power_integral', 942000, '{"integralKwh":60773.322}'),
      ('00000000-0000-0000-0000-000000000002', '${T}', '${CP}', 1, 'modbus', 'completed', '2026-12-11 09:00+00', '2026-12-11 09:30+00', 45.5, 'meter', 94.2, '{}'),
      ('00000000-0000-0000-0000-000000000003', '${T}', '${CP}', 1, 'ocpp', 'completed', '2026-12-01 09:00+00', '2026-12-01 09:30+00', 30, NULL, 5000, NULL),
      ('00000000-0000-0000-0000-000000000004', '${T}', '${NO_MAX}', 1, 'modbus', 'completed', '2026-12-11 09:00+00', '2026-12-11 09:30+00', 80, 'meter', 900, '{}'),
      ('00000000-0000-0000-0000-000000000005', '${T}', '${NO_MAX}', 1, 'modbus', 'completed', '2026-12-11 10:00+00', '2026-12-11 10:30+00', 9000, 'power_integral', 1300, '{}');
    INSERT INTO charge_point_sample_moves(tenant_id, source_charge_point_id, target_charge_point_id, status, direction, expected_total, moved_total, batch_size, step_count)
      VALUES('${T}', '${NO_MAX}', '${CP}', 'running', 'forward', 100, 40, 10, 4);
  `);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Migration 0129: ungültige Modbus-Ladevorgänge und abgebrochene Anstöße", () => {
  it("der Staging-Fall wird als ungültig markiert, nicht gelöscht; Ursprungswerte bleiben nachlesbar", async () => {
    const s = await session("01");
    expect(s).toMatchObject({ invalid_reason: "implausible_power", peak_power_kw: null, status: "completed" });
    expect(Number(s.energy_kwh)).toBe(0);
    expect(s.invalidated_at).not.toBeNull();
    expect(s.modbus_state.invalid_original).toMatchObject({ energy_kwh: 60773.322, peak_power_kw: 942000, energy_source: "power_integral", max_power_kw: 360 });
    expect(s.modbus_state.integralKwh).toBe(60773.322);
  });

  it("schreibt je Ladevorgang einen Audit-Eintrag mit Vorher und Nachher", async () => {
    const rows = (await db.query<any>(`SELECT * FROM audit_logs WHERE action='charging_session.marked_invalid' ORDER BY entity_id`)).rows;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ entity_type: "charging_session", entity_label: "ELMi AiO360", tenant_id: T });
    expect(rows[0].before).toMatchObject({ energy_kwh: 60773.322, peak_power_kw: 942000 });
    expect(rows[0].after).toMatchObject({ energy_kwh: 0, invalid_reason: "implausible_power" });
  });

  it("plausible Modbus-Ladevorgänge und OCPP-Ladevorgänge bleiben unverändert", async () => {
    expect(await session("02")).toMatchObject({ invalid_reason: null, peak_power_kw: "94.2", energy_kwh: "45.5" });
    expect(await session("03")).toMatchObject({ invalid_reason: null, peak_power_kw: "5000", energy_kwh: "30" });
  });

  it("ohne Nennleistung gilt 1.000 kW + 20 % als Obergrenze", async () => {
    expect((await session("04")).invalid_reason).toBeNull();
    expect((await session("05")).invalid_reason).toBe("implausible_power");
  });

  it("ein OCPP-Ladevorgang lässt sich nicht als ungültig kennzeichnen", async () => {
    await expect(db.exec(`UPDATE charging_sessions SET invalid_reason='implausible_power' WHERE id='00000000-0000-0000-0000-000000000003'`))
      .rejects.toThrow(/charging_sessions_invalid_reason_check/);
  });

  it("ist wiederholbar: zweiter Lauf ändert nichts und schreibt keinen zweiten Audit-Eintrag", async () => {
    const before = await session("01");
    await db.exec(sql);
    expect(await session("01")).toEqual(before);
    expect(Number((await one<{ n: number }>(`SELECT count(*) AS n FROM audit_logs`)).n)).toBe(2);
  });

  it("Umzugsstand: ohne Zeitplan-Protokoll keine Abbrüche, als nicht verfügbar gekennzeichnet", async () => {
    const st = (await one<{ r: any }>(`SELECT charge_point_sample_move_status('${CP}') AS r`)).r;
    expect(st).toMatchObject({ status: "running", moved_total: 40, aborts: { available: false, count: 0 } });
  });

  it("Umzugsstand zählt nur fehlgeschlagene Anstöße des Umzugs im Zeitraum und nennt den letzten", async () => {
    await db.exec(`
      CREATE SCHEMA cron;
      CREATE TABLE cron.job_run_details(runid bigserial PRIMARY KEY, command text, status text, return_message text, start_time timestamptz, end_time timestamptz);
      INSERT INTO cron.job_run_details(command, status, return_message, start_time, end_time) VALUES
        ('SELECT public.charge_point_sample_move_tick()', 'failed', 'ERROR:  canceling statement due to statement timeout', now() + interval '1 minute', now() + interval '2 minutes'),
        ('SELECT public.charge_point_sample_move_tick()', 'failed', 'ERROR:  boom', now() + interval '3 minutes', now() + interval '4 minutes'),
        ('SELECT public.charge_point_sample_move_tick()', 'succeeded', '1 row', now() + interval '5 minutes', now() + interval '6 minutes'),
        ('SELECT public.charge_point_sample_move_tick()', 'failed', 'ERROR:  alt', now() - interval '1 day', now() - interval '1 day'),
        ('SELECT other()', 'failed', 'ERROR:  fremd', now() + interval '1 minute', now() + interval '2 minutes');
      UPDATE charge_point_sample_moves SET finished_at = now() + interval '1 hour';
    `);
    const st = (await one<{ r: any }>(`SELECT charge_point_sample_move_status('${CP}') AS r`)).r;
    expect(st.aborts).toMatchObject({ available: true, count: 2, last_reason: "error" });
    expect(st.aborts.last_at).not.toBeNull();
    const acl = await one<{ a: boolean }>(`SELECT has_function_privilege('authenticated', 'charge_point_sample_move_aborts(timestamptz, timestamptz)', 'EXECUTE') AS a`);
    expect(acl.a).toBe(false);
  });
});
