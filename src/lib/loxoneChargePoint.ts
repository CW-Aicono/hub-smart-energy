import type { ChargePointStatusKey } from "./chargePointStatus";

/** Zuordnung der Miniserver-Sensoren einer über Loxone angebundenen Ladestation. */
export interface LoxoneBindings {
  power_sensor_id?: string | null;
  energy_sensor_id?: string | null;
}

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
  powerKw: number | null;
  energyKwh: number | null;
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
 * Ohne zugeordneten Leistungssensor: nicht eingerichtet. Ohne aktuellen Stand: offline.
 */
export function resolveLoxoneChargePointLive(input: {
  bindings: LoxoneBindings | null | undefined;
  sensors: LoxoneSensorValue[] | null | undefined;
  fetchedAt: string | null | undefined;
  now?: number;
}): LoxoneChargePointLive {
  const updatedAt = input.fetchedAt ?? null;
  const none = { online: false, powerKw: null, energyKwh: null, updatedAt };
  const powerId = input.bindings?.power_sensor_id;
  if (!powerId) return { ...none, status: "unconfigured" };

  const age = updatedAt ? (input.now ?? Date.now()) - Date.parse(updatedAt) : NaN;
  const sensors = input.sensors ?? [];
  const power = sensors.find((s) => s.id === powerId);
  if (!(age <= LOXONE_STALE_MS) || !power || String(power.status ?? "").toLowerCase() === "offline") {
    return { ...none, status: "offline" };
  }

  const powerKw = sensorPowerKw(power);
  const energyId = input.bindings?.energy_sensor_id;
  const energyKwh = sensorEnergyKwh(energyId ? sensors.find((s) => s.id === energyId) : power);
  const status: ChargePointStatusKey =
    powerKw === null ? "unknown" : powerKw >= LOXONE_CHARGING_MIN_KW ? "charging" : "available";
  return { status, online: true, powerKw, energyKwh, updatedAt };
}
