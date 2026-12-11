import { describe, expect, it } from "vitest";
import { staticGridKw, stationPhasesFromSensors } from "../../../supabase/functions/_shared/staticLimit";
import {
  availableGridKw, decideEms, needsFastRun, validateEmsSettings,
  type EmsInput, type EmsSchedule, type EmsSettings, type ScheduleMode, type ScheduleWindow,
} from "../../../supabase/functions/_shared/storageEms";
import { validateStationSetup } from "../../../supabase/functions/_shared/stationSetup";
import { buildStationSetupForm, stationSetupBody, stationSetupInput, withLoadMode } from "../stationEnergySetup";

const win = (p: Partial<ScheduleWindow> = {}): ScheduleWindow => ({
  start: "10:00", end: "14:00", days: [], mode: "grid_charge", power_mode: "max", power_kw: null, target_soc_pct: 90, ...p,
});
const sched = (windows: ScheduleWindow[] = [], default_mode: ScheduleMode = "idle"): EmsSchedule => ({ default_mode, windows });
/** Sicherungen 63 A (43,6 kW), Reserve 2 kW → fester Höchstwert 41,6 kW; Mittwoch 12:00 im Fenster „Batterie laden“. */
const FUSES = { houseFuseA: 63, stationLimitA: 63, marginKw: 2 };
const base = (p: Partial<EmsInput> = {}): EmsInput => ({
  gridKw: null, currentSetpointKw: 0, bufferKw: 2, minKw: 5, maxChargeKw: 60, maxDischargeKw: 30, socPct: 50, minSocPct: 10,
  nowMinutes: 12 * 60, weekday: 3, heartbeatOk: true, hasBattery: true, vehicleCharging: false, priority: "storage",
  schedule: sched([win()]), pvBufferKw: 2, pvMinKw: 5, ...FUSES, loadMode: "static", stationMeasuredKw: 0, ...p,
});

describe("Statisches Lastmanagement – Grenze nach Gesamtleistung", () => {
  it("Grenze = Absicherung − Reserve", () => {
    expect(staticGridKw({ ...FUSES, currentSetpointKw: 0, stationMeasuredKw: 0 })).toMatchObject({ capKw: 41.6, fixedKw: 41.6, by: "static_fuse", status: "ok" });
    // Die kleinere der beiden Sicherungen gilt.
    expect(staticGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, currentSetpointKw: 0, stationMeasuredKw: 0 })).toMatchObject({ capKw: 41.6, by: "station_limit" });
  });
  it("Station über der Grenze → Sollwert sinkt um den Mehrbezug", () => {
    // Gesendet 41,6 kW, die Station bezieht 46 kW: 4,4 kW mehr als der Sollwert.
    expect(staticGridKw({ ...FUSES, currentSetpointKw: 41.6, stationMeasuredKw: 46 })).toMatchObject({ capKw: 37.2, status: "ok" });
    expect(decideEms(base({ currentSetpointKw: 41.6, stationMeasuredKw: 46 }))).toMatchObject({ setpointKw: 37.2, limiting: "static_fuse", mode: "charge_plan" });
  });
  it("Bezug unter dem Sollwert hebt die Grenze nie über den festen Höchstwert", () => {
    expect(staticGridKw({ ...FUSES, currentSetpointKw: 30, stationMeasuredKw: 5 })?.capKw).toBe(41.6);
  });
  it("ohne eingetragene Sicherungen gibt es keine Grenze und kein Netzladen", () => {
    expect(staticGridKw({ houseFuseA: null, stationLimitA: 63, marginKw: 2, currentSetpointKw: 0 })).toBeNull();
    expect(decideEms(base({ houseFuseA: null }))).toMatchObject({ setpointKw: 0, state: "limits_missing" });
  });
});

describe("Statisches Lastmanagement – Grenze nach L1/L2/L3", () => {
  const phases = (a: number[], v = 230) => a.map((currentA) => ({ currentA, voltageV: v }));
  it("Schieflast 58/6/6 A begrenzt nach der höchsten Phase", () => {
    const total = staticGridKw({ ...FUSES, currentSetpointKw: 15, stationMeasuredKw: 16 });
    const r = staticGridKw({ ...FUSES, currentSetpointKw: 15, stationMeasuredKw: 16, stationPhases: phases([58, 6, 6]) });
    // Erlaubt 63 A − 2,9 A Reserve = 60,1 A; L1 liegt 36,3 A über dem Sollwert-Anteil (21,7 A) → 3 × 23,8 A × 230 V ≈ 16,4 kW.
    expect(r).toMatchObject({ by: "static_l1", status: "ok", loadA: [58, 6, 6] });
    expect(r!.capKw).toBeCloseTo(16.4, 1);
    expect(r!.capKw).toBeLessThan(total!.capKw);
  });
  it("ist nie großzügiger als die kW-Rechnung", () => {
    for (const a of [[0, 0, 0], [20, 20, 20], [58, 6, 6], [63, 63, 63]]) {
      for (const measured of [0, 20, 46]) {
        const kw = staticGridKw({ ...FUSES, currentSetpointKw: 20, stationMeasuredKw: measured })!.capKw;
        const ph = staticGridKw({ ...FUSES, currentSetpointKw: 20, stationMeasuredKw: measured, stationPhases: phases(a) })!.capKw;
        expect(ph).toBeLessThanOrEqual(kw);
      }
    }
  });
  it("Ströme ohne Vorzeichen gelten als Bezug; unplausible Spannung → Nennspannung", () => {
    const sensors = [1, 2, 3].flatMap((n) => [{ id: `i${n}`, rawValue: -10 * n, status: "ok" }, { id: `u${n}`, rawValue: n === 1 ? 0 : 231, status: "ok" }]) as any;
    const bindings = Object.fromEntries([1, 2, 3].flatMap((n) => [[`phase${n}_current_a`, `i${n}`], [`phase${n}_voltage_v`, `u${n}`]]));
    const read = stationPhasesFromSensors(bindings, sensors);
    expect(read.map((p) => p.currentA)).toEqual([10, 20, 30]);
    expect(staticGridKw({ ...FUSES, currentSetpointKw: 0, stationMeasuredKw: 0, stationPhases: read })).toMatchObject({ by: "static_l3", status: "ok" });
  });
});

describe("Statisches Lastmanagement – fehlende Werte", () => {
  it("fehlende Stationswerte → fester Höchstwert bleibt, Hinweis, kein 0 kW", () => {
    expect(staticGridKw({ ...FUSES, currentSetpointKw: 30, stationMeasuredKw: null })).toMatchObject({ capKw: 41.6, status: "station_missing" });
    expect(staticGridKw({ ...FUSES, currentSetpointKw: 30, stationMeasuredKw: 30, stationPhases: null })).toMatchObject({ capKw: 41.6, status: "station_missing" });
    expect(decideEms(base({ stationMeasuredKw: null }))).toMatchObject({ setpointKw: 41.6, staticStatus: "station_missing", state: "charge_plan" });
  });
  it("ausbleibender Heartbeat → 0 kW wie heute", () => {
    expect(decideEms(base({ heartbeatOk: false }))).toMatchObject({ setpointKw: 0, state: "heartbeat_off" });
  });
  it("Fahrzeug lädt ohne Speicher: maximale Netzleistung bis zum festen Höchstwert, ohne Zählerwert", () => {
    expect(decideEms(base({ hasBattery: false, vehicleCharging: true, schedule: sched([], "grid_max") }))).toMatchObject({ setpointKw: 41.6, state: "vehicle_priority" });
  });
  it("Betriebsarten, die einen Zähler brauchen, senden statisch 0 kW", () => {
    for (const mode of ["zero_grid", "pv_zero_grid", "pv_surplus"] as const) {
      expect(decideEms(base({ schedule: sched([win({ mode })]) }))).toMatchObject({ setpointKw: 0, state: "static_needs_meter", limiting: "static_needs_meter" });
    }
  });
  it("§ 14a begrenzt auch statisch: der kleinere Wert gilt", () => {
    expect(availableGridKw({ ...FUSES, gridKw: null, currentSetpointKw: 0, loadMode: "static", stationMeasuredKw: 0, curtailmentKw: 4.2 })).toMatchObject({ capKw: 4.2, by: "curtailment" });
  });
  it("Sofort-Lauf: Station über der Grenze löst einen Regellauf aus", () => {
    const cap = availableGridKw({ ...FUSES, gridKw: null, currentSetpointKw: 41.6, loadMode: "static", stationMeasuredKw: 46 });
    expect(needsFastRun({ vehicleCharging: false, storedVehicleCharging: false, lastSetpointKw: 41.6, cap })).toBe("over_limit");
  });
});

describe("Dynamisch bleibt unverändert", () => {
  const dyn = { houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 60, currentSetpointKw: 30 };
  it("gleiche Ergebnisse mit und ohne Angabe des Modus", () => {
    expect(availableGridKw({ ...dyn, loadMode: "dynamic" })).toEqual(availableGridKw(dyn));
    expect(availableGridKw(dyn)).toMatchObject({ capKw: 37.2, by: "house_fuse" });
    // Ohne Zählerwert weiterhin 0 kW.
    expect(availableGridKw({ ...dyn, gridKw: null, loadMode: "dynamic" })).toMatchObject({ capKw: 0, by: "house_fuse" });
    expect(decideEms(base({ loadMode: "dynamic" }))).toMatchObject({ setpointKw: 0, state: "no_data", staticStatus: null });
  });
});

describe("Speichern", () => {
  const settings = (p: Partial<EmsSettings> = {}): EmsSettings => ({
    hasBattery: true, ...FUSES, priority: "storage", schedule: sched([win()]), pvBufferKw: 0.5, pvMinKw: 5, loadMode: "static", ...p,
  });
  it("statisch ohne Zähler erlaubt, dynamisch verlangt ihn weiter", () => {
    expect(validateEmsSettings(settings(), { hasRefMeter: false })).toEqual([]);
    expect(validateEmsSettings(settings({ loadMode: "dynamic" }), { hasRefMeter: false })).toContain("ref_meter_required");
  });
  it("statisch mit Nullregelung, PV-Überschuss oder PV-Konto wird abgelehnt", () => {
    for (const mode of ["zero_grid", "pv_surplus"] as const) {
      expect(validateEmsSettings(settings({ schedule: sched([win({ mode })]) }), { hasRefMeter: false })).toContain("static_mode_needs_meter");
    }
    expect(validateEmsSettings(settings({ pvCredit: { enabled: true, validityHours: null, capacityKwh: 100, efficiencyPct: 90 } }), { hasRefMeter: false })).toContain("static_mode_needs_meter");
  });
  it("statisch nach L1/L2/L3 braucht keine Zuordnung am Hausanschluss", () => {
    expect(validateEmsSettings(settings({ houseMeasureMode: "phase", housePhaseBindings: {} }), { hasRefMeter: false })).toEqual([]);
  });
  it("Umschalten entfernt die gesperrten Zeitfenster und das PV-Konto; die Anfrage trägt den Modus", () => {
    const form = buildStationSetupForm({ data_source: "loxone", loxone_integration_id: "ms" }, {
      has_battery: true, station_limit_a: 63, pv_credit_enabled: true, capacity_kwh: 100,
      ems_schedule: sched([win(), win({ start: "22:00", end: "06:00", mode: "zero_grid" })]),
    }, 63);
    expect(form.loadMode).toBe("dynamic");
    const s = withLoadMode(form, "static");
    expect(s.schedule.windows.map((w) => w.mode)).toEqual(["grid_charge"]);
    expect(s.pvCreditEnabled).toBe(false);
    expect(stationSetupBody("cp", s).loadManagementMode).toBe("static");
    expect(validateStationSetup({ ...stationSetupInput(s, true), setpointControlUuid: "u" }, { pct: null, updatedAt: null })).not.toContain("static_mode_needs_meter");
    // Ohne Speicher gilt statt „PV-Überschuss“ die maximale Netzleistung.
    const station = withLoadMode({ ...form, hasBattery: false, schedule: { default_mode: "pv_surplus", windows: [] } }, "static");
    expect(station.schedule.default_mode).toBe("grid_max");
    expect(buildStationSetupForm({ data_source: "loxone" }, { load_management_mode: "static" }, 63).loadMode).toBe("static");
  });
});
