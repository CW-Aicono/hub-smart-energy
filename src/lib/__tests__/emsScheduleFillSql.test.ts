import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activeScheduleMode, fillDefaultMode, normalizeSchedule, type EmsSchedule } from "../../../supabase/functions/_shared/storageEms";

// Die Datenbank-Übernahme (Migration 0112) und fillDefaultMode müssen dieselbe Regel sein.
const db = new PGlite();
const sql = readFileSync("drizzle/migrations/0112_elmi_idle_default_min_power.sql", "utf8");
const fn = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.ems_schedule_fill_default"), sql.indexOf("$fill$;") + "$fill$;".length);
const w = (start: string, end: string, mode: string, days: number[] = []) => ({ start, end, days, mode, power_mode: "fixed", power_kw: null, target_soc_pct: 100 });
const fill = async (schedule: unknown) => ((await db.query("SELECT public.ems_schedule_fill_default($1::jsonb) AS r", [JSON.stringify(schedule)])).rows[0] as { r: unknown }).r;

beforeAll(async () => { await db.exec(fn); }, 30000);
afterAll(() => db.close());

describe("Übernahme einer anderen Grundeinstellung in der Datenbank", () => {
  it.each<[string, unknown]>([
    ["ohne Fenster", { default_mode: "zero_grid", windows: [] }],
    ["mit bestehenden Fenstern", { default_mode: "zero_grid", windows: [w("06:00", "22:00", "grid_charge")] }],
    ["mit einem Fenster über Mitternacht", { default_mode: "pv_surplus", windows: [w("22:00", "06:00", "zero_grid"), w("10:00", "14:00", "grid_charge", [1, 2, 3])] }],
    ["mit Fenstern an einzelnen Wochentagen", { default_mode: "zero_grid", windows: [w("23:00", "02:00", "grid_charge", [5]), w("08:00", "09:30", "pv_surplus", [6, 7])] }],
    ["lückenlos belegt", { default_mode: "zero_grid", windows: [w("00:00", "12:00", "grid_charge"), w("12:00", "00:00", "pv_surplus")] }],
    ["Sekunden in der Uhrzeit", { default_mode: "zero_grid", windows: [{ ...w("22:00:00", "06:00:00", "grid_charge"), days: [] }] }],
  ])("%s: gleiches Ergebnis wie im Regler und in jeder Minute dieselbe Betriebsart wie vorher", async (_name, stored) => {
    const before = normalizeSchedule(stored) as EmsSchedule;
    const after = normalizeSchedule(await fill(stored)) as EmsSchedule;
    expect(after).toEqual(fillDefaultMode(before));
    expect(after.default_mode).toBe("idle");
    expect(after.windows.slice(0, before.windows.length)).toEqual(before.windows);
    for (let d = 1; d <= 7; d++) for (let m = 0; m < 1440; m++) {
      if (activeScheduleMode(after, m, d).mode !== activeScheduleMode(before, m, d).mode) throw new Error(`Tag ${d}, Minute ${m}`);
    }
  });
  it("lässt „Ruhe“ unverändert, ist wiederholbar und wandelt bei zu vielen Fenstern nicht um", async () => {
    const idle = { default_mode: "idle", windows: [w("06:00", "22:00", "grid_charge")] };
    expect(await fill(idle)).toEqual(idle);
    const once = await fill({ default_mode: "zero_grid", windows: [w("06:00", "22:00", "grid_charge")] });
    expect(await fill(once)).toEqual(once);
    const many = { default_mode: "zero_grid", windows: Array.from({ length: 12 }, (_, i) => w(`${String(i * 2).padStart(2, "0")}:00`, `${String(i * 2).padStart(2, "0")}:30`, "grid_charge")) };
    expect(await fill(many)).toBeNull();
  });
});
