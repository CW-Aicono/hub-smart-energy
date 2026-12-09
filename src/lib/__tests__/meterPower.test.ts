import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchLatestMeterPowerKw } from "../../../supabase/functions/_shared/meterPower";
import { runZeroGridStorages } from "../../../supabase/functions/_shared/zeroGrid";
import { sendLoxoneValue } from "../../../supabase/functions/_shared/loxoneCommand";

vi.mock("../../../supabase/functions/_shared/loxoneCommand", () => ({ sendLoxoneValue: vi.fn().mockResolvedValue(null) }));

const now = new Date("2026-12-09T07:06:02Z");
const atAge = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const meter = { id: "meter", tenant_id: "tenant", sensor_uuid: "sensor", location_integration_id: "integration", capture_type: "automatic" };
const snapshot = (rawValue: unknown = 9.445, unit = "kW", age = 2) => ({
  tenant_id: "tenant", location_integration_id: "integration", source: "loxone-api", status: "fresh", fetched_at: atAge(age),
  sensors: [{ id: "sensor", rawValue, unit, status: "online", secondaryValue: 3192.135, secondaryUnit: "kWh" }],
});
type Row = Record<string, any>;
function fixture(extra: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = { meters: [meter], ...extra };
  const updates: Row[] = [];
  const from = vi.fn((table: string) => {
    let rows = [...(tables[table] ?? [])];
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn((key: string, value: unknown) => { rows = rows.filter(r => r[key] === value); return q; }),
      gte: vi.fn((key: string, value: string) => { rows = rows.filter(r => r[key] >= value); return q; }),
      ilike: vi.fn((key: string, pattern: string) => { rows = rows.filter(r => String(r[key]).toLowerCase().startsWith(pattern.replace(/%$/, "").toLowerCase())); return q; }),
      order: vi.fn((key: string, opts?: { ascending?: boolean }) => { rows.sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (opts?.ascending === false ? -1 : 1)); return q; }),
      limit: vi.fn((n: number) => { rows = rows.slice(0, n); return q; }),
      or: vi.fn(() => q),
      // Die Laufsperre (nur ems_lock_until) zählt nicht als Sollwert-Speicherung.
      update: vi.fn((patch: Row) => { if (!(Object.keys(patch).length === 1 && "ems_lock_until" in patch)) updates.push(patch); return q; }),
      maybeSingle: vi.fn(async () => ({ data: rows[0] ?? null, error: null })),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
    };
    return q;
  });
  return { admin: { from }, from, updates };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); vi.clearAllMocks(); });
afterEach(() => vi.useRealTimers());

describe("reference meter data source (solution 1)", () => {
  it("prefers the unrounded 2-minute Miniserver value over bridge and history", async () => {
    const { admin, from } = fixture({ gateway_sensor_snapshots: [snapshot()], bridge_raw_samples: [{ uuid: "sensor", value: 30, tenant_id: "tenant", received_at: atAge(1) }], meter_power_readings_5min: [{ meter_id: "meter", power_avg: 31.2, bucket: atAge(6) }] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(9.445);
    expect(from).not.toHaveBeenCalledWith("meter_power_readings_5min");
  });
  it.each([[0, "kW", 0], [-3200, "W", -3.2], [10, "kW", 10]])("preserves zero, export sign and explicit units (%s %s)", async (raw, unit, expected) => {
    const { admin } = fixture({ gateway_sensor_snapshots: [snapshot(raw, unit)] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(expected);
  });
  it.each([
    { ...snapshot(), tenant_id: "other" },
    { ...snapshot(), location_integration_id: "other" },
    { ...snapshot(), source: "other" },
    { ...snapshot(), status: "error" },
    snapshot(10, "kW", 5.001),
    { ...snapshot(), sensors: [{ id: "other", rawValue: 20, unit: "kW", status: "online" }] },
    { ...snapshot(), sensors: [{ id: "sensor", rawValue: 20, unit: "kW", status: "offline" }] },
    snapshot(3192.135, "kWh"), snapshot(null), snapshot("-"), snapshot(10, ""),
  ])("rejects mismatched, stale, missing and non-power snapshot values", async (row) => {
    const { admin } = fixture({ gateway_sensor_snapshots: [row] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBeNull();
  });
  it("accepts a five-minute-old live snapshot at the boundary", async () => {
    const { admin } = fixture({ gateway_sensor_snapshots: [snapshot(10, "kW", 5)] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(10);
  });
  it.each([6.033, 12])("accepts a delayed history bucket %s minutes old", async age => {
    const { admin } = fixture({ meter_power_readings_5min: [{ meter_id: "meter", power_avg: 31.2, bucket: atAge(age) }] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(31.2);
  });
  it("rejects history older than twelve minutes", async () => {
    const { admin } = fixture({ meter_power_readings_5min: [{ meter_id: "meter", power_avg: 31.2, bucket: atAge(12.001) }], meter_power_readings: [{ meter_id: "meter", power_value: 22, recorded_at: atAge(12.001) }] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBeNull();
  });
  it("falls back to raw history within twelve minutes", async () => {
    const { admin } = fixture({ meter_power_readings: [{ meter_id: "meter", power_value: -4, recorded_at: atAge(11) }] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(-4);
  });
  it("does not extend gateway sample freshness", async () => {
    const { admin } = fixture({ bridge_raw_samples: [{ tenant_id: "tenant", uuid: "sensor", value: 10, received_at: atAge(6) }] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBeNull();
  });
  it("keeps simulation values unchanged without accessing snapshots", async () => {
    const { admin, from } = fixture({ meters: [{ ...meter, capture_type: "simulation", sim_unit: "W" }], simulation_meter_state: [{ meter_id: "meter", current_value: 12500 }] });
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(12.5);
    expect(from).not.toHaveBeenCalledWith("gateway_sensor_snapshots");
  });
});

describe("zero-grid full source-to-command flow", () => {
  const storage = { id: "storage", soc_updated_at: atAge(2), control_mode: "zero_grid", status: "active", setpoint_integration_id: "integration", setpoint_control_uuid: "setpoint", zero_ref_meter_id: "meter", last_setpoint_kw: 0, setpoint_send_factor: 10000, min_setpoint_kw: 5, max_charge_kw: 29.2, max_discharge_kw: 29.2, current_soc_pct: 60, min_soc_pct: 5 };
  it("keeps regulating at the reported 08:06 bucket gap using fresh power", async () => {
    const { admin, updates } = fixture({ energy_storages: [storage], gateway_sensor_snapshots: [snapshot(31.2)], meter_power_readings_5min: [{ meter_id: "meter", power_avg: 31.2, bucket: "2026-12-09T07:00:00Z" }] });
    const result = await runZeroGridStorages(admin, now);
    expect(result[0]).toMatchObject({ state: "active", setpoint_kw: -29.2 });
    expect(sendLoxoneValue).toHaveBeenCalledWith("integration", "setpoint", -292000);
    expect(updates[0].zero_last_state).toBe("active");
  });
  it("still sends safety zero when every source is missing; no setpoint hold", async () => {
    const { admin, updates } = fixture({ energy_storages: [{ ...storage, last_setpoint_kw: -29.2 }] });
    const result = await runZeroGridStorages(admin, now);
    expect(result[0]).toMatchObject({ state: "no_data", setpoint_kw: 0 });
    expect(sendLoxoneValue).toHaveBeenCalledWith("integration", "setpoint", 0);
    expect(updates[0].last_setpoint_kw).toBe(0);
  });
  it.each([[ -50, 10, 100000 ], [ 50, -30, -300000 ]])("ELMI uses live 1074/1076 limits and fixed factor for grid %s kW", async (grid, expected, raw) => {
    const registers = { ...snapshot(grid), sensors: [...snapshot(grid).sensors, { id: "1074", rawValue: 10, unit: "kW" }, { id: "1076", rawValue: 30, unit: "kW" }] };
    const elmi = { ...storage, tenant_id: "tenant", device_template: "elmi_aio", max_charge_kw: 99, max_discharge_kw: 99, setpoint_send_factor: 1, register_bindings: { available_charge_w: "1074", available_discharge_w: "1076" } };
    const { admin } = fixture({ energy_storages: [elmi], gateway_sensor_snapshots: [registers] });
    expect((await runZeroGridStorages(admin, now))[0].setpoint_kw).toBe(expected);
    expect(sendLoxoneValue).toHaveBeenCalledWith("integration", "setpoint", raw);
  });
  it.each(["stale", "other tenant", "missing sensor"])("does not use %s ELMI limits or fall back to manual limits", async reason => {
    const registers = { ...snapshot(50), sensors: [...snapshot(50).sensors, { id: "1074", rawValue: 10, unit: "kW" }, { id: reason === "missing sensor" ? "other" : "1076", rawValue: 30, unit: "kW" }] };
    if (reason === "stale") registers.fetched_at = atAge(6);
    if (reason === "other tenant") registers.tenant_id = "other";
    const elmi = { ...storage, tenant_id: "tenant", device_template: "elmi_aio", register_bindings: { available_charge_w: "1074", available_discharge_w: "1076" } };
    const { admin } = fixture({ energy_storages: [elmi], gateway_sensor_snapshots: [registers], meter_power_readings_5min: [{ meter_id: "meter", power_avg: 50, bucket: atAge(1) }] });
    expect((await runZeroGridStorages(admin, now))[0].setpoint_kw).toBe(0);
  });
});