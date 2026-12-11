// Bildet Ladevorgänge aus den Modbus-Werten der Stationen (gateway_sensor_snapshots), nach dem Regellauf.
// Unabhängig von Betriebsart und Pause des Energiemanagements; Fehler hier berühren die Regelung nie.
import { fetchStorageSnapshot } from "./storageControlLog.ts";
import { EMS_VEHICLE_MAX_AGE_MS } from "./storageEms.ts";
import { sensorEnergyKwh, sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";
import { stepModbusSession, type ModbusConnectorSample, type ModbusSessionState } from "./modbusSessions.ts";

const CONNECTORS = [{ connectorId: 1, key: "cp_a" }, { connectorId: 2, key: "cp_b" }];

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/** Ohne bekannte Nennleistung der Station gilt diese Obergrenze für eine glaubwürdige Ladeleistung. */
export const MODBUS_POWER_FALLBACK_MAX_KW = 1000;
/** Duldung über der Nennleistung, bevor ein Wert als falsch skaliert verworfen wird. */
const POWER_TOLERANCE = 1.2;

/**
 * Ladeleistung in kW: Einheit des Miniservers (W, kW, MW); ohne Einheit gilt W, wie das Register benannt ist.
 * Ein Rohwert wird nie ungeprüft als kW übernommen.
 */
export function connectorPowerKw(sensor: LoxoneSensorValue | undefined): number | null {
  if (!sensor) return null;
  const byUnit = sensorPowerKw(sensor);
  if (byUnit !== null) return byUnit;
  const raw = num(sensor.rawValue);
  return raw === null ? null : raw / 1000;
}

/**
 * Werte eines Ladepunkts aus der Lieferung; null = keiner der Werte ist zugeordnet oder lesbar.
 * `maxPowerKw` = Nennleistung der Station: Leistungen darüber (mit Duldung) sind falsch skaliert und werden verworfen.
 */
export function connectorSampleFromSensors(
  bindings: Record<string, string | null | undefined> | null | undefined, sensors: LoxoneSensorValue[], key: string,
  maxPowerKw?: number | null,
): ModbusConnectorSample | null {
  const pick = (suffix: string) => {
    const id = bindings?.[`${key}_${suffix}`];
    const sensor = id ? sensors.find((v) => v.id === id) : undefined;
    return sensor && String(sensor.status ?? "").toLowerCase() !== "offline" ? sensor : undefined;
  };
  const status = pick("status");
  const power = pick("power_w");
  const energy = pick("energy_wh");
  const soc = pick("ev_soc_pct");
  if (!status && !power) return null;
  const limitKw = (typeof maxPowerKw === "number" && maxPowerKw > 0 ? maxPowerKw : MODBUS_POWER_FALLBACK_MAX_KW) * POWER_TOLERANCE;
  const powerKw = connectorPowerKw(power);
  const implausible = powerKw !== null && Math.abs(powerKw) > limitKw;
  return {
    status: num(status?.rawValue),
    powerKw: implausible ? null : powerKw,
    // Energie in der Einheit des Miniservers; ohne Einheit Wh (1310/1360).
    energyKwh: energy ? sensorEnergyKwh(energy) ?? (num(energy.rawValue) === null ? null : (num(energy.rawValue) as number) / 1000) : null,
    evSocPct: num(soc?.rawValue),
    ...(implausible ? { powerImplausible: true } : {}),
  };
}

// deno-lint-ignore no-explicit-any
export async function runModbusSessions(admin: any, now = new Date()): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const results: any[] = [];
  const { data: storages, error } = await admin.from("energy_storages")
    .select("id, tenant_id, charge_point_id, register_bindings, setpoint_integration_id")
    .not("charge_point_id", "is", null);
  if (error) throw error;
  for (const s of storages ?? []) {
    try {
      const { data: cp, error: cpError } = await admin.from("charge_points")
        .select("id, tenant_id, data_source, ocpp_link, max_power_kw").eq("id", s.charge_point_id).maybeSingle();
      if (cpError) throw cpError;
      // Bei OCPP an AICONO zählt OCPP: keine zweiten Ladevorgänge aus Modbus.
      if (!cp || cp.data_source !== "loxone" || cp.ocpp_link === "aicono") continue;
      const snap = await fetchStorageSnapshot(admin, s);
      const fresh = !!snap.fetchedAt && now.getTime() - new Date(snap.fetchedAt).getTime() <= EMS_VEHICLE_MAX_AGE_MS;
      const { data: openRows, error: openError } = await admin.from("charging_sessions")
        .select("id, connector_id, start_time, modbus_state")
        .eq("charge_point_id", cp.id).eq("source", "modbus").eq("status", "active");
      if (openError) throw openError;
      for (const c of CONNECTORS) {
        // deno-lint-ignore no-explicit-any
        const row = (openRows ?? []).find((r: any) => r.connector_id === c.connectorId);
        const sample = fresh ? connectorSampleFromSensors(s.register_bindings, snap.sensors, c.key, num(cp.max_power_kw)) : null;
        const action = stepModbusSession({
          open: row ? { id: row.id, startTime: row.start_time, state: row.modbus_state as ModbusSessionState } : null,
          sample, sampleAt: fresh ? snap.fetchedAt : null, now,
        });
        if (!action) continue;
        if (action.type === "open") {
          const { error: e } = await admin.from("charging_sessions").insert({
            tenant_id: cp.tenant_id, charge_point_id: cp.id, connector_id: c.connectorId, source: "modbus", status: "active",
            start_time: action.startTime, energy_kwh: 0, peak_power_kw: action.state.peakKw,
            ev_soc_start_pct: action.evSocStartPct, modbus_state: action.state,
          });
          if (e) throw e;
        } else if (action.type === "update") {
          const { error: e } = await admin.from("charging_sessions").update({
            energy_kwh: action.energyKwh, peak_power_kw: action.state.peakKw, ev_soc_end_pct: action.state.evSocPct, modbus_state: action.state,
          }).eq("id", action.id);
          if (e) throw e;
        } else {
          const { error: e } = await admin.from("charging_sessions").update({
            status: "completed", stop_time: action.stopTime, stop_reason: action.reason === "connection_lost" ? "ConnectionLost" : "EVDisconnected",
            energy_kwh: action.result.energyKwh, energy_source: action.result.energySource, peak_power_kw: action.state.peakKw,
            ev_soc_end_pct: action.state.evSocPct, modbus_state: { ...action.state, mismatch: action.result.mismatch, incomplete: action.result.incomplete },
          }).eq("id", action.id);
          if (e) throw e;
        }
        results.push({ charge_point_id: cp.id, connector_id: c.connectorId, action: action.type });
      }
    } catch (e) {
      console.warn(`[modbus-sessions] storage ${s.id}:`, (e as Error).message);
      results.push({ storage_id: s.id, error: true });
    }
  }
  return results;
}
