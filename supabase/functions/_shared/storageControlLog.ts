import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";
import { EMS_MIN_CONFIRM_BELOW_KW, stationGridKwFromSensors } from "./storageEms.ts";
import type { MeterPowerReading } from "./meterPower.ts";
import type { PhaseEvaluation } from "./phaseLimit.ts";

/**
 * Regelverlauf eines Speichers (Tabelle storage_control_log).
 * Geschrieben wird erst nach dem Sollwertversand; ein Fehler hier darf weder
 * den Sollwert noch den Heartbeat beeinflussen – deshalb wirft nichts in dieser Datei.
 * Einzige Stelle, an der der Regelverlauf die Regelung beeinflusst: der Schutz bei wiederholter Abweichung
 * (readMinGuardTrigger/resolveMinGuard). Ist der Verlauf nicht lesbar, bleibt der Schutz, wie er ist.
 */
/** fast = Sofort-Regellauf nach Fahrzeugwechsel oder Grenzüberschreitung. */
export type ControlLogEvent = "run" | "fast" | "mode_auto" | "mode_manual" | "manual_setpoint";
export type LimitingFactor = "charge_limit" | "discharge_limit" | "soc_full" | "soc_min" | "soc_unknown" | "min_power" | "grid_export_guard" | "import_guard"
  | "house_fuse" | "station_limit" | "curtailment" | "house_l1" | "house_l2" | "house_l3" | "target_soc" | "pv_min_threshold" | "pv_hold" | "vehicle_no_discharge" | "min_above_limit";
/** superseded = durch einen neuen Sollwert ersetzt, bevor eine verwertbare Lieferung kam. */
export type AckState = "confirmed" | "deviating" | "superseded";
/** Reaktion der Station laut 1070/1072 in der nächsten Lieferung nach dem Senden. */
export type ResponseState = "ok" | "no_response" | "deviating";
/** „Nicht reagiert“: gemessene Leistung unter 30 % des Sollwerts. */
export const RESPONSE_MIN_SHARE = 0.3;
/** „Weicht ab“: gemessene Leistung mehr als 1 kW und mehr als 20 % über dem Sollwert. */
export const RESPONSE_DEVIATION_KW = 1;
export const RESPONSE_DEVIATION_SHARE = 1.2;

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
  /** Gemessene Netzleistung der Station aus 1070/1072 (+ Bezug, − Abgabe). */
  stationGridKw?: number | null;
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
    stationGridKw: stationGridKwFromSensors(bindings, sensors),
  };
}

const NO_DIAGNOSTICS: StorageDiagnostics = { fetchedAt: null, inverterKw: null, inverterSource: null, heartbeatAck: null, setpointAckRaw: null, stationGridKw: null };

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
  setpoint_kw?: number | string | null;
  vehicle_charging?: boolean | null;
  response_state?: string | null;
}

/** Reaktion der Station auf einen gesendeten Sollwert; null = nicht bewertbar (0 kW oder kein Messwert). */
export function stationResponse(setpointKw: number | null, measuredKw: number | null | undefined): ResponseState | null {
  if (setpointKw === null || !Number.isFinite(setpointKw) || setpointKw === 0) return null;
  if (measuredKw === null || measuredKw === undefined || !Number.isFinite(measuredKw)) return null;
  const want = Math.abs(setpointKw);
  // Leistung in Richtung des Sollwerts; die Gegenrichtung zählt als keine Reaktion.
  const got = Math.max(0, setpointKw > 0 ? measuredKw : -measuredKw);
  if (got < want * RESPONSE_MIN_SHARE) return "no_response";
  if (got - want > RESPONSE_DEVIATION_KW && got > want * RESPONSE_DEVIATION_SHARE) return "deviating";
  return "ok";
}

export interface DeliveryMatch {
  /** Eintrag, dessen Sollwert zum Zeitpunkt der Lieferung galt und dessen Senden mindestens 30 s zurückliegt. */
  target: AckCandidate | null;
  /** Rückmeldung 1078 für diesen Eintrag; null, wenn schon vorhanden oder nicht lesbar. */
  ack: { id: string; state: "confirmed" | "deviating" } | null;
  /** Ältere offene Einträge: ersetzt, bevor eine verwertbare Lieferung kam. */
  superseded: string[];
}

/**
 * Ordnet eine Miniserver-Lieferung dem Eintrag zu, dessen Sollwert zum Lieferzeitpunkt galt – nicht nur dem jüngsten.
 * entries: die letzten Einträge des Speichers, Reihenfolge beliebig.
 */
export function matchDelivery(entries: AckCandidate[] | null | undefined, snapshotAtMs: number, ackRaw: number | null): DeliveryMatch {
  const none: DeliveryMatch = { target: null, ack: null, superseded: [] };
  if (!entries?.length || !Number.isFinite(snapshotAtMs)) return none;
  const at = (e: AckCandidate) => new Date(e.created_at).getTime();
  const sorted = [...entries].filter((e) => Number.isFinite(at(e))).sort((a, b) => at(b) - at(a));
  const inForce = sorted.find((e) => at(e) <= snapshotAtMs);
  if (!inForce) return none;
  const lag = snapshotAtMs - at(inForce);
  const sent = num(inForce.sent_raw);
  const usable = !inForce.send_error && sent !== null && lag >= ACK_MIN_LAG_MS && lag <= ACK_MAX_LAG_MS;
  const target = usable ? inForce : null;
  const tolerance = Math.max(500, Math.abs(sent ?? 0) * 0.02);
  const ack = target && !target.ack_state && ackRaw !== null
    ? { id: target.id, state: Math.abs(ackRaw - (sent as number)) <= tolerance ? "confirmed" as const : "deviating" as const }
    : null;
  const superseded = sorted
    .filter((e) => at(e) < at(inForce) && !e.ack_state && !e.send_error && num(e.sent_raw) !== null)
    .map((e) => e.id);
  return { target, ack, superseded };
}

/** Rückmeldung 1078 für den jüngsten Eintrag – nur wenn eindeutig (Kurzform von matchDelivery für einen Eintrag). */
export function matchSetpointAck(latest: AckCandidate | null | undefined, snapshotAtMs: number, ackRaw: number | null): { id: string; state: AckState } | null {
  return latest ? matchDelivery([latest], snapshotAtMs, ackRaw).ack : null;
}

/**
 * Ergänzt aus einer Lieferung: Rückmeldung 1078 und Reaktion der Station (1070/1072) am gültigen Eintrag,
 * „ersetzt vor Rückmeldung“ an älteren offenen Einträgen. Wirft nie.
 */
export async function backfillSetpointAck(admin: Admin, storageId: string, d: StorageDiagnostics): Promise<void> {
  try {
    if (!d.fetchedAt) return;
    const { data } = await admin.from("storage_control_log")
      .select("id, created_at, sent_raw, send_error, ack_state, setpoint_kw, vehicle_charging, response_state")
      .eq("storage_id", storageId)
      .order("created_at", { ascending: false })
      .limit(8);
    const m = matchDelivery(data, new Date(d.fetchedAt).getTime(), d.setpointAckRaw);
    const patch: Record<string, unknown> = {};
    if (m.ack) Object.assign(patch, { ack_raw: d.setpointAckRaw, ack_at: d.fetchedAt, ack_state: m.ack.state });
    // Bei ladendem Fahrzeug wird die Stationsleistung nicht bewertet.
    const response = m.target && !m.target.response_state && !m.target.vehicle_charging
      ? stationResponse(num(m.target.setpoint_kw), d.stationGridKw) : null;
    if (response) Object.assign(patch, { response_kw: d.stationGridKw, response_at: d.fetchedAt, response_state: response });
    if (m.target && Object.keys(patch).length > 0) await admin.from("storage_control_log").update(patch).eq("id", m.target.id);
    if (m.superseded.length > 0) {
      await admin.from("storage_control_log").update({ ack_state: "superseded" }).in("id", m.superseded).is("ack_state", null);
    }
  } catch (e) {
    console.warn("[storage-control-log] ack:", (e as Error).message);
  }
}

/**
 * Schutz bei wiederholter Abweichung: die beiden jüngsten bewerteten Einträge sind „weicht ab“ beim Entladen
 * mit Sollwert unter 5 kW. Dann rechnet der Regler mit 5 kW Mindestleistung, bis sie neu bestätigt wird.
 */
export function minGuardTriggered(entries: Array<{ setpoint_kw: number | string | null; response_state: string | null }> | null | undefined): boolean {
  const evaluated = (entries ?? []).filter((e) => !!e.response_state).slice(0, 2);
  return evaluated.length === 2 && evaluated.every((e) => {
    const kw = num(e.setpoint_kw);
    return e.response_state === "deviating" && kw !== null && kw < 0 && kw > -EMS_MIN_CONFIRM_BELOW_KW;
  });
}

/** Liest die letzten Einträge seit der letzten Bestätigung; null = Regelverlauf nicht lesbar. Wirft nie. */
export async function readMinGuardTrigger(admin: Admin, storageId: string, sinceIso: string | null | undefined): Promise<boolean | null> {
  try {
    let q = admin.from("storage_control_log").select("setpoint_kw, response_state").eq("storage_id", storageId);
    if (sinceIso) q = q.gt("created_at", sinceIso);
    const { data, error } = await q.order("created_at", { ascending: false }).limit(8);
    if (error || !Array.isArray(data)) return null;
    return minGuardTriggered(data);
  } catch (e) {
    console.warn("[storage-control-log] guard:", (e as Error).message);
    return null;
  }
}

/**
 * Wirksame Mindestleistung. trigger: true = Schutz auslösen, false/null = Zustand behalten
 * (null = Regelverlauf nicht lesbar). Aufgehoben wird der Schutz nur durch eine neue Bestätigung beim Speichern.
 */
export function resolveMinGuard(i: { minKw: number; guardSince: string | null | undefined; trigger: boolean | null; nowIso: string }): { minKw: number; guardSince: string | null; started: boolean } {
  const started = !i.guardSince && i.trigger === true && i.minKw < EMS_MIN_CONFIRM_BELOW_KW;
  const guardSince = started ? i.nowIso : (i.guardSince ?? null);
  const active = !!guardSince && i.minKw < EMS_MIN_CONFIRM_BELOW_KW;
  return { minKw: active ? EMS_MIN_CONFIRM_BELOW_KW : i.minKw, guardSince, started };
}

export interface ControlLogEntry {
  event: ControlLogEvent;
  state: string;
  reference?: MeterPowerReading | null;
  prevSetpointKw: number | null;
  setpointKw: number | null;
  sentRaw: number | null;
  limiting?: LimitingFactor | string | null;
  /** Betriebsart des gemeinsamen Reglers (vehicle_priority, zero_grid, pv_zero_grid, charge_plan, pv_surplus, idle). */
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
  /** Der Schutz bei wiederholter Abweichung galt in diesem Lauf (Regler nutzte 5 kW Mindestleistung). */
  minGuard?: boolean | null;
  /** Phasenrechnung am Hausanschluss; null = Messung über die Gesamtleistung. */
  phase?: PhaseEvaluation | null;
  /** Lastmanagement dieses Laufs (dynamic/static) und – nur statisch – ob die Stationswerte geprüft werden konnten. */
  loadMode?: string | null;
  staticStatus?: string | null;
  /** Abweichung der Stationsströme (1030–1034) von der Stationsleistung in A – nur Anzeige. */
  stationCurrentDevA?: number | null;
  /** PV-Konto: Stand nach der Buchung dieses Laufs, Änderung und Vermerk (capped, expired, unreadable); undefined = Konto aus. */
  pvCreditKwh?: number | null;
  pvCreditDeltaKwh?: number | null;
  pvCreditNote?: string | null;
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
    min_guard: e.minGuard ?? null,
    // ok = Phasenrechnung verwendet, missing/mismatch = Rückfall auf die Gesamtleistung.
    phase_status: e.phase?.status ?? null,
    phase_values: e.phase ? { p_kw: e.phase.powerKw, load_a: e.phase.loadA, u_v: e.phase.voltageV, sum_kw: e.phase.sumKw, cap_kw: e.phase.capKw, phase: e.phase.phase } : null,
    station_current_dev_a: e.stationCurrentDevA ?? null,
    load_mode: e.loadMode ?? null,
    static_status: e.staticStatus ?? null,
    pv_credit_kwh: e.pvCreditKwh ?? null,
    pv_credit_delta_kwh: e.pvCreditDeltaKwh ?? null,
    pv_credit_note: e.pvCreditNote ?? null,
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
