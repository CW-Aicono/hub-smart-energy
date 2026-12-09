import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";

export const ELMI_SETPOINT_FACTOR = 10000;
export const ELMI_CONNECTOR_POWER_UNIT = "kW";
export const ELMI_LIMIT_MAX_AGE_MS = 5 * 60_000;

export interface RegisterStorage {
  device_template?: string | null;
  tenant_id?: string;
  setpoint_integration_id?: string | null;
  setpoint_send_factor?: number | null;
  max_charge_kw?: number | null;
  max_discharge_kw?: number | null;
  register_bindings?: Record<string, string | null | undefined> | null;
}

export const isElmiStorage = (s: RegisterStorage | null | undefined) => s?.device_template === "elmi_aio";
export const storageSetpointFactor = (s: RegisterStorage) => isElmiStorage(s) ? ELMI_SETPOINT_FACTOR : Number(s.setpoint_send_factor ?? 1);

/** Outputs are already scaled by Loxone; protocol raw-register scaling must not be applied again. */
export function elmiPowerLimits(s: RegisterStorage, sensors: LoxoneSensorValue[]) {
  const read = (key: string) => {
    const sensor = sensors.find(v => v.id === s.register_bindings?.[key]);
    if (!sensor || sensor.status === "offline") return null;
    const kw = sensorPowerKw(sensor);
    return kw !== null && kw >= 0 ? kw : null;
  };
  return { maxChargeKw: read("available_charge_w"), maxDischargeKw: read("available_discharge_w") };
}

/** Same live register limits for automatic, manual and PV control; missing limits fail closed per direction. */
export async function fetchStoragePowerLimits(admin: any, s: RegisterStorage, now = new Date()) {
  if (!isElmiStorage(s)) return { maxChargeKw: Number(s.max_charge_kw ?? 0), maxDischargeKw: Number(s.max_discharge_kw ?? 0) };
  if (!s.tenant_id || !s.setpoint_integration_id) return { maxChargeKw: 0, maxDischargeKw: 0 };
  const { data, error } = await admin.from("gateway_sensor_snapshots")
    .select("sensors, fetched_at")
    .eq("tenant_id", s.tenant_id)
    .eq("location_integration_id", s.setpoint_integration_id)
    .eq("source", "loxone-api").eq("status", "fresh")
    .gte("fetched_at", new Date(now.getTime() - ELMI_LIMIT_MAX_AGE_MS).toISOString())
    .maybeSingle();
  const limits = elmiPowerLimits(s, !error && Array.isArray(data?.sensors) ? data.sensors : []);
  return { maxChargeKw: limits.maxChargeKw ?? 0, maxDischargeKw: limits.maxDischargeKw ?? 0 };
}