/**
 * Hausanschluss-Grenze je Phase (L1/L2/L3) – reine Rechenlogik, geteilt von Regler, Sofort-Lauf, Oberfläche und Vitest.
 * Grundlage ist die Wirkleistung je Phase mit Vorzeichen (+ Bezug, − Einspeisung); Ströme zählen nur zusätzlich bei Bezug.
 * Das Ergebnis darf die Gesamtrechnung nur weiter begrenzen (siehe availableGridKw in storageEms.ts).
 */
import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";

export type HouseMeasureMode = "total" | "phase";
export const PHASES = [1, 2, 3] as const;
export const PHASE_NOMINAL_V = 230;
const SQRT3_400 = Math.sqrt(3) * 400;
/** Summe L1+L2+L3 gegen die Gesamtleistung: Abweichung über 2 kW und über 10 % → Phasenwerte gelten als falsch zugeordnet. */
export const PHASE_SUM_TOLERANCE_KW = 2;
export const PHASE_SUM_TOLERANCE_SHARE = 0.1;
/** Stationsströme (1030–1034): Hinweis ab 5 A Abweichung in drei Läufen hintereinander. */
export const STATION_CURRENT_DEV_A = 5;
export const STATION_CURRENT_DEV_RUNS = 3;

/** Zuordnung am Hausanschluss: p_ = Wirkleistung (Pflicht), i_ = Strom, u_ = Spannung (beide optional, nur vollständig). */
export const PHASE_BINDING_KEYS = ["p_l1", "p_l2", "p_l3", "i_l1", "i_l2", "i_l3", "u_l1", "u_l2", "u_l3"] as const;
export type PhaseBindingKey = typeof PHASE_BINDING_KEYS[number];
export type HousePhaseBindings = Partial<Record<PhaseBindingKey, string | null>>;

export interface PhaseReading {
  /** Wirkleistung der Phase am Hausanschluss in kW (+ Bezug, − Einspeisung). */
  powerKw: number | null;
  /** Strom der Phase in A (ohne Vorzeichen); null = nicht zugeordnet. */
  currentA: number | null;
  /** Spannung der Phase in V; null = Nennspannung. */
  voltageV: number | null;
}
export type PhaseStatus = "ok" | "missing" | "mismatch";
export interface PhaseEvaluation {
  status: PhaseStatus;
  /** Max. Sollwert aus der Phasenrechnung (3 × kleinster Erlaubt-Wert), nicht unter 0; null, wenn nicht verwendbar. */
  capKw: number | null;
  /** Phase mit dem kleinsten Erlaubt-Wert. */
  phase: 1 | 2 | 3 | null;
  /** Je Phase: Wirkleistung, gewertete Belastung in A (inkl. Station) und Spannung der Rechnung. */
  powerKw: Array<number | null>;
  loadA: Array<number | null>;
  voltageV: number[];
  sumKw: number | null;
}

const fin = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const plausibleV = (v: number | null): v is number => v !== null && v >= 180 && v <= 260;
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** Reserve in kW → Ampere je Phase (10 kW ≈ 14,4 A), gleiche Umrechnung wie die Sicherung. */
export function marginA(marginKw: number): number {
  return Math.max(0, marginKw || 0) * 1000 / SQRT3_400;
}

/** Sind die Pflicht-Zuordnungen (Wirkleistung L1–L3) vollständig und optionale Gruppen ganz oder gar nicht belegt? */
export function phaseBindingErrors(mode: HouseMeasureMode | null | undefined, b: HousePhaseBindings | null | undefined): Array<"phase_power_required" | "phase_optional_incomplete"> {
  if (mode !== "phase") return [];
  const count = (prefix: "p" | "i" | "u") => PHASES.filter((n) => !!String(b?.[`${prefix}_l${n}` as PhaseBindingKey] ?? "").trim()).length;
  const errors: Array<"phase_power_required" | "phase_optional_incomplete"> = [];
  if (count("p") < 3) errors.push("phase_power_required");
  if ([count("i"), count("u")].some((c) => c > 0 && c < 3)) errors.push("phase_optional_incomplete");
  return errors;
}

/**
 * Phasenwerte aus einer Miniserver-Lieferung. Spannung: Hausanschluss, sonst Station (1036–1040), sonst Nennspannung.
 */
export function housePhasesFromSensors(
  bindings: HousePhaseBindings | null | undefined,
  registerBindings: Record<string, string | null | undefined> | null | undefined,
  sensors: LoxoneSensorValue[],
): PhaseReading[] {
  const find = (id: string | null | undefined) => {
    const sensor = id ? sensors.find((v) => v.id === id) : undefined;
    return sensor && String(sensor.status ?? "").toLowerCase() !== "offline" ? sensor : undefined;
  };
  return PHASES.map((n) => {
    const houseV = fin(find(bindings?.[`u_l${n}` as PhaseBindingKey])?.rawValue);
    const stationV = fin(find(registerBindings?.[`phase${n}_voltage_v`])?.rawValue);
    const current = fin(find(bindings?.[`i_l${n}` as PhaseBindingKey])?.rawValue);
    return {
      powerKw: sensorPowerKw(find(bindings?.[`p_l${n}` as PhaseBindingKey])),
      currentA: current === null ? null : Math.abs(current),
      voltageV: plausibleV(houseV) ? houseV : plausibleV(stationV) ? stationV : null,
    };
  });
}

export interface PhaseLimitInput {
  houseFuseA: number | null;
  marginKw: number;
  /** Drei Phasen in der Reihenfolge L1, L2, L3. */
  phases: PhaseReading[] | null | undefined;
  /** Gesamtleistung am Hausanschluss (+ Bezug, − Einspeisung). */
  gridKw: number | null;
  /** Leistung der Station im Zählerwert, mit Vorzeichen (+ Bezug, − Abgabe). */
  stationKw: number;
}

/**
 * Gebäude Lx = Hausanschluss Lx − Stationsleistung / 3
 * Erlaubt Lx = (Sicherung − Reserve in A) × Spannung Lx − Gebäude Lx
 * Max. Sollwert = 3 × kleinster Erlaubt-Wert
 * Bei Bezug zählt der größere Wert aus Strom × Spannung und Wirkleistung; speist eine Phase ein, nur die Wirkleistung.
 */
export function evaluatePhases(i: PhaseLimitInput): PhaseEvaluation {
  const phases = i.phases ?? [];
  const voltageV = PHASES.map((_, k) => (plausibleV(phases[k]?.voltageV ?? null) ? phases[k].voltageV as number : PHASE_NOMINAL_V));
  const powerKw = PHASES.map((_, k) => fin(phases[k]?.powerKw));
  const base = { phase: null, powerKw, voltageV, capKw: null, loadA: [null, null, null] as Array<number | null> };
  const fuse = fin(i.houseFuseA);
  if (phases.length !== 3 || powerKw.some((p) => p === null) || fuse === null || fuse <= 0) return { ...base, status: "missing", sumKw: null };
  const p = powerKw as number[];
  const sumKw = round(p[0] + p[1] + p[2]);
  // Gewertete Belastung je Phase am Hausanschluss (inkl. Station) in kW.
  const load = p.map((kw, k) => {
    const a = fin(phases[k].currentA);
    return kw >= 0 && a !== null ? Math.max(kw, a * voltageV[k] / 1000) : kw;
  });
  const loadA = load.map((kw, k) => round(kw * 1000 / voltageV[k], 1));
  const out = { ...base, loadA, sumKw };
  if (i.gridKw !== null && Number.isFinite(i.gridKw)) {
    const diff = Math.abs(sumKw - i.gridKw);
    if (diff > PHASE_SUM_TOLERANCE_KW && diff > Math.abs(i.gridKw) * PHASE_SUM_TOLERANCE_SHARE) return { ...out, status: "mismatch" };
  }
  const allowedA = fuse - marginA(i.marginKw);
  const station = Number.isFinite(i.stationKw) ? i.stationKw : 0;
  const allowed = load.map((kw, k) => allowedA * voltageV[k] / 1000 - (kw - station / 3));
  const min = Math.min(...allowed);
  return { ...out, status: "ok", capKw: Math.max(0, 3 * min), phase: (allowed.indexOf(min) + 1) as 1 | 2 | 3 };
}

/**
 * Abweichung der Stationsströme (1030–1034) von der Stationsleistung (1070/1072) in A; null = nicht bewertbar.
 * Nur Anzeige – die Regelung verwendet diese Ströme nicht.
 */
export function stationCurrentDeviationA(
  registerBindings: Record<string, string | null | undefined> | null | undefined,
  sensors: LoxoneSensorValue[], stationKw: number | null | undefined,
): number | null {
  if (stationKw === null || stationKw === undefined || !Number.isFinite(stationKw)) return null;
  const read = (key: string) => {
    const id = registerBindings?.[key];
    const sensor = id ? sensors.find((v) => v.id === id) : undefined;
    return sensor && String(sensor.status ?? "").toLowerCase() !== "offline" ? fin(sensor.rawValue) : null;
  };
  const currents = PHASES.map((n) => read(`phase${n}_current_a`));
  if (currents.some((c) => c === null)) return null;
  const volts = PHASES.map((n) => read(`phase${n}_voltage_v`)).filter(plausibleV);
  const v = volts.length === 3 ? (volts[0] + volts[1] + volts[2]) / 3 : PHASE_NOMINAL_V;
  const mean = (currents as number[]).reduce((a, c) => a + Math.abs(c), 0) / 3;
  return round(mean - Math.abs(stationKw) * 1000 / 3 / v, 1);
}

/**
 * Einträge, an denen der Hinweis „Stationsströme passen nicht zur Stationsleistung“ erscheint:
 * der dritte Lauf in Folge über der Schwelle – einmal je Folge. rows: beliebige Reihenfolge.
 */
export function stationCurrentHintIds(rows: Array<{ id: string; created_at: string; station_current_dev_a?: number | string | null }> | null | undefined): Set<string> {
  const out = new Set<string>();
  let streak = 0;
  for (const r of [...(rows ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const dev = fin(r.station_current_dev_a);
    // Läufe ohne Bewertung unterbrechen die Folge nicht und zählen nicht mit.
    if (dev === null) continue;
    streak = Math.abs(dev) > STATION_CURRENT_DEV_A ? streak + 1 : 0;
    if (streak === STATION_CURRENT_DEV_RUNS) out.add(r.id);
  }
  return out;
}
