import { describe, expect, it } from "vitest";
import { decideEms as decideLegacy, type ChargePlan, type EmsInput as LegacyInput } from "./fixtures/legacyStorageEms";
import { decideEms, scheduleFromLegacy, type EmsInput, type LegacyEmsSettings } from "../../../supabase/functions/_shared/storageEms";

/**
 * Vergleichstest: der Wochenplan-Regler trifft mit übernommenen Einstellungen in jeder Minute einer Woche
 * dieselbe Entscheidung wie der Regler bis v1.60.0 (Stationsleistung = letzter Sollwert, PV-Start = Mindestleistung).
 * Gewollte Abweichungen sind einzeln benannt und geprüft; jeder andere Unterschied lässt den Test scheitern:
 *  (a) Nullregelung bei ladendem Fahrzeug nie negativ
 *  (c1) Speicher hat Vorrang, Batterie laden: Leistung des Fensters unabhängig vom Ziel-Ladestand
 *  (c2) Ladestand ≤ Mindest-Ladestand oder unbekannt bei ladendem Fahrzeug: maximal verfügbare Netzleistung
 *  (b) PV-Mindest-Überschuss mit Hysterese – eigener Abschnitt unten
 */
const plan = (p: Partial<ChargePlan> = {}): ChargePlan => ({ enabled: true, windows: [{ start: "10:00", end: "14:00", days: [] }], power_mode: "fixed", power_kw: 20, target_soc_pct: 90, ...p });
const legacy = (p: Partial<LegacyEmsSettings> = {}): LegacyEmsSettings => ({
  hasBattery: true, zeroEnabled: true, zeroScheduleMode: "window", zeroWindowStart: "22:00", zeroWindowEnd: "08:00", plan: plan({ enabled: false }), pvSurplus: false, ...p,
});

const CONFIGS: Array<[string, LegacyEmsSettings]> = [
  ["Nullregelung immer", legacy({ zeroScheduleMode: "always" })],
  ["Nullregelung immer + PV an + Ladeplan an", legacy({ zeroScheduleMode: "always", pvSurplus: true, plan: plan() })],
  ["Nullregelung 22–06 + Ladeplan 06–22 maximal bis 70 % (ELMI heute)", legacy({ zeroWindowEnd: "06:00", plan: plan({ windows: [{ start: "06:00", end: "22:00", days: [] }], power_mode: "max", power_kw: 10, target_soc_pct: 70 }) })],
  ["Nullregelung mit Fenster + PV an", legacy({ pvSurplus: true })],
  ["Nullregelung mit Fenster + PV an + Ladeplan werktags", legacy({ pvSurplus: true, plan: plan({ windows: [{ start: "10:00", end: "14:00", days: [1, 2, 3, 4, 5] }] }) })],
  ["Nullregelung mit Fenster, PV aus, Ladeplan aus", legacy()],
  ["Nullregelung aus + PV an + Ladeplan Fr/Sa über Mitternacht", legacy({ zeroEnabled: false, pvSurplus: true, plan: plan({ windows: [{ start: "23:00", end: "05:00", days: [5, 6] }] }) })],
  ["Nullregelung aus, PV aus, zwei Ladefenster", legacy({ zeroEnabled: false, plan: plan({ windows: [{ start: "01:00", end: "04:00", days: [] }, { start: "12:00", end: "13:30", days: [7] }], power_mode: "max" }) })],
  ["Ladefenster überschneidet das Nullregelungs-Fenster", legacy({ zeroWindowStart: "20:00", zeroWindowEnd: "06:00", plan: plan({ windows: [{ start: "18:00", end: "23:00", days: [] }] }) })],
  ["Nullregelung mit Start = Ende (ganzer Tag) + Ladeplan", legacy({ zeroWindowStart: "08:00", zeroWindowEnd: "08:00", plan: plan() })],
  ["ohne Speicher, PV an", legacy({ hasBattery: false, pvSurplus: true, plan: plan() })],
  ["ohne Speicher, PV aus", legacy({ hasBattery: false })],
];

interface Scenario { gridKw: number | null; currentSetpointKw: number; socPct: number | null; vehicleCharging: boolean; priority: "storage" | "vehicle" }
const ALL: Scenario[] = [];
for (const gridKw of [-40, -12, -6.26, 3, 12, 30, 62, null]) {
  for (const currentSetpointKw of [0, 15]) {
    for (const socPct of [50, 95, 100, 8, null]) {
      for (const vehicleCharging of [false, true]) {
        for (const priority of ["storage", "vehicle"] as const) ALL.push({ gridKw, currentSetpointKw, socPct, vehicleCharging, priority });
      }
    }
  }
}
/** Jede Minute: diese Fälle; alle 30 Minuten zusätzlich alle 320 Fälle. */
const EVERY_MINUTE: Scenario[] = [
  { gridKw: -40, currentSetpointKw: 0, socPct: 50, vehicleCharging: false, priority: "storage" },
  { gridKw: 30, currentSetpointKw: 0, socPct: 50, vehicleCharging: false, priority: "storage" },
  { gridKw: 3, currentSetpointKw: 15, socPct: 50, vehicleCharging: false, priority: "storage" },
  { gridKw: -12, currentSetpointKw: 0, socPct: 95, vehicleCharging: false, priority: "vehicle" },
  { gridKw: 12, currentSetpointKw: 0, socPct: null, vehicleCharging: false, priority: "storage" },
  { gridKw: null, currentSetpointKw: 0, socPct: 50, vehicleCharging: false, priority: "storage" },
  { gridKw: 12, currentSetpointKw: 0, socPct: 50, vehicleCharging: true, priority: "vehicle" },
  { gridKw: -40, currentSetpointKw: 0, socPct: 50, vehicleCharging: true, priority: "storage" },
  { gridKw: 30, currentSetpointKw: 0, socPct: 50, vehicleCharging: true, priority: "storage" },
  { gridKw: 12, currentSetpointKw: 0, socPct: 95, vehicleCharging: true, priority: "storage" },
  { gridKw: 12, currentSetpointKw: 0, socPct: 8, vehicleCharging: true, priority: "storage" },
  { gridKw: 12, currentSetpointKw: 0, socPct: null, vehicleCharging: true, priority: "storage" },
];

const FIXED = { bufferKw: 2, minKw: 5, maxChargeKw: 50, maxDischargeKw: 30, minSocPct: 10, heartbeatOk: true, houseFuseA: 100, stationLimitA: 63, marginKw: 2 };

function inputs(cfg: LegacyEmsSettings, sc: Scenario, nowMinutes: number, weekday: number): { old: LegacyInput; now: EmsInput } {
  const common = { ...FIXED, ...sc, nowMinutes, weekday, hasBattery: cfg.hasBattery };
  return {
    old: { ...common, zeroEnabled: cfg.zeroEnabled, scheduleMode: cfg.zeroScheduleMode, windowStart: cfg.zeroWindowStart, windowEnd: cfg.zeroWindowEnd, plan: cfg.plan, pvSurplus: cfg.pvSurplus },
    now: { ...common, schedule: scheduleFromLegacy(cfg), pvBufferKw: FIXED.bufferKw, pvMinKw: FIXED.minKw, pvCharging: false },
  };
}

type Deviation = "a_zero_no_discharge" | "c1_window_power_at_target" | "c2_soc_low_max_grid";

/** Erwartete Abweichung für diesen Fall – oder null, wenn die Entscheidung identisch sein muss. */
function expectedDeviation(cfg: LegacyEmsSettings, now: EmsInput, oldKw: number, oldLimiting: string | null, scheduleMode: string): { kind: Deviation; kw: number } | null {
  if (!cfg.hasBattery || !now.vehicleCharging || now.priority === "vehicle") return null;
  const socLow = now.socPct === null || now.socPct <= now.minSocPct!;
  if (socLow) {
    // Wie „Fahrzeug hat Vorrang“ mit denselben Messwerten.
    return { kind: "c2_soc_low_max_grid", kw: decideEms({ ...now, priority: "vehicle" }).setpointKw };
  }
  if (scheduleMode === "zero_grid" && oldKw < 0) return { kind: "a_zero_no_discharge", kw: 0 };
  if (scheduleMode === "grid_charge" && oldLimiting === "target_soc") {
    // Wie dasselbe Fenster mit einem Ladestand unter dem Ziel.
    return { kind: "c1_window_power_at_target", kw: decideEms({ ...now, socPct: 50 }).setpointKw };
  }
  return null;
}

describe("Vergleich mit dem Regler bis v1.60.0", () => {
  const seen: Record<Deviation, number> = { a_zero_no_discharge: 0, c1_window_power_at_target: 0, c2_soc_low_max_grid: 0 };
  for (const [name, cfg] of CONFIGS) {
    it(`gleiche Entscheidung in jeder Minute einer Woche: ${name}`, () => {
      const unexpected: string[] = [];
      let compared = 0;
      for (let m = 0; m < 7 * 1440; m++) {
        const weekday = 1 + Math.floor(m / 1440);
        const nowMinutes = m % 1440;
        for (const sc of m % 30 === 0 ? ALL : EVERY_MINUTE) {
          const { old, now } = inputs(cfg, sc, nowMinutes, weekday);
          const a = decideLegacy(old);
          const b = decideEms(now);
          compared++;
          const dev = expectedDeviation(cfg, now, a.setpointKw, a.limiting, b.scheduleMode);
          if (dev) {
            seen[dev.kind]++;
            if (b.setpointKw !== dev.kw) unexpected.push(`${dev.kind} Tag ${weekday} ${nowMinutes} ${JSON.stringify(sc)}: erwartet ${dev.kw}, neu ${b.setpointKw}`);
          } else if (a.setpointKw !== b.setpointKw || a.mode !== b.mode) {
            unexpected.push(`Tag ${weekday} Minute ${nowMinutes} ${JSON.stringify(sc)}: alt ${a.setpointKw} (${a.mode}), neu ${b.setpointKw} (${b.mode})`);
          }
          if (unexpected.length >= 5) break;
        }
        if (unexpected.length >= 5) break;
      }
      expect(unexpected).toEqual([]);
      expect(compared).toBeGreaterThan(200_000);
    });
  }
  it("jede gewollte Abweichung kommt im Vergleich tatsächlich vor", () => {
    expect(seen.a_zero_no_discharge).toBeGreaterThan(0);
    expect(seen.c1_window_power_at_target).toBeGreaterThan(0);
    expect(seen.c2_soc_low_max_grid).toBeGreaterThan(0);
  });
});

describe("Gewollte Abweichung (b): PV-Mindest-Überschuss mit Hysterese", () => {
  const cfg = legacy({ zeroEnabled: false, pvSurplus: true });
  const sc = (p: Partial<Scenario>): Scenario => ({ gridKw: -9, currentSetpointKw: 0, socPct: 50, vehicleCharging: false, priority: "storage", ...p });
  it("Startwert 8 kW: unter 8 kW startet der neue Regler nicht, der alte schon", () => {
    const { old, now } = inputs(cfg, sc({ gridKw: -9 }), 720, 3);
    expect(decideLegacy(old).setpointKw).toBe(7);
    expect(decideEms({ ...now, pvMinKw: 8 }).setpointKw).toBe(0);
    expect(decideEms({ ...now, pvMinKw: 8, gridKw: -11 }).setpointKw).toBe(decideLegacy({ ...old, gridKw: -11 }).setpointKw);
  });
  it("lädt bereits und fällt unter 5 kW: neu 5 kW für die Duldungszeit, alt sofort 0 kW", () => {
    const { old, now } = inputs(cfg, sc({ gridKw: 0, currentSetpointKw: 6 }), 720, 3);
    expect(decideLegacy(old).setpointKw).toBe(0);
    expect(decideEms({ ...now, pvCharging: true, nowMs: 1000 })).toMatchObject({ setpointKw: 5, limiting: "pv_hold" });
    expect(decideEms({ ...now, pvCharging: true, nowMs: 1000 + 150_000, pvLowSinceMs: 1000 }).setpointKw).toBe(0);
  });
  it("ohne Hysterese-Zustand und mit Startwert 5 kW bleibt PV-Laden identisch", () => {
    for (const gridKw of [-40, -12, -7.26, -6.9, 0, 9]) {
      for (const currentSetpointKw of [0, 15]) {
        const { old, now } = inputs(cfg, sc({ gridKw, currentSetpointKw }), 720, 3);
        expect(decideEms(now).setpointKw).toBe(decideLegacy(old).setpointKw);
      }
    }
  });
});
