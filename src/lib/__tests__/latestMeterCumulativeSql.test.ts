import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Vergleicht die bisherige Fassung (DISTINCT ON) mit der neuen (LATERAL, Migration 0111)
// auf denselben Daten: gleiches Ergebnis, fremder Tenant liefert nichts.
const db = new PGlite();
const previous = readFileSync("supabase/migrations/20260724200839_c4889a0c-fdb7-4f4b-9eeb-ac20ffe00819.sql", "utf8")
  .replace(/GRANT EXECUTE[^;]*;/g, "")
  .replace(/latest_meter_cumulative/g, "latest_meter_cumulative_previous");
const migration = readFileSync("drizzle/migrations/0111_latest_meter_cumulative_lateral.sql", "utf8");

const T1 = "00000000-0000-0000-0000-0000000000a1";
const T2 = "00000000-0000-0000-0000-0000000000a2";
const M = (n: number) => `00000000-0000-0000-0000-00000000010${n}`;
const OWN = [M(1), M(2), M(3)]; // M(3) hat keinen Zählerstand
const FOREIGN = M(4);

const call = async (fn: string, ids: string[]) =>
  (await db.query(`SELECT meter_id, kwh_total, reading_at FROM ${fn}($1::uuid[])`, [ids])).rows;
const asTenant = (tenant: string | null) =>
  db.exec(`DELETE FROM current_tenant; ${tenant ? `INSERT INTO current_tenant VALUES ('${tenant}');` : ""}`);

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE TABLE current_tenant (tenant_id uuid);
    CREATE FUNCTION get_user_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT tenant_id FROM current_tenant';
    CREATE TABLE meters (id uuid PRIMARY KEY, tenant_id uuid NOT NULL);
    CREATE TABLE meter_cumulative_readings (meter_id uuid NOT NULL, kwh_total double precision, reading_at timestamptz NOT NULL);
    CREATE UNIQUE INDEX meter_cumulative_readings_meter_reading_idx ON meter_cumulative_readings (meter_id, reading_at);
    INSERT INTO meters VALUES ('${M(1)}','${T1}'), ('${M(2)}','${T1}'), ('${M(3)}','${T1}'), ('${M(4)}','${T2}');
    INSERT INTO meter_cumulative_readings
      SELECT m, 100 * n + g, timestamptz '2026-12-01 00:00+00' + g * interval '5 minutes'
      FROM (VALUES ('${M(1)}'::uuid, 1), ('${M(2)}'::uuid, 2), ('${M(4)}'::uuid, 4)) AS v(m, n), generate_series(1, 500) g;
    -- neuester Wert ist nicht der größte: es zählt der Zeitpunkt, nicht der Stand
    INSERT INTO meter_cumulative_readings VALUES ('${M(2)}', 7, '2026-12-09 12:00+00');`);
  await db.exec(previous);
  await db.exec(migration);
}, 30000);
afterAll(() => db.close());

describe("latest_meter_cumulative (LATERAL)", () => {
  it("liefert dasselbe Ergebnis wie die bisherige Fassung", async () => {
    await asTenant(T1);
    for (const ids of [OWN, [M(2)], [M(1), M(1), M(2)], [M(3)], [], [...OWN, FOREIGN]]) {
      const now = await call("latest_meter_cumulative", ids);
      expect(now).toEqual(await call("latest_meter_cumulative_previous", ids));
    }
    expect(await call("latest_meter_cumulative", [M(1), M(1), M(2), M(3)])).toEqual([
      { meter_id: M(1), kwh_total: 600, reading_at: new Date("2026-12-02T17:40:00Z") },
      { meter_id: M(2), kwh_total: 7, reading_at: new Date("2026-12-09T12:00:00Z") },
    ]);
  });

  it("gibt für Zähler eines fremden Tenants nichts zurück", async () => {
    await asTenant(T1);
    expect(await call("latest_meter_cumulative", [FOREIGN])).toEqual([]);
    expect((await call("latest_meter_cumulative", [...OWN, FOREIGN])).map((r: any) => r.meter_id)).toEqual([M(1), M(2)]);
    await asTenant(T2);
    expect((await call("latest_meter_cumulative", [...OWN, FOREIGN])).map((r: any) => r.meter_id)).toEqual([FOREIGN]);
  });

  it("gibt ohne Tenant (nicht angemeldet) nichts zurück", async () => {
    await asTenant(null);
    expect(await call("latest_meter_cumulative", [...OWN, FOREIGN])).toEqual([]);
  });

  it("behält Rückgabefelder und Absicherung und ist wiederholbar", async () => {
    await db.exec(migration);
    const fn = (await db.query(
      "SELECT prosecdef, provolatile, proconfig, pg_get_function_result(oid) AS result FROM pg_proc WHERE proname = 'latest_meter_cumulative'",
    )).rows;
    expect(fn).toEqual([{
      prosecdef: true,
      provolatile: "s",
      proconfig: ["search_path=public"],
      result: "TABLE(meter_id uuid, kwh_total double precision, reading_at timestamp with time zone)",
    }]);
    expect(migration).not.toMatch(/statement_timeout|CREATE INDEX|REVOKE/i);
  });
});
