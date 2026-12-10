import { heartbeatAckOnline, heartbeatFeedbackSeenAt } from "./elmiAio.ts";

/** Zustände, die aus Miniserver-Werten entstehen können (Teilmenge der Ladepunkt-Zustände der App). */
export type LoxoneChargePointStatus = "unconfigured" | "offline" | "unknown" | "charging" | "preparing" | "available";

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

/** Mit der Ladestation verknüpfter Speicher: seine Registertabelle liefert fehlende Zuordnungen. */
export interface LinkedStorageRef {
  device_template?: string | null;
  cp_power_unit?: string | null;
  setpoint_integration_id?: string | null;
  heartbeat_mode?: string | null;
  /** Zuletzt ungleich 0 gelesene Heartbeat-Rückmeldung (nur Signalart „1 / 0“). */
  heartbeat_ack_seen_at?: string | null;
  register_bindings?: Record<string, string | null | undefined> | null;
}

export interface LoxoneSources {
  heartbeatAckId: string | null;
  vehicleStatusIds: string[];
  vehiclePowerIds: string[];
  /** true = nicht am Ladepunkt gewählt, sondern aus der Registertabelle des Speichers übernommen. */
  auto: { heartbeatAck: boolean; vehicleStatus: boolean; vehiclePower: boolean };
}

/**
 * Welche Miniserver-Werte für Heartbeat-Rückmeldung, Fahrzeugstatus und Ladeleistung gelten.
 * Eine Auswahl am Ladepunkt hat Vorrang; sonst gelten die Zuordnungen der Registertabelle
 * (1052, 1308/1358, 1306/1356) – aber nur, wenn Speicher und Ladepunkt denselben Miniserver nutzen.
 */
export function resolveLoxoneSources(
  bindings: LoxoneBindings | null | undefined,
  storage?: LinkedStorageRef | null,
  integrationId?: string | null,
): LoxoneSources {
  const b = bindings ?? {};
  const sameMiniserver = !!storage
    && (!storage.setpoint_integration_id || !integrationId || storage.setpoint_integration_id === integrationId);
  const reg = (sameMiniserver && storage?.register_bindings) || {};
  const pick = (...keys: string[]) => keys.map((k) => reg[k]).filter((v): v is string => typeof v === "string" && v !== "");
  const autoStatus = pick("cp_a_status", "cp_b_status");
  const autoPower = pick("cp_a_power_w", "cp_b_power_w");
  const autoAck = pick("heartbeat_ack")[0] ?? null;
  return {
    heartbeatAckId: b.heartbeat_ack_sensor_id || autoAck,
    vehicleStatusIds: b.vehicle_status_sensor_id ? [b.vehicle_status_sensor_id] : autoStatus,
    vehiclePowerIds: b.vehicle_power_sensor_id ? [b.vehicle_power_sensor_id] : autoPower,
    auto: {
      heartbeatAck: !b.heartbeat_ack_sensor_id && !!autoAck,
      vehicleStatus: !b.vehicle_status_sensor_id && autoStatus.length > 0,
      vehiclePower: !b.vehicle_power_sensor_id && autoPower.length > 0,
    },
  };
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
  /** Zählerstände eines Loxone-Zählerbausteins in kWh: MrC (Bezug) und MrD (Lieferung). */
  totalConsumption?: number | null;
  totalDelivery?: number | null;
}

export interface LoxoneChargePointLive {
  status: LoxoneChargePointStatus;
  online: boolean;
  /** Ladeleistung ins Fahrzeug; null, wenn nur die Netzleistung bekannt ist. */
  powerKw: number | null;
  /** Netzleistung der Station (Bezug inkl. Speicher und Standby), nur bei power_kind "grid". */
  gridKw: number | null;
  /** Zählerstand Bezug (aufgenommene kWh, Loxone MrC). */
  energyKwh: number | null;
  /** Zählerstand Lieferung (abgegebene kWh, Loxone MrD); null, wenn der Zähler nur eine Richtung hat. */
  deliveryKwh: number | null;
  /** Grund für „offline“: Heartbeat-Rückmeldung fehlt oder Miniserver-Stand veraltet/fehlt. */
  offlineReason: "heartbeat" | "stale" | null;
  /** false = Heartbeat-Rückmeldung zugeordnet, kommt aber nicht passend zurück. */
  heartbeatOk: boolean | null;
  heartbeatSeenAt?: string | null;
  updatedAt: string | null;
  connectors?: Record<number, { status: LoxoneChargePointStatus; powerKw: number | null }>;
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

/** Gespeicherter Anzeigewert im deutschen Format („1.234“ bzw. „1.234,5“) als Zahl. */
function fromGermanText(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Zählerstand Bezug: Hauptwert in einer Energieeinheit, sonst MrC des Zählerbausteins.
 * Liefert der Baustein keine getrennten Richtungen, gilt sein Gesamtwert.
 */
export function sensorEnergyKwh(sensor: LoxoneSensorValue | undefined): number | null {
  if (!sensor) return null;
  const direct = convert(sensor.rawValue, sensor.unit, ENERGY_FACTORS);
  if (direct !== null) return direct;
  if (typeof sensor.totalConsumption === "number") return sensor.totalConsumption;
  // Zweirichtungszähler ohne Bezugswert: der Gesamtwert wäre die Lieferung – nichts behaupten.
  if (typeof sensor.totalDelivery === "number") return null;
  return convert(fromGermanText(sensor.secondaryValue), sensor.secondaryUnit, ENERGY_FACTORS);
}

/** Zählerstand Lieferung (MrD) eines Zweirichtungszählers. */
export function sensorDeliveryKwh(sensor: LoxoneSensorValue | undefined): number | null {
  return typeof sensor?.totalDelivery === "number" ? sensor.totalDelivery : null;
}

/**
 * Live-Zustand einer Ladestation aus dem zuletzt gespeicherten Miniserver-Stand.
 * - Online: aktueller Stand; ist eine Heartbeat-Rückmeldung zugeordnet, zusätzlich nur laut
 *   heartbeatAckOnline (fünf Minuten ohne passende Rückmeldung; keine Regelfreigabe).
 * - Lädt: laut Statuswert der Station, sonst laut Leistung ins Fahrzeug. Die Netzleistung
 *   einer Station mit Speicher (Standby, Speicherladung) sagt nichts über ein Fahrzeug.
 * - Fehlende Zuordnungen kommen aus der Registertabelle des verknüpften Speichers.
 */
export function resolveLoxoneChargePointLive(input: {
  bindings: LoxoneBindings | null | undefined;
  sensors: LoxoneSensorValue[] | null | undefined;
  fetchedAt: string | null | undefined;
  storage?: LinkedStorageRef | null;
  integrationId?: string | null;
  now?: number;
}): LoxoneChargePointLive {
  const b = input.bindings ?? {};
  const src = resolveLoxoneSources(b, input.storage, input.integrationId);
  const updatedAt = input.fetchedAt ?? null;
  const none = { online: false, powerKw: null, gridKw: null, energyKwh: null, deliveryKwh: null, offlineReason: null, updatedAt, heartbeatOk: null };
  const primaryId = b.power_sensor_id || src.vehiclePowerIds[0] || src.vehicleStatusIds[0];
  if (!primaryId) return { ...none, status: "unconfigured" };

  const now = input.now ?? Date.now();
  const readAt = updatedAt ? Date.parse(updatedAt) : NaN;
  const age = now - readAt;
  const sensors = input.sensors ?? [];
  const find = (id?: string | null) => (id ? sensors.find((s) => s.id === id) : undefined);
  const primary = find(primaryId);
  if (!(age <= LOXONE_STALE_MS) || !primary || String(primary.status ?? "").toLowerCase() === "offline") {
    return { ...none, status: "offline", offlineReason: "stale" };
  }

  const seenAt = input.storage?.heartbeat_ack_seen_at ? Date.parse(input.storage.heartbeat_ack_seen_at) : NaN;
  const feedbackInput = {
        // Ohne verknüpften Speicher gilt wie bisher die Prüfung auf den gesendeten Zählerwert.
        mode: input.storage ? input.storage.heartbeat_mode ?? "pulse" : "counter",
        ackValue: find(src.heartbeatAckId)?.rawValue,
        readAtMs: readAt,
        seenAtMs: Number.isFinite(seenAt) ? seenAt : null,
        nowMs: now,
      };
  const seen = src.heartbeatAckId ? heartbeatFeedbackSeenAt(feedbackInput) : null;
  const heartbeatSeenAt = seen === null ? null : new Date(seen).toISOString();
  const heartbeatOk = src.heartbeatAckId ? heartbeatAckOnline(feedbackInput) : null;
  if (heartbeatOk === false) return { ...none, status: "offline", offlineReason: "heartbeat", heartbeatOk, heartbeatSeenAt };

  const isGrid = b.power_kind === "grid";
  const measured = sensorPowerKw(find(b.power_sensor_id));
  const hasVehiclePower = src.vehiclePowerIds.length > 0;
  const regUnit = input.storage?.device_template === "elmi_aio" ? "kW" : input.storage?.cp_power_unit;
  const readVehiclePower = (id: string) => {
    const sensor = find(id);
    const isRegister = [input.storage?.register_bindings?.cp_a_power_w, input.storage?.register_bindings?.cp_b_power_w].includes(id);
    return (sensor && isRegister && input.storage?.device_template === "elmi_aio" ? convert(sensor.rawValue, "kW", POWER_FACTORS) : sensorPowerKw(sensor)) ?? (sensor && isRegister && isPowerUnit(regUnit) ? convert(sensor.rawValue, regUnit, POWER_FACTORS) : null);
  };
  const vehicleValues = src.vehiclePowerIds.map((id) => readVehiclePower(id)).filter((v): v is number => v !== null);
  const vehicleKw = vehicleValues.length ? vehicleValues.reduce((a, v) => a + v, 0) : null;
  const powerKw = hasVehiclePower ? vehicleKw : isGrid ? null : measured;
  const gridKw = isGrid ? measured : null;
  const meter = find(b.energy_sensor_id) ?? find(b.power_sensor_id);
  const energyKwh = sensorEnergyKwh(meter);
  const deliveryKwh = sensorDeliveryKwh(meter);

  let status: LoxoneChargePointStatus;
  if (src.vehicleStatusIds.length > 0) {
    // Mehrere Ladepunkte (A/B): die Station lädt, sobald einer lädt.
    const values = src.vehicleStatusIds.map((id) => toNumber(find(id)?.rawValue)).filter((v): v is number => v !== null);
    const charging = parseValues(b.charging_values, DEFAULT_CHARGING_VALUES);
    const connected = parseValues(b.connected_values, DEFAULT_CONNECTED_VALUES);
    status = values.length === 0 ? "unknown"
      : values.some((v) => charging.includes(v)) ? "charging"
      : values.some((v) => connected.includes(v)) ? "preparing"
      : "available";
  } else if (hasVehiclePower || !isGrid) {
    status = powerKw === null ? "unknown" : powerKw >= LOXONE_CHARGING_MIN_KW ? "charging" : "available";
  } else {
    // Nur Netzleistung bekannt: ohne Fahrzeug-Wert wird kein Ladevorgang behauptet.
    status = "available";
  }
  const sameMiniserver = !input.storage?.setpoint_integration_id || !input.integrationId || input.storage.setpoint_integration_id === input.integrationId;
  const reg = sameMiniserver ? input.storage?.register_bindings ?? {} : {};
  const connectors: Record<number, { status: LoxoneChargePointStatus; powerKw: number | null }> = {};
  for (const [index, prefix] of ["a", "b"].entries()) {
    const powerId = index === 0 && b.vehicle_power_sensor_id ? b.vehicle_power_sensor_id : reg[`cp_${prefix}_power_w`];
    const statusId = index === 0 && b.vehicle_status_sensor_id ? b.vehicle_status_sensor_id : reg[`cp_${prefix}_status`];
    if (!powerId && !statusId) continue;
    const sensor = find(powerId);
    // Zero is unit-independent; non-zero without a known unit remains unknown (no scaling guesses).
    const kw = (powerId ? readVehiclePower(powerId) : null) ?? (toNumber(sensor?.rawValue) === 0 ? 0 : null);
    const value = toNumber(find(statusId)?.rawValue);
    const state: LoxoneChargePointStatus = value === null
      ? kw === null ? "unknown" : kw >= LOXONE_CHARGING_MIN_KW ? "charging" : "available"
      : parseValues(b.charging_values, DEFAULT_CHARGING_VALUES).includes(value) ? "charging"
      : parseValues(b.connected_values, DEFAULT_CONNECTED_VALUES).includes(value) ? "preparing"
      : value === 0 ? "unknown" : value === 5 || value === 6 || value === 7 ? "unknown" : "available";
    connectors[index + 1] = { status: state, powerKw: kw };
  }
  return { status, online: true, powerKw, gridKw, energyKwh, deliveryKwh, offlineReason: null, updatedAt, heartbeatOk, heartbeatSeenAt, connectors };
}

function parseValues(text: string | null | undefined, fallback: string): number[] {
  return String(text || fallback).split(/[;,\s]+/).map((v) => Number(v)).filter((n) => Number.isFinite(n));
}
