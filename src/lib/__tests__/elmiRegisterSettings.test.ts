import { describe, expect, it } from "vitest";
import { elmiPowerLimits, fetchStoragePowerLimits, storageSetpointFactor } from "../../../supabase/functions/_shared/elmiRegisterSettings";
import { resolveLoxoneChargePointLive } from "../loxoneChargePoint";

const storage = { device_template: "elmi_aio", tenant_id: "tenant", setpoint_integration_id: "integration", max_charge_kw: 99, max_discharge_kw: 99, setpoint_send_factor: 1, register_bindings: { available_charge_w: "1074", available_discharge_w: "1076" } };
describe("ELMI automatic register settings", () => {
  it("takes the charging limit from register 1074, not the stored manual limit", () => {
    expect(elmiPowerLimits(storage, [{ id: "1074", rawValue: 10, unit: "kW" }]).maxChargeKw).toBe(10);
  });
  it("takes the discharging limit from register 1076", () => {
    expect(elmiPowerLimits(storage, [{ id: "1076", rawValue: 30, unit: "kW" }]).maxDischargeKw).toBe(30);
  });
  it("honours a zero limit and changing station limits", () => {
    expect(elmiPowerLimits(storage, [{ id: "1074", rawValue: 0, unit: "kW" }, { id: "1076", rawValue: 7000, unit: "W" }])).toEqual({ maxChargeKw: 0, maxDischargeKw: 7 });
  });
  it("does not substitute manually configured power for missing or invalid registers", () => {
    expect(elmiPowerLimits(storage, [{ id: "1074", rawValue: -10, unit: "kW" }, { id: "1076", rawValue: 30, unit: "kWh" }])).toEqual({ maxChargeKw: null, maxDischargeKw: null });
  });
  it("fixes the ELMI send factor at 10000 while preserving other storage factors", () => {
    expect(storageSetpointFactor(storage) * 10).toBe(100000);
    expect(storageSetpointFactor({ device_template: "other", setpoint_send_factor: 1000 })).toBe(1000);
  });
  it("uses kW for ELMI A/B without a selectable output unit", () => {
    const live = resolveLoxoneChargePointLive({ bindings: {}, storage: { device_template: "elmi_aio", cp_power_unit: null, register_bindings: { cp_a_power_w: "a", cp_b_power_w: "b", cp_a_status: "as", cp_b_status: "bs" } }, sensors: [{ id: "a", rawValue: 10 }, { id: "b", rawValue: 22 }, { id: "as", rawValue: 3 }, { id: "bs", rawValue: 3 }], fetchedAt: new Date(1000000).toISOString(), now: 1000000 });
    expect(live.connectors?.[1]?.powerKw).toBe(10);
    expect(live.connectors?.[2]?.powerKw).toBe(22);
    expect(live.powerKw).toBe(32);
    expect(live.status).toBe("charging");
  });
  it("keeps legacy storage limits without querying ELMI registers", async () => {
    expect(await fetchStoragePowerLimits({}, { max_charge_kw: 12, max_discharge_kw: 25 })).toEqual({ maxChargeKw: 12, maxDischargeKw: 25 });
  });
});