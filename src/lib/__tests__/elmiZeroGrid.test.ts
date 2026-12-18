import { shouldSkipStateRead } from "../../../supabase/functions/_shared/loxoneReadGuard";
import { describe, it, expect } from "vitest";
import {
  isWithinWindow,
  berlinMinutesOfDay,
  computeZeroGridSetpoint,
  clampManualSetpointKw,
  toMiniserverSetpoint,
  heartbeatCommand,
  heartbeatResetValue,
  heartbeatOffValue,
} from "../../../supabase/functions/_shared/elmiAio";

const base = {
  gridKw: 0 as number | null,
  currentSetpointKw: 0,
  bufferKw: 0,
  minKw: 5,
  maxChargeKw: 50,
  maxDischargeKw: 50,
  socPct: 60,
  minSocPct: 5,
  scheduleMode: "always" as const,
  windowStart: "22:00",
  windowEnd: "08:00",
  nowMinutes: 12 * 60,
  heartbeatOk: true,
};

describe("Zeitfenster 22–08 Uhr", () => {
  it("gilt über Mitternacht", () => {
    expect(isWithinWindow(22 * 60, "22:00", "08:00")).toBe(true);
    expect(isWithinWindow(3 * 60, "22:00:00", "08:00:00")).toBe(true);
    expect(isWithinWindow(8 * 60, "22:00", "08:00")).toBe(false);
    expect(isWithinWindow(12 * 60, "22:00", "08:00")).toBe(false);
  });
  it("rechnet in deutscher Ortszeit (Winter UTC+1, Sommer UTC+2)", () => {
    expect(berlinMinutesOfDay(new Date("2026-12-08T21:30:00Z"))).toBe(22 * 60 + 30);
    expect(berlinMinutesOfDay(new Date("2026-07-08T21:30:00Z"))).toBe(23 * 60 + 30);
  });
});

describe("Nullregelung Hausanschluss", () => {
  it("entlädt bei Netzbezug genau bis 0 kW und nie ins Netz", () => {
    const r = computeZeroGridSetpoint({ ...base, gridKw: 12 });
    expect(r).toEqual({ setpointKw: -12, state: "active" });
  });
  it("lädt bei Einspeisung den Überschuss", () => {
    expect(computeZeroGridSetpoint({ ...base, gridKw: -20 }).setpointKw).toBe(20);
  });
  it("hält die eingestellten Leistungsgrenzen ein", () => {
    expect(computeZeroGridSetpoint({ ...base, gridKw: 80, maxDischargeKw: 30 }).setpointKw).toBe(-30);
    expect(computeZeroGridSetpoint({ ...base, gridKw: -80, maxChargeKw: 25 }).setpointKw).toBe(25);
  });
  it("entlädt nicht unter den Mindest-Ladestand", () => {
    expect(computeZeroGridSetpoint({ ...base, gridKw: 20, socPct: 5 }).setpointKw).toBe(0);
  });
  it("ist außerhalb des Zeitfensters neutral (0 kW)", () => {
    const r = computeZeroGridSetpoint({ ...base, gridKw: 20, scheduleMode: "window", nowMinutes: 12 * 60 });
    expect(r).toEqual({ setpointKw: 0, state: "outside_window" });
  });
  it("regelt innerhalb des Zeitfensters", () => {
    const r = computeZeroGridSetpoint({ ...base, gridKw: 20, scheduleMode: "window", nowMinutes: 23 * 60 });
    expect(r).toEqual({ setpointKw: -20, state: "active" });
  });
  it("sendet 0 kW bei ausgeschaltetem Heartbeat und ohne Zählerwert", () => {
    expect(computeZeroGridSetpoint({ ...base, gridKw: 20, heartbeatOk: false })).toEqual({ setpointKw: 0, state: "heartbeat_off" });
    expect(computeZeroGridSetpoint({ ...base, gridKw: null })).toEqual({ setpointKw: 0, state: "no_data" });
  });
});

describe("Sollwert von Hand", () => {
  const m = { gridKw: 10 as number | null, currentSetpointKw: 0, maxChargeKw: 50, maxDischargeKw: 50, socPct: 60 as number | null, minSocPct: 10 };
  it("begrenzt Laden auf die Ladegrenze", () => {
    expect(clampManualSetpointKw({ ...m, requestedKw: 80 })).toBe(50);
  });
  it("entlädt höchstens bis zum Netzbezug", () => {
    expect(clampManualSetpointKw({ ...m, requestedKw: -30 })).toBe(-10);
  });
  it("entlädt nicht bei Einspeisung oder ohne Zählerwert", () => {
    expect(clampManualSetpointKw({ ...m, gridKw: -5, requestedKw: -30 })).toBe(0);
    expect(clampManualSetpointKw({ ...m, gridKw: null, requestedKw: -30 })).toBe(0);
  });
  it("schützt den Akku auch von Hand: kein Entladen am Mindest-Ladestand oder bei unbekanntem SOC", () => {
    expect(clampManualSetpointKw({ ...m, socPct: 10, requestedKw: -5 })).toBe(0);
    expect(clampManualSetpointKw({ ...m, socPct: null, requestedKw: -5 })).toBe(0);
    expect(clampManualSetpointKw({ ...m, socPct: 11, requestedKw: -5 })).toBe(-5);
  });
  it("lädt von Hand nicht ab 100 %, aber bei unbekanntem SOC", () => {
    expect(clampManualSetpointKw({ ...m, socPct: 100, requestedKw: 20 })).toBe(0);
    expect(clampManualSetpointKw({ ...m, socPct: 99, requestedKw: 20 })).toBe(20);
    expect(clampManualSetpointKw({ ...m, socPct: null, requestedKw: 20 })).toBe(20);
  });
  it("lässt die Mindestleistung im Handbetrieb außer Acht", () => {
    expect(clampManualSetpointKw({ ...m, requestedKw: -1.5 })).toBe(-1.5);
    expect(clampManualSetpointKw({ ...m, requestedKw: 0.5 })).toBe(0.5);
  });
});

describe("Übergabe an den Miniserver", () => {
  it("rechnet 10 kW für die ELMI in 100000 um", () => {
    expect(toMiniserverSetpoint(10, 10000)).toBe(100000);
    expect(toMiniserverSetpoint(-7.5, 10000)).toBe(-75000);
  });
  it("sendet ohne gültigen Faktor unverändert kW", () => {
    expect(toMiniserverSetpoint(10, 1)).toBe(10);
    expect(toMiniserverSetpoint(10, null)).toBe(10);
    expect(toMiniserverSetpoint(10, 0)).toBe(10);
  });
  it("Heartbeat ausschalten: der Eingang geht in jeder Signalart sofort auf 0", () => {
    expect(heartbeatOffValue("pulse")).toBe("0");
    expect(heartbeatOffValue("counter")).toBe("0");
    expect(heartbeatOffValue("enable")).toBe("0");
  });
  it("Heartbeat: Impuls, wechselnder Zählerwert alle 10 s, bei Freigabe nichts", () => {
    // Impuls = 1 und danach selbst wieder 0, damit der Eingang nicht dauerhaft auf 1 steht
    expect(heartbeatCommand("pulse", 0)).toBe("1");
    expect(heartbeatResetValue("pulse")).toBe("0");
    expect(heartbeatResetValue("counter")).toBeNull();
    expect(heartbeatResetValue("enable")).toBeNull();
    expect(heartbeatCommand("enable", 0)).toBeNull();
    const a = heartbeatCommand("counter", 1_000_000);
    const b = heartbeatCommand("counter", 1_010_000);
    expect(a).not.toBe(b);
    expect(Number(a)).toBeGreaterThanOrEqual(1);
    expect(Number(b)).toBeLessThanOrEqual(9999);
  });
  it("fragt Texteingänge und den Heartbeat-Eingang nie mit /all ab", () => {
    expect(shouldSkipStateRead("a", "TextInput")).toBe(true);
    expect(shouldSkipStateRead("AbC", "Slider", ["abc"])).toBe(true);
    expect(shouldSkipStateRead("a", "Meter", ["b"])).toBe(false);
    expect(shouldSkipStateRead("a", "Slider")).toBe(false);
  });
});

describe("Sperre beim Laden", () => {
  const g = { bufferKw: 2, minKw: 5, maxChargeKw: 10, maxDischargeKw: 30, socPct: 60 as number | null, minSocPct: 10, scheduleMode: "always" as const, windowStart: "00:00", windowEnd: "00:00", nowMinutes: 600, heartbeatOk: true };
  it("sendet 0 kW, wenn der Zähler Bezug zeigt, während zuletzt geladen wurde", () => {
    // Ohne Sperre: 3 − 10 = −7 kW → weiter laden mit 5 kW.
    expect(computeZeroGridSetpoint({ ...g, gridKw: 3, currentSetpointKw: 10 })).toEqual({ setpointKw: 0, state: "active" });
  });
  it("senkt den Sollwert nur: Entladen bei hohem Bezug bleibt erlaubt", () => {
    expect(computeZeroGridSetpoint({ ...g, gridKw: 25, currentSetpointKw: 5 })).toEqual({ setpointKw: -18, state: "active" });
  });
  it("greift nicht bei Einspeisung oder ohne Ladesollwert", () => {
    expect(computeZeroGridSetpoint({ ...g, gridKw: -3, currentSetpointKw: 10 })).toEqual({ setpointKw: 10, state: "active" });
    expect(computeZeroGridSetpoint({ ...g, gridKw: -12, currentSetpointKw: 0 })).toEqual({ setpointKw: 10, state: "active" });
  });
  it("schützt den Akku in der Automatik: kein Entladen am Mindest-Ladestand, kein Laden ab 100 %", () => {
    expect(computeZeroGridSetpoint({ ...g, gridKw: 20, currentSetpointKw: 0, socPct: 10 }).setpointKw).toBe(0);
    expect(computeZeroGridSetpoint({ ...g, gridKw: -20, currentSetpointKw: 0, socPct: 100 }).setpointKw).toBe(0);
  });
});
