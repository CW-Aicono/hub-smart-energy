import { describe, expect, it } from "vitest";
import {
  activeScheduleMode, availableGridKw, berlinWeekday, decideEms, EMS_PV_HOLD_MS, fillDefaultMode, fuseKw, needsFastRun, normalizeSchedule, scheduleForBattery,
  scheduleFromLegacy, stationPower, validateEmsSettings, vehicleChargingFromSensors, windowsOverlap,
  type EmsInput, type EmsSchedule, type EmsSettings, type ScheduleMode, type ScheduleWindow,
} from "../../../supabase/functions/_shared/storageEms";
import { berlinMinutesOfDay, computeZeroGridSetpoint } from "../../../supabase/functions/_shared/elmiAio";
import { isOcppControlled } from "../../../supabase/functions/_shared/chargePointControl";

const win = (p: Partial<ScheduleWindow> = {}): ScheduleWindow => ({
  start: "10:00", end: "14:00", days: [], mode: "grid_charge", power_mode: "fixed", power_kw: 20, target_soc_pct: 90, ...p,
});
const sched = (windows: ScheduleWindow[] = [], default_mode: ScheduleMode = "idle"): EmsSchedule => ({ default_mode, windows });
const NIGHT = win({ start: "22:00", end: "08:00", mode: "zero_grid" });
const PV_DAY = win({ start: "09:00", end: "17:00", mode: "pv_surplus" });
/** Nullregelung 22:00–08:00, Sicherungen 100 A Haus (69,3 kW) und 63 A Station (43,6 kW), Abstand 2 kW; Mittwoch 12:00. */
const base = (p: Partial<EmsInput> = {}): EmsInput => ({
  gridKw: 10, currentSetpointKw: 0, bufferKw: 2, minKw: 5, maxChargeKw: 50, maxDischargeKw: 30, socPct: 50, minSocPct: 10,
  nowMinutes: 12 * 60, weekday: 3, heartbeatOk: true,
  hasBattery: true, vehicleCharging: false, priority: "storage", schedule: sched([NIGHT]), pvBufferKw: 2, pvMinKw: 5,
  houseFuseA: 100, stationLimitA: 63, marginKw: 2, ...p,
});
const ALL_DAY_ZERO = win({ start: "00:00", end: "23:59", mode: "zero_grid" });
const NOON = { schedule: sched([NIGHT, win()]) };
const PV = { schedule: sched([NIGHT, PV_DAY]) };

describe("Leistungsbegrenzung", () => {
  it("rechnet Sicherungen dreiphasig mit 400 V um (63 A ≈ 43,6 kW)", () => {
    expect(fuseKw(63)).toBeCloseTo(43.648, 2);
    expect(fuseKw(null)).toBeNull();
  });
  it("nimmt den kleinsten Wert aus Hausanschluss-Reserve und Stations-Obergrenze", () => {
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 10, currentSetpointKw: 0 })).toMatchObject({ capKw: 41.6, by: "station_limit" });
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 60, currentSetpointKw: 0 })).toMatchObject({ capKw: 7.2, by: "house_fuse" });
  });
  it("zählt die bereits zur Station fließende Leistung nicht doppelt", () => {
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 60, currentSetpointKw: 30 })?.capKw).toBe(37.2);
  });
  it("gibt ohne eingetragene Sicherungen nichts frei und ohne Zählerwert 0 kW", () => {
    expect(availableGridKw({ houseFuseA: null, stationLimitA: 63, marginKw: 2, gridKw: 10, currentSetpointKw: 0 })).toBeNull();
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: null, currentSetpointKw: 0 })?.capKw).toBe(0);
  });
});

describe("Gemessene Stationsleistung statt Sollwert", () => {
  it("nutzt den Messwert bei Netzbezug der Station, sonst den letzten Sollwert", () => {
    expect(stationPower({ measuredKw: 26.8, lastSetpointKw: 25 })).toEqual({ kw: 26.8, source: "measured" });
    expect(stationPower({ measuredKw: null, lastSetpointKw: 25 })).toEqual({ kw: 25, source: "setpoint" });
    expect(stationPower({ measuredKw: undefined, lastSetpointKw: 0 })).toEqual({ kw: 0, source: "setpoint" });
  });
  it("nutzt den Messwert auch in der Entladerichtung (1072 am 10.12. bestätigt)", () => {
    expect(stationPower({ measuredKw: -18, lastSetpointKw: -20 })).toEqual({ kw: -18, source: "measured" });
    expect(stationPower({ measuredKw: 0.3, lastSetpointKw: -20 })).toEqual({ kw: 0.3, source: "measured" });
    expect(stationPower({ measuredKw: Number.NaN, lastSetpointKw: -20 })).toEqual({ kw: -20, source: "setpoint" });
  });
  it("Nullregelung rechnet beim Entladen mit der gemessenen Abgabe statt mit dem letzten Sollwert", () => {
    const i = base({ schedule: sched([ALL_DAY_ZERO]), gridKw: 1, currentSetpointKw: -6.7, bufferKw: 1 });
    // Mit dem Sollwert: Gebäude 1 + 6,7 = 7,7 kW → −6,7 kW. Mit der Messung (6,2 kW Abgabe): Gebäude 7,2 kW → −6,2 kW.
    expect(decideEms(i)).toMatchObject({ setpointKw: -6.7, stationSource: "setpoint" });
    expect(decideEms({ ...i, stationMeasuredKw: -6.2 })).toMatchObject({ setpointKw: -6.2, stationSource: "measured", stationKw: -6.2 });
  });
  it("Fall vom 09.12., 14:30 Uhr: Sollwert schon 0, Messung zeigt noch 27 kW – das Laden wird nicht mehr gesperrt", () => {
    const i = base({ ...NOON, schedule: sched([NIGHT, win({ power_mode: "max" })]), houseFuseA: 60, gridKw: 34.68, currentSetpointKw: 0 });
    // Mit dem Sollwert hält der Regler die 27 kW für Gebäudebezug: 41,6 − 2 − 34,7 = 4,8 kW → unter der Mindestleistung → 0.
    expect(decideEms(i)).toMatchObject({ setpointKw: 0, stationSource: "setpoint" });
    // Mit dem Messwert: Gebäude 7,7 kW → 31,8 kW frei.
    expect(decideEms({ ...i, stationMeasuredKw: 27.006 })).toMatchObject({ setpointKw: 31.8, limiting: "house_fuse", stationSource: "measured", stationKw: 27.006 });
  });
  it("ohne verwendbaren Messwert rechnet der Regler wie bisher", () => {
    for (const gridKw of [-30, 5, 40]) {
      const i = base({ ...NOON, gridKw, currentSetpointKw: 12 });
      expect(decideEms({ ...i, stationMeasuredKw: null }).setpointKw).toBe(decideEms({ ...i, stationMeasuredKw: 12 }).setpointKw);
    }
  });
  it("die Nullregelung erhält die Stationsleistung, die Ladesperre prüft weiter den letzten Sollwert", () => {
    // Einspeisung 10 kW bei gemessenen 8 kW Stationsbezug → Überschuss 18 kW − 2 kW Puffer
    expect(decideEms(base({ nowMinutes: 23 * 60, gridKw: -10, currentSetpointKw: 6, stationMeasuredKw: 8 }))).toMatchObject({ mode: "zero_grid", setpointKw: 16 });
    expect(decideEms(base({ nowMinutes: 23 * 60, gridKw: 2, currentSetpointKw: 20, stationMeasuredKw: 30 })).setpointKw).toBe(0);
  });
});

describe("Wochenplan", () => {
  it("jedes Zeitfenster hat genau eine Betriebsart, sonst gilt die Grundeinstellung", () => {
    const s = sched([NIGHT, win(), PV_DAY], "idle");
    expect(activeScheduleMode(s, 23 * 60, 3).mode).toBe("zero_grid");
    expect(activeScheduleMode(s, 11 * 60, 3).mode).toBe("grid_charge");
    expect(activeScheduleMode(sched([NIGHT], "pv_surplus"), 12 * 60, 3)).toEqual({ mode: "pv_surplus", window: null });
  });
  it("Nullregelung als Grundeinstellung: ein Ladefenster greift trotzdem", () => {
    const schedule = sched([win()], "zero_grid");
    expect(decideEms(base({ schedule }))).toMatchObject({ mode: "charge_plan", setpointKw: 20 });
    expect(decideEms(base({ schedule, nowMinutes: 16 * 60, gridKw: 20 }))).toMatchObject({ mode: "zero_grid", setpointKw: -18 });
  });
  it("ohne Nullregelung im Plan regelt nichts auf 0 kW", () => {
    expect(decideEms(base({ schedule: sched([], "idle"), nowMinutes: 23 * 60, gridKw: 20 }))).toMatchObject({ mode: "idle", setpointKw: 0, state: "outside_window" });
  });
  it("beachtet Wochentage und Fenster über Mitternacht (Starttag zählt)", () => {
    const s = sched([win({ start: "23:00", end: "05:00", days: [5] })]);
    expect(activeScheduleMode(s, 23 * 60 + 30, 5).mode).toBe("grid_charge");
    expect(activeScheduleMode(s, 2 * 60, 6).mode).toBe("grid_charge");
    expect(activeScheduleMode(s, 2 * 60, 5).mode).toBe("idle");
    expect(activeScheduleMode(s, 12 * 60, 5).mode).toBe("idle");
  });
  it("Sonntag-Fenster über Mitternacht reicht in den Montag", () => {
    const s = sched([win({ start: "22:00", end: "06:00", days: [7], mode: "zero_grid" })]);
    expect(activeScheduleMode(s, 60, 1).mode).toBe("zero_grid");
    expect(activeScheduleMode(s, 60, 7).mode).toBe("idle");
  });
  it("Umstellung auf Sommerzeit (28.03.2027): die Stunde 02:00–03:00 gibt es nicht", () => {
    const before = new Date("2027-03-28T00:59:00Z"); // 01:59 MEZ
    const after = new Date("2027-03-28T01:00:00Z"); // 03:00 MESZ
    expect([berlinMinutesOfDay(before), berlinMinutesOfDay(after)]).toEqual([119, 180]);
    expect([berlinWeekday(before), berlinWeekday(after)]).toEqual([7, 7]);
    const hour = sched([win({ start: "02:00", end: "03:00" })]);
    expect(activeScheduleMode(hour, berlinMinutesOfDay(before), 7).mode).toBe("idle");
    expect(activeScheduleMode(hour, berlinMinutesOfDay(after), 7).mode).toBe("idle");
    // Samstag 23:00 bis Sonntag 05:00 läuft über die Umstellung weiter.
    const night = sched([win({ start: "23:00", end: "05:00", days: [6], mode: "zero_grid" })]);
    expect(activeScheduleMode(night, berlinMinutesOfDay(after), berlinWeekday(after)).mode).toBe("zero_grid");
    for (const hasBattery of [true, false]) {
      const schedule = hasBattery ? night : sched([win({ start: "23:00", end: "05:00", days: [6], mode: "pv_surplus" })], "grid_max");
      const d = decideEms(base({ hasBattery, schedule, vehicleCharging: !hasBattery, gridKw: -20, nowMinutes: berlinMinutesOfDay(after), weekday: berlinWeekday(after) }));
      expect(d.scheduleMode).toBe(hasBattery ? "zero_grid" : "pv_surplus");
      expect(d.setpointKw).toBe(18);
    }
  });
  it("Umstellung auf Winterzeit (31.10.2027): die Stunde 02:00–03:00 gilt zweimal", () => {
    const first = new Date("2027-10-31T00:30:00Z"); // 02:30 MESZ
    const second = new Date("2027-10-31T01:30:00Z"); // 02:30 MEZ
    const later = new Date("2027-10-31T02:30:00Z"); // 03:30 MEZ
    expect([berlinMinutesOfDay(first), berlinMinutesOfDay(second), berlinMinutesOfDay(later)]).toEqual([150, 150, 210]);
    const hour = sched([win({ start: "02:00", end: "03:00" })]);
    for (const hasBattery of [true, false]) {
      const schedule = hasBattery ? hour : sched([win({ start: "02:00", end: "03:00", mode: "pv_surplus" })], "grid_max");
      const at = (d: Date) => decideEms(base({ hasBattery, schedule, vehicleCharging: !hasBattery, gridKw: -20, nowMinutes: berlinMinutesOfDay(d), weekday: berlinWeekday(d) })).scheduleMode;
      expect([at(first), at(second), at(later)]).toEqual(hasBattery ? ["grid_charge", "grid_charge", "idle"] : ["pv_surplus", "pv_surplus", "grid_max"]);
    }
  });
  it("erkennt Überschneidungen je Wochentag, auch über Mitternacht", () => {
    expect(windowsOverlap(win({ start: "10:00", end: "14:00" }), win({ start: "13:00", end: "15:00" }))).toBe(true);
    expect(windowsOverlap(win({ start: "10:00", end: "14:00" }), win({ start: "14:00", end: "15:00" }))).toBe(false);
    expect(windowsOverlap(win({ start: "10:00", end: "14:00", days: [1] }), win({ start: "13:00", end: "15:00", days: [2] }))).toBe(false);
    // Freitag 23:00–05:00 reicht in den Samstag
    expect(windowsOverlap(win({ start: "23:00", end: "05:00", days: [5] }), win({ start: "04:00", end: "06:00", days: [6] }))).toBe(true);
    expect(windowsOverlap(win({ start: "23:00", end: "05:00", days: [5] }), win({ start: "04:00", end: "06:00", days: [5] }))).toBe(false);
    expect(windowsOverlap(win({ start: "22:00", end: "06:00", days: [7] }), win({ start: "05:00", end: "07:00", days: [1] }))).toBe(true);
  });
  it("liest einen fehlenden Plan als nicht gespeichert und einen fehlerhaften als Ruhe", () => {
    expect(normalizeSchedule(null)).toBeNull();
    expect(normalizeSchedule({ default_mode: "x", windows: [{ start: "10:00:00", end: "12:00", mode: "pv_surplus", days: [1, 2, 3, 4, 5, 6, 7] }] })).toEqual({
      default_mode: "idle", windows: [{ start: "10:00", end: "12:00", days: [], mode: "pv_surplus", power_mode: "fixed", power_kw: null, target_soc_pct: 100 }],
    });
  });
  it("ohne Speicher bleiben nur PV-Überschuss und „maximal verfügbar“", () => {
    expect(scheduleForBattery(sched([NIGHT, win(), PV_DAY], "zero_grid"), false)).toEqual(sched([PV_DAY], "grid_max"));
    expect(scheduleForBattery(sched([PV_DAY], "grid_max"), true)).toEqual(sched([PV_DAY], "idle"));
  });
});

describe("Übernahme der alten Einstellungen", () => {
  const legacy = (p = {}) => ({
    hasBattery: true, zeroEnabled: true, zeroScheduleMode: "window" as const, zeroWindowStart: "22:00:00", zeroWindowEnd: "06:00:00",
    plan: { enabled: true, windows: [{ start: "06:00", end: "22:00", days: [] }], power_mode: "max" as const, power_kw: 10, target_soc_pct: 70 }, pvSurplus: false, ...p,
  });
  it("deine ELMI: Nullregelung 22–06, Batterie laden 06–22 (maximal, Ziel 70 %), Grundeinstellung Ruhe", () => {
    expect(scheduleFromLegacy(legacy())).toEqual(sched([
      win({ start: "22:00", end: "06:00", mode: "zero_grid", power_kw: null, target_soc_pct: 100 }),
      win({ start: "06:00", end: "22:00", power_mode: "max", power_kw: 10, target_soc_pct: 70 }),
    ]));
  });
  it("Nullregelung „immer“ gewinnt: Grundeinstellung Nullregelung, auch wenn PV und Ladeplan an sind", () => {
    expect(scheduleFromLegacy(legacy({ zeroScheduleMode: "always", pvSurplus: true }))).toEqual(sched([], "zero_grid"));
  });
  it("Nullregelung mit Fenster und PV an: Fenster Nullregelung, Grundeinstellung PV", () => {
    const s = scheduleFromLegacy(legacy({ pvSurplus: true, plan: { ...legacy().plan, enabled: false } }));
    expect(s).toEqual(sched([win({ start: "22:00", end: "06:00", mode: "zero_grid", power_kw: null, target_soc_pct: 100 })], "pv_surplus"));
  });
  it("Nullregelung aus: nur Ladefenster; ohne Speicher PV oder „maximal verfügbar“", () => {
    expect(scheduleFromLegacy(legacy({ zeroEnabled: false })).windows.map((w) => w.mode)).toEqual(["grid_charge"]);
    expect(scheduleFromLegacy(legacy({ hasBattery: false, pvSurplus: true }))).toEqual(sched([], "pv_surplus"));
    expect(scheduleFromLegacy(legacy({ hasBattery: false }))).toEqual(sched([], "grid_max"));
  });
});

describe("Betriebsarten ohne Fahrzeug", () => {
  it("Nullregelung rechnet im Zeitfenster wie bisher", () => {
    for (const gridKw of [30, 8, -20, 3, null]) {
      const input = base({ gridKw, nowMinutes: 23 * 60 });
      const d = decideEms(input);
      const z = computeZeroGridSetpoint({ ...input, scheduleMode: "always", windowStart: "00:00", windowEnd: "00:00" });
      expect(d.mode).toBe("zero_grid");
      expect({ kw: d.setpointKw, state: d.state }).toEqual({ kw: z.setpointKw, state: z.state });
    }
  });
  it("Nullregelung: ein Ladewert wird auf die Sicherungen begrenzt, Entladen bleibt unberührt", () => {
    expect(decideEms(base({ gridKw: -60, nowMinutes: 23 * 60, maxChargeKw: 100 }))).toMatchObject({ setpointKw: 41.6, limiting: "station_limit" });
    expect(decideEms(base({ gridKw: 25, nowMinutes: 23 * 60 })).setpointKw).toBe(-23);
  });
  it("Batterie laden: nur im Zeitfenster, mit der Leistung des Fensters", () => {
    expect(decideEms(base(NOON))).toMatchObject({ mode: "charge_plan", setpointKw: 20, limiting: null });
    expect(decideEms(base({ ...NOON, nowMinutes: 15 * 60 }))).toMatchObject({ mode: "idle", setpointKw: 0 });
  });
  it("Batterie laden „maximal verfügbar“ nutzt die kleinste Grenze", () => {
    const schedule = sched([win({ power_mode: "max", power_kw: null })]);
    expect(decideEms(base({ schedule }))).toMatchObject({ setpointKw: 41.6, limiting: "station_limit" });
    expect(decideEms(base({ schedule, gridKw: 50 }))).toMatchObject({ setpointKw: 17.2, limiting: "house_fuse" });
  });
  it("Batterie laden endet am Ziel-Ladestand des Fensters und pausiert bei unbekanntem Ladestand", () => {
    expect(decideEms(base({ ...NOON, socPct: 90 }))).toMatchObject({ setpointKw: 0, limiting: "target_soc" });
    expect(decideEms(base({ schedule: sched([win({ target_soc_pct: 60 })]), socPct: 60 }))).toMatchObject({ setpointKw: 0, limiting: "target_soc" });
    expect(decideEms(base({ ...NOON, socPct: null }))).toMatchObject({ setpointKw: 0, state: "soc_unknown" });
  });
  it("Ruhe sendet 0 kW", () => {
    expect(decideEms(base({ schedule: sched([win({ mode: "idle" })], "zero_grid"), gridKw: 30 }))).toMatchObject({ mode: "idle", setpointKw: 0 });
  });
  it("kein Heartbeat oder kein Zählerwert ergibt 0 kW", () => {
    expect(decideEms(base({ ...NOON, heartbeatOk: false }))).toMatchObject({ setpointKw: 0, state: "heartbeat_off" });
    expect(decideEms(base({ ...NOON, gridKw: null }))).toMatchObject({ setpointKw: 0, state: "no_data" });
    expect(decideEms(base({ vehicleCharging: true, priority: "vehicle", gridKw: null })).setpointKw).toBe(0);
  });
  it("Akkuschutz in der Nullregelung bleibt: kein Entladen am Mindest-Ladestand", () => {
    expect(decideEms(base({ gridKw: 30, nowMinutes: 23 * 60, socPct: 10 })).setpointKw).toBe(0);
  });
});

describe("PV-Überschuss: Start und Hysterese", () => {
  const T0 = 1_800_000_000_000;
  const pv = (p: Partial<EmsInput> = {}) => decideEms(base({ ...PV, nowMs: T0, ...p }));
  it("lädt nur mit Überschuss, nie mit Netzstrom und nie durch Entladen", () => {
    expect(pv({ gridKw: -20 })).toMatchObject({ mode: "pv_surplus", setpointKw: 18, pvSurplusKw: 18 });
    for (const gridKw of [0, 3, 15, 60]) expect(pv({ gridKw }).setpointKw).toBe(0);
    for (const gridKw of [-80, -20, -6, 0, 15]) expect(pv({ gridKw }).setpointKw).toBeGreaterThanOrEqual(0);
    expect(pv({ gridKw: 3, currentSetpointKw: 18, pvCharging: true })).toMatchObject({ setpointKw: 0, limiting: "import_guard" });
  });
  it("lädt nicht: startet erst ab dem Mindest-Überschuss", () => {
    expect(pv({ pvMinKw: 5, gridKw: -6.9 })).toMatchObject({ setpointKw: 0, limiting: "min_power" }); // 4,9 kW
    expect(pv({ pvMinKw: 5, gridKw: -7 }).setpointKw).toBe(5);
    expect(pv({ pvMinKw: 8, gridKw: -9 })).toMatchObject({ setpointKw: 0, limiting: "pv_min_threshold", pvSurplusKw: 7 }); // 7,0 kW
    expect(pv({ pvMinKw: 8, gridKw: -10.5 }).setpointKw).toBe(8.5);
  });
  it("lädt bereits: läuft weiter, solange der Überschuss mindestens 5 kW beträgt", () => {
    // Station zieht 10 kW, am Hausanschluss 2 kW Bezug → Gebäude −8 kW → 6 kW Überschuss, unter dem Startwert 8
    expect(pv({ pvMinKw: 8, gridKw: -2, currentSetpointKw: 6, pvCharging: true })).toMatchObject({ setpointKw: 6, limiting: null, pvLowSinceMs: null });
  });
  it("unter 5 kW: Mindestleistung für höchstens 2,5 Minuten, dann 0 kW", () => {
    // Überschuss ohne Puffer 6 kW, mit Puffer 4 kW
    const low = { pvMinKw: 8, gridKw: 0, currentSetpointKw: 6, pvCharging: true };
    const first = pv(low);
    expect(first).toMatchObject({ setpointKw: 5, limiting: "pv_hold", pvLowSinceMs: T0 });
    expect(pv({ ...low, pvLowSinceMs: T0, nowMs: T0 + EMS_PV_HOLD_MS - 1 })).toMatchObject({ setpointKw: 5, pvLowSinceMs: T0 });
    expect(pv({ ...low, pvLowSinceMs: T0, nowMs: T0 + EMS_PV_HOLD_MS })).toMatchObject({ setpointKw: 0, limiting: "min_power", pvLowSinceMs: null });
  });
  it("zwei Sofort-Läufe im Sekundenabstand beenden das Laden nicht", () => {
    const low = { pvMinKw: 8, gridKw: 0, currentSetpointKw: 6, pvCharging: true };
    const a = pv(low);
    const b = pv({ ...low, pvLowSinceMs: a.pvLowSinceMs, nowMs: T0 + 3_000 });
    const c = pv({ ...low, pvLowSinceMs: b.pvLowSinceMs, nowMs: T0 + 6_000 });
    expect([a.setpointKw, b.setpointKw, c.setpointKw]).toEqual([5, 5, 5]);
    expect(c.pvLowSinceMs).toBe(T0);
  });
  it("steigt der Überschuss wieder auf 5 kW, beginnt die Duldungszeit neu", () => {
    expect(pv({ gridKw: -2, currentSetpointKw: 6, pvCharging: true, pvLowSinceMs: T0 - 60_000 }).pvLowSinceMs).toBeNull();
  });
  it("die Duldung verbraucht nur den Puffer: reicht die Einspeisung ohne Puffer nicht für 5 kW, sofort 0 kW", () => {
    // Station 6 kW, Hausanschluss 1,5 kW Bezug → nur 4,5 kW vom Dach
    expect(pv({ gridKw: 1.5, currentSetpointKw: 0, stationMeasuredKw: 6, pvCharging: true })).toMatchObject({ setpointKw: 0, limiting: "min_power" });
  });
  it("lädt bei vollem oder unbekanntem Ladestand nicht und nie über Sicherung und 1074", () => {
    expect(pv({ gridKw: -20, socPct: 100 })).toMatchObject({ setpointKw: 0, limiting: "soc_full" });
    expect(pv({ gridKw: -20, socPct: null })).toMatchObject({ setpointKw: 0, state: "soc_unknown" });
    expect(pv({ gridKw: -80, maxChargeKw: 100 })).toMatchObject({ setpointKw: 41.6, limiting: "station_limit" });
    expect(pv({ gridKw: -80, maxChargeKw: 10 })).toMatchObject({ setpointKw: 10, limiting: "charge_limit" });
    expect(pv({ gridKw: -20, houseFuseA: null })).toMatchObject({ setpointKw: 0, state: "limits_missing" });
  });
  it("PV-Puffer und Puffer der Nullregelung sind getrennt", () => {
    expect(pv({ gridKw: -20, pvBufferKw: 4, bufferKw: 0 }).setpointKw).toBe(16);
    expect(decideEms(base({ nowMinutes: 23 * 60, gridKw: -20, pvBufferKw: 9, bufferKw: 1 })).setpointKw).toBe(19);
  });
});

describe("Ladendes Fahrzeug", () => {
  const car = (p: Partial<EmsInput> = {}) => decideEms(base({ vehicleCharging: true, ...p }));
  it("Fahrzeug hat Vorrang: maximal verfügbare Netzleistung in jeder Betriebsart", () => {
    for (const nowMinutes of [23 * 60, 11 * 60, 16 * 60]) {
      expect(car({ priority: "vehicle", nowMinutes, schedule: sched([NIGHT, win()]) })).toMatchObject({ mode: "vehicle_priority", setpointKw: 41.6, limiting: "station_limit" });
    }
  });
  it("Fahrzeug hat Vorrang: nie über Register 1074 und nie über der Hausanschluss-Reserve", () => {
    expect(car({ priority: "vehicle", maxChargeKw: 30 })).toMatchObject({ setpointKw: 30, limiting: "charge_limit" });
    expect(car({ priority: "vehicle", gridKw: 55 })).toMatchObject({ setpointKw: 12.2, limiting: "house_fuse" });
    expect(car({ priority: "vehicle", gridKw: 64 }).setpointKw).toBe(0);
    expect(car({ priority: "vehicle", houseFuseA: null })).toMatchObject({ setpointKw: 0, state: "limits_missing" });
  });
  it("Speicher hat Vorrang, Batterie laden: Leistung des Fensters, unabhängig vom Ziel-Ladestand", () => {
    expect(car(NOON)).toMatchObject({ mode: "charge_plan", setpointKw: 20 });
    expect(car({ ...NOON, socPct: 95 })).toMatchObject({ mode: "charge_plan", setpointKw: 20 });
    expect(decideEms(base({ ...NOON, socPct: 95 })).setpointKw).toBe(0);
  });
  it("Speicher hat Vorrang, PV-Überschuss: Überschuss nach den PV-Regeln, kein Netzstrom", () => {
    expect(car({ ...PV, gridKw: -20 })).toMatchObject({ mode: "pv_surplus", setpointKw: 18 });
    expect(car({ ...PV, gridKw: 10 }).setpointKw).toBe(0);
    // Wie ohne Fahrzeug: bei vollem Akku kommt keine Netzleistung dazu.
    expect(car({ ...PV, gridKw: -20, socPct: 100 })).toMatchObject({ setpointKw: 0, limiting: "soc_full" });
  });
  it("Speicher hat Vorrang, Nullregelung: bei Einspeisung der Überschuss, sonst 0 kW – nie negativ", () => {
    expect(car({ nowMinutes: 23 * 60, gridKw: -20 })).toMatchObject({ mode: "zero_grid", setpointKw: 18 });
    expect(car({ nowMinutes: 23 * 60, gridKw: 30 })).toMatchObject({ mode: "zero_grid", setpointKw: 0, limiting: "vehicle_no_discharge" });
    expect(decideEms(base({ nowMinutes: 23 * 60, gridKw: 30 })).setpointKw).toBe(-28);
  });
  it("Speicher hat Vorrang, Ruhe: 0 kW", () => {
    expect(car({ nowMinutes: 16 * 60 })).toMatchObject({ mode: "idle", setpointKw: 0 });
  });
  it("Ladestand am Mindest-Ladestand oder unbekannt: maximal verfügbare Netzleistung bei beiden Vorrang-Einstellungen", () => {
    for (const priority of ["storage", "vehicle"] as const) {
      for (const socPct of [10, 4, null]) {
        for (const nowMinutes of [23 * 60, 11 * 60, 16 * 60]) {
          expect(car({ priority, socPct, nowMinutes, schedule: sched([NIGHT, win()]) })).toMatchObject({
            mode: "vehicle_priority", setpointKw: 41.6, limiting: "station_limit", state: priority === "vehicle" ? "vehicle_priority" : "vehicle_soc_low",
          });
        }
      }
    }
    // „Maximal verfügbar“ bleibt durch Register 1074 und die Sicherungen begrenzt.
    expect(car({ socPct: 10, maxChargeKw: 10 })).toMatchObject({ setpointKw: 10, limiting: "charge_limit" });
    expect(car({ socPct: 10, gridKw: 64 }).setpointKw).toBe(0);
    expect(car({ socPct: 11, nowMinutes: 16 * 60 }).setpointKw).toBe(0);
  });
  it("kein Ergebnis liegt je über der kleinsten Grenze", () => {
    const schedule = sched([NIGHT, win({ power_mode: "max" }), win({ start: "14:00", end: "18:00", mode: "pv_surplus" })]);
    for (const gridKw of [-80, -20, 0, 20, 45, 60, 70]) {
      for (const vehicleCharging of [true, false]) {
        for (const priority of ["storage", "vehicle"] as const) {
          for (const socPct of [50, 8, null]) {
            for (const nowMinutes of [60, 12 * 60, 15 * 60, 20 * 60, 23 * 60]) {
              const d = decideEms(base({ gridKw, vehicleCharging, priority, socPct, nowMinutes, schedule, maxChargeKw: 100 }));
              if (d.setpointKw > 0) expect(d.setpointKw).toBeLessThanOrEqual(d.capKw as number);
            }
          }
        }
      }
    }
  });
});

describe("Station ohne Speicher", () => {
  const station = (p: Partial<EmsInput> = {}) => decideEms(base({ hasBattery: false, schedule: sched([], "grid_max"), ...p }));
  it("versorgt nur ein ladendes Fahrzeug: PV-Überschuss oder maximal verfügbare Leistung", () => {
    expect(station({ nowMinutes: 23 * 60 }).setpointKw).toBe(0);
    expect(station({ vehicleCharging: true })).toMatchObject({ mode: "vehicle_priority", setpointKw: 41.6 });
    expect(station({ vehicleCharging: true, schedule: sched([], "pv_surplus"), gridKw: -20 })).toMatchObject({ mode: "pv_surplus", setpointKw: 18 });
    expect(station({ vehicleCharging: true, schedule: sched([], "pv_surplus"), gridKw: 5 }).setpointKw).toBe(0);
  });
  it("PV-Fenster am Wochenende, sonst maximal verfügbar", () => {
    const schedule = sched([win({ start: "08:00", end: "18:00", days: [6, 7], mode: "pv_surplus" })], "grid_max");
    expect(station({ vehicleCharging: true, schedule, weekday: 6, gridKw: -20 }).mode).toBe("pv_surplus");
    expect(station({ vehicleCharging: true, schedule, weekday: 3, gridKw: -20 }).mode).toBe("vehicle_priority");
  });
  it("gilt derselbe Mindest-Überschuss mit Hysterese", () => {
    const pv = { vehicleCharging: true, schedule: sched([], "pv_surplus"), pvMinKw: 8, nowMs: 1000 };
    expect(station({ ...pv, gridKw: -9 })).toMatchObject({ setpointKw: 0, limiting: "pv_min_threshold" });
    expect(station({ ...pv, gridKw: -11 }).setpointKw).toBe(9);
    expect(station({ ...pv, gridKw: 0, currentSetpointKw: 6, pvCharging: true })).toMatchObject({ setpointKw: 5, limiting: "pv_hold" });
    expect(station({ ...pv, gridKw: 0, currentSetpointKw: 6, pvCharging: true, pvLowSinceMs: 1000, nowMs: 1000 + EMS_PV_HOLD_MS }).setpointKw).toBe(0);
  });
});

describe("Pflichtangaben und Sperren", () => {
  const ctx = { hasRefMeter: true };
  const settings = (p: Partial<EmsSettings> = {}): EmsSettings => ({
    hasBattery: true, houseFuseA: 100, stationLimitA: 63, marginKw: 2, schedule: sched([NIGHT, win()]), priority: "storage", pvBufferKw: 0.5, pvMinKw: 5, ...p,
  });
  it("lässt einen vollständigen Wochenplan zu – auch Batterie laden und PV-Überschuss gemeinsam", () => {
    expect(validateEmsSettings(settings(), ctx)).toEqual([]);
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT, win({ end: "12:00" }), win({ start: "12:00", end: "17:00", mode: "pv_surplus" })]) }), ctx)).toEqual([]);
  });
  it("mit Speicher gilt außerhalb der Zeitfenster nur „Ruhe“", () => {
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT], "zero_grid") }), ctx)).toContain("schedule_mode_invalid");
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT], "pv_surplus") }), ctx)).toContain("schedule_mode_invalid");
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT], "idle") }), ctx)).toEqual([]);
  });
  it("Mindestleistung: 2 kW bis zum kleineren Wert aus 1074 und 1076, unter 5 kW nur mit Bestätigung", () => {
    const min = (p: Partial<EmsSettings>) => validateEmsSettings(settings({ schedule: sched([NIGHT]), minLimitKw: 30, minConfirmed: true, ...p }), ctx);
    expect(min({ minKw: 1.9 })).toEqual(["min_power_invalid"]);
    expect(min({ minKw: null })).toEqual(["min_power_invalid"]);
    expect(min({ minKw: 2 })).toEqual([]);
    expect(min({ minKw: 30 })).toEqual([]);
    expect(min({ minKw: 30.1 })).toEqual(["min_power_above_limit"]);
    // Grenzen der ELMI fehlen, sind alt oder offline: die Obergrenze wird nicht geprüft, das Speichern bleibt möglich.
    expect(min({ minKw: 40, minLimitKw: null })).toEqual([]);
    expect(min({ minKw: 4.9, minConfirmed: false })).toEqual(["min_power_confirm_required"]);
    expect(min({ minKw: 5, minConfirmed: false })).toEqual([]);
    // Ohne Speicher gibt es das Feld nicht.
    expect(validateEmsSettings(settings({ hasBattery: false, schedule: sched([PV_DAY], "grid_max"), minKw: 1 }), ctx)).toEqual([]);
  });
  it("feste Ladeleistung und PV-Mindest-Überschuss richten sich nach der Mindestleistung", () => {
    const low = { minKw: 2, minLimitKw: 30, minConfirmed: true };
    expect(validateEmsSettings(settings({ ...low, schedule: sched([win({ power_kw: 3 })]) }), ctx)).toEqual([]);
    expect(validateEmsSettings(settings({ ...low, schedule: sched([win({ power_kw: 1.9 })]) }), ctx)).toContain("plan_power_required");
    expect(validateEmsSettings(settings({ ...low, schedule: sched([PV_DAY]), pvMinKw: 2 }), ctx)).toEqual([]);
    expect(validateEmsSettings(settings({ minKw: 8, minLimitKw: 30, schedule: sched([PV_DAY]), pvMinKw: 7 }), ctx)).toContain("pv_min_invalid");
  });
  it("lehnt sich überschneidende Zeitfenster ab", () => {
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT, win({ start: "06:00", end: "10:00" })]) }), ctx)).toContain("plan_windows_overlap");
    expect(validateEmsSettings(settings({ schedule: sched([win({ days: [1, 2] }), win({ start: "12:00", end: "16:00", days: [3], mode: "pv_surplus" })]) }), ctx)).toEqual([]);
  });
  it("lehnt ein Zeitfenster mit gleicher Start- und Endzeit ab", () => {
    expect(validateEmsSettings(settings({ schedule: sched([win({ start: "08:00", end: "08:00" })]) }), ctx)).toContain("plan_window_invalid");
  });
  it("verlangt beide Sicherungen und den Zähler am Hausanschluss für jede ladende Betriebsart", () => {
    expect(validateEmsSettings(settings({ stationLimitA: null }), ctx)).toContain("limits_required");
    expect(validateEmsSettings(settings({ schedule: sched([], "pv_surplus"), houseFuseA: null }), ctx)).toContain("limits_required");
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT]), priority: "vehicle", houseFuseA: null }), ctx)).toContain("limits_required");
    expect(validateEmsSettings(settings(), { hasRefMeter: false })).toContain("ref_meter_required");
  });
  it("Batterie laden braucht Leistung ab 5 kW oder „maximal“ und ein Ziel von 10 bis 100 %", () => {
    expect(validateEmsSettings(settings({ schedule: sched([win({ power_kw: null })]) }), ctx)).toContain("plan_power_required");
    expect(validateEmsSettings(settings({ schedule: sched([win({ power_kw: 4.9 })]) }), ctx)).toContain("plan_power_required");
    expect(validateEmsSettings(settings({ schedule: sched([win({ power_mode: "max", power_kw: null })]) }), ctx)).toEqual([]);
    expect(validateEmsSettings(settings({ schedule: sched([win({ target_soc_pct: 9 })]) }), ctx)).toContain("plan_target_invalid");
  });
  it("PV-Überschuss braucht einen Mindest-Überschuss ab 5 kW und einen Puffer", () => {
    const schedule = sched([PV_DAY]);
    expect(validateEmsSettings(settings({ schedule, pvMinKw: 4.9 }), ctx)).toContain("pv_min_invalid");
    expect(validateEmsSettings(settings({ schedule, pvMinKw: null }), ctx)).toContain("pv_min_invalid");
    expect(validateEmsSettings(settings({ schedule, pvBufferKw: null }), ctx)).toContain("pv_buffer_invalid");
    expect(validateEmsSettings(settings({ schedule, pvMinKw: 8 }), ctx)).toEqual([]);
    // Ohne PV im Plan sind die PV-Angaben nicht Pflicht.
    expect(validateEmsSettings(settings({ pvMinKw: null, pvBufferKw: null }), ctx)).toEqual([]);
  });
  it("ohne Speicher sind nur PV-Überschuss und „maximal verfügbar“ zulässig", () => {
    expect(validateEmsSettings(settings({ hasBattery: false }), ctx)).toContain("schedule_mode_invalid");
    expect(validateEmsSettings(settings({ hasBattery: false, schedule: sched([PV_DAY], "grid_max") }), ctx)).toEqual([]);
    expect(validateEmsSettings(settings({ schedule: sched([], "grid_max") }), ctx)).toContain("schedule_mode_invalid");
    expect(validateEmsSettings(settings({ schedule: sched([], "grid_charge" as ScheduleMode) }), ctx)).toContain("schedule_mode_invalid");
  });
  it("nur Nullregelung oder Ruhe braucht keine Sicherungen", () => {
    expect(validateEmsSettings(settings({ schedule: sched([NIGHT]), houseFuseA: null, stationLimitA: null }), ctx)).toEqual([]);
  });
});

describe("Fahrzeugerkennung und schnelle Reaktion", () => {
  const bindings = { cp_a_status: "a", cp_b_status: "b", cp_a_power_w: "pa", cp_b_power_w: "pb" };
  const sensors = (a: number | null, b: number | null, pa = 0, pb = 0) => [
    { id: "a", rawValue: a }, { id: "b", rawValue: b }, { id: "pa", rawValue: pa }, { id: "pb", rawValue: pb },
  ] as any[];
  it("Status 3 an A oder B bedeutet: Fahrzeug lädt", () => {
    expect(vehicleChargingFromSensors(bindings, sensors(1, 3))).toBe(true);
    expect(vehicleChargingFromSensors(bindings, sensors(2, 1))).toBe(false);
    expect(vehicleChargingFromSensors(bindings, sensors(4, 1, 50))).toBe(false);
  });
  it("ohne verwertbaren Status zählt eine Ladeleistung ab 1 kW", () => {
    expect(vehicleChargingFromSensors(bindings, sensors(0, 0, 0, 0))).toBe(false);
    expect(vehicleChargingFromSensors(bindings, sensors(0, 0, 40, 0))).toBe(true);
    expect(vehicleChargingFromSensors(null, [])).toBe(false);
  });
  it("löst bei Fahrzeugwechsel oder Grenzüberschreitung sofort einen Regellauf aus", () => {
    expect(needsFastRun({ vehicleCharging: true, storedVehicleCharging: false, lastSetpointKw: 0, cap: null })).toBe("vehicle_change");
    expect(needsFastRun({ vehicleCharging: false, storedVehicleCharging: true, lastSetpointKw: 30, cap: { capKw: 40 } })).toBe("vehicle_change");
    expect(needsFastRun({ vehicleCharging: true, storedVehicleCharging: true, lastSetpointKw: 30, cap: { capKw: 12 } })).toBe("over_limit");
    expect(needsFastRun({ vehicleCharging: true, storedVehicleCharging: true, lastSetpointKw: 30, cap: { capKw: 40 } })).toBeNull();
    expect(needsFastRun({ vehicleCharging: false, storedVehicleCharging: null, lastSetpointKw: 0, cap: null })).toBeNull();
  });
});

describe("OCPP-Dienste", () => {
  it("überspringen Modbus-Ladepunkte und behalten OCPP-Ladepunkte", () => {
    expect(isOcppControlled({ data_source: "loxone" })).toBe(false);
    expect(isOcppControlled({ data_source: "ocpp" })).toBe(true);
    expect(isOcppControlled({ data_source: null })).toBe(true);
  });
});

describe("Einstellbare Mindestleistung im Regler", () => {
  const zero = (p: Partial<EmsInput> = {}) => decideEms(base({ schedule: sched([ALL_DAY_ZERO]), bufferKw: 2, ...p }));
  it("Nullregelung mit 3 kW Bedarf: bei 2 kW Mindestleistung wird entladen, bei 5 kW nicht", () => {
    expect(zero({ gridKw: 5, minKw: 2 }).setpointKw).toBe(-3);
    expect(zero({ gridKw: 5, minKw: 5 }).setpointKw).toBe(0);
    expect(zero({ gridKw: -5, minKw: 2 }).setpointKw).toBe(3);
    expect(zero({ gridKw: -5, minKw: 5 }).setpointKw).toBe(0);
  });
  it("Grenze der ELMI später unter der Mindestleistung: die betroffene Richtung sendet 0 kW mit Warnung", () => {
    // Entladen: 1076 = 3 kW, Mindestleistung 5 kW – nie ein Wert unter der Mindestleistung oder über der Grenze.
    expect(zero({ gridKw: 20, minKw: 5, maxDischargeKw: 3 })).toMatchObject({ setpointKw: 0, limiting: "min_above_limit" });
    expect(zero({ gridKw: -20, minKw: 5, maxChargeKw: 3 })).toMatchObject({ setpointKw: 0, limiting: "min_above_limit" });
    // Die andere Richtung bleibt unberührt.
    expect(zero({ gridKw: 20, minKw: 5, maxChargeKw: 3 }).setpointKw).toBe(-18);
    // Batterie laden aus dem Netz.
    expect(decideEms(base({ ...NOON, minKw: 5, maxChargeKw: 3 }))).toMatchObject({ setpointKw: 0, limiting: "min_above_limit" });
  });
  it("fehlende Grenze (0) sendet wie bisher 0 kW in dieser Richtung", () => {
    expect(zero({ gridKw: 20, minKw: 2, maxDischargeKw: 0 }).setpointKw).toBe(0);
    expect(decideEms(base({ ...NOON, minKw: 2, maxChargeKw: 0 })).setpointKw).toBe(0);
  });
  it("PV-Überschuss lädt weiter, solange der Überschuss mindestens die Mindestleistung beträgt", () => {
    const i = base({ ...PV, gridKw: -5, currentSetpointKw: 0, pvCharging: true, pvMinKw: 8, pvBufferKw: 2 });
    expect(decideEms({ ...i, minKw: 2 }).setpointKw).toBe(3);
    expect(decideEms({ ...i, minKw: 5, nowMs: 10 * 60_000, pvLowSinceMs: 0 }).setpointKw).toBe(0);
  });
});

describe("Andere Grundeinstellung als „Ruhe“ in Zeitfenster umwandeln", () => {
  const same = (before: EmsSchedule, after: EmsSchedule) => {
    for (let d = 1; d <= 7; d++) for (let m = 0; m < 1440; m++) {
      if (activeScheduleMode(after, m, d).mode !== activeScheduleMode(before, m, d).mode) throw new Error(`Tag ${d}, Minute ${m}`);
    }
  };
  it.each<[string, EmsSchedule]>([
    ["ohne Fenster", sched([], "zero_grid")],
    ["mit bestehenden Fenstern", sched([win({ start: "06:00", end: "22:00" })], "zero_grid")],
    ["mit einem Fenster über Mitternacht", sched([NIGHT, win({ days: [1, 2, 3] })], "pv_surplus")],
    ["mit Fenstern nur an einzelnen Wochentagen", sched([win({ start: "23:00", end: "02:00", days: [5] }), win({ start: "08:00", end: "09:30", days: [6, 7], mode: "pv_surplus" })], "zero_grid")],
  ])("%s: in jeder Minute der Woche dieselbe Betriebsart, bestehende Fenster unverändert", (_name, before) => {
    const after = fillDefaultMode(before) as EmsSchedule;
    expect(after.default_mode).toBe("idle");
    expect(after.windows.slice(0, before.windows.length)).toEqual(before.windows);
    expect(after.windows.slice(before.windows.length).every((w) => w.mode === before.default_mode)).toBe(true);
    same(before, after);
    // Es wird nichts über bestehende Fenster gelegt.
    expect(after.windows.some((a, i) => after.windows.some((b, j) => j > i && windowsOverlap(a, b)))).toBe(false);
  });
  it("füllt bei einem Ladefenster 06–22 Uhr nur die Nacht", () => {
    const after = fillDefaultMode(sched([win({ start: "06:00", end: "22:00" })], "zero_grid")) as EmsSchedule;
    expect(after.windows.slice(1).map((w) => `${w.start}-${w.end}`)).toEqual(["00:00-06:00", "22:00-00:00"]);
  });
  it("lässt „Ruhe“ unverändert und wandelt nicht um, wenn es zu viele Fenster würden", () => {
    const idle = sched([NIGHT]);
    expect(fillDefaultMode(idle)).toBe(idle);
    const many = sched(Array.from({ length: 12 }, (_, i) => win({ start: `${String(i * 2).padStart(2, "0")}:00`, end: `${String(i * 2).padStart(2, "0")}:30` })), "zero_grid");
    expect(fillDefaultMode(many)).toBeNull();
  });
});

// 1052 is display evidence, not the heartbeat-enabled control input.
it("runs zero-grid normally when 1052 is offline but heartbeat sending is enabled", () => {
  const input = base({ schedule: sched([ALL_DAY_ZERO]), gridKw: 10, heartbeatOk: true });
  expect(decideEms({ ...input, heartbeatAckOnline: false } as EmsInput)).toMatchObject({ setpointKw: -8 });
  expect(decideEms({ ...input, heartbeatAckOnline: true } as EmsInput)).toEqual(decideEms(input));
});
