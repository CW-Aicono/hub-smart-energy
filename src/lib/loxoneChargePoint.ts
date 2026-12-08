import type { ChargePointStatusKey } from "./chargePointStatus";
import { isHeartbeatAckFresh } from "../../supabase/functions/_shared/elmiAio";

/** Zuordnung der Miniserver-Sensoren einer über Loxone angebundenen Ladestation. */
export interface LoxoneBindings {
  power_sensor_id?: string | null;
  energy_sensor_id?: string | null;
  /** "charging": der Leistungssensor misst die Ladeleistung. "grid": Netzleistung der Station (mit Speicher). */
  power_kind?: string | null;
  /** Leistung, die wirklich ins Fahrzeug geht. */
  vehicle_power_sensor_id?: string | null;
  /** Statuswert der Station: Fahrzeug angeschlossen / lädt. */
  vehicle_status_sensor_id?: string | null;
  /** Statuswerte für „lädt“ bzw. „Fahrzeug angeschlossen“, durch Komma getrennt. */
  charging_values?: string | null;
  connected_values?: string | null;
  /** Rückmeldung des Heartbeats aus der Station. */
  heartbeat_ack_sensor_id?: string | null;
}

export const DEFAULT_CHARGING_VALUES = "3";
export const DEFAULT_CONNECTED_VALUES = "2,4";

export interface LoxoneSensorValue {
  id: string;
  rawValue?: number | string | null;
  unit?: string | null;
  status?: string | null;
  secondaryValue?: number | string | null;
  secondaryUnit?: string | null;
}

export interface LoxoneChargePointLive {
  status: ChargePointStatusKey;
  online: boolean;
  /** Ladeleistung ins Fahrzeug; null, wenn nur die Netzleistung bekannt ist. */
  powerKw: number | null;
  /** Netzleistung der Station (Bezug inkl. Speicher und Standby), nur bei power_kind "grid". */
  gridKw: number | null;
  energyKwh: number | null;
  /** false = Heartbeat-Rückmeldung zugeordnet, kommt aber nicht passend zurück. */
  heartbeatOk: boolean | null;
  updatedAt: string | null;
}

/** Älter als 10 Minuten gilt der Miniserver-Stand als nicht mehr aktuell. */
export const LOXONE_STALE_MS = 10 * 60_000;
/** Ab dieser Leistung gilt die Station als ladend. */
export const LOXONE_CHARGING_MIN_KW = 0.1;

const POWER_FACTORS: Record<string, number> = { w: 0.001, kw: 1, mw: 1000 };
const ENERGY_FACTORS: Record<string, number> = { wh: 0.001, kwh: 1, mwh: 1000 };

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function convert(value: unknown, unit: unknown, factors: Record<string, number>): number | null {
  const factor = factors[String(unit ?? "").trim().toLowerCase()];
  const n = toNumber(value);
  return factor === undefined || n === null ? null : n * factor;
}

export const isPowerUnit = (unit: unknown) => String(unit ?? "").trim().toLowerCase() in POWER_FACTORS;
export const isEnergyUnit = (unit: unknown) => String(unit ?? "").trim().toLowerCase() in ENERGY_FACTORS;

export function sensorPowerKw(sensor: LoxoneSensorValue | undefined): number | null {
  return sensor ? convert(sensor.rawValue, sensor.unit, POWER_FACTORS) : null;
}

/** Zählerstand: Hauptwert in einer Energieeinheit, sonst der Gesamtwert eines Leistungszählers. */
export function sensorEnergyKwh(sensor: LoxoneSensorValue | undefined): number | null {
  if (!sensor) return null;
  return convert(sensor.rawValue, sensor.unit, ENERGY_FACTORS)
    ?? convert(sensor.secondaryValue, sensor.secondaryUnit, ENERGY_FACTORS);
}

/**
 * Live-Zustand einer Ladestation aus dem zuletzt gespeicherten Miniserver-Stand.
 * - Online: aktueller Stand; ist eine Heartbeat-Rückmeldung zugeordnet, zusätzlich nur,
 *   wenn sie einen in den letzten 60 s gesendeten Zählerwert zeigt.
 * - Lädt: laut Statuswert der Station, sonst laut Leistung ins Fahrzeug. Die Netzleistung
 *   einer Station mit Speicher (Standby, Speicherladung) sagt nichts über ein Fahrzeug.
 */
export function resolveLoxoneChargePointLive(input: {
  bindings: LoxoneBindings | null | undefined;
  sensors: LoxoneSensorValue[] | null | undefined;
  fetchedAt: string | null | undefined;
  now?: number;
}): LoxoneChargePointLive {
  const b = input.bindings ?? {};
  const updatedAt = input.fetchedAt ?? null;
  const none = { online: false, powerKw: null, gridKw: null, energyKwh: null, updatedAt, heartbeatOk: null };
  const primaryId = b.power_sensor_id || b.vehicle_power_sensor_id || b.vehicle_status_sensor_id;
  if (!primaryId) return { ...none, status: "unconfigured" };

  const readAt = updatedAt ? Date.parse(updatedAt) : NaN;
  const age = (input.now ?? Date.now()) - readAt;
  const sensors = input.sensors ?? [];
  const find = (id?: string | null) => (id ? sensors.find((s) => s.id === id) : undefined);
  const primary = find(primaryId);
  if (!(age <= LOXONE_STALE_MS) || !primary || String(primary.status ?? "").toLowerCase() === "offline") {
    return { ...none, status: "offline" };
  }

  const heartbeatOk = b.heartbeat_ack_sensor_id
    ? isHeartbeatAckFresh(find(b.heartbeat_ack_sensor_id)?.rawValue, readAt)
    : null;
  if (heartbeatOk === false) return { ...none, status: "offline", heartbeatOk };

  const isGrid = b.power_kind === "grid";
  const measured = sensorPowerKw(find(b.power_sensor_id));
  const vehicleKw = b.vehicle_power_sensor_id ? sensorPowerKw(find(b.vehicle_power_sensor_id)) : null;
  const powerKw = b.vehicle_power_sensor_id ? vehicleKw : isGrid ? null : measured;
  const gridKw = isGrid ? measured : null;
  const energyKwh = sensorEnergyKwh(find(b.energy_sensor_id) ?? find(b.power_sensor_id));

  let status: ChargePointStatusKey;
  const statusValue = b.vehicle_status_sensor_id ? toNumber(find(b.vehicle_status_sensor_id)?.rawValue) : null;
  if (b.vehicle_status_sensor_id) {
    status = statusValue === null ? "unknown"
      : parseValues(b.charging_values, DEFAULT_CHARGING_VALUES).includes(statusValue) ? "charging"
      : parseValues(b.connected_values, DEFAULT_CONNECTED_VALUES).includes(statusValue) ? "preparing"
      : "available";
  } else if (b.vehicle_power_sensor_id || !isGrid) {
    status = powerKw === null ? "unknown" : powerKw >= LOXONE_CHARGING_MIN_KW ? "charging" : "available";
  } else {
    // Nur Netzleistung bekannt: ohne Fahrzeug-Wert wird kein Ladevorgang behauptet.
    status = "available";
  }
  return { status, online: true, powerKw, gridKw, energyKwh, updatedAt, heartbeatOk };
}

function parseValues(text: string | null | undefined, fallback: string): number[] {
  return String(text || fallback).split(/[;,\s]+/).map((v) => Number(v)).filter((n) => Number.isFinite(n));
}
