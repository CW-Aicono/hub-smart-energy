import { describe, expect, it } from "vitest";
import {
  allocatePv, availableChargingModes, cheapChargingApplies, connectorChargingW, connectorPowerW, effectiveChargingMode,
  effectiveMinW, holdAllocation, isConnectorActive, MIN_CHARGE_FLOOR_W, sampleIntervalTooSlow, targetAmps, wToAmps,
  type MeterSample,
} from "../../../supabase/functions/_shared/chargingMode";
import { isOcppControlled } from "../../../supabase/functions/_shared/chargePointControl";
import { computeSurplus } from "../../../supabase/functions/_shared/pvSurplusDecision";

const NOW = Date.parse("2026-12-11T10:00:00Z");
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const sample = (o: Partial<MeterSample>): MeterSample => ({
  connector_id: 1, measurand: "Power.Active.Import", phase: null, unit: "W", value: 0, sampled_at: ago(20), created_at: ago(15), ...o,
});
const conn = (key: string, mode: "pv_surplus_only" | "pv_priority", active = true, maxW = 22000) => ({ key, mode, active, maxW });

describe("Fahrzeug angeschlossen", () => {
  it.each(["Charging", "SuspendedEVSE", "SuspendedEV", "charging", "suspendedevse"])("%s mit offenem Ladevorgang zählt", (status) => {
    expect(isConnectorActive(status, true)).toBe(true);
  });
  it.each(["Available", "Preparing", "Finishing", "Faulted", null])("%s zählt nicht", (status) => {
    expect(isConnectorActive(status, true)).toBe(false);
  });
  it("ohne offenen Ladevorgang kein Wiederstart", () => {
    expect(isConnectorActive("SuspendedEVSE", false)).toBe(false);
  });
});

describe("Ladeleistung aus den Messwerten", () => {
  it("Gesamt- und Phasenwerte gleichzeitig: nur der Gesamtwert, nichts doppelt", () => {
    const s = [sample({ value: 8000 }), sample({ phase: "L1", value: 2700 }), sample({ phase: "L2", value: 2700 }), sample({ phase: "L3", value: 2600 })];
    expect(connectorPowerW(s, 1, NOW)).toBe(8000);
  });
  it("nur Phasenwerte: Summe L1–L3, je Phase der neueste", () => {
    const s = [sample({ phase: "L1", value: 2700 }), sample({ phase: "L1", value: 9999, sampled_at: ago(90), created_at: ago(85) }),
      sample({ phase: "L2-N", value: 2700 }), sample({ phase: "L3", value: 2600 })];
    expect(connectorPowerW(s, 1, NOW)).toBe(8000);
  });
  it("kW-Werte werden umgerechnet", () => {
    expect(connectorPowerW([sample({ value: 7.4, unit: "kW" })], 1, NOW)).toBe(7400);
  });
  it("Uhr der Wallbox falsch: nicht frisch", () => {
    expect(connectorPowerW([sample({ value: 8000, sampled_at: ago(4000), created_at: ago(10) })], 1, NOW)).toBeNull();
    expect(connectorPowerW([sample({ value: 8000, sampled_at: new Date(NOW + 3_600_000).toISOString(), created_at: ago(10) })], 1, NOW)).toBeNull();
  });
  it("alter Eingang oder andere Messgröße: nicht frisch", () => {
    expect(connectorPowerW([sample({ value: 8000, sampled_at: ago(200), created_at: ago(200) })], 1, NOW)).toBeNull();
    expect(connectorPowerW([sample({ value: 8000, measurand: "Power.Offered" })], 1, NOW)).toBeNull();
  });
  it("Zuordnung über die Anschlussnummer", () => {
    const s = [sample({ connector_id: 2, value: 5000 })];
    expect(connectorPowerW(s, 1, NOW)).toBeNull();
    expect(connectorPowerW(s, 2, NOW)).toBe(5000);
  });
  it("pausiert = 0 W, ladend ohne Messwert = unbekannt", () => {
    expect(connectorChargingW("SuspendedEVSE", true, null)).toBe(0);
    expect(connectorChargingW("Charging", true, null)).toBeNull();
    expect(connectorChargingW("Charging", true, 8000)).toBe(8000);
    expect(connectorChargingW("Available", false, 8000)).toBe(0);
  });
});

describe("Überschuss-Rechnung", () => {
  it("Auto lädt 8 kW, Zähler ±0: bleibt bei 8 kW", () => {
    const s = computeSurplus({ gridKw: 0, bufferW: 0, pvChargingW: 8000 });
    expect(s.availableW).toBe(8000);
    const a = allocatePv({ availableW: s.availableW, minW: 4200, priorityMode: "equal_split", connectors: [conn("a", "pv_surplus_only")] });
    expect(a[0]).toEqual({ key: "a", assignedW: 8000, action: "charge" });
  });
  it("ohne Ladeleistung wie bisher: nur die Einspeisung", () => {
    expect(computeSurplus({ gridKw: -6, bufferW: 200 }).availableW).toBe(5800);
    expect(computeSurplus({ gridKw: 3, bufferW: 200 }).availableW).toBe(0);
  });
  it("Netzbezug senkt den Überschuss, Einspeisung erhöht ihn", () => {
    expect(computeSurplus({ gridKw: 2, bufferW: 0, pvChargingW: 8000 }).availableW).toBe(6000);
    expect(computeSurplus({ gridKw: -3, bufferW: 500, pvChargingW: 8000 }).availableW).toBe(10500);
  });
  it("Sofortladen-Anschluss wird nicht dazugezählt", () => {
    // Der Regler summiert nur Anschlüsse im PV-Modus; ein Sofortladen-Anschluss mit 11 kW bleibt außen vor.
    const connectors = [{ mode: "immediate", w: 11000 }, { mode: "pv_surplus_only", w: 5000 }];
    const pvChargingW = connectors.filter((c) => c.mode !== "immediate").reduce((s, c) => s + c.w, 0);
    expect(computeSurplus({ gridKw: 0, bufferW: 0, pvChargingW }).availableW).toBe(5000);
  });
});

describe("Zuteilung", () => {
  it("PV-Überschuss pausiert unter der Mindestleistung, Min + PV lädt mit der Mindestleistung", () => {
    const a = allocatePv({ availableW: 2000, minW: 4200, priorityMode: "equal_split", connectors: [conn("a", "pv_surplus_only")] });
    expect(a[0]).toEqual({ key: "a", assignedW: 0, action: "pause" });
    const b = allocatePv({ availableW: 0, minW: 4200, priorityMode: "equal_split", connectors: [conn("b", "pv_priority")] });
    expect(b[0]).toEqual({ key: "b", assignedW: 4200, action: "charge_min" });
  });
  it("pausiertes Fahrzeug startet wieder, sobald der Überschuss reicht", () => {
    const a = allocatePv({ availableW: 6000, minW: 4200, priorityMode: "equal_split", connectors: [conn("a", "pv_surplus_only")] });
    expect(a[0].action).toBe("charge");
    expect(targetAmps(a[0].assignedW, null)).toBe(9);
  });
  it("alte Mindestleistung unter 6 A wird als 4.140 W gerechnet", () => {
    expect(effectiveMinW(1400)).toBe(MIN_CHARGE_FLOOR_W);
    const a = allocatePv({ availableW: 2000, minW: 1400, priorityMode: "equal_split", connectors: [conn("a", "pv_surplus_only")] });
    expect(a[0].action).toBe("pause");
  });
  it("der Reihe nach: der erste bekommt den Überschuss, der zweite pausiert", () => {
    const a = allocatePv({ availableW: 6000, minW: 4200, priorityMode: "first_come", connectors: [conn("a", "pv_surplus_only", true, 11000), conn("b", "pv_surplus_only")] });
    expect(a.map((x) => x.action)).toEqual(["charge", "pause"]);
  });
  it("Anschluss ohne Fahrzeug bekommt den Ruhewert vorab", () => {
    const a = allocatePv({ availableW: 9000, minW: 4200, priorityMode: "equal_split", connectors: [conn("a", "pv_surplus_only", false), conn("b", "pv_priority", false)] });
    expect(a).toEqual([{ key: "a", assignedW: 0, action: "standby" }, { key: "b", assignedW: 4200, action: "standby" }]);
  });
  it("Grenzwert: 0 A = Pause, nie unter 6 A, gedeckelt durch die Leistungsgrenze", () => {
    expect(targetAmps(0, null)).toBe(0);
    expect(targetAmps(1000, null)).toBe(6);
    expect(targetAmps(11000, 10)).toBe(10);
    expect(targetAmps(11000, null)).toBe(wToAmps(11000));
  });
});

describe("Fehlender Messwert", () => {
  const c = (previousW: number | null) => [{ ...conn("a", "pv_surplus_only"), previousW }];
  it("kein Anstieg trotz Einspeisung", () => {
    const a = holdAllocation({ minW: 4200, gridImportW: 0, feedInW: 5000, connectors: c(8000) });
    expect(a[0]).toEqual({ key: "a", assignedW: 8000, action: "charge" });
  });
  it("Netzbezug senkt den Wert", () => {
    expect(holdAllocation({ minW: 4200, gridImportW: 2000, feedInW: 0, connectors: c(8000) })[0].assignedW).toBe(6000);
    expect(holdAllocation({ minW: 4200, gridImportW: 5000, feedInW: 0, connectors: c(8000) })[0].action).toBe("pause");
  });
  it("ohne bisherigen Grenzwert nur die Einspeisung am Zähler", () => {
    expect(holdAllocation({ minW: 4200, gridImportW: 0, feedInW: 6000, connectors: c(null) })[0].assignedW).toBe(6000);
  });
});

describe("Regeln je Ladepunkt", () => {
  it("öffentlich lädt immer sofort, auch wenn der Anschluss anders gespeichert ist", () => {
    expect(effectiveChargingMode("pv_surplus_only", { usage_type: "public", supports_charging_profile: true })).toBe("immediate");
    expect(availableChargingModes({ usage_type: "public" })).toEqual(["immediate"]);
  });
  it("ohne Ladeprofile kein PV-Überschuss", () => {
    expect(effectiveChargingMode("pv_surplus_only", { supports_charging_profile: false })).toBe("immediate");
    expect(availableChargingModes({ supports_charging_profile: false })).toEqual(["immediate", "pv_priority"]);
  });
  it("ELMI und markierter Eintrag: keine Auswahl, kein OCPP-Regler", () => {
    expect(availableChargingModes({ data_source: "loxone" })).toEqual([]);
    expect(availableChargingModes({ data_source: "ocpp", controlled_by_charge_point_id: "x" })).toEqual([]);
    expect(isOcppControlled({ data_source: "loxone" })).toBe(false);
    expect(isOcppControlled({ data_source: "ocpp", controlled_by_charge_point_id: "x" })).toBe(false);
    expect(isOcppControlled({ data_source: "ocpp", controlled_by_charge_point_id: null })).toBe(true);
  });
  it("Gruppe mit Günstig-Laden: nur der private Ladepunkt wird verschoben", () => {
    const group = [{ id: "privat", usage_type: "private" }, { id: "oeffentlich", usage_type: "public" }];
    expect(group.filter(cheapChargingApplies).map((cp) => cp.id)).toEqual(["privat"]);
  });
  it("Hinweis, wenn die Wallbox seltener als alle 60 s sendet", () => {
    expect(sampleIntervalTooSlow({ configuration: { MeterValueSampleInterval: { value: "300" } } })).toBe(true);
    expect(sampleIntervalTooSlow({ configuration: { MeterValueSampleInterval: { value: "30" } } })).toBe(false);
    expect(sampleIntervalTooSlow(null)).toBe(false);
  });
});
