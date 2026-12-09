import { describe, expect, it } from "vitest";
import { batteryReported, validateStationSetup, type StationSetupInput } from "../../../supabase/functions/_shared/stationSetup";
import { hiddenRegisterGroups, stationEnergySections } from "../chargePointConnection";

const NOW = new Date("2026-12-09T12:00:00Z");
const fresh = "2026-12-09T11:55:00Z";
const stale = "2026-12-09T11:40:00Z";

const base = (patch: Partial<StationSetupInput> = {}, ems: Partial<StationSetupInput["ems"]> = {}): StationSetupInput => ({
  source: "loxone", integrationId: "ms-1", setpointControlUuid: "uuid-1200", refMeterId: "meter-1",
  zeroScheduleMode: "window", zeroWindowStart: "22:00", zeroWindowEnd: "08:00", hasLocation: true, minSocPct: 10, zeroEnabled: true,
  ems: {
    hasBattery: true, houseFuseA: 63, stationLimitA: 63, marginKw: 2, pvSurplus: false, priority: "storage",
    plan: { enabled: false, windows: [], power_mode: "fixed", power_kw: null, target_soc_pct: 100 }, ...ems,
  },
  ...patch,
});
const noSoc = { pct: null, updatedAt: null };

describe("Abschnitte der Energiemanagement-Seite", () => {
  it("OCPP endet nach der Datenquelle", () => {
    expect(stationEnergySections({ dataSource: "ocpp", hasBattery: true })).toEqual(["source"]);
  });
  it("Modbus mit Speicher zeigt die ganze Abfolge in fester Reihenfolge", () => {
    expect(stationEnergySections({ dataSource: "loxone", hasBattery: true })).toEqual([
      "source", "miniserver", "powerSensors", "energySensor", "limits", "battery", "pv", "priority", "storage", "registers", "history",
    ]);
  });
  it("Modbus ohne Speicher blendet Vorrang und Speicher-Bereich aus, Leistungsbegrenzung und PV bleiben", () => {
    const s = stationEnergySections({ dataSource: "loxone", hasBattery: false });
    expect(s).not.toContain("priority");
    expect(s).not.toContain("storage");
    expect(s).toEqual(expect.arrayContaining(["limits", "pv", "mode", "registers", "history"]));
  });
  it("ohne Speicher entfallen die Registergruppen Batterie und Wechselrichter", () => {
    expect(hiddenRegisterGroups(false)).toEqual(["battery", "inverter"]);
    expect(hiddenRegisterGroups(true)).toEqual([]);
  });
});

describe("Speicher-Schalter und Akkuschutz", () => {
  it("aktueller Ladestand aus Register 1004 meldet einen Akku", () => {
    expect(batteryReported(50, fresh, NOW)).toBe(true);
  });
  it("alter oder fehlender Ladestand meldet keinen Akku", () => {
    expect(batteryReported(50, stale, NOW)).toBe(false);
    expect(batteryReported(null, fresh, NOW)).toBe(false);
    expect(batteryReported(0, fresh, NOW)).toBe(false);
  });
  it("„ohne Speicher“ ist gesperrt, solange die Station einen Akku meldet", () => {
    expect(validateStationSetup(base({}, { hasBattery: false }), { pct: 50, updatedAt: fresh }, NOW)).toContain("battery_reported");
  });
  it("„ohne Speicher“ ist speicherbar, wenn kein aktueller Ladestand vorliegt", () => {
    expect(validateStationSetup(base({}, { hasBattery: false }), { pct: 50, updatedAt: stale }, NOW)).toEqual([]);
    expect(validateStationSetup(base({}, { hasBattery: false }), noSoc, NOW)).toEqual([]);
  });
  it("mit Speicher sperrt ein gemeldeter Akku nichts", () => {
    expect(validateStationSetup(base(), { pct: 50, updatedAt: fresh }, NOW)).toEqual([]);
  });
});

describe("Pflichtangaben der Abfolge", () => {
  it("OCPP braucht keine weiteren Angaben", () => {
    expect(validateStationSetup(base({ source: "ocpp", integrationId: null, refMeterId: null }, { pvSurplus: true, houseFuseA: null }), noSoc, NOW)).toEqual([]);
  });
  it("Modbus braucht einen Miniserver", () => {
    expect(validateStationSetup(base({ integrationId: null }), noSoc, NOW)).toContain("miniserver_required");
  });
  it("PV-Überschussladen braucht Sollwert-Eingang, Sicherungen und Zähler am Hausanschluss", () => {
    const e = validateStationSetup(base({ setpointControlUuid: " ", refMeterId: null }, { pvSurplus: true, houseFuseA: null }), noSoc, NOW);
    expect(e).toEqual(expect.arrayContaining(["setpoint_input_required", "limits_required", "ref_meter_required"]));
  });
  it("ein Zeitfenster der Nullregelung mit gleicher Start- und Endzeit ist ungültig", () => {
    expect(validateStationSetup(base({ zeroWindowStart: "08:00", zeroWindowEnd: "08:00" }), noSoc, NOW)).toContain("zero_window_invalid");
  });
  it("Ladeplan und PV-Überschussladen bleiben gegenseitig gesperrt", () => {
    const plan = { enabled: true, windows: [{ start: "10:00", end: "14:00" }], power_mode: "max" as const, power_kw: null, target_soc_pct: 90 };
    expect(validateStationSetup(base({}, { plan, pvSurplus: true }), noSoc, NOW)).toContain("plan_pv_exclusive");
  });
  it("eine Hausanschluss-Sicherung braucht einen Standort", () => {
    expect(validateStationSetup(base({ hasLocation: false }), noSoc, NOW)).toContain("location_required");
  });
});

import { buildStationSetupForm, stationSetupBody } from "../stationEnergySetup";

describe("Nullregelung getrennt ein- und ausschaltbar", () => {
  const plan = { enabled: true, windows: [{ start: "23:00", end: "05:00" }], power_mode: "fixed" as const, power_kw: 10, target_soc_pct: 90 };
  it("eingeschaltet: ein Ladeplan-Fenster im Zeitfenster der Nullregelung ist gesperrt", () => {
    expect(validateStationSetup(base({ zeroScheduleMode: "window" }, { plan }), noSoc, NOW)).toContain("plan_overlaps_zero");
  });
  it("ausgeschaltet: derselbe Ladeplan ist speicherbar und ein ungültiges Zeitfenster stört nicht", () => {
    expect(validateStationSetup(base({ zeroEnabled: false, zeroScheduleMode: "window", zeroWindowStart: "08:00", zeroWindowEnd: "08:00" }, { plan }), noSoc, NOW)).toEqual([]);
  });
  it("die Anfrage überträgt den Schalter", () => {
    const f = buildStationSetupForm({ data_source: "loxone" }, null, null);
    expect(f.zeroEnabled).toBe(true);
    expect(stationSetupBody("cp-1", { ...f, zeroEnabled: false }).zeroEnabled).toBe(false);
    expect(buildStationSetupForm({ data_source: "loxone" }, { zero_grid_enabled: false } as any, null).zeroEnabled).toBe(false);
  });
});

describe("Mindest-Ladestand des Akkus", () => {
  it("ist nur von 10 % bis 100 % speicherbar", () => {
    expect(validateStationSetup(base({ minSocPct: 9 }), noSoc, NOW)).toContain("min_soc_invalid");
    expect(validateStationSetup(base({ minSocPct: 101 }), noSoc, NOW)).toContain("min_soc_invalid");
    expect(validateStationSetup(base({ minSocPct: null }), noSoc, NOW)).toContain("min_soc_invalid");
    expect(validateStationSetup(base({ minSocPct: 10 }), noSoc, NOW)).toEqual([]);
    expect(validateStationSetup(base({ minSocPct: 100 }), noSoc, NOW)).toEqual([]);
  });
  it("gilt nicht für eine Station ohne Speicher", () => {
    expect(validateStationSetup(base({ minSocPct: 5 }, { hasBattery: false }), noSoc, NOW)).toEqual([]);
  });
  it("die Anfrage begrenzt den Wert auf 10 bis 100", () => {
    const f = buildStationSetupForm({ data_source: "loxone" }, null, null);
    expect(stationSetupBody("cp-1", { ...f, minSocPct: "3" }).minSocPct).toBe(10);
    expect(stationSetupBody("cp-1", { ...f, minSocPct: "250" }).minSocPct).toBe(100);
  });
});

describe("Anfrage der Stations-Einrichtung", () => {
  const storage = {
    setpoint_integration_id: "ms-1", setpoint_control_uuid: " in-1200 ", heartbeat_control_uuid: "in-1204", heartbeat_mode: "counter",
    zero_ref_meter_id: "meter-1", zero_schedule_mode: "window", zero_window_start: "22:00:00", zero_window_end: "08:00:00",
    zero_buffer_kw: 2, min_soc_pct: 10, has_battery: true, station_limit_a: 30, ems_margin_kw: 2, ems_pv_surplus: false, ems_priority: "vehicle",
    ems_charge_plan: { enabled: true, windows: [{ start: "10:00", end: "14:00" }], power_mode: "fixed", power_kw: 7.5, target_soc_pct: 90 },
    register_bindings: { soc_pct: "s-1004", cp_a_status: "" },
  };
  const cp = { data_source: "loxone", loxone_integration_id: "ms-1", loxone_bindings: { power_sensor_id: "p-1", power_kind: "grid" } };

  it("übernimmt gespeicherte Werte unverändert", () => {
    const body = stationSetupBody("cp-1", buildStationSetupForm(cp, storage, 30));
    expect(body).toMatchObject({
      action: "station_setup", chargePointId: "cp-1", source: "loxone", integrationId: "ms-1",
      bindings: { power_sensor_id: "p-1", power_kind: "grid" },
      setpointControlUuid: "in-1200", heartbeatControlUuid: "in-1204", heartbeatMode: "counter", refMeterId: "meter-1",
      zeroScheduleMode: "window", zeroWindowStart: "22:00", zeroWindowEnd: "08:00", zeroBufferKw: 2, minSocPct: 10,
      registerBindings: { soc_pct: "s-1004" },
      hasBattery: true, houseFuseA: 30, stationLimitA: 30, marginKw: 2, pvSurplus: false, priority: "vehicle",
    });
    expect(body.plan).toMatchObject({ enabled: true, power_kw: 7.5, target_soc_pct: 90 });
  });
  it("ohne Speicher werden Ladeplan und Fahrzeugvorrang nicht mitgespeichert, die Zeiten bleiben erhalten", () => {
    const body = stationSetupBody("cp-1", { ...buildStationSetupForm(cp, storage, 30), hasBattery: false });
    expect(body.hasBattery).toBe(false);
    expect(body.plan.enabled).toBe(false);
    expect(body.plan.windows).toMatchObject([{ start: "10:00", end: "14:00" }]);
    expect(body.priority).toBe("storage");
    expect(body.zeroWindowStart).toBe("22:00");
  });
});
