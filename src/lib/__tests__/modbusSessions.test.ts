import { describe, expect, it } from "vitest";
import {
  MODBUS_LOST_MS, modbusCharging, modbusConnected, modbusSessionEnergy, stepModbusSession,
  type ModbusConnectorSample, type ModbusSessionAction, type OpenModbusSession,
} from "../../../supabase/functions/_shared/modbusSessions";
import { connectorSampleFromSensors } from "../../../supabase/functions/_shared/modbusSessionRunner";

const T0 = Date.parse("2026-12-11T08:00:00Z");
const at = (min: number) => new Date(T0 + min * 60_000).toISOString();
const sample = (p: Partial<ModbusConnectorSample> = {}): ModbusConnectorSample => ({ status: 3, powerKw: 60, energyKwh: 0, evSocPct: 40, ...p });

/** Spielt Lieferungen im 3-Minuten-Takt durch, wie der Regellauf. */
function play(steps: Array<ModbusConnectorSample | null>, stepMin = 3) {
  let open: OpenModbusSession | null = null;
  const actions: Array<ModbusSessionAction | null> = [];
  steps.forEach((s, n) => {
    const a = stepModbusSession({ open, sample: s, sampleAt: s ? at(n * stepMin) : null, now: new Date(T0 + n * stepMin * 60_000) });
    actions.push(a);
    if (a?.type === "open") open = { id: "s1", startTime: a.startTime, state: a.state };
    else if (a?.type === "update") open = { ...(open as OpenModbusSession), state: a.state };
    else if (a?.type === "close") open = null;
  });
  return { actions, open: open as OpenModbusSession | null };
}

describe("Ladevorgänge aus Modbus", () => {
  it("lädt = Status 3; ohne verwertbaren Status ab 1 kW", () => {
    expect(modbusCharging(sample())).toBe(true);
    expect(modbusCharging(sample({ status: 2, powerKw: 50 }))).toBe(false);
    expect(modbusCharging(sample({ status: 0, powerKw: 0.5 }))).toBe(false);
    expect(modbusCharging(sample({ status: null, powerKw: 5 }))).toBe(true);
    expect(modbusConnected(sample({ status: 4, powerKw: 0 }))).toBe(true);
    expect(modbusConnected(sample({ status: 1, powerKw: 0 }))).toBe(false);
  });

  it("ohne ladendes Fahrzeug entsteht kein Ladevorgang", () => {
    expect(play([sample({ status: 0, powerKw: 0 }), sample({ status: 2, powerKw: 0 })]).actions).toEqual([null, null]);
  });

  it("Beginn, Verlauf und Ende: Energie = Stand des Zählers am Ende", () => {
    const { actions } = play([
      sample({ energyKwh: 0, evSocPct: 40 }),
      sample({ energyKwh: 3, powerKw: 60, evSocPct: 45 }),
      sample({ energyKwh: 6.1, powerKw: 62, evSocPct: 50 }),
      sample({ status: 4, powerKw: 0, energyKwh: 9.2, evSocPct: 55 }),
      sample({ status: 0, powerKw: 0, energyKwh: 0, evSocPct: 0 }),
    ]);
    expect(actions[0]).toMatchObject({ type: "open", startTime: at(0), evSocStartPct: 40 });
    expect(actions[1]).toMatchObject({ type: "update", energyKwh: 3 });
    expect(actions[3]).toMatchObject({ type: "update", energyKwh: 9.2 });
    const close = actions[4] as Extract<ModbusSessionAction, { type: "close" }>;
    expect(close).toMatchObject({ type: "close", stopTime: at(12), reason: "status" });
    // Der Zähler ist beim Abstecken schon zurückgesetzt: es gilt der letzte Stand des Ladevorgangs.
    expect(close.result).toMatchObject({ energyKwh: 9.2, energySource: "meter", mismatch: false });
    expect(close.state).toMatchObject({ peakKw: 62, evSocPct: 55 });
  });

  it("fehlender Zählerwert → Ersatz aus der Leistung über die Zeit, gekennzeichnet", () => {
    const { actions } = play([
      sample({ energyKwh: null, powerKw: 60 }),
      sample({ energyKwh: null, powerKw: 60 }),
      sample({ energyKwh: null, powerKw: 60 }),
      sample({ status: 0, powerKw: 0, energyKwh: null }),
    ]);
    const close = actions[3] as Extract<ModbusSessionAction, { type: "close" }>;
    // 60 kW über 6 Minuten = 6 kWh, dazu das Abklingen bis zum Abstecken (60 → 0 kW über 3 Minuten = 1,5 kWh).
    expect(close.result).toEqual({ energyKwh: 7.5, energySource: "power_integral", mismatch: false, incomplete: false });
  });

  it("Lücken über 3 Minuten zählen nicht zur Leistung über die Zeit", () => {
    const { actions } = play([sample({ energyKwh: null }), sample({ energyKwh: null }), sample({ status: 0, powerKw: 0, energyKwh: null })], 8);
    expect((actions[2] as Extract<ModbusSessionAction, { type: "close" }>).result).toMatchObject({ energyKwh: 0, energySource: "power_integral" });
  });

  it("dieselbe Lieferung ein zweites Mal (Sofort-Lauf) zählt nichts doppelt", () => {
    const first = stepModbusSession({ open: null, sample: sample(), sampleAt: at(0), now: new Date(T0) }) as Extract<ModbusSessionAction, { type: "open" }>;
    const open = { id: "s1", startTime: first.startTime, state: first.state };
    expect(stepModbusSession({ open, sample: sample(), sampleAt: at(0), now: new Date(T0 + 20_000) })).toBeNull();
  });

  it("Verbindungsausfall mitten im Laden: nach 10 Minuten mit dem letzten Stand geschlossen und gekennzeichnet", () => {
    const { actions, open } = play([sample({ energyKwh: 0 }), sample({ energyKwh: 3 }), null, null]);
    expect(actions[2]).toBeNull();
    expect(actions[3]).toBeNull();
    const late = stepModbusSession({ open, sample: null, sampleAt: null, now: new Date(Date.parse(at(3)) + MODBUS_LOST_MS + 1000) });
    expect(late).toMatchObject({ type: "close", reason: "connection_lost", stopTime: at(3), result: { energyKwh: 3, energySource: "meter" } });
  });

  it("kurze Unterbrechung der Werte schließt den Ladevorgang nicht", () => {
    const { actions } = play([sample({ energyKwh: 0 }), null, sample({ energyKwh: 5 })]);
    expect(actions[1]).toBeNull();
    expect(actions[2]).toMatchObject({ type: "update", energyKwh: 5 });
  });

  it("Pause im Ladevorgang (Status 2 oder 4) hält ihn offen", () => {
    const { actions } = play([sample(), sample({ status: 2, powerKw: 0, energyKwh: 4 }), sample({ status: 3, powerKw: 30, energyKwh: 4.5 })]);
    expect(actions.map((a) => a?.type)).toEqual(["open", "update", "update"]);
  });

  it("deutliche Abweichung zwischen Zähler und Leistung wird nur markiert, der Zähler gilt", () => {
    expect(modbusSessionEnergy({ lastAt: at(0), lastPowerKw: 0, integralKwh: 3, lastEnergyKwh: 10, peakKw: 60, evSocPct: null }))
      .toEqual({ energyKwh: 10, energySource: "meter", mismatch: true, incomplete: false });
  });

  it("zwei Ladepunkte gleichzeitig laufen unabhängig", () => {
    const a = play([sample({ energyKwh: 0 }), sample({ energyKwh: 2 }), sample({ status: 0, powerKw: 0 })]);
    const b = play([sample({ status: 0, powerKw: 0 }), sample({ energyKwh: 0 }), sample({ energyKwh: 1 })]);
    expect(a.actions.map((x) => x?.type)).toEqual(["open", "update", "close"]);
    expect(b.actions.map((x) => x?.type)).toEqual([undefined, "open", "update"]);
  });
});

describe("Werte eines Ladepunkts aus der Lieferung", () => {
  const bindings = { cp_a_status: "st", cp_a_power_w: "pw", cp_a_energy_wh: "en", cp_a_ev_soc_pct: "soc" };
  it("rechnet nach der Einheit des Miniservers um (kW, kWh)", () => {
    const sensors = [
      { id: "st", rawValue: 3, unit: "", status: "online" }, { id: "pw", rawValue: 61.5, unit: "kW", status: "online" },
      { id: "en", rawValue: 12.4, unit: "kWh", status: "online" }, { id: "soc", rawValue: 55, unit: "", status: "online" },
    ];
    expect(connectorSampleFromSensors(bindings, sensors, "cp_a")).toEqual({ status: 3, powerKw: 61.5, energyKwh: 12.4, evSocPct: 55 });
  });
  it("ohne Einheit: Rohwert in W wird in kW umgerechnet, nie als kW übernommen; Energie in Wh", () => {
    const sensors = [{ id: "st", rawValue: 3 }, { id: "pw", rawValue: 94200 }, { id: "en", rawValue: 12400 }];
    expect(connectorSampleFromSensors(bindings, sensors, "cp_a", 360)).toMatchObject({ powerKw: 94.2, energyKwh: 12.4, evSocPct: null });
    expect(connectorSampleFromSensors(bindings, [{ id: "st", rawValue: 3 }, { id: "pw", rawValue: 94200, unit: "" }], "cp_a", 360)).toMatchObject({ powerKw: 94.2 });
  });
  it("Staging-Fall: 942.000 mit Einheit kW liegt über der Nennleistung und wird verworfen", () => {
    const sensors = [{ id: "st", rawValue: 3 }, { id: "pw", rawValue: 942000, unit: "kW" }, { id: "en", rawValue: 0, unit: "kWh" }];
    expect(connectorSampleFromSensors(bindings, sensors, "cp_a", 360)).toMatchObject({ status: 3, powerKw: null, powerImplausible: true });
    // Ohne bekannte Nennleistung gilt die feste Obergrenze
    expect(connectorSampleFromSensors(bindings, sensors, "cp_a")).toMatchObject({ powerKw: null, powerImplausible: true });
    // Bis 20 % über der Nennleistung bleibt der Wert gültig
    expect(connectorSampleFromSensors(bindings, [{ id: "st", rawValue: 3 }, { id: "pw", rawValue: 400, unit: "kW" }], "cp_a", 360)).toMatchObject({ powerKw: 400 });
  });
  it("verworfene Leistung: Ladevorgang entsteht aus dem Status, ohne Spitze und ohne Energie aus der Leistung, gekennzeichnet", () => {
    const bad = sample({ powerKw: null, powerImplausible: true });
    const { actions } = play([bad, bad, bad, sample({ status: 1, powerKw: 0 })]);
    expect(actions[0]).toMatchObject({ type: "open", state: { peakKw: 0, implausible: true } });
    const close = actions[3] as Extract<ModbusSessionAction, { type: "close" }>;
    expect(close.result).toMatchObject({ energyKwh: 0, incomplete: true });
    expect(close.state.peakKw).toBe(0);
  });
  it("Lieferabstand über 3,5 Minuten: der Abschnitt fehlt im Ersatzwert und wird als Lücke festgehalten", () => {
    const { actions } = play([sample(), sample(), sample(), sample({ status: 1, powerKw: 0 })], 4);
    const close = actions[3] as Extract<ModbusSessionAction, { type: "close" }>;
    expect(close.state.gapS).toBe(720);
    expect(close.result).toMatchObject({ energySource: "power_integral", energyKwh: 0, incomplete: true });
    // Im 3-Minuten-Takt ohne Lücke
    const ok = play([sample(), sample(), sample({ status: 1, powerKw: 0 })]).actions[2] as Extract<ModbusSessionAction, { type: "close" }>;
    expect(ok.state.gapS).toBeUndefined();
    expect(ok.result.incomplete).toBe(false);
  });
  it("Leistung in W wird umgerechnet", () => {
    const sensors = [{ id: "st", rawValue: 3 }, { id: "pw", rawValue: 60000, unit: "W" }];
    expect(connectorSampleFromSensors(bindings, sensors, "cp_a")).toMatchObject({ powerKw: 60, energyKwh: null });
  });
  it("nicht zugeordneter Ladepunkt liefert nichts", () => {
    expect(connectorSampleFromSensors(bindings, [{ id: "st", rawValue: 3 }], "cp_b")).toBeNull();
  });
});
