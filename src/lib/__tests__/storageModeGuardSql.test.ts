import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const migration = readFileSync("drizzle/migrations/0100_storage_zero_grid_mode_guard.sql", "utf8");
beforeAll(async () => {
  await db.exec(`CREATE TABLE energy_storages (id int PRIMARY KEY, control_mode text, allow_grid_discharge boolean, min_setpoint_kw numeric);
    INSERT INTO energy_storages VALUES (1,'monitor_only',false,5);`);
  const old = readFileSync("drizzle/migrations/0037_elmi_aio_storage_control.sql", "utf8");
  await db.exec(old.slice(old.indexOf("CREATE OR REPLACE FUNCTION"), old.indexOf("ALTER TABLE public.solar_charging_config")));
}, 30000);
afterAll(() => db.close());

describe("storage operating-mode safeguard", () => {
  it("reproduces the old reset and preserves zero_grid after the repair", async () => {
    await db.exec("UPDATE energy_storages SET control_mode='zero_grid' WHERE id=1");
    expect((await db.query("SELECT control_mode FROM energy_storages WHERE id=1")).rows).toEqual([{ control_mode: "monitor_only" }]);
    await db.exec(migration);
    await db.exec("UPDATE energy_storages SET control_mode='zero_grid' WHERE id=1");
    expect((await db.query("SELECT control_mode FROM energy_storages WHERE id=1")).rows).toEqual([{ control_mode: "zero_grid" }]);
  });
  it("still blocks public-grid discharge in automatic mode", async () => {
    await db.exec("UPDATE energy_storages SET control_mode='zero_grid',allow_grid_discharge=true WHERE id=1");
    expect((await db.query("SELECT control_mode,allow_grid_discharge FROM energy_storages WHERE id=1")).rows).toEqual([{ control_mode: "zero_grid", allow_grid_discharge: false }]);
  });
  it("retains manual and PV modes and rejects unknown modes", async () => {
    for (const mode of ["monitor_only", "pv_surplus", "unsupported"]) {
      await db.query("UPDATE energy_storages SET control_mode=$1 WHERE id=1", [mode]);
      expect((await db.query("SELECT control_mode FROM energy_storages WHERE id=1")).rows).toEqual([{ control_mode: mode === "unsupported" ? "monitor_only" : mode }]);
    }
  });
  it("replays safely without switching existing manual storages", async () => {
    await db.exec("UPDATE energy_storages SET control_mode='monitor_only' WHERE id=1");
    await db.exec(migration);
    await db.exec(migration);
    expect((await db.query("SELECT control_mode FROM energy_storages WHERE id=1")).rows).toEqual([{ control_mode: "monitor_only" }]);
  });
});