// Reine Rechenlogik der Lademodi je Anschluss (Sofortladen, PV-Überschuss, Min + PV).
// Regler (solar-charging-scheduler), Oberfläche und Tests nutzen dieselben Funktionen.
import { isChargingStatus, isVehicleConnectedStatus } from "./chargePointStatus.ts";

export type ChargingMode = "immediate" | "pv_surplus_only" | "pv_priority";
export const CHARGING_MODES: ChargingMode[] = ["immediate", "pv_surplus_only", "pv_priority"];
export type PvChargingMode = Exclude<ChargingMode, "immediate">;

/** Kleinster Ladestrom nach Norm; darunter lädt kein Fahrzeug. */
export const MIN_CHARGE_A = 6;
/** 6 A dreiphasig (3 × 230 V): Untergrenze der Mindestleistung. Der Regler hebt alles darunter ohnehin auf 6 A an. */
export const MIN_CHARGE_FLOOR_W = 4140;
/** Ein Messwert ist frisch, wenn Zeit der Wallbox und Eingang bei AICONO höchstens einen Regeltakt alt sind. */
export const SAMPLE_FRESH_S = 180;
/** Sendet die Wallbox seltener, erhöht der Regler die Leistung nie (Hinweis in der Oberfläche). */
export const SAMPLE_INTERVAL_WARN_S = 60;

const VOLT_3PH = 400 * Math.sqrt(3);

/** Dreiphasig 400 V, wie in allen OCPP-Reglern; nie unter 6 A. */
export function wToAmps(w: number): number {
  return Math.max(MIN_CHARGE_A, Math.round(w / VOLT_3PH));
}
export function ampsToW(a: number): number {
  return Math.round(a * VOLT_3PH);
}

/** Mindestleistung, mit der der Regler rechnet: nie unter 6 A, auch bei alten Einstellungen (z. B. 1.400 W). */
export function effectiveMinW(configuredW: number | null | undefined): number {
  const w = Number(configuredW);
  return Math.max(MIN_CHARGE_FLOOR_W, Number.isFinite(w) ? w : 0);
}

/**
 * Wirksamer Modus eines Anschlusses: öffentliche Ladepunkte laden immer sofort,
 * Wallboxen ohne Ladeprofile können nicht pausieren (PV-Überschuss wird wie Sofortladen behandelt).
 */
export function effectiveChargingMode(
  mode: string | null | undefined,
  cp: { usage_type?: string | null; supports_charging_profile?: boolean | null },
): ChargingMode {
  if (cp.usage_type === "public") return "immediate";
  if (mode === "pv_priority") return "pv_priority";
  if (mode === "pv_surplus_only") return cp.supports_charging_profile === false ? "immediate" : "pv_surplus_only";
  return "immediate";
}

/** Welche Modi an einem Ladepunkt wählbar sind (dieselbe Regel wie der Datenbank-Trigger). */
export function availableChargingModes(cp: {
  usage_type?: string | null; supports_charging_profile?: boolean | null;
  data_source?: string | null; controlled_by_charge_point_id?: string | null;
}): ChargingMode[] {
  if (cp.data_source === "loxone" || cp.controlled_by_charge_point_id) return [];
  if (cp.usage_type === "public") return ["immediate"];
  return cp.supports_charging_profile === false ? ["immediate", "pv_priority"] : [...CHARGING_MODES];
}

/** Angeschlossen und regelbar: Zustand Charging/SuspendedEVSE/SuspendedEV und ein offener Ladevorgang. */
export function isConnectorActive(rawStatus: string | null | undefined, hasOpenSession: boolean): boolean {
  return hasOpenSession && isVehicleConnectedStatus(rawStatus);
}

export interface MeterSample {
  connector_id: number;
  measurand: string;
  phase: string | null;
  unit: string | null;
  value: number;
  sampled_at: string;
  created_at: string;
}

const isFresh = (iso: string, nowMs: number) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) && Math.abs(nowMs - t) <= SAMPLE_FRESH_S * 1000;
};
const toW = (s: MeterSample) => Number(s.value) * ((s.unit ?? "W").trim().toLowerCase() === "kw" ? 1000 : 1);
const phaseOf = (p: string | null) => (p ?? "").trim().toUpperCase().match(/^L([123])(-N)?$/)?.[1] ?? null;

/**
 * Gemessene Wirkleistung eines Anschlusses in W aus den OCPP-Messwerten, oder null ohne frischen Wert.
 * Nur Power.Active.Import; ein Wert ohne Phase zählt allein, sonst die Summe L1–L3 (nie beides zusammen).
 * Zuordnung über die Anschlussnummer. Frisch nur, wenn Zeit der Wallbox UND Eingang höchstens 3 Minuten alt sind.
 */
export function connectorPowerW(samples: MeterSample[], connectorNo: number, nowMs: number): number | null {
  const fresh = samples.filter((s) =>
    s.connector_id === connectorNo && s.measurand === "Power.Active.Import" && Number.isFinite(Number(s.value))
    && isFresh(s.sampled_at, nowMs) && isFresh(s.created_at, nowMs));
  if (fresh.length === 0) return null;
  const newest = (list: MeterSample[]) => list.reduce((a, b) => (Date.parse(b.sampled_at) > Date.parse(a.sampled_at) ? b : a));
  const totals = fresh.filter((s) => !s.phase || s.phase.trim() === "");
  if (totals.length > 0) return Math.max(0, toW(newest(totals)));
  let sum = 0, found = false;
  for (const ph of ["1", "2", "3"]) {
    const list = fresh.filter((s) => phaseOf(s.phase) === ph);
    if (list.length === 0) continue;
    sum += toW(newest(list));
    found = true;
  }
  return found ? Math.max(0, sum) : null;
}

/**
 * Leistung, die ein Anschluss im PV-Modus gerade bezieht: nicht angeschlossen oder pausiert = 0 W,
 * im Zustand Charging der frische Messwert, ohne frischen Messwert unbekannt (null).
 */
export function connectorChargingW(rawStatus: string | null | undefined, active: boolean, measuredW: number | null): number | null {
  if (!active || !isChargingStatus(rawStatus)) return 0;
  return measuredW;
}

export interface PvConnector {
  key: string;
  mode: PvChargingMode;
  /** Fahrzeug angeschlossen und Ladevorgang offen */
  active: boolean;
  /** Höchstleistung des Anschlusses in W */
  maxW: number;
}
export type PvAction = "charge" | "charge_min" | "pause" | "standby";
export interface PvAllocation { key: string; assignedW: number; action: PvAction }

const standby = (c: PvConnector, minW: number): PvAllocation =>
  ({ key: c.key, assignedW: c.mode === "pv_priority" ? minW : 0, action: "standby" });

/**
 * Zuteilung des verfügbaren Überschusses auf die Anschlüsse im PV-Modus.
 *  - PV-Überschuss: lädt ab der Mindestleistung mit dem Überschuss, darunter Pause (0 W, Ladevorgang bleibt offen).
 *  - Min + PV: lädt immer mindestens mit der Mindestleistung.
 *  - „Gleichmäßig“ teilt auf alle angeschlossenen Fahrzeuge auf, sonst der Reihe nach.
 * Anschlüsse ohne Fahrzeug bekommen vorab ihren Ruhewert (0 W bzw. Mindestleistung), damit ein neu
 * angestecktes Fahrzeug bis zum nächsten Lauf nicht mit voller Leistung aus dem Netz lädt.
 */
export function allocatePv(i: { availableW: number; minW: number; priorityMode: string | null | undefined; connectors: PvConnector[] }): PvAllocation[] {
  const minW = effectiveMinW(i.minW);
  const active = i.connectors.filter((c) => c.active);
  const available = Math.max(0, Math.floor(i.availableW));
  const out = new Map<string, PvAllocation>();
  if (i.priorityMode === "equal_split") {
    const per = active.length ? Math.floor(available / active.length) : 0;
    for (const c of active) out.set(c.key, decide(c, Math.min(per, c.maxW), minW));
  } else {
    let remaining = available;
    for (const c of active) {
      const give = remaining >= minW ? Math.min(remaining, c.maxW) : 0;
      out.set(c.key, decide(c, give, minW));
      remaining -= give;
    }
  }
  return i.connectors.map((c) => out.get(c.key) ?? standby(c, minW));
}

function decide(c: PvConnector, shareW: number, minW: number): PvAllocation {
  if (shareW >= minW) return { key: c.key, assignedW: shareW, action: "charge" };
  if (c.mode === "pv_priority") return { key: c.key, assignedW: minW, action: "charge_min" };
  return { key: c.key, assignedW: 0, action: "pause" };
}

/** Ohne frischen Messwert: bisherigen Wert halten, nur um den Netzbezug senken, nie erhöhen. */
export function holdOrLower(previousW: number, gridImportW: number): number {
  return Math.max(0, Math.floor(previousW - Math.max(0, gridImportW)));
}

/**
 * Lauf ohne frischen Messwert eines ladenden PV-Anschlusses: jeder angeschlossene Anschluss behält seinen
 * bisherigen Grenzwert, bei Netzbezug sinkt er um den Bezug (letzter Anschluss zuerst). Anschlüsse ohne
 * bisherigen Grenzwert bekommen nur, was am Zähler eingespeist wird.
 */
export function holdAllocation(i: {
  minW: number; gridImportW: number; feedInW: number;
  connectors: (PvConnector & { previousW: number | null })[];
}): PvAllocation[] {
  const minW = effectiveMinW(i.minW);
  let importLeft = Math.max(0, i.gridImportW);
  let feedIn = Math.max(0, i.feedInW);
  const result = new Map<string, PvAllocation>();
  for (const c of [...i.connectors].reverse()) {
    if (!c.active) { result.set(c.key, standby(c, minW)); continue; }
    let w: number;
    if (c.previousW === null) {
      w = Math.min(feedIn, c.maxW);
      feedIn -= w;
    } else {
      w = holdOrLower(Math.min(c.previousW, c.maxW), importLeft);
      importLeft = Math.max(0, importLeft - (Math.min(c.previousW, c.maxW) - w));
    }
    result.set(c.key, decide(c, w, minW));
  }
  return i.connectors.map((c) => result.get(c.key)!);
}

/** Grenzwert in A für einen Anschluss: 0 A = Pause, sonst mindestens 6 A, gedeckelt durch eine aktive Leistungsgrenze. */
export function targetAmps(assignedW: number, powerLimitA: number | null | undefined): number {
  if (assignedW <= 0) return 0;
  const a = wToAmps(assignedW);
  return powerLimitA != null && powerLimitA > 0 ? Math.max(MIN_CHARGE_A, Math.min(a, Math.floor(powerLimitA))) : a;
}

/** Sendeintervall der Messwerte aus der ausgelesenen Konfiguration der Wallbox (Sekunden) oder null. */
export function meterSampleIntervalS(rawConfig: unknown): number | null {
  const cfg = (rawConfig as { configuration?: Record<string, { value?: unknown }> } | null)?.configuration;
  const v = Number(cfg?.MeterValueSampleInterval?.value);
  return Number.isFinite(v) && v > 0 ? v : null;
}
export function sampleIntervalTooSlow(rawConfig: unknown): boolean {
  const s = meterSampleIntervalS(rawConfig);
  return s !== null && s > SAMPLE_INTERVAL_WARN_S;
}

/** Günstig-Laden gilt nur für private Ladepunkte – auch wenn die Gruppe es eingeschaltet hat. */
export function cheapChargingApplies(cp: { usage_type?: string | null }): boolean {
  return cp.usage_type !== "public";
}
