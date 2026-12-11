import { csvNum } from "@/lib/chargingCsvExport";
import { stationCurrentHintIds } from "../../supabase/functions/_shared/phaseLimit";

export { stationCurrentHintIds };

/** Ein Eintrag des Regelverlaufs (Tabelle storage_control_log). */
export interface ControlLogEntry {
  id: string;
  created_at: string;
  event: string;
  state: string;
  ref_kw: number | null;
  ref_source: string | null;
  ref_measured_at: string | null;
  ref_age_s: number | null;
  prev_setpoint_kw: number | null;
  setpoint_kw: number | null;
  sent_raw: number | null;
  limiting: string | null;
  max_charge_kw: number | null;
  max_discharge_kw: number | null;
  soc_pct: number | null;
  soc_stored_pct: number | null;
  soc_updated_at: string | null;
  inverter_kw: number | null;
  inverter_source: string | null;
  inverter_at: string | null;
  heartbeat_enabled: boolean | null;
  heartbeat_ack: number | null;
  diagnostics_at: string | null;
  send_error: string | null;
  ack_raw: number | null;
  ack_at: string | null;
  ack_state: string | null;
  mode?: string | null;
  vehicle_charging?: boolean | null;
  station_grid_kw?: number | null;
  /** Womit der Regler gerechnet hat: measured = 1070/1072, setpoint = letzter Sollwert. */
  station_source?: string | null;
  /** PV-Betrieb: Überschuss nach Abzug des Puffers und Mindest-Überschuss für den Start. */
  pv_surplus_kw?: number | null;
  pv_min_kw?: number | null;
  cap_kw?: number | null;
  /** Reaktion der Station laut 1070/1072 in der nächsten Lieferung: ok | no_response | deviating. */
  response_kw?: number | null;
  response_at?: string | null;
  response_state?: string | null;
  /** Der Schutz bei wiederholter Abweichung galt in diesem Lauf. */
  min_guard?: boolean | null;
  /** Einzelphasen-Messung: ok = Phasenrechnung verwendet, missing/mismatch = Rückfall auf die Gesamtleistung. */
  phase_status?: string | null;
  phase_values?: { p_kw?: Array<number | null>; load_a?: Array<number | null>; u_v?: number[]; sum_kw?: number | null; cap_kw?: number | null; phase?: number | null } | null;
  /** Abweichung der Stationsströme (1030–1034) von der Stationsleistung in A. */
  station_current_dev_a?: number | null;
  /** Lastmanagement des Laufs (dynamic/static) und – nur statisch – ok oder station_missing. */
  load_mode?: string | null;
  static_status?: string | null;
  /** PV-Konto: Stand nach dem Lauf, Änderung im Lauf und Vermerk (capped, expired, unreadable). */
  pv_credit_kwh?: number | null;
  pv_credit_delta_kwh?: number | null;
  pv_credit_note?: string | null;
}

/** Rückfall der Einzelphasen-Messung auf die Gesamtleistung: Grund für den Regelverlauf; sonst null. */
export function phaseFallback(e: Pick<ControlLogEntry, "phase_status">): "missing" | "mismatch" | null {
  return e.phase_status === "missing" || e.phase_status === "mismatch" ? e.phase_status : null;
}

export const berlinDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

/** Beginn eines Kalendertags in Europe/Berlin als ISO-Zeit (Sommer- und Winterzeit). */
export function berlinDayStartIso(day: string, addDays = 0): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const base = new Date(`${day}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + addDays);
  const ymd = base.toISOString().slice(0, 10);
  for (const offset of ["+01:00", "+02:00"]) {
    const d = new Date(`${ymd}T00:00:00${offset}`);
    const hour = d.toLocaleString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false });
    if (hour === "00" || hour === "24") return d.toISOString();
  }
  return new Date(`${ymd}T00:00:00+01:00`).toISOString();
}

/** Rückmeldung 1078: bestätigt, abweichend, ersetzt vor Rückmeldung oder keine eindeutige Rückmeldung. */
export function ackKey(e: Pick<ControlLogEntry, "ack_state">): "confirmed" | "deviating" | "superseded" | "unclear" {
  return e.ack_state === "confirmed" || e.ack_state === "deviating" || e.ack_state === "superseded" ? e.ack_state : "unclear";
}

/** Auffällige Reaktion der Station: nicht reagiert oder weicht ab; sonst null. */
export function responseWarning(e: Pick<ControlLogEntry, "response_state">): "no_response" | "deviating" | null {
  return e.response_state === "no_response" || e.response_state === "deviating" ? e.response_state : null;
}

/** Vermerke des PV-Kontos zu einem Lauf (capped, expired, unreadable). */
export function pvCreditNotes(e: Pick<ControlLogEntry, "pv_credit_note">): string[] {
  return (e.pv_credit_note ?? "").split(",").map((n) => n.trim()).filter(Boolean);
}

export const CONTROL_LOG_CSV_COLUMNS = [
  "time", "event", "mode", "state", "vehicle", "refKw", "refSource", "refMeasuredAt", "refAgeS", "prevSetpoint", "setpoint", "sentRaw",
  "limiting", "capKw", "stationGridKw", "stationSource", "pvSurplusKw", "pvMinKw", "inverterKw", "inverterSource", "inverterAt", "maxCharge", "maxDischarge", "socUsed", "socStored", "socAt", "heartbeat", "heartbeatAck",
  "ackState", "ackRaw", "ackAt", "responseState", "responseKw", "responseAt", "minGuard",
  "phaseStatus", "phaseL1Kw", "phaseL2Kw", "phaseL3Kw", "phaseL1A", "phaseL2A", "phaseL3A", "phaseCapKw", "stationCurrentDevA", "stationCurrentHint",
  "pvCreditKwh", "pvCreditDeltaKwh", "pvCreditNote", "sendError",
] as const;

/** CSV-Zeilen im deutschen Zahlenformat; Texte werden beim Schreiben über safeCell geschützt. */
export function controlLogCsvRows(entries: ControlLogEntry[], label: (group: string, key: string | null) => string): unknown[][] {
  const hints = stationCurrentHintIds(entries);
  return entries.map((e) => [
    berlinDateTime(e.created_at), label("event", e.event), label("mode", e.mode ?? null), label("state", e.state),
    e.vehicle_charging == null ? "" : label("vehicle", e.vehicle_charging ? "yes" : "no"),
    csvNum(e.ref_kw), label("source", e.ref_source), berlinDateTime(e.ref_measured_at), e.ref_age_s ?? "",
    csvNum(e.prev_setpoint_kw, 1), csvNum(e.setpoint_kw, 1), csvNum(e.sent_raw, 0),
    label("limit", e.limiting), csvNum(e.cap_kw ?? null, 1), csvNum(e.station_grid_kw ?? null), label("stationSource", e.station_source ?? null), csvNum(e.pv_surplus_kw ?? null, 1), csvNum(e.pv_min_kw ?? null, 1), csvNum(e.inverter_kw), e.inverter_source ?? "", berlinDateTime(e.inverter_at), csvNum(e.max_charge_kw, 1), csvNum(e.max_discharge_kw, 1),
    csvNum(e.soc_pct, 0), csvNum(e.soc_stored_pct, 0), berlinDateTime(e.soc_updated_at),
    e.heartbeat_enabled === null ? "" : label("heartbeat", e.heartbeat_enabled ? "on" : "off"), csvNum(e.heartbeat_ack, 0),
    label("ack", ackKey(e)), csvNum(e.ack_raw, 0), berlinDateTime(e.ack_at),
    label("response", e.response_state ?? null), csvNum(e.response_kw ?? null), berlinDateTime(e.response_at), e.min_guard ? label("minGuard", "on") : "",
    label("phase", e.phase_status ?? null),
    ...[0, 1, 2].map((k) => csvNum(e.phase_values?.p_kw?.[k] ?? null, 2)), ...[0, 1, 2].map((k) => csvNum(e.phase_values?.load_a?.[k] ?? null, 1)),
    csvNum(e.phase_values?.cap_kw ?? null, 1), csvNum(e.station_current_dev_a ?? null, 1), hints.has(e.id) ? label("stationCurrent", "hint") : "",
    csvNum(e.pv_credit_kwh ?? null, 2), csvNum(e.pv_credit_delta_kwh ?? null, 3), pvCreditNotes(e).map((n) => label("pvNote", n)).join(", "),
    e.send_error ?? "",
  ]);
}
