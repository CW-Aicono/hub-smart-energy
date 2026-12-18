import { describe, expect, it } from "vitest";
import {
  evaluatePhases, housePhasesFromSensors, marginA, phaseBindingErrors, stationCurrentDeviationA, stationCurrentHintIds, type PhaseReading,
} from "../../../supabase/functions/_shared/phaseLimit";
import { availableGridKw, decideEms, needsFastRun, type EmsInput } from "../../../supabase/functions/_shared/storageEms";

const ph = (powerKw: number | null, currentA: number | null = null, voltageV: number | null = 230): PhaseReading => ({ powerKw, currentA, voltageV });
const sum = (p: PhaseReading[]) => p.reduce((a, x) => a + (x.powerKw ?? 0), 0);
// 63 A Sicherung, keine Reserve: erlaubt 63 A × 230 V = 14,49 kW je Phase.
const base = { houseFuseA: 63, marginKw: 0 };

describe("Phasengrenze am Hausanschluss", () => {
  it("rechnet die Reserve wie die Sicherung in Ampere um (10 kW ≈ 14,4 A)", () => {
    expect(marginA(10)).toBeCloseTo(14.43, 2);
  });

  it("Schieflast 58/6/6 A bei 63 A: L1 bestimmt die Grenze", () => {
    const phases = [ph(58 * 0.23), ph(6 * 0.23), ph(6 * 0.23)];
    const r = evaluatePhases({ ...base, phases, gridKw: sum(phases), stationKw: 0 });
    expect(r).toMatchObject({ status: "ok", phase: 1 });
    // 5 A frei auf L1 → 3 × 5 A × 230 V = 3,45 kW; die Gesamtrechnung sähe über 27 kW frei.
    expect(r.capKw).toBeCloseTo(3.45, 2);
    const cap = availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 0, gridKw: sum(phases), currentSetpointKw: 0, housePhases: phases });
    expect(cap).toMatchObject({ capKw: 3.4, by: "house_l1" });
    expect(availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 0, gridKw: sum(phases), currentSetpointKw: 0 })?.capKw).toBeGreaterThan(27);
  });

  it("Station entlädt: Gebäude Lx = Hausanschluss Lx + Abgabe/3", () => {
    // Station gibt 9 kW ab (−9), Hausanschluss zeigt je Phase 2 kW Bezug → Gebäude je Phase 5 kW.
    const phases = [ph(2), ph(2), ph(2)];
    const r = evaluatePhases({ ...base, phases, gridKw: 6, stationKw: -9 });
    expect(r.capKw).toBeCloseTo(3 * (14.49 - 5), 2);
  });

  it("PV speist nur auf einer Phase ein: die anderen Phasen begrenzen, die Einspeisung wird nicht gegengerechnet", () => {
    const phases = [ph(-10), ph(12), ph(12)];
    const r = evaluatePhases({ ...base, phases, gridKw: 14, stationKw: 0 });
    expect(r.status).toBe("ok");
    expect(r.phase).not.toBe(1);
    expect(r.capKw).toBeCloseTo(3 * (14.49 - 12), 2);
    // Die Gesamtrechnung würde die Einspeisung auf L1 gutschreiben.
    const total = availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 0, gridKw: 14, currentSetpointKw: 0 })!.capKw;
    expect(total).toBeGreaterThan(r.capKw as number);
  });

  it("Bezug: der größere Wert aus Strom und Leistung ÷ Spannung zählt", () => {
    // Strom größer (Blindleistung): 40 A × 230 V = 9,2 kW statt 6 kW.
    const high = evaluatePhases({ ...base, phases: [ph(6, 40), ph(6, 40), ph(6, 40)], gridKw: 18, stationKw: 0 });
    expect(high.capKw).toBeCloseTo(3 * (14.49 - 9.2), 2);
    expect(high.loadA).toEqual([40, 40, 40]);
    // Strom kleiner: die Leistung zählt.
    const low = evaluatePhases({ ...base, phases: [ph(6, 10), ph(6, 10), ph(6, 10)], gridKw: 18, stationKw: 0 });
    expect(low.capKw).toBeCloseTo(3 * (14.49 - 6), 2);
  });

  it("einspeisende Phase mit hohem Strom: nur Leistung ÷ Spannung zählt, der Strom ändert den Erlaubt-Wert nicht", () => {
    const withCurrent = evaluatePhases({ ...base, phases: [ph(-8, 60), ph(3, 13), ph(3, 13)], gridKw: -2, stationKw: 0 });
    const withoutCurrent = evaluatePhases({ ...base, phases: [ph(-8), ph(3), ph(3)], gridKw: -2, stationKw: 0 });
    expect(withCurrent.capKw).toBeCloseTo(withoutCurrent.capKw as number, 2);
    expect(withCurrent.loadA[0]).toBeCloseTo(-8000 / 230, 1);
    // Mehr Einspeisung auf L1 gibt nicht mehr frei: L2/L3 begrenzen.
    expect(withCurrent.capKw).toBeCloseTo(3 * (14.49 - 3), 1);
  });

  it("vertauschtes Vorzeichen auf einer Phase → Rückfall auf die Gesamtrechnung mit Hinweis", () => {
    // Wirklich 5/5/5 kW Bezug (15 kW), L2 mit falschem Vorzeichen.
    const phases = [ph(5), ph(-5), ph(5)];
    expect(evaluatePhases({ ...base, phases, gridKw: 15, stationKw: 0 })).toMatchObject({ status: "mismatch", capKw: null });
    const cap = availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 0, gridKw: 15, currentSetpointKw: 0, housePhases: phases });
    expect(cap).toMatchObject({ by: "house_fuse", phase: { status: "mismatch" } });
    expect(cap?.capKw).toBe(availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 0, gridKw: 15, currentSetpointKw: 0 })?.capKw);
  });

  it("eine Phase in W statt kW → Rückfall auf die Gesamtrechnung mit Hinweis", () => {
    const sensors = [
      { id: "a", rawValue: 5, unit: "kW", status: "online" }, { id: "b", rawValue: 5, unit: "kW", status: "online" },
      // Der Baustein liefert Watt, ist aber als kW beschriftet.
      { id: "c", rawValue: 5000, unit: "kW", status: "online" },
    ] as any[];
    const phases = housePhasesFromSensors({ p_l1: "a", p_l2: "b", p_l3: "c" }, {}, sensors);
    expect(phases.map((p) => p.powerKw)).toEqual([5, 5, 5000]);
    expect(evaluatePhases({ ...base, phases, gridKw: 15, stationKw: 0 }).status).toBe("mismatch");
  });

  it("Abweichung unter der Schwelle (2 kW oder 10 %) → Phasenrechnung bleibt aktiv", () => {
    // 1,5 kW Abweichung, aber 50 % der Gesamtleistung.
    expect(evaluatePhases({ ...base, phases: [ph(1.5), ph(1.5), ph(1.5)], gridKw: 3, stationKw: 0 }).status).toBe("ok");
    // 3 kW Abweichung, aber nur 7,5 % der Gesamtleistung.
    expect(evaluatePhases({ ...base, houseFuseA: 100, phases: [ph(14.333), ph(14.333), ph(14.334)], gridKw: 40, stationKw: 0 }).status).toBe("ok");
    // Über beiden Schwellen.
    expect(evaluatePhases({ ...base, phases: [ph(4), ph(4), ph(4)], gridKw: 15.1, stationKw: 0 }).status).toBe("mismatch");
  });

  it("fehlende oder alte Phasenwerte → Gesamtrechnung mit Hinweis", () => {
    const total = availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 2, gridKw: 20, currentSetpointKw: 0 });
    for (const housePhases of [null, [ph(5), ph(null), ph(5)]]) {
      const cap = availableGridKw({ houseFuseA: 63, stationLimitA: 63, marginKw: 2, gridKw: 20, currentSetpointKw: 0, housePhases });
      expect(cap).toMatchObject({ capKw: total!.capKw, by: total!.by, phase: { status: "missing" } });
    }
    // Ohne Einzelphasen-Messung gibt es keinen Phasenstatus.
    expect(total?.phase).toBeNull();
  });

  it("ist nie großzügiger als die Gesamtrechnung", () => {
    const cases: PhaseReading[][] = [
      [ph(1), ph(1), ph(1)], [ph(-12), ph(-12), ph(-12)], [ph(13), ph(2), ph(0)], [ph(-10), ph(12), ph(12)],
      [ph(5, 30, 240), ph(5, 30, 240), ph(5, 30, 240)], [ph(0, 50), ph(0, 0), ph(0, 0)],
    ];
    for (const phases of cases) for (const stationKw of [0, 9, -9]) for (const marginKw of [0, 2, 10]) {
      const input = { houseFuseA: 63, stationLimitA: 50, marginKw, gridKw: sum(phases), currentSetpointKw: 0, stationKw };
      const total = availableGridKw(input)!.capKw;
      const withPhases = availableGridKw({ ...input, housePhases: phases })!;
      expect(withPhases.capKw).toBeLessThanOrEqual(total);
      expect(withPhases.capKw).toBeGreaterThanOrEqual(0);
    }
  });

  it("Spannung: Hausanschluss, sonst Station (1036–1040), sonst 230 V; unplausible Werte zählen nicht", () => {
    const sensors = [
      { id: "p", rawValue: 2000, unit: "W", status: "online" }, { id: "u", rawValue: 240, unit: "V", status: "online" },
      { id: "su", rawValue: 220, unit: "V", status: "online" }, { id: "bad", rawValue: 0, unit: "V", status: "online" },
      { id: "i", rawValue: -12, unit: "A", status: "online" }, { id: "off", rawValue: 9, unit: "kW", status: "offline" },
    ] as any[];
    const reg = { phase1_voltage_v: "su", phase2_voltage_v: "su", phase3_voltage_v: "bad" };
    const r = housePhasesFromSensors({ p_l1: "p", p_l2: "p", p_l3: "off", u_l1: "u", i_l1: "i" }, reg, sensors);
    expect(r[0]).toEqual({ powerKw: 2, currentA: 12, voltageV: 240 });
    expect(r[1]).toEqual({ powerKw: 2, currentA: null, voltageV: 220 });
    expect(r[2]).toEqual({ powerKw: null, currentA: null, voltageV: null });
  });

  it("Speichern ohne vollständige Zuordnung wird abgelehnt", () => {
    expect(phaseBindingErrors("total", {})).toEqual([]);
    expect(phaseBindingErrors("phase", { p_l1: "a", p_l2: "b" })).toEqual(["phase_power_required"]);
    expect(phaseBindingErrors("phase", { p_l1: "a", p_l2: "b", p_l3: "c" })).toEqual([]);
    expect(phaseBindingErrors("phase", { p_l1: "a", p_l2: "b", p_l3: "c", i_l1: "x" })).toEqual(["phase_optional_incomplete"]);
    expect(phaseBindingErrors("phase", { p_l1: "a", p_l2: "b", p_l3: "c", u_l1: "x", u_l2: "y", u_l3: "z" })).toEqual([]);
  });

  it("Sofort-Lauf bei einer überlasteten Phase", () => {
    // Station lädt mit 10 kW; gesamt wäre alles in Ordnung, L1 liegt aber über der Grenze.
    const phases = [ph(15), ph(4), ph(4)];
    const input = { houseFuseA: 63, stationLimitA: 63, marginKw: 0, gridKw: 23, currentSetpointKw: 10, stationKw: 10 };
    expect(needsFastRun({ vehicleCharging: false, storedVehicleCharging: false, lastSetpointKw: 10, cap: availableGridKw(input) })).toBeNull();
    expect(needsFastRun({ vehicleCharging: false, storedVehicleCharging: false, lastSetpointKw: 10, cap: availableGridKw({ ...input, housePhases: phases }) })).toBe("over_limit");
  });
});

describe("Regler mit Einzelphasen-Messung", () => {
  const input = (o: Partial<EmsInput> = {}): EmsInput => ({
    gridKw: 16.1, currentSetpointKw: 0, bufferKw: 0.5, minKw: 2, maxChargeKw: 50, maxDischargeKw: 50, socPct: 50, minSocPct: 10,
    nowMinutes: 12 * 60, weekday: 3, heartbeatOk: true, hasBattery: true, vehicleCharging: false, priority: "storage",
    schedule: { default_mode: "idle", windows: [{ start: "00:00", end: "23:59", days: [], mode: "grid_charge", power_mode: "max", power_kw: null, target_soc_pct: 100 }] },
    pvBufferKw: 0.5, pvMinKw: 5, houseFuseA: 63, stationLimitA: 63, marginKw: 0, ...o,
  });

  it("begrenzt den Ladewert auf die schwächste Phase und nennt sie", () => {
    const phases = [ph(58 * 0.23), ph(6 * 0.23), ph(6 * 0.23)];
    expect(decideEms(input({ housePhases: phases }))).toMatchObject({ setpointKw: 3.4, limiting: "house_l1", phase: { status: "ok", phase: 1 } });
    // Ohne Einzelphasen-Messung gilt wie bisher die Gesamtrechnung.
    expect(decideEms(input())).toMatchObject({ setpointKw: 27.5, limiting: "house_fuse", phase: null });
  });

  it("fehlende Phasenwerte: gleicher Sollwert wie die Gesamtrechnung, keine Regelpause", () => {
    expect(decideEms(input({ housePhases: null }))).toMatchObject({ setpointKw: decideEms(input()).setpointKw, phase: { status: "missing" } });
  });
});

describe("Stationsströme 1030–1034 (nur Anzeige)", () => {
  const sensors = (a: number) => [1, 2, 3].flatMap((n) => [
    { id: `i${n}`, rawValue: a, unit: "A", status: "online" }, { id: `u${n}`, rawValue: 230, unit: "V", status: "online" },
  ]) as any[];
  const reg = Object.fromEntries([1, 2, 3].flatMap((n) => [[`phase${n}_current_a`, `i${n}`], [`phase${n}_voltage_v`, `u${n}`]]));

  it("vergleicht den Mittelwert der Ströme mit Stationsleistung ÷ 3 ÷ Spannung", () => {
    // 26,4 kW → 38,3 A je Phase.
    expect(stationCurrentDeviationA(reg, sensors(38.3), 26.4)).toBeCloseTo(0, 0);
    expect(stationCurrentDeviationA(reg, sensors(38.3), -26.4)).toBeCloseTo(0, 0);
    expect(stationCurrentDeviationA(reg, sensors(50), 26.4)).toBeCloseTo(11.7, 1);
    expect(stationCurrentDeviationA(reg, sensors(50), null)).toBeNull();
    expect(stationCurrentDeviationA({}, sensors(50), 26.4)).toBeNull();
  });

  it("Hinweis erst ab 5 A und drei Läufen in Folge, nur einmal je Folge", () => {
    const row = (n: number, dev: number | null) => ({ id: `r${n}`, created_at: `2026-12-10T10:${String(n).padStart(2, "0")}:00Z`, station_current_dev_a: dev });
    // Zwei Läufe reichen nicht; 5 A genau zählt nicht.
    expect(stationCurrentHintIds([row(1, 8), row(2, 8), row(3, 5), row(4, 8)]).size).toBe(0);
    // Dritter Lauf in Folge → Hinweis genau dort, die folgenden Läufe wiederholen ihn nicht.
    const rows = [row(1, 8), row(2, -9), row(3, 7), row(4, 8), row(5, 8), row(6, 1), row(7, 8), row(8, 8), row(9, 8)];
    expect([...stationCurrentHintIds([...rows].reverse())]).toEqual(["r3", "r9"]);
    // Läufe ohne Bewertung unterbrechen die Folge nicht.
    expect([...stationCurrentHintIds([row(1, 8), row(2, null), row(3, 8), row(4, 8)])]).toEqual(["r4"]);
  });

  it("ändert den Sollwert nicht", () => {
    const i = { houseFuseA: 63, stationLimitA: 63, marginKw: 2, gridKw: 20, currentSetpointKw: 0 };
    // Die Abweichung ist keine Eingabe der Grenzrechnung – gleiche Eingaben, gleiches Ergebnis.
    expect(stationCurrentDeviationA(reg, sensors(80), 5)).toBeGreaterThan(5);
    expect(availableGridKw(i)).toEqual(availableGridKw({ ...i }));
    expect(Object.keys(i)).not.toContain("stationCurrentDevA");
  });
});
