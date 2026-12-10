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

/**
 * Live register limits (1074/1076), null per direction when missing, offline or older than 5 minutes.
 * Non-ELMI storages use their stored limits.
 */
export async function fetchStoragePowerLimitsOrNull(admin: any, s: RegisterStorage, now = new Date()): Promise<{ maxChargeKw: number | null; maxDischargeKw: number | null }> {
  if (!isElmiStorage(s)) return { maxChargeKw: Number(s.max_charge_kw ?? 0), maxDischargeKw: Number(s.max_discharge_kw ?? 0) };
  if (!s.tenant_id || !s.setpoint_integration_id) return { maxChargeKw: null, maxDischargeKw: null };
  const { data, error } = await admin.from("gateway_sensor_snapshots")
    .select("sensors, fetched_at")
    .eq("tenant_id", s.tenant_id)
    .eq("location_integration_id", s.setpoint_integration_id)
    .eq("source", "loxone-api").eq("status", "fresh")
    .gte("fetched_at", new Date(now.getTime() - ELMI_LIMIT_MAX_AGE_MS).toISOString())
    .maybeSingle();
  return elmiPowerLimits(s, !error && Array.isArray(data?.sensors) ? data.sensors : []);
}

/** Upper bound for the minimum power: the smaller of 1074 and 1076; null = limits unavailable, not checked. */
export function minPowerLimitKw(l: { maxChargeKw: number | null; maxDischargeKw: number | null }): number | null {
  return l.maxChargeKw === null || l.maxDischargeKw === null ? null : Math.min(l.maxChargeKw, l.maxDischargeKw);
}

/** Same live register limits for automatic, manual and PV control; missing limits fail closed per direction. */
export async function fetchStoragePowerLimits(admin: any, s: RegisterStorage, now = new Date()) {
  const limits = await fetchStoragePowerLimitsOrNull(admin, s, now);
  return { maxChargeKw: limits.maxChargeKw ?? 0, maxDischargeKw: limits.maxDischargeKw ?? 0 };
}
