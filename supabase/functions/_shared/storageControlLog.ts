import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";
import type { MeterPowerReading } from "./meterPower.ts";

/**
 * Regelverlauf eines Speichers (Tabelle storage_control_log).
 * Geschrieben wird erst nach dem Sollwertversand; ein Fehler hier darf weder
 * den Sollwert noch den Heartbeat beeinflussen – deshalb wirft nichts in dieser Datei.
 */
/** fast = Sofort-Regellauf nach Fahrzeugwechsel oder Grenzüberschreitung. */
export type ControlLogEvent = "run" | "fast" | "mode_auto" | "mode_manual" | "manual_setpoint";
export type LimitingFactor = "charge_limit" | "discharge_limit" | "soc_full" | "soc_min" | "soc_unknown" | "min_power" | "grid_export_guard" | "import_guard"
  | "house_fuse" | "station_limit" | "target_soc" | "pv_min_threshold" | "pv_hold" | "vehicle_no_discharge";
export type AckState = "confirmed" | "deviating";

/** Rückmeldung 1078 gilt frühestens nach 30 s und höchstens 10 min nach dem Senden als Antwort. */
export const ACK_MIN_LAG_MS = 30_000;
export const ACK_MAX_LAG_MS = 10 * 60_000;

// deno-lint-ignore no-explicit-any
type Admin = any;

export interface ControlLogStorage {
  id: string;
  tenant_id: string;
  setpoint_integration_id?: string | null;
  register_bindings?: Record<string, string | null | undefined> | null;
  current_soc_pct?: number | string | null;
  soc_updated_at?: string | null;
  heartbeat_enabled?: boolean | null;
}

export interface StorageDiagnostics {
  fetchedAt: string | null;
  inverterKw: number | null;
  /** Herkunft des 1024-Werts: miniserver_snapshot:<Sensor>. */
  inverterSource: string | null;
  heartbeatAck: number | null;
  setpointAckRaw: number | null;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Warum der Sollwert kleiner ausfällt als die reine Nullregelung ergäbe (gleiche Reihenfolge wie die Berechnung). */
export function limitingFactor(i: {
  gridKw: number | null; currentSetpointKw: number; bufferKw: number; minKw: number;
  maxChargeKw: number; maxDischargeKw: number; socPct: number | null; minSocPct: number;
  /** Leistung der Station im Zählerwert; fehlt sie, gilt der letzte Sollwert. */
  stationKw?: number | null;
}): LimitingFactor | null {
  if (i.gridKw === null || !Number.isFinite(i.gridKw)) return null;
  const base = i.gridKw - (i.stationKw ?? i.currentSetpointKw);
  const min = Math.max(0, i.minKw);
  if (base < 0) {
    if (i.socPct !== null && i.socPct >= 100) return "soc_full";
    const target = -base - i.bufferKw;
    if (target < min) return "min_power";
    if (i.gridKw > 0 && i.currentSetpointKw > 0) return "import_guard";
    return target > Math.max(0, i.maxChargeKw) ? "charge_limit" : null;
  }
  if (i.socPct !== null && i.socPct <= i.minSocPct) return "soc_min";
  const target = base - i.bufferKw;
  if (target < min) return "min_power";
  return target > Math.max(0, i.maxDischargeKw) ? "discharge_limit" : null;
}

/** Diagnosewerte aus einem Miniserver-Snapshot: 1024 (Ist-Leistung), 1052 (Heartbeat-Rückmeldung), 1078 (Sollwert-Rückmeldung). */
export function diagnosticsFromSensors(
  bindings: Record<string, string | null | undefined> | null | undefined,
  sensors: LoxoneSensorValue[], fetchedAt: string | null,
): StorageDiagnostics {
  const find = (key: string) => {
    const id = bindings?.[key];
    const sensor = id ? sensors.find((v) => v.id === id) : undefined;
    return sensor && sensor.status !== "offline" ? sensor : undefined;
  };
  const inverter = find("inverter_power_w");
  const inverterKw = sensorPowerKw(inverter);
  return {
    fetchedAt,
    inverterKw,
    inverterSource: inverter && inverterKw !== null ? `miniserver_snapshot:${inverter.id}` : null,
    heartbeatAck: num(find("heartbeat_ack")?.rawValue),
    setpointAckRaw: num(find("setpoint_ack_w")?.rawValue),
  };
}

const NO_DIAGNOSTICS: StorageDiagnostics = { fetchedAt: null, inverterKw: null, inverterSource: null, heartbeatAck: null, setpointAckRaw: null };

/** Letzter Miniserver-Snapshot des Speichers; wirft nie. */
export async function fetchStorageSnapshot(admin: Admin, s: ControlLogStorage): Promise<{ sensors: LoxoneSensorValue[]; fetchedAt: string | null }> {
  try {
    if (!s.tenant_id || !s.setpoint_integration_id) return { sensors: [], fetchedAt: null };
    const { data } = await admin.from("gateway_sensor_snapshots")
      .select("sensors, fetched_at")
      .eq("tenant_id", s.tenant_id)
      .eq("location_integration_id", s.setpoint_integration_id)
      .eq("source", "loxone-api")
      .maybeSingle();
    return { sensors: Array.isArray(data?.sensors) ? data.sensors : [], fetchedAt: data?.fetched_at ?? null };
  } catch (e) {
    console.warn("[storage-control-log] snapshot:", (e as Error).message);
    return { sensors: [], fetchedAt: null };
  }
}

export async function fetchStorageDiagnostics(admin: Admin, s: ControlLogStorage): Promise<StorageDiagnostics> {
  try {
    const snap = await fetchStorageSnapshot(admin, s);
    if (!snap.fetchedAt && snap.sensors.length === 0) return NO_DIAGNOSTICS;
    return diagnosticsFromSensors(s.register_bindings, snap.sensors, snap.fetchedAt);
  } catch (e) {
    console.warn("[storage-control-log] diagnostics:", (e as Error).message);
    return NO_DIAGNOSTICS;
  }
}

export interface AckCandidate {
  id: string; created_at: string; sent_raw: number | string | null;
  send_error: string | null; ack_state: string | null;
}

/**
 * Ordnet eine 1078-Rückmeldung dem jüngsten Eintrag zu – nur wenn eindeutig:
 * erfolgreich gesendet, noch ohne Rückmeldung und der Snapshot liegt zeitlich passend danach.
 */
export function matchSetpointAck(latest: AckCandidate | null | undefined, snapshotAtMs: number, ackRaw: number | null): { id: string; state: AckState } | null {
  if (!latest || latest.ack_state || latest.send_error || ackRaw === null) return null;
  const sent = num(latest.sent_raw);
  const lag = snapshotAtMs - new Date(latest.created_at).getTime();
  if (sent === null || !Number.isFinite(lag) || lag < ACK_MIN_LAG_MS || lag > ACK_MAX_LAG_MS) return null;
  const tolerance = Math.max(500, Math.abs(sent) * 0.02);
  return { id: latest.id, state: Math.abs(ackRaw - sent) <= tolerance ? "confirmed" : "deviating" };
}

/** Ergänzt die Rückmeldung 1078 am jüngsten Eintrag des Speichers, falls eindeutig. */
export async function backfillSetpointAck(admin: Admin, storageId: string, d: StorageDiagnostics): Promise<void> {
  try {
    if (!d.fetchedAt || d.setpointAckRaw === null) return;
    const { data } = await admin.from("storage_control_log")
      .select("id, created_at, sent_raw, send_error, ack_state")
      .eq("storage_id", storageId)
      .order("created_at", { ascending: false })
      .limit(1);
    const match = matchSetpointAck(data?.[0], new Date(d.fetchedAt).getTime(), d.setpointAckRaw);
    if (!match) return;
    await admin.from("storage_control_log")
      .update({ ack_raw: d.setpointAckRaw, ack_at: d.fetchedAt, ack_state: match.state })
      .eq("id", match.id);
  } catch (e) {
    console.warn("[storage-control-log] ack:", (e as Error).message);
  }
}

export interface ControlLogEntry {
  event: ControlLogEvent;
  state: string;
  reference?: MeterPowerReading | null;
  prevSetpointKw: number | null;
  setpointKw: number | null;
  sentRaw: number | null;
  limiting?: LimitingFactor | string | null;
  /** Betriebsart des gemeinsamen Reglers (vehicle_priority, zero_grid, charge_plan, pv_surplus, idle). */
  mode?: string | null;
  vehicleCharging?: boolean | null;
  /** Gemessene Netzleistung der Station aus 1070/1072 zum Zeitpunkt der Entscheidung. */
  stationGridKw?: number | null;
  /** Womit der Regler gerechnet hat: measured = 1070/1072, setpoint = letzter Sollwert. */
  stationSource?: string | null;
  /** PV-Betrieb: Überschuss nach Abzug des Puffers und der eingestellte Mindest-Überschuss für den Start. */
  pvSurplusKw?: number | null;
  pvMinKw?: number | null;
  /** Maximal verfügbare Netzleistung nach Hausanschluss und Stations-Obergrenze. */
  capKw?: number | null;
  maxChargeKw?: number | null;
  maxDischargeKw?: number | null;
  /** Der in der Regelung verwendete Ladestand; null = unbekannt. */
  socPct?: number | null;
  sendError?: string | null;
  diagnostics?: StorageDiagnostics | null;
}

export function controlLogRow(s: ControlLogStorage, e: ControlLogEntry, now: Date) {
  const measuredAt = e.reference?.measuredAt ?? null;
  const ageS = measuredAt ? Math.max(0, Math.round((now.getTime() - new Date(measuredAt).getTime()) / 1000)) : null;
  return {
    tenant_id: s.tenant_id,
    storage_id: s.id,
    created_at: now.toISOString(),
    event: e.event,
    state: e.state,
    ref_kw: e.reference?.kw ?? null,
    ref_source: e.reference?.source ?? null,
    ref_measured_at: measuredAt,
    ref_age_s: Number.isFinite(ageS as number) ? ageS : null,
    prev_setpoint_kw: e.prevSetpointKw,
    setpoint_kw: e.setpointKw,
    sent_raw: e.sentRaw,
    limiting: e.limiting ?? null,
    max_charge_kw: e.maxChargeKw ?? null,
    max_discharge_kw: e.maxDischargeKw ?? null,
    soc_pct: e.socPct ?? null,
    soc_stored_pct: num(s.current_soc_pct),
    soc_updated_at: s.soc_updated_at ?? null,
    inverter_kw: e.diagnostics?.inverterKw ?? null,
    inverter_source: e.diagnostics?.inverterSource ?? null,
    inverter_at: e.diagnostics?.inverterSource ? e.diagnostics.fetchedAt : null,
    heartbeat_enabled: s.heartbeat_enabled ?? null,
    heartbeat_ack: e.diagnostics?.heartbeatAck ?? null,
    diagnostics_at: e.diagnostics?.fetchedAt ?? null,
    send_error: e.sendError ?? null,
    mode: e.mode ?? null,
    vehicle_charging: e.vehicleCharging ?? null,
    station_grid_kw: e.stationGridKw ?? null,
    station_source: e.stationSource ?? null,
    pv_surplus_kw: e.pvSurplusKw ?? null,
    pv_min_kw: e.pvMinKw ?? null,
    cap_kw: e.capKw ?? null,
  };
}

/** Schreibt einen Eintrag; Fehler werden nur protokolliert. */
export async function writeControlLog(admin: Admin, s: ControlLogStorage, e: ControlLogEntry, now: Date = new Date()): Promise<void> {
  try {
    const { error } = await admin.from("storage_control_log").insert(controlLogRow(s, e, now));
    if (error) console.warn("[storage-control-log] insert:", error.message);
  } catch (err) {
    console.warn("[storage-control-log] insert:", (err as Error).message);
  }
}
