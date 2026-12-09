import { describe, expect, it } from "vitest";
import { connectorLivePower, totalConnectorPower, type PowerSample } from "../chargePointLivePower";
const now = Date.parse("2026-12-09T07:00:00Z");
const sample = (connector_id: number, value: number, extra: Partial<PowerSample> = {}): PowerSample => ({ connector_id, value, measurand: "Power.Active.Import", phase: null, unit: "W", sampled_at: new Date(now).toISOString(), ...extra });
describe("connector live power", () => {
  it("keeps 11 kW on connector 1 and 22 kW on connector 2 distinct", () => {
    const readings = connectorLivePower([sample(1, 11000), sample(2, 22, { unit: "kW" })], now);
    expect(readings[1].powerKw).toBe(11);
    expect(readings[2].powerKw).toBe(22);
    expect(totalConnectorPower(readings, [1, 2])).toBe(33);
  });
  it("does not multiply station totals or double-count phases", () => {
    const readings = connectorLivePower([sample(0, 33000), sample(1, 11000), sample(1, 4000, { phase: "L1" })], now);
    expect(readings[1].powerKw).toBe(11);
    expect(readings[2]).toBeUndefined();
    expect(totalConnectorPower(readings, [1, 2])).toBe(33);
    expect(totalConnectorPower({ 1: readings[1] }, [1, 2])).toBeNull();
  });
  it("sums per-phase power and retains phase currents", () => {
    const readings = connectorLivePower([sample(1, 1000, { phase: "L1" }), sample(1, 2000, { phase: "L2" }), sample(1, 3000, { phase: "L3" }), sample(1, 16, { phase: "L1", measurand: "Current.Import", unit: "A" })], now);
    expect(readings[1].powerKw).toBe(6);
    expect(readings[1].currentByPhase).toEqual({ L1: 16 });
  });
  it("uses U × I only as an explicitly marked estimate without inventing phases", () => {
    const readings = connectorLivePower([sample(2, 230, { measurand: "Voltage", phase: "L1-N", unit: "V" }), sample(2, 16, { measurand: "Current.Import", phase: "L1", unit: "A" })], now);
    expect(readings[2].powerKw).toBe(3.68);
    expect(readings[2].estimated).toBe(true);
  });
  it("does not infer a phase count from phase-less readings", () => {
    const readings = connectorLivePower([sample(2, 230, { measurand: "Voltage", unit: "V" }), sample(2, 16, { measurand: "Current.Import", unit: "A" })], now);
    expect(readings[2].powerKw).toBeNull();
  });
  it("expires values after five minutes and ignores unsupported units", () => {
    expect(connectorLivePower([sample(1, 11000, { sampled_at: new Date(now - 300001).toISOString() })], now)[1]).toBeUndefined();
    expect(connectorLivePower([sample(1, 11000, { unit: "MW-invalid" })], now)[1].powerKw).toBeNull();
  });
});
