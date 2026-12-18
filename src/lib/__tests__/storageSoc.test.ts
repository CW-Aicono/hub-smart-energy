import { describe, expect, it } from "vitest";
import { effectiveSocPct, resolveIngestSocStorage, socSyncPlan, socSyncPlans } from "../../../supabase/functions/_shared/storageSoc";
import { computeZeroGridSetpoint } from "../../../supabase/functions/_shared/elmiAio";

const now = new Date("2026-12-09T10:00:00Z");
const age = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
const SOC = "218db8b7-00bd-0d03-ffffed57184a04d2";
const SOH = "21a1532e-0056-e9f5-ffffed57184a04d2";
const elmi = { id: "elmi", device_template: "elmi_aio", soc_sensor_uuid: SOH, power_meter_id: null, setpoint_integration_id: "ms", register_bindings: { soc_pct: SOC, soh_pct: SOH } };

describe("state of charge age", () => {
  it("treats a missing state of charge as unknown", () => {
    expect(effectiveSocPct(null, age(1), now)).toBeNull();
    expect(effectiveSocPct(60, null, now)).toBeNull();
  });
  it("accepts a 6 minute old value and rejects a 16 minute old one", () => {
    expect(effectiveSocPct(60, age(6), now)).toBe(60);
    expect(effectiveSocPct(60, age(16), now)).toBeNull();
  });
  it("neither charges nor discharges while the state of charge is unknown", () => {
    const base = { currentSetpointKw: 0, bufferKw: 2, minKw: 5, maxChargeKw: 10, maxDischargeKw: 30, minSocPct: 10, scheduleMode: "always" as const, windowStart: "00:00", windowEnd: "00:00", nowMinutes: 600, heartbeatOk: true };
    expect(computeZeroGridSetpoint({ ...base, gridKw: 20, socPct: null })).toEqual({ setpointKw: 0, state: "soc_unknown" });
    expect(computeZeroGridSetpoint({ ...base, gridKw: -20, socPct: null })).toEqual({ setpointKw: 0, state: "soc_unknown" });
    expect(computeZeroGridSetpoint({ ...base, gridKw: 20, socPct: 60 })).toEqual({ setpointKw: -18, state: "active" });
  });
});

describe("Miniserver sync: source of the state of charge", () => {
  it("uses register 1004 for ELMI even when the SOH sensor is stored", () => {
    expect(socSyncPlan(elmi, "ms")).toEqual({ mode: "fixed", uuid: SOC });
  });
  it("leaves ELMI untouched without a 1004 assignment or on another Miniserver", () => {
    expect(socSyncPlan({ ...elmi, register_bindings: {} }, "ms")).toEqual({ mode: "skip" });
    expect(socSyncPlan(elmi, "other")).toEqual({ mode: "skip" });
  });
  it("keeps an assigned source for other storages and only discovers without one", () => {
    expect(socSyncPlan({ id: "a", soc_sensor_uuid: "ABC" }, "ms")).toEqual({ mode: "fixed", uuid: "abc" });
    expect(socSyncPlan({ id: "a", soc_sensor_uuid: null }, "ms")).toEqual({ mode: "discover" });
  });
});

describe("Miniserver sync: other storages next to an ELMI", () => {
  const other = { id: "other", device_template: null, soc_sensor_uuid: null, power_meter_id: null };
  it("does not search by itself when an ELMI uses this Miniserver", () => {
    expect(socSyncPlans([other, elmi], "ms").map((r) => r.plan.mode)).toEqual(["skip", "fixed"]);
  });
  it("still searches without an ELMI on this Miniserver and keeps assigned sources", () => {
    expect(socSyncPlans([other], "ms")[0].plan).toEqual({ mode: "discover" });
    expect(socSyncPlans([other, elmi], "elsewhere")[0].plan).toEqual({ mode: "discover" });
    expect(socSyncPlans([{ ...other, soc_sensor_uuid: "abc" }, elmi], "ms")[0].plan).toEqual({ mode: "fixed", uuid: "abc" });
  });
});

describe("gateway ingest: which storage receives a state of charge", () => {
  const free = { id: "free", device_template: null, soc_sensor_uuid: null, power_meter_id: null };
  it("never writes to an ELMI storage", () => {
    expect(resolveIngestSocStorage([elmi], "meter", SOH)).toBeNull();
    expect(resolveIngestSocStorage([elmi], "meter", SOC)).toBeNull();
  });
  it("uses the fallback only with exactly one storage at the location", () => {
    expect(resolveIngestSocStorage([free], "meter", "x")).toEqual({ storage: free, assignUuid: true });
    expect(resolveIngestSocStorage([free, { ...free, id: "second" }], "meter", "x")).toBeNull();
    expect(resolveIngestSocStorage([free, elmi], "meter", "x")).toBeNull();
  });
  it("does not overwrite an assigned source", () => {
    const assigned = { ...free, soc_sensor_uuid: "other", power_meter_id: "meter" };
    expect(resolveIngestSocStorage([assigned], "meter", "x")).toBeNull();
    expect(resolveIngestSocStorage([{ ...free, soc_sensor_uuid: "other" }], "meter", "x")).toBeNull();
    expect(resolveIngestSocStorage([assigned], "meter", "OTHER")).toEqual({ storage: assigned, assignUuid: false });
  });
  it("assigns the sensor to the storage of its meter when none is set", () => {
    const byMeter = { ...free, power_meter_id: "meter" };
    expect(resolveIngestSocStorage([byMeter, { ...free, id: "second" }], "meter", "x")).toEqual({ storage: byMeter, assignUuid: true });
  });
});
