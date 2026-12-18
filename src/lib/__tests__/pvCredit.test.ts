import { describe, expect, it } from "vitest";
import {
  creditDeltaKwh, debitDeltaKwh, dischargeCapKw, parseBooking, bookingNote, pvCreditErrors, pvShareKw, socCapKwh, vehicleFromBatteryKw,
  PV_CREDIT_MAX_GAP_S, PV_SETPOINT_EFFECT_S, type CreditInput,
} from "../../../supabase/functions/_shared/pvCredit";
import { decideEms, validateEmsSettings, type EmsInput, type EmsSettings, type ScheduleMode, type ScheduleWindow } from "../../../supabase/functions/_shared/storageEms";
import { buildStationSetupForm, stationSetupBody, stationSetupEms, withBattery } from "../stationEnergySetup";

const credit = (p: Partial<CreditInput> = {}) => creditDeltaKwh({
  mode: "pv_surplus", stationKw: 10, houseGridKw: -1, sameDelivery: true, vehicleCharging: false, elapsedS: 60, efficiencyPct: 90, ...p,
});

describe("PV-Konto: Einzahlen", () => {
  it("10 kW Ladeleistung ohne Netzbezug über 60 s bei 90 % ergibt 0,15 kWh", () => {
    expect(credit()).toBe(0.15);
  });
  it("Nullregelung lädt bei Einspeisung: Gutschrift mit derselben Formel; „Batterie laden“ zahlt nie ein", () => {
    expect(credit({ mode: "zero_grid" })).toBe(0.15);
    expect(credit({ mode: "pv_zero_grid" })).toBe(0.15);
    expect(credit({ mode: "charge_plan" })).toBe(0);
    expect(credit({ mode: "vehicle_priority" })).toBe(0);
    expect(credit({ mode: "idle" })).toBe(0);
  });
  it("Mindestleistung mit Netzbezug: Station lädt 5 kW, Haus bezieht 3 kW – nur der Anteil von 2 kW zählt", () => {
    expect(pvShareKw(5, 3)).toBe(2);
    expect(credit({ stationKw: 5, houseGridKw: 3, elapsedS: 180 })).toBe(0.09);
  });
  it("Nachlauf bei Wolke: Netzbezug über der Ladeleistung – keine Einzahlung", () => {
    expect(pvShareKw(5, 8)).toBe(0);
    expect(credit({ stationKw: 5, houseGridKw: 8 })).toBe(0);
  });
  it("zahlt nichts ein ohne Hausanschlusswert, ohne Ladeleistung, bei verschiedenen Lieferungen und bei ladendem Fahrzeug", () => {
    expect(credit({ houseGridKw: null })).toBe(0);
    expect(credit({ stationKw: null })).toBe(0);
    expect(credit({ stationKw: -4 })).toBe(0);
    expect(credit({ sameDelivery: false })).toBe(0);
    expect(credit({ vehicleCharging: true })).toBe(0);
    expect(credit({ elapsedS: 0 })).toBe(0);
  });
  it("schreibt für eine Lücke über 3 Minuten nichts gut: höchstens 180 s zählen", () => {
    expect(PV_CREDIT_MAX_GAP_S).toBe(180);
    expect(credit({ elapsedS: 900 })).toBe(credit({ elapsedS: 180 }));
    expect(credit({ elapsedS: 180 })).toBe(0.45);
  });
  it("begrenzt den Wirkungsgrad auf 50 bis 100 %", () => {
    expect(credit({ efficiencyPct: 100 })).toBeCloseTo(0.1667, 4);
    expect(credit({ efficiencyPct: 20 })).toBeCloseTo(0.0833, 4);
    expect(credit({ efficiencyPct: null })).toBe(0.15);
  });
});

describe("PV-Konto: Entnehmen", () => {
  it("zieht die gemessene Abgabe über die Zeit seit der letzten Buchung ab", () => {
    expect(debitDeltaKwh({ stationKw: -6, lastSetpointKw: -6.5, elapsedS: 180, deductVehicle: false })).toBe(0.3);
  });
  it("ausgefallener Lauf: die ganze Zeit bis zum Heartbeat-Ablauf (210 s), nicht nur 3 Minuten", () => {
    expect(PV_SETPOINT_EFFECT_S).toBe(210);
    expect(debitDeltaKwh({ stationKw: -6, lastSetpointKw: -6, elapsedS: 360, deductVehicle: false })).toBe(0.35);
    expect(debitDeltaKwh({ stationKw: -6, lastSetpointKw: -6, elapsedS: 3600, deductVehicle: false })).toBe(0.35);
  });
  it("ohne Messwert zählt der gesendete Sollwert; Laden zieht nichts ab", () => {
    expect(debitDeltaKwh({ stationKw: null, lastSetpointKw: -6, elapsedS: 180, deductVehicle: false })).toBe(0.3);
    expect(debitDeltaKwh({ stationKw: null, lastSetpointKw: 8, elapsedS: 180, deductVehicle: false })).toBe(0);
    expect(debitDeltaKwh({ stationKw: 8, lastSetpointKw: -6, elapsedS: 180, deductVehicle: false })).toBe(0);
  });
  it("Fahrzeugabzug ein: Akkuabgabe an das Auto wird abgezogen; aus: nicht", () => {
    expect(vehicleFromBatteryKw(11, 4)).toBe(7);
    expect(vehicleFromBatteryKw(11, 15)).toBe(0);
    expect(vehicleFromBatteryKw(null, 0)).toBe(0);
    const i = { stationKw: 4, lastSetpointKw: 4, elapsedS: 180, vehicleKw: 11 };
    expect(debitDeltaKwh({ ...i, deductVehicle: true })).toBe(0.35);
    expect(debitDeltaKwh({ ...i, deductVehicle: false })).toBe(0);
  });
  it("Guthaben ÷ Laufzeit begrenzt die Entladung je Lauf", () => {
    expect(dischargeCapKw(0.2)).toBe(3.4);
    expect(dischargeCapKw(0)).toBe(0);
    expect(dischargeCapKw(null)).toBe(0);
  });
});

describe("PV-Konto: Obergrenze", () => {
  it("nimmt den größeren Mindest-Ladestand (AICONO 5 %, ELMI 10 %) und rundet den Ladestand ab", () => {
    expect(socCapKwh({ socPct: 55.9, minSocPct: 5, capacityKwh: 40 })).toBe(18);
    expect(socCapKwh({ socPct: 55.9, minSocPct: 20, capacityKwh: 40 })).toBe(14);
    expect(socCapKwh({ socPct: 8, minSocPct: 5, capacityKwh: 40 })).toBe(0);
  });
  it("gilt nur mit eingetragener Kapazität und bekanntem Ladestand", () => {
    expect(socCapKwh({ socPct: 60, minSocPct: 10, capacityKwh: 0 })).toBeNull();
    expect(socCapKwh({ socPct: 60, minSocPct: 10, capacityKwh: null })).toBeNull();
    expect(socCapKwh({ socPct: null, minSocPct: 10, capacityKwh: 40 })).toBeNull();
  });
});

const win = (mode: ScheduleMode): ScheduleWindow => ({ start: "00:00", end: "23:59", days: [], mode, power_mode: "max", power_kw: null, target_soc_pct: 100 });
const ems = (p: Partial<EmsInput> = {}): EmsInput => ({
  gridKw: 30, currentSetpointKw: 0, bufferKw: 0, minKw: 5, maxChargeKw: 50, maxDischargeKw: 50, socPct: 60, minSocPct: 10,
  nowMinutes: 12 * 60, weekday: 3, heartbeatOk: true, hasBattery: true, vehicleCharging: false, priority: "storage",
  schedule: { default_mode: "idle", windows: [win("pv_zero_grid")] }, pvBufferKw: 2, pvMinKw: 5, houseFuseA: 100, stationLimitA: 63, marginKw: 2, ...p,
});
const zero = (p: Partial<EmsInput> = {}) => decideEms(ems({ ...p, schedule: { default_mode: "idle", windows: [win("zero_grid")] } }));

describe("Nullregelung nur mit PV-Strom", () => {
  it("0,2 kWh Guthaben bei 30 kW Bedarf: auf Guthaben ÷ Laufzeit begrenzt, unter der Mindestleistung 0 kW", () => {
    expect(decideEms(ems({ pvCreditKwh: 0.2, minKw: 2 }))).toMatchObject({ setpointKw: -3.4, mode: "pv_zero_grid", limiting: "pv_credit_limit" });
    expect(decideEms(ems({ pvCreditKwh: 0.2, minKw: 5 }))).toMatchObject({ setpointKw: 0, mode: "pv_zero_grid", limiting: "pv_credit_empty" });
    expect(decideEms(ems({ pvCreditKwh: 0 }))).toMatchObject({ setpointKw: 0, limiting: "pv_credit_empty" });
  });
  it("mit ausreichendem Guthaben derselbe Sollwert wie die normale Nullregelung", () => {
    for (const gridKw of [30, 12, 6, -10, 0.5]) {
      const pv = decideEms(ems({ pvCreditKwh: 500, gridKw }));
      expect(pv.setpointKw).toBe(zero({ gridKw }).setpointKw);
      expect(pv.mode).toBe("pv_zero_grid");
    }
  });
  it("lädt bei Einspeisung auch mit leerem Konto wie die Nullregelung", () => {
    const pv = decideEms(ems({ pvCreditKwh: 0, gridKw: -10 }));
    expect(pv.setpointKw).toBeGreaterThan(0);
    expect(pv.setpointKw).toBe(zero({ gridKw: -10 }).setpointKw);
  });
  it("Konto nicht lesbar: die neue Betriebsart ruht, Nullregelung und PV-Überschuss laufen unverändert", () => {
    expect(decideEms(ems({ pvCreditKwh: null }))).toMatchObject({ setpointKw: 0, limiting: "pv_credit_unreadable" });
    expect(decideEms(ems({ pvCreditKwh: undefined, gridKw: -10 }))).toMatchObject({ setpointKw: 0, limiting: "pv_credit_unreadable" });
    expect(zero({ pvCreditKwh: null }).setpointKw).toBe(zero({ pvCreditKwh: 500 }).setpointKw);
    expect(zero({ pvCreditKwh: 0 }).setpointKw).toBe(zero().setpointKw);
    const pv = (credit: number | null) => decideEms(ems({ gridKw: -20, pvCreditKwh: credit, schedule: { default_mode: "idle", windows: [win("pv_surplus")] } })).setpointKw;
    expect(pv(null)).toBe(pv(500));
    expect(pv(null)).toBeGreaterThan(0);
  });
  it("entlädt nicht ins Haus, solange ein Fahrzeug lädt, und nie unter dem Mindest-Ladestand", () => {
    expect(decideEms(ems({ pvCreditKwh: 500, vehicleCharging: true }))).toMatchObject({ setpointKw: 0, limiting: "vehicle_no_discharge" });
    expect(decideEms(ems({ pvCreditKwh: 500, socPct: 10 })).setpointKw).toBe(0);
  });
});

describe("PV-Konto: Speichern", () => {
  const settings = (p: Partial<EmsSettings> = {}): EmsSettings => ({
    hasBattery: true, houseFuseA: 100, stationLimitA: 63, marginKw: 2, priority: "storage", pvBufferKw: 2, pvMinKw: 5,
    schedule: { default_mode: "idle", windows: [win("pv_zero_grid")] }, ...p,
  });
  const ok = { enabled: true, validityHours: null, capacityKwh: 40, efficiencyPct: 90 };
  const check = (s: EmsSettings) => validateEmsSettings(s, { hasRefMeter: true });
  it("lehnt die Betriebsart ohne eingeschaltetes Konto ab", () => {
    expect(check(settings({ pvCredit: ok }))).toEqual([]);
    expect(check(settings({ pvCredit: { ...ok, enabled: false } }))).toContain("pv_credit_required");
    expect(check(settings())).toContain("pv_credit_required");
    expect(check(settings({ pvCredit: { ...ok, enabled: false }, schedule: { default_mode: "idle", windows: [win("zero_grid")] } }))).toEqual([]);
  });
  it("lehnt Wirkungsgrad, Stunden und Kapazität außerhalb der Grenzen ab", () => {
    expect(pvCreditErrors({ ...ok, efficiencyPct: 49 }, false)).toEqual(["pv_efficiency_invalid"]);
    expect(pvCreditErrors({ ...ok, efficiencyPct: 101 }, false)).toEqual(["pv_efficiency_invalid"]);
    expect(pvCreditErrors({ ...ok, efficiencyPct: null }, false)).toEqual(["pv_efficiency_invalid"]);
    for (const validityHours of [0, 169, 1.5, Number.NaN]) expect(pvCreditErrors({ ...ok, validityHours }, false)).toEqual(["pv_validity_invalid"]);
    expect(pvCreditErrors({ ...ok, validityHours: 168 }, false)).toEqual([]);
    expect(pvCreditErrors({ ...ok, capacityKwh: -1 }, false)).toEqual(["capacity_invalid"]);
    expect(pvCreditErrors({ ...ok, capacityKwh: null }, false)).toEqual([]);
  });
  it("Punkt „Batteriespeicher“: Kapazität und Wirkungsgrad werden geladen und gespeichert; ohne Speicher bleiben sie unberührt", () => {
    const stored = { has_battery: true, capacity_kwh: 40.5, efficiency_pct: 92, pv_credit_enabled: true, pv_credit_validity_hours: 48, pv_credit_deduct_vehicle: true };
    const f = buildStationSetupForm({ data_source: "loxone" }, stored, 63);
    expect(f).toMatchObject({ capacityKwh: "40,5", efficiencyPct: "92", pvCreditEnabled: true, pvValidityMode: "hours", pvValidityHours: "48", pvDeductVehicle: true });
    expect(stationSetupBody("cp-1", f).pvCredit).toEqual({ enabled: true, validityHours: 48, deductVehicle: true, capacityKwh: 40.5, efficiencyPct: 92 });
    expect(stationSetupBody("cp-1", { ...f, pvValidityMode: "until_used" }).pvCredit?.validityHours).toBeNull();
    expect(stationSetupBody("cp-1", withBattery(f, false))).not.toHaveProperty("pvCredit");
    expect(stationSetupEms(withBattery(f, false)).pvCredit).toBeUndefined();
    const fresh = buildStationSetupForm({ data_source: "loxone" }, null, 63);
    expect(fresh).toMatchObject({ capacityKwh: "", efficiencyPct: "90", pvCreditEnabled: false, pvValidityMode: "until_used", pvDeductVehicle: false });
    expect(stationSetupBody("cp-1", fresh).pvCredit).toMatchObject({ enabled: false, capacityKwh: null, efficiencyPct: 90 });
  });
});

describe("PV-Konto: Buchungsergebnis", () => {
  it("liest das Ergebnis der Datenbankfunktion; Unlesbares ist null", () => {
    const b = parseBooking({ booked: true, balance_kwh: "1.25", credited_kwh: 0.1, withdrawn_kwh: 0, expired_kwh: 0.3, capped_kwh: 0.2 });
    expect(b).toEqual({ booked: true, balanceKwh: 1.25, creditedKwh: 0.1, withdrawnKwh: 0, expiredKwh: 0.3, cappedKwh: 0.2 });
    expect(bookingNote(b)).toBe("capped,expired");
    expect(parseBooking(null)).toBeNull();
    expect(parseBooking({ booked: true })).toBeNull();
    expect(bookingNote(null)).toBe("unreadable");
    expect(bookingNote(parseBooking({ booked: false, balance_kwh: 0 }))).toBeNull();
  });
});
