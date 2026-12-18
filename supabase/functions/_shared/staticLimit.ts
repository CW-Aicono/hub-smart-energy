/**
 * Statisches Lastmanagement ohne Messgerät am Hausanschluss – reine Rechenlogik, geteilt von Regler, Sofort-Lauf,
 * Oberfläche und Vitest. Am Anschluss hängt nur die Station: der feste Höchstwert für Register 1200 ist
 * Absicherung − Reserve. Die eigenen Messwerte der Station (1070/1072 bzw. 1030–1040) können ihn nur weiter senken;
 * fehlen sie, bleibt der feste Höchstwert wirksam (status = "station_missing").
 */
import type { LoxoneSensorValue } from "./loxoneChargePointLive.ts";
import { marginA, PHASE_NOMINAL_V, PHASES } from "./phaseLimit.ts";

export type LoadManagementMode = "dynamic" | "static";
export type StaticCapSource = "static_fuse" | "station_limit" | "static_l1" | "static_l2" | "static_l3";
export type StaticStatus = "ok" | "station_missing";

/** Betriebsarten, die einen Messwert am Hausanschluss brauchen und im statischen Betrieb nicht wählbar sind. */
export const METER_MODES = ["zero_grid", "pv_zero_grid", "pv_surplus"] as const;
export const needsHouseMeter = (mode: string): boolean => (METER_MODES as readonly string[]).includes(mode);

export interface StationPhaseReading {
  /** Strom der Station auf dieser Phase in A (Register 1030–1034, ohne Vorzeichen → gilt immer als Bezug). */
  currentA: number | null;
  /** Spannung der Phase in V (Register 1036–1040); null = Nennspannung. */
  voltageV: number | null;
}

export interface StaticLimitInput {
  houseFuseA: number | null;
  stationLimitA: number | null;
  marginKw: number;
  /** Zuletzt gesendeter Wert für Register 1200. */
  currentSetpointKw: number;
  /** Gemessene Netzleistung der Station (1070/1072, + Bezug); null = fehlt. */
  stationMeasuredKw?: number | null;
  /** Regelung nach L1/L2/L3: Ströme und Spannungen der Station; undefined = Regelung nach Gesamtleistung. */
  stationPhases?: StationPhaseReading[] | null;
}

export interface StaticLimit {
  capKw: number;
  by: StaticCapSource;
  status: StaticStatus;
  /** Fester Höchstwert: Absicherung − Reserve (kleinere der beiden Sicherungen). */
  fixedKw: number;
  /** Je Phase gewerteter Strom der Station in A; null = Regelung nach Gesamtleistung oder Werte fehlen. */
  loadA: Array<number | null> | null;
}

const SQRT3_400 = Math.sqrt(3) * 400;
const fin = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const fuseKw = (a: number | null): number | null => (a !== null && a > 0 ? Math.round(SQRT3_400 * a) / 1000 : null);
const floor1 = (v: number) => Math.floor(v * 10 + 1e-9) / 10;
const plausibleV = (v: number | null): v is number => v !== null && v >= 180 && v <= 260;

/**
 * Fester Höchstwert = min(Hausanschluss, Station) − Reserve.
 * Nach kW: Bezieht die Station mehr als den gesendeten Sollwert, senkt der Mehrbezug den Höchstwert.
 * Nach L1/L2/L3: derselbe Vergleich je Phase mit den Strömen der Station; das Ergebnis ist nie größer als die kW-Rechnung.
 * null = Sicherungen nicht eingetragen.
 */
export function staticGridKw(i: StaticLimitInput): StaticLimit | null {
  const house = fuseKw(fin(i.houseFuseA));
  const station = fuseKw(fin(i.stationLimitA));
  if (house === null || station === null) return null;
  const margin = Math.max(0, i.marginKw || 0);
  const fixedKw = Math.max(0, floor1(Math.min(house, station) - margin));
  const fixedBy: StaticCapSource = house <= station ? "static_fuse" : "station_limit";
  const setpoint = Math.max(0, Number.isFinite(i.currentSetpointKw) ? i.currentSetpointKw : 0);
  const measured = fin(i.stationMeasuredKw);
  const phaseMode = i.stationPhases !== undefined;

  let capKw = fixedKw;
  let by: StaticCapSource = fixedBy;
  let status: StaticStatus = "ok";
  if (measured === null) status = "station_missing";
  else capKw = Math.min(capKw, fixedKw - Math.max(0, measured - setpoint));

  let loadA: Array<number | null> | null = null;
  if (phaseMode) {
    const phases = i.stationPhases ?? [];
    const currents = PHASES.map((_, k) => fin(phases[k]?.currentA));
    if (phases.length !== 3 || currents.some((c) => c === null)) status = "station_missing";
    else {
      const allowedA = Math.min(fin(i.houseFuseA) as number, fin(i.stationLimitA) as number) - marginA(margin);
      loadA = (currents as number[]).map((c) => Math.round(Math.abs(c) * 10) / 10);
      const allowed = loadA.map((a, k) => {
        const v = plausibleV(fin(phases[k]?.voltageV)) ? (phases[k].voltageV as number) : PHASE_NOMINAL_V;
        const setpointA = setpoint * 1000 / 3 / v;
        return (allowedA - Math.max(0, (a as number) - setpointA)) * v / 1000;
      });
      const min = Math.min(...allowed);
      if (3 * min < capKw) { capKw = 3 * min; by = `static_l${allowed.indexOf(min) + 1}` as StaticCapSource; }
    }
  }
  return { capKw: Math.max(0, floor1(capKw)), by, status, fixedKw, loadA };
}

/** Ströme und Spannungen der Station (1030–1040) aus einer Miniserver-Lieferung. */
export function stationPhasesFromSensors(
  registerBindings: Record<string, string | null | undefined> | null | undefined,
  sensors: LoxoneSensorValue[],
): StationPhaseReading[] {
  const read = (key: string) => {
    const id = registerBindings?.[key];
    const sensor = id ? sensors.find((v) => v.id === id) : undefined;
    return sensor && String(sensor.status ?? "").toLowerCase() !== "offline" ? fin(sensor.rawValue) : null;
  };
  return PHASES.map((n) => {
    const a = read(`phase${n}_current_a`);
    return { currentA: a === null ? null : Math.abs(a), voltageV: read(`phase${n}_voltage_v`) };
  });
}
