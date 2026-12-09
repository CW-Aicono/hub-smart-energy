import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const migration = readFileSync("drizzle/migrations/0101_loxone_charge_point_uptime_and_register_cleanup.sql", "utf8");
const snapshots = async () =>
  (await db.query("SELECT charge_point_id AS id, is_online FROM charge_point_uptime_snapshots ORDER BY charge_point_id")).rows;

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE charge_points (id text PRIMARY KEY, data_source text, ws_connected boolean, last_heartbeat timestamptz, ws_connected_since timestamptz);
    CREATE TABLE charge_point_uptime_snapshots (charge_point_id text, is_online boolean, recorded_at timestamptz DEFAULT now());
    CREATE TABLE energy_storages (id int PRIMARY KEY, register_bindings jsonb);
    INSERT INTO energy_storages VALUES (1, '{"soc_pct":"a","heartbeat_ack":"b","stack_current_a":"c","energy_import_wh":"d","stop_charging":"e"}');
    INSERT INTO charge_points VALUES
      ('ocpp-online','ocpp',true,now(),now()),
      ('ocpp-offline','ocpp',false,now() - interval '1 hour',now() - interval '2 hours'),
      ('ocpp-never','ocpp',false,null,null),
      ('lx-online','loxone',false,null,null),
      ('lx-heartbeat-missing','loxone',false,null,null),
      ('lx-stale','loxone',false,null,null),
      ('lx-never-checked','loxone',false,null,null);`);
  await db.exec(migration);
  await db.exec(`
    UPDATE charge_points SET loxone_online=true,  loxone_online_checked_at=now() - interval '2 minutes' WHERE id='lx-online';
    UPDATE charge_points SET loxone_online=false, loxone_online_checked_at=now() - interval '2 minutes' WHERE id='lx-heartbeat-missing';
    UPDATE charge_points SET loxone_online=true,  loxone_online_checked_at=now() - interval '11 minutes' WHERE id='lx-stale';`);
}, 30000);
afterAll(() => db.close());

describe("Statistik für Modbus-/Loxone-Ladepunkte", () => {
  it("bewertet Loxone-Stationen nach dem Heartbeat-Ergebnis und OCPP-Stationen wie bisher", async () => {
    await db.exec("SELECT snapshot_charge_point_uptime()");
    expect(await snapshots()).toEqual([
      { id: "lx-heartbeat-missing", is_online: false },
      { id: "lx-online", is_online: true },
      { id: "lx-stale", is_online: false },
      { id: "ocpp-offline", is_online: false },
      { id: "ocpp-online", is_online: true },
    ]);
  });
  it("zählt eine Loxone-Station trotz OCPP-Verbindungsfeld nur nach dem Heartbeat", async () => {
    await db.exec("DELETE FROM charge_point_uptime_snapshots; UPDATE charge_points SET ws_connected=true WHERE id='lx-heartbeat-missing'; SELECT snapshot_charge_point_uptime()");
    expect((await snapshots()).find((r: any) => r.id === "lx-heartbeat-missing")).toEqual({ id: "lx-heartbeat-missing", is_online: false });
  });
  it("löscht nur die Zuordnungen der entfernten Register und ist wiederholbar", async () => {
    await db.exec(migration);
    expect((await db.query("SELECT register_bindings FROM energy_storages WHERE id=1")).rows).toEqual([
      { register_bindings: { soc_pct: "a", heartbeat_ack: "b" } },
    ]);
  });
});
