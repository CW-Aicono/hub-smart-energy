import { describe, expect, it } from "vitest";
import {
  availableGridKw, chargePlanActive, decideEms, fuseKw, needsFastRun, normalizeChargePlan, validateEmsSettings,
  vehicleChargingFromSensors, type ChargePlan, type EmsInput,
} from "../../../supabase/functions/_shared/storageEms";
import { computeZeroGridSetpoint } from "../../../supabase/functions/_shared/elmiAio";
import { isOcppControlled } from "../../../supabase/functions/_shared/chargePointControl";

const plan = (p: Partial<ChargePlan> = {}): ChargePlan => ({
  enabled: true, windows: [{ start: "10:00", end: "14:00", days: [] }], power_mode: "fixed", power_kw: 20, target_soc_pct: 90, ...p,
});
/** Nullregelung 22:00–08:00, Sicherungen 100 A Haus (69,3 kW) und 63 A Station (43,6 kW), Abstand 2 kW. */
const base = (p: Partial<EmsInput> = {}): EmsInput => ({
  gridKw: 10, currentSetpointKw: 0, bufferKw: 2, minKw: 5, maxChargeKw: 50, maxDischargeKw: 30, socPct: 50, minSocPct: 10,
  scheduleMode: "window", windowStart: "22:00", windowEnd: "08:00", nowMinutes: 12 * 60, weekday: 3, heartbeatOk: true,
  hasBattery: true, vehicleCharging: false, priority: "storage", plan: plan({ enabled: false }), pvSurplus: false,
  houseFuseA: 100, stationLimitA: 63, marginKw: 2, ...p,
});

describe("Leistungsbegrenzung", () => {
  it("rechnet Sicherungen dreiphasig mit 400 V um (63 A ≈ 43,6 kW)", () => {
    expect(fuseKw(63)).toBeCloseTo(43.648, 2);
    expect(fuseKw(null)).toBeNull();
  });
  it("nimmt den kleinsten Wert aus Hausanschluss-Reserve und Stations-Obergrenze", () => {
    // Haus: 69,3 − 2 − 10 = 57,3; Station: 43,6 − 2 = 41,6
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 10, currentSetpointKw: 0 })).toEqual({ capKw: 41.6, by: "station_limit" });
    // Gebäude zieht 60 kW: 69,3 − 2 − 60 = 7,3
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 60, currentSetpointKw: 0 })).toEqual({ capKw: 7.2, by: "house_fuse" });
  });
  it("zählt die bereits zur Station fließende Leistung nicht doppelt", () => {
    // Zähler 60 kW, davon 30 kW Station → Gebäude 30 kW → 69,3 − 2 − 30 = 37,3
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 60, currentSetpointKw: 30 })?.capKw).toBe(37.2);
  });
  it("gibt ohne eingetragene Sicherungen nichts frei und ohne Zählerwert 0 kW", () => {
    expect(availableGridKw({ houseFuseA: null, stationLimitA: 63, marginKw: 2, gridKw: 10, currentSetpointKw: 0 })).toBeNull();
    expect(availableGridKw({ houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: null, currentSetpointKw: 0 })?.capKw).toBe(0);
  });
});

describe("Nullregelung ausgeschaltet", () => {
  it("eingeschaltet regelt sie im Zeitfenster, ausgeschaltet sendet der Regler 0 kW", () => {
    const night = { nowMinutes: 23 * 60, gridKw: 20 };
    const on = decideEms(base(night));
    expect(on.mode).toBe("zero_grid");
    expect(on.setpointKw).toBeLessThan(0);
    expect(decideEms(base({ ...night, zeroEnabled: false }))).toMatchObject({ mode: "idle", setpointKw: 0, state: "outside_window" });
  });
  it("Ladeplan und PV-Überschussladen laufen ohne Nullregelung weiter – auch bei „immer aktiv“", () => {
    expect(decideEms(base({ scheduleMode: "always", plan: plan() })).mode).toBe("zero_grid");
    expect(decideEms(base({ scheduleMode: "always", plan: plan(), zeroEnabled: false }))).toMatchObject({ mode: "charge_plan", setpointKw: 20 });
    expect(decideEms(base({ scheduleMode: "always", pvSurplus: true, gridKw: -20, zeroEnabled: false })).mode).toBe("pv_surplus");
  });
  it("Fahrzeugvorrang und Leistungsbegrenzung gelten unverändert", () => {
    expect(decideEms(base({ zeroEnabled: false, vehicleCharging: true, priority: "vehicle" }))).toMatchObject({ mode: "vehicle_priority", setpointKw: 41.6, limiting: "station_limit" });
  });
  it("ein Ladeplan-Fenster darf dann im früheren Zeitfenster der Nullregelung liegen", () => {
    const s = { hasBattery: true, houseFuseA: 100, stationLimitA: 63, marginKw: 2, plan: plan({ windows: [{ start: "23:00", end: "05:00" }] }), pvSurplus: false, priority: "storage" as const };
    const ctx = { hasRefMeter: true, zeroScheduleMode: "window" as const, zeroWindowStart: "22:00", zeroWindowEnd: "08:00" };
    expect(validateEmsSettings(s, ctx)).toContain("plan_overlaps_zero");
    expect(validateEmsSettings(s, { ...ctx, zeroEnabled: false })).toEqual([]);
  });
});

describe("Reihenfolge im Regler", () => {
  it("Vorrang Fahrzeug: maximal verfügbare Netzleistung, auch im Nullregelungs-Zeitfenster", () => {
    const d = decideEms(base({ vehicleCharging: true, priority: "vehicle", nowMinutes: 23 * 60 }));
    expect(d).toMatchObject({ mode: "vehicle_priority", setpointKw: 41.6, limiting: "station_limit" });
  });
  it("Vorrang Fahrzeug: nie über Register 1074 und nie über der Hausanschluss-Reserve", () => {
    expect(decideEms(base({ vehicleCharging: true, priority: "vehicle", maxChargeKw: 30 }))).toMatchObject({ setpointKw: 30, limiting: "charge_limit" });
    expect(decideEms(base({ vehicleCharging: true, priority: "vehicle", gridKw: 55 }))).toMatchObject({ setpointKw: 12.2, limiting: "house_fuse" });
    // Reserve unter der Mindestleistung von 5 kW → 0
    expect(decideEms(base({ vehicleCharging: true, priority: "vehicle", gridKw: 64 })).setpointKw).toBe(0);
  });
  it("Vorrang Fahrzeug ohne eingetragene Sicherungen sendet 0 kW", () => {
    expect(decideEms(base({ vehicleCharging: true, priority: "vehicle", houseFuseA: null }))).toMatchObject({ setpointKw: 0, state: "limits_missing" });
  });
  it("Vorrang Speicher: die aktive Betriebsart läuft bei ladendem Fahrzeug weiter", () => {
    const withCar = decideEms(base({ vehicleCharging: true, priority: "storage", plan: plan() }));
    const withoutCar = decideEms(base({ plan: plan() }));
    expect(withCar).toMatchObject({ mode: "charge_plan", setpointKw: 20 });
    expect(withCar.setpointKw).toBe(withoutCar.setpointKw);
    expect(decideEms(base({ vehicleCharging: true, priority: "storage" }))).toMatchObject({ mode: "idle", setpointKw: 0 });
  });
  it("Nullregelung rechnet im Zeitfenster wie bisher", () => {
    for (const gridKw of [30, 8, -20, 3, null]) {
      const input = base({ gridKw, nowMinutes: 23 * 60, plan: plan(), currentSetpointKw: 0 });
      const d = decideEms(input);
      const z = computeZeroGridSetpoint(input);
      expect(d.mode).toBe("zero_grid");
      expect({ kw: d.setpointKw, state: d.state }).toEqual({ kw: z.setpointKw, state: z.state });
    }
  });
  it("Nullregelung: ein Ladewert wird auf die Sicherungen begrenzt, Entladen bleibt unberührt", () => {
    // 60 kW Einspeisung, Station höchstens 41,6 kW
    expect(decideEms(base({ gridKw: -60, nowMinutes: 23 * 60, maxChargeKw: 100 }))).toMatchObject({ setpointKw: 41.6, limiting: "station_limit" });
    expect(decideEms(base({ gridKw: 25, nowMinutes: 23 * 60 })).setpointKw).toBe(-23);
  });
  it("Ladeplan lädt nur im Zeitfenster mit der eingestellten Leistung", () => {
    expect(decideEms(base({ plan: plan() }))).toMatchObject({ mode: "charge_plan", setpointKw: 20, limiting: null });
    expect(decideEms(base({ plan: plan(), nowMinutes: 15 * 60 }))).toMatchObject({ mode: "idle", setpointKw: 0 });
  });
  it("Ladeplan „maximal verfügbar“ nutzt die kleinste Grenze", () => {
    expect(decideEms(base({ plan: plan({ power_mode: "max", power_kw: null }) }))).toMatchObject({ setpointKw: 41.6, limiting: "station_limit" });
    expect(decideEms(base({ plan: plan({ power_mode: "max" }), gridKw: 50 }))).toMatchObject({ setpointKw: 17.2, limiting: "house_fuse" });
  });
  it("Ladeplan endet am Ziel-Ladestand und pausiert bei unbekanntem Ladestand", () => {
    expect(decideEms(base({ plan: plan(), socPct: 90 }))).toMatchObject({ setpointKw: 0, limiting: "target_soc" });
    expect(decideEms(base({ plan: plan(), socPct: null }))).toMatchObject({ setpointKw: 0, state: "soc_unknown" });
  });
  it("PV-Überschussladen: nur Überschuss, nie Netzstrom", () => {
    // 20 kW Einspeisung, 2 kW Abstand → 18 kW laden
    expect(decideEms(base({ pvSurplus: true, gridKw: -20 }))).toMatchObject({ mode: "pv_surplus", setpointKw: 18 });
    // Netzbezug → 0 kW, kein Entladen
    expect(decideEms(base({ pvSurplus: true, gridKw: 15 }))).toMatchObject({ mode: "pv_surplus", setpointKw: 0 });
    // Überschuss unter 5 kW → 0 kW
    expect(decideEms(base({ pvSurplus: true, gridKw: -6 })).setpointKw).toBe(0);
    // Bezug trotz Ladewert → nicht weiter laden
    expect(decideEms(base({ pvSurplus: true, gridKw: 3, currentSetpointKw: 18 }))).toMatchObject({ setpointKw: 0, limiting: "import_guard" });
  });
  it("PV-Überschussladen lädt bei vollem Akku nicht", () => {
    expect(decideEms(base({ pvSurplus: true, gridKw: -20, socPct: 100 }))).toMatchObject({ setpointKw: 0, limiting: "soc_full" });
  });
  it("kein Heartbeat oder kein Zählerwert ergibt 0 kW", () => {
    expect(decideEms(base({ plan: plan(), heartbeatOk: false }))).toMatchObject({ setpointKw: 0, state: "heartbeat_off" });
    expect(decideEms(base({ plan: plan(), gridKw: null }))).toMatchObject({ setpointKw: 0, state: "no_data" });
    expect(decideEms(base({ vehicleCharging: true, priority: "vehicle", gridKw: null })).setpointKw).toBe(0);
  });
  it("Akkuschutz in der Nullregelung bleibt: kein Entladen am Mindest-Ladestand", () => {
    expect(decideEms(base({ gridKw: 30, nowMinutes: 23 * 60, socPct: 10 })).setpointKw).toBe(0);
  });
  it("kein Ergebnis liegt je über der kleinsten Grenze", () => {
    for (const gridKw of [-80, -20, 0, 20, 45, 60, 70]) {
      for (const vehicleCharging of [true, false]) {
        for (const priority of ["storage", "vehicle"] as const) {
          for (const nowMinutes of [60, 12 * 60, 23 * 60]) {
            const d = decideEms(base({ gridKw, vehicleCharging, priority, nowMinutes, plan: plan({ power_mode: "max" }), maxChargeKw: 100 }));
            if (d.setpointKw > 0) expect(d.setpointKw).toBeLessThanOrEqual(d.capKw as number);
          }
        }
      }
    }
  });
});

describe("Station ohne Speicher", () => {
  it("versorgt nur ein ladendes Fahrzeug: PV-Überschuss oder maximal verfügbare Leistung", () => {
    expect(decideEms(base({ hasBattery: false, plan: plan(), nowMinutes: 23 * 60 })).setpointKw).toBe(0);
    expect(decideEms(base({ hasBattery: false, vehicleCharging: true }))).toMatchObject({ mode: "vehicle_priority", setpointKw: 41.6 });
    expect(decideEms(base({ hasBattery: false, vehicleCharging: true, pvSurplus: true, gridKw: -20 }))).toMatchObject({ mode: "pv_surplus", setpointKw: 18 });
    expect(decideEms(base({ hasBattery: false, vehicleCharging: true, pvSurplus: true, gridKw: 5 })).setpointKw).toBe(0);
  });
});

describe("Ladeplan-Zeitfenster", () => {
  it("beachtet Wochentage und Fenster über Mitternacht (Starttag zählt)", () => {
    const p = plan({ windows: [{ start: "23:00", end: "05:00", days: [5] }] });
    expect(chargePlanActive(p, 23 * 60 + 30, 5)).toBe(true);
    expect(chargePlanActive(p, 2 * 60, 6)).toBe(true);
    expect(chargePlanActive(p, 2 * 60, 5)).toBe(false);
    expect(chargePlanActive(p, 12 * 60, 5)).toBe(false);
  });
  it("liest einen leeren oder fehlerhaften Plan als ausgeschaltet", () => {
    expect(normalizeChargePlan(null)).toMatchObject({ enabled: false, windows: [], power_mode: "fixed", target_soc_pct: 100 });
  });
});

describe("Pflichtangaben und Sperren", () => {
  const ctx = { hasRefMeter: true, zeroScheduleMode: "window" as const, zeroWindowStart: "22:00", zeroWindowEnd: "08:00" };
  const settings = (p = {}) => ({ hasBattery: true, houseFuseA: 100, stationLimitA: 63, marginKw: 2, plan: plan(), pvSurplus: false, priority: "storage" as const, ...p });
  it("lässt einen vollständigen Ladeplan zu", () => {
    expect(validateEmsSettings(settings(), ctx)).toEqual([]);
  });
  it("Ladeplan und PV-Überschussladen lassen sich nicht gleichzeitig speichern", () => {
    expect(validateEmsSettings(settings({ pvSurplus: true }), ctx)).toContain("plan_pv_exclusive");
  });
  it("verlangt beide Sicherungen und den Zähler am Hausanschluss für jedes Laden", () => {
    expect(validateEmsSettings(settings({ stationLimitA: null }), ctx)).toContain("limits_required");
    expect(validateEmsSettings(settings({ plan: plan({ enabled: false }), pvSurplus: true, houseFuseA: null }), ctx)).toContain("limits_required");
    expect(validateEmsSettings(settings({ plan: plan({ enabled: false }), priority: "vehicle", houseFuseA: null }), ctx)).toContain("limits_required");
    expect(validateEmsSettings(settings(), { ...ctx, hasRefMeter: false })).toContain("ref_meter_required");
  });
  it("verlangt für den Ladeplan Zeitfenster und Leistung", () => {
    expect(validateEmsSettings(settings({ plan: plan({ windows: [] }) }), ctx)).toContain("plan_window_required");
    expect(validateEmsSettings(settings({ plan: plan({ power_kw: null }) }), ctx)).toContain("plan_power_required");
    expect(validateEmsSettings(settings({ plan: plan({ power_mode: "max", power_kw: null }) }), ctx)).toEqual([]);
  });
  it("lehnt ein Ladeplan-Fenster im Nullregelungs-Zeitfenster ab", () => {
    expect(validateEmsSettings(settings({ plan: plan({ windows: [{ start: "06:00", end: "10:00" }] }) }), ctx)).toContain("plan_overlaps_zero");
    expect(validateEmsSettings(settings(), { ...ctx, zeroScheduleMode: "always" })).toContain("plan_overlaps_zero");
  });
  it("ohne Speicher ist kein Ladeplan aktivierbar, PV-Laden schon", () => {
    expect(validateEmsSettings(settings({ hasBattery: false }), ctx)).toContain("plan_needs_battery");
    expect(validateEmsSettings(settings({ hasBattery: false, plan: plan({ enabled: false }), pvSurplus: true }), ctx)).toEqual([]);
  });
  it("ohne aktive Funktion sind keine Sicherungen nötig", () => {
    expect(validateEmsSettings(settings({ plan: plan({ enabled: false }), houseFuseA: null, stationLimitA: null }), ctx)).toEqual([]);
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
