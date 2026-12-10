import { describe, expect, it } from "vitest";
import { batteryReported, minPowerConfirmed, validateStationSetup, type StationSetupInput } from "../../../supabase/functions/_shared/stationSetup";
import type { EmsSchedule, ScheduleWindow } from "../../../supabase/functions/_shared/storageEms";
import { hiddenRegisterGroups, stationEnergySections } from "../chargePointConnection";
import { buildStationSetupForm, scheduleDayRows, stationSetupBody, stationSetupInput, withBattery } from "../stationEnergySetup";

const NOW = new Date("2026-12-09T12:00:00Z");
const fresh = "2026-12-09T11:55:00Z";
const stale = "2026-12-09T11:40:00Z";

const win = (p: Partial<ScheduleWindow> = {}): ScheduleWindow => ({ start: "10:00", end: "14:00", days: [], mode: "grid_charge", power_mode: "max", power_kw: null, target_soc_pct: 90, ...p });
const NIGHT = win({ start: "22:00", end: "08:00", mode: "zero_grid" });
const sched = (windows: ScheduleWindow[] = [NIGHT], default_mode: EmsSchedule["default_mode"] = "idle"): EmsSchedule => ({ default_mode, windows });

const base = (patch: Partial<StationSetupInput> = {}, ems: Partial<StationSetupInput["ems"]> = {}): StationSetupInput => ({
  source: "loxone", integrationId: "ms-1", setpointControlUuid: "uuid-1200", refMeterId: "meter-1",
  zeroBufferKw: 2, hasLocation: true, minSocPct: 10,
  ems: { hasBattery: true, houseFuseA: 63, stationLimitA: 63, marginKw: 2, priority: "storage", schedule: sched(), pvBufferKw: 0.5, pvMinKw: 5, ...ems },
  ...patch,
});
const noSoc = { pct: null, updatedAt: null };
const station = { hasBattery: false, schedule: sched([], "grid_max") };

describe("Abschnitte der Energiemanagement-Seite", () => {
  it("OCPP endet nach der Datenquelle", () => {
    expect(stationEnergySections({ dataSource: "ocpp", hasBattery: true })).toEqual(["source"]);
  });
  it("Modbus mit Speicher: PV-Überschuss sitzt im Bereich „Energiemanagement Speicher“, kein eigener Schritt mehr", () => {
    expect(stationEnergySections({ dataSource: "loxone", hasBattery: true })).toEqual([
      "source", "miniserver", "powerSensors", "energySensor", "limits", "battery", "priority", "storage", "registers", "history",
    ]);
  });
  it("Modbus ohne Speicher: verkürzter Wochenplan und Karte „Regelung“ statt Vorrang und Speicher-Bereich", () => {
    expect(stationEnergySections({ dataSource: "loxone", hasBattery: false })).toEqual([
      "source", "miniserver", "powerSensors", "energySensor", "limits", "battery", "pv", "mode", "registers", "history",
    ]);
  });
  it("ohne Speicher entfallen die Registergruppen Batterie und Wechselrichter", () => {
    expect(hiddenRegisterGroups(false)).toEqual(["battery", "inverter"]);
    expect(hiddenRegisterGroups(true)).toEqual([]);
  });
});

describe("Speicher-Schalter und Akkuschutz", () => {
  it("aktueller Ladestand aus Register 1004 meldet einen Akku, ein alter oder fehlender nicht", () => {
    expect(batteryReported(50, fresh, NOW)).toBe(true);
    expect(batteryReported(50, stale, NOW)).toBe(false);
    expect(batteryReported(null, fresh, NOW)).toBe(false);
    expect(batteryReported(0, fresh, NOW)).toBe(false);
  });
  it("„ohne Speicher“ ist gesperrt, solange die Station einen Akku meldet", () => {
    expect(validateStationSetup(base({}, station), { pct: 50, updatedAt: fresh }, NOW)).toContain("battery_reported");
    expect(validateStationSetup(base({}, station), { pct: 50, updatedAt: stale }, NOW)).toEqual([]);
    expect(validateStationSetup(base({}, station), noSoc, NOW)).toEqual([]);
  });
  it("mit Speicher sperrt ein gemeldeter Akku nichts", () => {
    expect(validateStationSetup(base(), { pct: 50, updatedAt: fresh }, NOW)).toEqual([]);
  });
  it("der Mindest-Ladestand ist nur von 10 % bis 100 % speicherbar", () => {
    expect(validateStationSetup(base({ minSocPct: 9 }), noSoc, NOW)).toContain("min_soc_invalid");
    expect(validateStationSetup(base({ minSocPct: 101 }), noSoc, NOW)).toContain("min_soc_invalid");
    expect(validateStationSetup(base({ minSocPct: 100 }), noSoc, NOW)).toEqual([]);
  });
});

describe("Pflichtangaben der Abfolge", () => {
  it("OCPP braucht keine weiteren Angaben", () => {
    expect(validateStationSetup(base({ source: "ocpp", integrationId: null, refMeterId: null }, { schedule: sched([], "pv_surplus"), houseFuseA: null }), noSoc, NOW)).toEqual([]);
  });
  it("Modbus braucht einen Miniserver", () => {
    expect(validateStationSetup(base({ integrationId: null }), noSoc, NOW)).toContain("miniserver_required");
  });
  it("jede ladende Betriebsart braucht Sollwert-Eingang, Sicherungen und Zähler am Hausanschluss", () => {
    for (const schedule of [sched([], "pv_surplus"), sched([win()])]) {
      const e = validateStationSetup(base({ setpointControlUuid: " ", refMeterId: null }, { schedule, houseFuseA: null }), noSoc, NOW);
      expect(e).toEqual(expect.arrayContaining(["setpoint_input_required", "limits_required", "ref_meter_required"]));
    }
  });
  it("Nullregelung im Plan braucht ihren Puffer, PV-Überschuss Puffer und Mindest-Überschuss", () => {
    expect(validateStationSetup(base({ zeroBufferKw: null }), noSoc, NOW)).toContain("zero_buffer_invalid");
    expect(validateStationSetup(base({ zeroBufferKw: null }, { schedule: sched([]) }), noSoc, NOW)).toEqual([]);
    expect(validateStationSetup(base({}, { schedule: sched([NIGHT], "pv_surplus"), pvMinKw: 4 }), noSoc, NOW)).toContain("pv_min_invalid");
  });
  it("Batterie laden und PV-Überschuss sind gemeinsam speicherbar, sich überschneidende Fenster nicht", () => {
    const pv = win({ start: "14:00", end: "18:00", mode: "pv_surplus" });
    expect(validateStationSetup(base({}, { schedule: sched([NIGHT, win(), pv]) }), noSoc, NOW)).toEqual([]);
    expect(validateStationSetup(base({}, { schedule: sched([NIGHT, win(), { ...pv, start: "13:00" }]) }), noSoc, NOW)).toContain("plan_windows_overlap");
  });
  it("eine Hausanschluss-Sicherung braucht einen Standort", () => {
    expect(validateStationSetup(base({ hasLocation: false }), noSoc, NOW)).toContain("location_required");
  });
});

describe("Formular und Anfrage", () => {
  const stored = {
    has_battery: true, zero_buffer_kw: 2, min_soc_pct: 10, ems_pv_buffer_kw: 1.5, ems_pv_min_kw: 8, ems_priority: "vehicle",
    ems_schedule: { default_mode: "pv_surplus", windows: [{ start: "22:00", end: "06:00", days: [], mode: "zero_grid" }, { start: "06:00", end: "09:00", days: [1, 2], mode: "grid_charge", power_mode: "fixed", power_kw: 7.5, target_soc_pct: 70 }] },
  };
  it("Mindestleistung: gespeicherter Wert im Formular, Anfrage mit Wert und Bestätigung", () => {
    const f = buildStationSetupForm({ data_source: "loxone" }, { ...stored, min_setpoint_kw: 3 }, 63);
    expect([f.minSetpointKw, f.minConfirmed]).toEqual(["3", false]);
    expect(buildStationSetupForm({ data_source: "loxone" }, null, 63).minSetpointKw).toBe("5");
    expect(stationSetupBody("cp-1", { ...f, minSetpointKw: "2,5", minConfirmed: true })).toMatchObject({ minSetpointKw: 2.5, minConfirmed: true });
    expect(stationSetupBody("cp-1", withBattery(f, false))).not.toHaveProperty("minSetpointKw");
  });
  it("Mindestleistung unter 5 kW braucht die Bestätigung – außer der Wert ist unverändert, bestätigt und der Schutz nicht aktiv", () => {
    const f = { ...buildStationSetupForm({ data_source: "loxone", loxone_integration_id: "ms-1" }, { ...stored, setpoint_control_uuid: "u", zero_ref_meter_id: "m", station_limit_a: 63, min_setpoint_kw: 3 }, 63) };
    const errs = (form: typeof f, ctx: Parameters<typeof stationSetupInput>[2]) => validateStationSetup(stationSetupInput(form, true, ctx), noSoc, NOW);
    const ctx = { limitKw: 30, storedMinKw: 3, confirmedAt: null, guardSince: null };
    expect(errs(f, ctx)).toEqual(["min_power_confirm_required"]);
    expect(errs({ ...f, minConfirmed: true }, ctx)).toEqual([]);
    expect(errs(f, { ...ctx, confirmedAt: fresh })).toEqual([]);
    // Geänderter Wert oder aktiver Schutz verlangen die Bestätigung erneut.
    expect(errs({ ...f, minSetpointKw: "2" }, { ...ctx, confirmedAt: fresh })).toEqual(["min_power_confirm_required"]);
    expect(errs(f, { ...ctx, confirmedAt: fresh, guardSince: fresh })).toEqual(["min_power_confirm_required"]);
    expect(errs({ ...f, minSetpointKw: "1,9", minConfirmed: true }, ctx)).toEqual(["min_power_invalid"]);
    expect(errs({ ...f, minSetpointKw: "31" }, ctx)).toContain("min_power_above_limit");
    expect(errs({ ...f, minSetpointKw: "31" }, { ...ctx, limitKw: null })).not.toContain("min_power_above_limit");
    expect(minPowerConfirmed({ minKw: 5, checked: false, storedMinKw: null, storedConfirmedAt: null, guardSince: null })).toBe(true);
  });
  it("liest den gespeicherten Wochenplan; mit Speicher wird als Grundeinstellung immer „Ruhe“ gesendet", () => {
    const f = buildStationSetupForm({ data_source: "loxone" }, stored, 63);
    expect(f.schedule.windows[1]).toMatchObject({ mode: "grid_charge", power_kw: "7,5", target_soc_pct: "70", days: [1, 2] });
    expect([f.pvBufferKw, f.pvMinKw]).toEqual(["1,5", "8"]);
    const body = stationSetupBody("cp-1", f);
    // Die nicht umgewandelte Grundeinstellung bleibt im Formular sichtbar (Hinweis), gespeichert wird „Ruhe“.
    expect(f.schedule.default_mode).toBe("pv_surplus");
    expect(body.schedule).toEqual({ default_mode: "idle", windows: [
      { start: "22:00", end: "06:00", days: [], mode: "zero_grid", power_mode: "fixed", power_kw: null, target_soc_pct: 100 },
      { start: "06:00", end: "09:00", days: [1, 2], mode: "grid_charge", power_mode: "fixed", power_kw: 7.5, target_soc_pct: 70 },
    ] });
    expect(body).toMatchObject({ pvBufferKw: 1.5, pvMinKw: 8, priority: "vehicle", zeroBufferKw: 2 });
    expect(body).not.toHaveProperty("zeroEnabled");
    expect(body).not.toHaveProperty("plan");
  });
  it("ohne gespeicherten Wochenplan gilt die Übernahme der alten Einstellungen", () => {
    const f = buildStationSetupForm({ data_source: "loxone" }, {
      has_battery: true, zero_grid_enabled: true, zero_schedule_mode: "window", zero_window_start: "22:00:00", zero_window_end: "06:00:00", ems_pv_surplus: false,
      ems_charge_plan: { enabled: true, windows: [{ start: "06:00", end: "22:00", days: [] }], power_mode: "max", power_kw: 10, target_soc_pct: 70 },
    }, null);
    expect(f.schedule.default_mode).toBe("idle");
    expect(f.schedule.windows.map((w) => [w.start, w.end, w.mode, w.power_mode, w.target_soc_pct])).toEqual([
      ["22:00", "06:00", "zero_grid", "fixed", "100"], ["06:00", "22:00", "grid_charge", "max", "70"],
    ]);
  });
  it("eine neue Station startet mit Nullregelung als Grundeinstellung und dem Mindest-Überschuss 5 kW", () => {
    const f = buildStationSetupForm({ data_source: "loxone" }, null, null);
    expect(f.schedule).toEqual({ default_mode: "zero_grid", windows: [] });
    expect(f.pvMinKw).toBe("5");
  });
  it("der Schalter „ohne Speicher“ behält nur PV-Fenster und stellt auf „maximal verfügbar“", () => {
    const f = withBattery(buildStationSetupForm({ data_source: "loxone" }, { ...stored, ems_schedule: { default_mode: "zero_grid", windows: [...stored.ems_schedule.windows, { start: "10:00", end: "15:00", days: [6, 7], mode: "pv_surplus" }] } }, 63), false);
    expect(f.hasBattery).toBe(false);
    expect(f.schedule.default_mode).toBe("grid_max");
    expect(f.schedule.windows.map((w) => w.mode)).toEqual(["pv_surplus"]);
    expect(stationSetupBody("cp-1", f).priority).toBe("storage");
  });
  it("die Tagesübersicht verteilt den Tag auf Zeitfenster und Grundeinstellung", () => {
    const rows = scheduleDayRows(sched([NIGHT, win()], "pv_surplus"), 3);
    expect(rows.zero_grid).toEqual([[0, 480], [1320, 1440]]);
    expect(rows.grid_charge).toEqual([[600, 840]]);
    expect(rows.pv_surplus).toEqual([[480, 600], [840, 1320]]);
  });
});

describe("Einzelphasen-Messung am Hausanschluss", () => {
  it("Speichern ohne alle drei Phasenleistungen wird abgelehnt; Strom/Spannung nur vollständig", () => {
    expect(validateStationSetup(base({}, { houseMeasureMode: "phase", housePhaseBindings: { p_l1: "a", p_l2: "b" } }), noSoc, NOW)).toContain("phase_power_required");
    expect(validateStationSetup(base({}, { houseMeasureMode: "phase", housePhaseBindings: { p_l1: "a", p_l2: "b", p_l3: "c", u_l1: "u" } }), noSoc, NOW)).toContain("phase_optional_incomplete");
    expect(validateStationSetup(base({}, { houseMeasureMode: "phase", housePhaseBindings: { p_l1: "a", p_l2: "b", p_l3: "c" } }), noSoc, NOW)).toEqual([]);
    expect(validateStationSetup(base({}, { houseMeasureMode: "total", housePhaseBindings: {} }), noSoc, NOW)).toEqual([]);
  });
  it("Formular: bestehende Stationen starten mit Gesamtleistung; die Anfrage sendet Messart und Zuordnung ohne leere Felder", () => {
    const form = buildStationSetupForm({ data_source: "loxone", loxone_integration_id: "ms-1" }, { has_battery: true }, 63);
    expect(form.houseMeasureMode).toBe("total");
    const body = stationSetupBody("cp-1", { ...form, houseMeasureMode: "phase", housePhase: { ...form.housePhase, p_l1: "a", p_l2: "b", p_l3: "c" } });
    expect(body).toMatchObject({ houseMeasureMode: "phase", housePhaseBindings: { p_l1: "a", p_l2: "b", p_l3: "c" } });
    const stored = buildStationSetupForm({ data_source: "loxone" }, { house_measure_mode: "phase", house_phase_bindings: { p_l1: "a" } }, 63);
    expect(stored).toMatchObject({ houseMeasureMode: "phase", housePhase: { p_l1: "a", p_l2: "" } });
  });
});
