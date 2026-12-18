/**
 * Gemeinsames Energiemanagement einer ELMI-Station über Modbus – reine Rechenlogik.
 * Eine Entscheidung je Regellauf für Register 1200 (Netzleistung der Station):
 * Heartbeat → ladendes Fahrzeug → Betriebsart des aktuellen Zeitfensters im Wochenplan → Grundeinstellung.
 * Leistungsbegrenzung und Akkuschutz gelten in jeder Stufe.
 * Keine Deno-/Node-Abhängigkeiten, damit Edge Functions, Oberfläche und Vitest sie teilen.
 */
import { computeZeroGridSetpoint, isChargeImportGuard, minutesOfDay, type StorageSetpointInput } from "./elmiAio.ts";
import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";
import { dischargeCapKw, pvCreditErrors, type PvCreditSettings, type PvCreditSettingsError } from "./pvCredit.ts";
import { evaluatePhases, phaseBindingErrors, type HouseMeasureMode, type HousePhaseBindings, type PhaseEvaluation, type PhaseReading } from "./phaseLimit.ts";

import { needsHouseMeter, staticGridKw, type LoadManagementMode, type StaticStatus, type StationPhaseReading } from "./staticLimit.ts";
export type { LoadManagementMode } from "./staticLimit.ts";
export const EMS_GRID_VOLTAGE = 400;
/** Vorgabe der Mindestleistung der Station je Richtung (Anleitung v1.4); je Station einstellbar (`min_setpoint_kw`). */
export const EMS_MIN_POWER_KW = 5;
/** Kleinste einstellbare Mindestleistung – in AICONO und in der ELMI. */
export const EMS_MIN_POWER_FLOOR_KW = 2;
/** Unter diesem Wert muss bestätigt sein, dass in der ELMI derselbe Mindestwert eingestellt ist. */
export const EMS_MIN_CONFIRM_BELOW_KW = 5;
export const EMS_VEHICLE_MAX_AGE_MS = 5 * 60_000;
export const EMS_LOCK_MS = 45_000;
/** PV-Laden: so lange darf der Überschuss unter der Mindestleistung liegen, bevor das Laden endet. */
export const EMS_PV_HOLD_MS = 150_000;
/**
 * Gemessene Stationsleistung (1070/1072) auch beim Entladen verwenden.
 * Bestätigt am 10.12.2026: 1072 folgte in 12 Entlade-Läufen dem Sollwert auf 0,3 kW genau.
 */
export const EMS_MEASURED_EXPORT = true;
export const EMS_MAX_WINDOWS = 20;

export type EmsMode = "vehicle_priority" | "zero_grid" | "pv_zero_grid" | "charge_plan" | "pv_surplus" | "idle";
export type EmsPriority = "storage" | "vehicle";
export type EmsCapSource = "house_fuse" | "station_limit" | "house_l1" | "house_l2" | "house_l3" | "curtailment" | "static_fuse" | "static_l1" | "static_l2" | "static_l3";
/**
 * Betriebsart eines Zeitfensters: Batterie aus dem Netz laden, Nullregelung, PV-Überschuss, Ruhe.
 * `grid_max` gibt es nur ohne Speicher: das Fahrzeug bekommt die maximal verfügbare Netzleistung.
 */
/** pv_zero_grid = „Nullregelung nur mit PV-Strom“: entlädt nur das Guthaben des PV-Kontos (pvCredit.ts). */
export type ScheduleMode = "grid_charge" | "zero_grid" | "pv_zero_grid" | "pv_surplus" | "idle" | "grid_max";
export type StationPowerSource = "measured" | "setpoint";

export const BATTERY_WINDOW_MODES: ScheduleMode[] = ["grid_charge", "zero_grid", "pv_zero_grid", "pv_surplus", "idle"];
export const BATTERY_DEFAULT_MODES: ScheduleMode[] = ["zero_grid", "pv_surplus", "idle"];
export const STATION_ONLY_MODES: ScheduleMode[] = ["pv_surplus", "grid_max"];

export interface ScheduleWindow {
  start: string;
  end: string;
  /** 1 = Montag … 7 = Sonntag; leer = jeden Tag. Bei Fenstern über Mitternacht zählt der Starttag. */
  days: number[];
  mode: ScheduleMode;
  /** Nur „Batterie laden“: feste oder maximal verfügbare Leistung und Ziel-Ladestand des Fensters. */
  power_mode: "fixed" | "max";
  power_kw: number | null;
  target_soc_pct: number;
}
export interface EmsSchedule {
  /** Gilt in jeder Zeit ohne Zeitfenster. */
  default_mode: ScheduleMode;
  windows: ScheduleWindow[];
}

/** Ladeplan bis v1.60.0 – nur noch für die Übernahme in den Wochenplan. */
export interface ChargeWindow { start: string; end: string; days?: number[] }
export interface ChargePlan {
  enabled: boolean;
  windows: ChargeWindow[];
  power_mode: "fixed" | "max";
  power_kw: number | null;
  target_soc_pct: number;
}

const finite = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const floor1 = (n: number) => Math.floor(n * 10 + 1e-9) / 10;
const round1 = (n: number) => Math.round(n * 10) / 10;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ALL_MODES: ScheduleMode[] = ["grid_charge", "zero_grid", "pv_zero_grid", "pv_surplus", "idle", "grid_max"];
const cleanDays = (raw: unknown): number[] => {
  const days = Array.isArray(raw) ? raw.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7) : [];
  const unique = [...new Set(days)].sort();
  return unique.length === 7 ? [] : unique;
};

/** Gespeicherter Ladeplan (alt) → vollständige, gültig typisierte Form. */
export function normalizeChargePlan(raw: unknown): ChargePlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const windows = Array.isArray(r.windows) ? r.windows : [];
  const target = finite(r.target_soc_pct);
  return {
    enabled: r.enabled === true,
    windows: windows.map((w) => {
      const x = (w && typeof w === "object" ? w : {}) as Record<string, unknown>;
      return { start: String(x.start ?? "").slice(0, 5), end: String(x.end ?? "").slice(0, 5), days: cleanDays(x.days) };
    }),
    power_mode: r.power_mode === "max" ? "max" : "fixed",
    power_kw: finite(r.power_kw),
    target_soc_pct: target === null ? 100 : target,
  };
}

/** Gespeicherter Wochenplan → vollständige, gültig typisierte Form; null, wenn keiner gespeichert ist. */
export function normalizeSchedule(raw: unknown): EmsSchedule | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const mode = (v: unknown, fallback: ScheduleMode): ScheduleMode => (ALL_MODES.includes(v as ScheduleMode) ? (v as ScheduleMode) : fallback);
  const windows = Array.isArray(r.windows) ? r.windows : [];
  return {
    default_mode: mode(r.default_mode, "idle"),
    windows: windows.map((w) => {
      const x = (w && typeof w === "object" ? w : {}) as Record<string, unknown>;
      const target = finite(x.target_soc_pct);
      return {
        start: String(x.start ?? "").slice(0, 5), end: String(x.end ?? "").slice(0, 5), days: cleanDays(x.days),
        mode: mode(x.mode, "idle"),
        power_mode: x.power_mode === "max" ? "max" : "fixed",
        power_kw: finite(x.power_kw),
        target_soc_pct: target === null ? 100 : target,
      };
    }),
  };
}

export interface LegacyEmsSettings {
  hasBattery: boolean;
  zeroEnabled: boolean;
  zeroScheduleMode: "always" | "window";
  zeroWindowStart: string;
  zeroWindowEnd: string;
  plan: ChargePlan;
  pvSurplus: boolean;
}

/**
 * Übernahme der Einstellungen bis v1.60.0 in den Wochenplan – dieselbe Regel wie die Datenbankfunktion
 * `ems_schedule_from_legacy`. Sie folgt der Rangfolge des alten Reglers: Nullregelung vor Ladeplan vor PV.
 * Das Nullregelungs-Fenster steht deshalb zuerst; bei einer Überschneidung gilt das erste Fenster.
 */
export function scheduleFromLegacy(l: LegacyEmsSettings): EmsSchedule {
  if (!l.hasBattery) return { default_mode: l.pvSurplus ? "pv_surplus" : "grid_max", windows: [] };
  const hhmm = (v: string) => String(v ?? "").slice(0, 5);
  const zs = hhmm(l.zeroWindowStart);
  const ze = hhmm(l.zeroWindowEnd);
  // „immer“ (oder Start = Ende): die Nullregelung gilt durchgehend, Ladefenster und PV greifen nie.
  if (l.zeroEnabled && (l.zeroScheduleMode !== "window" || zs === ze)) return { default_mode: "zero_grid", windows: [] };
  const windows: ScheduleWindow[] = [];
  const blank = { power_mode: "fixed" as const, power_kw: null, target_soc_pct: 100 };
  if (l.zeroEnabled) windows.push({ start: zs, end: ze, days: [], mode: "zero_grid", ...blank });
  if (l.plan.enabled) {
    for (const w of l.plan.windows) {
      windows.push({
        start: hhmm(w.start), end: hhmm(w.end), days: cleanDays(w.days), mode: "grid_charge",
        power_mode: l.plan.power_mode, power_kw: l.plan.power_kw, target_soc_pct: l.plan.target_soc_pct,
      });
    }
  }
  return { default_mode: l.pvSurplus ? "pv_surplus" : "idle", windows };
}

/** Wochenplan an „mit/ohne Speicher“ anpassen: ohne Speicher bleiben nur PV-Überschuss und „maximal verfügbar“. */
export function scheduleForBattery(s: EmsSchedule, hasBattery: boolean): EmsSchedule {
  if (hasBattery) {
    return {
      default_mode: BATTERY_DEFAULT_MODES.includes(s.default_mode) ? s.default_mode : "idle",
      windows: s.windows.filter((w) => BATTERY_WINDOW_MODES.includes(w.mode)),
    };
  }
  return {
    default_mode: s.default_mode === "pv_surplus" ? "pv_surplus" : "grid_max",
    windows: s.windows.filter((w) => STATION_ONLY_MODES.includes(w.mode)),
  };
}

/** Sicherung in Ampere → Leistung in kW, dreiphasig 400 V (63 A ≈ 43,6 kW). */
export function fuseKw(amps: unknown): number | null {
  const a = finite(amps);
  return a !== null && a > 0 ? Math.round(Math.sqrt(3) * EMS_GRID_VOLTAGE * a) / 1000 : null;
}

/**
 * Leistung der Station, die im Zählerwert des Hausanschlusses steckt.
 * Gemessen (1070/1072), wenn der Wert aus derselben Miniserver-Lieferung wie der Hausanschluss stammt;
 * sonst der zuletzt gesendete Sollwert.
 */
export function stationPower(i: { measuredKw: number | null | undefined; lastSetpointKw: number }): { kw: number; source: StationPowerSource } {
  const m = i.measuredKw;
  const usable = m !== null && m !== undefined && Number.isFinite(m)
    && (EMS_MEASURED_EXPORT || (m >= 0 && i.lastSetpointKw >= 0));
  return usable ? { kw: m as number, source: "measured" } : { kw: i.lastSetpointKw, source: "setpoint" };
}

export interface EmsLimitInput {
  houseFuseA: number | null;
  stationLimitA: number | null;
  marginKw: number;
  /** Netzleistung am Hausanschluss (+ Bezug, − Einspeisung); null = kein aktueller Wert. */
  gridKw: number | null;
  /** Zuletzt gesendeter Wert für Register 1200. */
  currentSetpointKw: number;
  /** Leistung der Station im Zählerwert (siehe stationPower); fehlt sie, gilt der letzte Sollwert. */
  stationKw?: number | null;
  /** Einzelphasen-Messung am Hausanschluss: Werte L1–L3 aus der aktuellen Lieferung; undefined = Gesamtleistung. */
  housePhases?: PhaseReading[] | null;
  /** § 14a: erlaubter Netzbezug der Station während einer Abregelung des Netzbetreibers; null/undefined = keine aktiv. */
  curtailmentKw?: number | null;
  /** Lastmanagement: dynamisch (mit Zähler am Hausanschluss, Vorgabe) oder statisch (fester Höchstwert, nur Werte der Station). */
  loadMode?: LoadManagementMode;
  /** Statisch: gemessene Netzleistung der Station (1070/1072); null = fehlt. */
  stationMeasuredKw?: number | null;
  /** Statisch nach L1/L2/L3: Ströme und Spannungen der Station; undefined = Regelung nach Gesamtleistung. */
  stationPhases?: StationPhaseReading[] | null;
}
export interface EmsCap {
  capKw: number; by: EmsCapSource; /** Phasenrechnung; null = Messung über die Gesamtleistung. */ phase: PhaseEvaluation | null;
  /** Nur statisch: ok = Stationswerte geprüft, station_missing = fester Höchstwert ohne Stationswerte. */
  staticStatus?: StaticStatus;
}

/**
 * Maximal verfügbare Netzleistung für die Station. null = Sicherungen nicht eingetragen.
 * Ohne aktuellen Zählerwert ist nichts verfügbar.
 * Mit Einzelphasen-Messung gilt der kleinere Wert aus Gesamt- und Phasenrechnung; fehlen die Phasenwerte
 * oder passen sie nicht zur Gesamtleistung, bleibt es bei der Gesamtrechnung (phase.status sagt warum).
 * Eine aktive Abregelung des Netzbetreibers (§ 14a) begrenzt zusätzlich: der kleinere Wert gilt.
 */
export function availableGridKw(i: EmsLimitInput): EmsCap | null {
  const base = fuseGridKw(i);
  const curtailment = i.curtailmentKw;
  // Ohne eingetragene Sicherungen bleibt es bei „Grenzen fehlen“ (kein Netzbezug in den Betriebsarten, die eine Grenze verlangen).
  if (!base || curtailment === null || curtailment === undefined || !Number.isFinite(curtailment)) return base;
  const capKw = Math.max(0, floor1(curtailment));
  return capKw < base.capKw ? { capKw, by: "curtailment", phase: base.phase } : base;
}

function fuseGridKw(i: EmsLimitInput): EmsCap | null {
  // Statisch: eigene Rechnung ohne Zähler am Hausanschluss; die dynamische Rechnung darunter bleibt unverändert.
  if (i.loadMode === "static") {
    const s = staticGridKw(i);
    return s ? { capKw: s.capKw, by: s.by, phase: null, staticStatus: s.status } : null;
  }
  const total = totalGridKw(i);
  if (!total || i.housePhases === undefined) return total ? { ...total, phase: null } : null;
  const noGrid = i.gridKw === null || !Number.isFinite(i.gridKw);
  const phase = evaluatePhases({
    houseFuseA: i.houseFuseA, marginKw: i.marginKw, phases: noGrid ? null : i.housePhases,
    gridKw: i.gridKw, stationKw: i.stationKw ?? i.currentSetpointKw,
  });
  if (phase.status !== "ok" || phase.capKw === null || phase.capKw >= total.capKw) return { ...total, phase };
  return { capKw: Math.max(0, floor1(phase.capKw)), by: `house_l${phase.phase}` as EmsCapSource, phase };
}

function totalGridKw(i: EmsLimitInput): { capKw: number; by: EmsCapSource } | null {
  const house = fuseKw(i.houseFuseA);
  const station = fuseKw(i.stationLimitA);
  if (house === null || station === null) return null;
  if (i.gridKw === null || !Number.isFinite(i.gridKw)) return { capKw: 0, by: "house_fuse" };
  const margin = Math.max(0, i.marginKw || 0);
  // Bezug des Gebäudes ohne die Station
  const houseRoom = house - margin - (i.gridKw - (i.stationKw ?? i.currentSetpointKw));
  const stationRoom = station - margin;
  const by: EmsCapSource = houseRoom <= stationRoom ? "house_fuse" : "station_limit";
  return { capKw: Math.max(0, floor1(Math.min(houseRoom, stationRoom))), by };
}

/** Minutenbereiche eines Zeitfensters innerhalb eines Tages (über Mitternacht = zwei Bereiche). */
export function windowSegments(start: string, end: string): Array<[number, number]> {
  const s = minutesOfDay(start);
  const e = minutesOfDay(end);
  if (s === e) return [[0, 1440]];
  return s < e ? [[s, e]] : [[s, 1440], [0, e]];
}

const validWindow = (w: { start: string; end: string }) => TIME.test(w.start) && TIME.test(w.end) && w.start !== w.end;

/** Gilt das Fenster jetzt? weekday: 1 = Montag … 7 = Sonntag (Europe/Berlin). */
export function windowActive(w: { start: string; end: string; days?: number[] }, nowMinutes: number, weekday: number): boolean {
  if (!validWindow(w)) return false;
  const s = minutesOfDay(w.start);
  const e = minutesOfDay(w.end);
  const dayOk = (d: number) => !w.days?.length || w.days.includes(d);
  if (s < e) return nowMinutes >= s && nowMinutes < e && dayOk(weekday);
  if (nowMinutes >= s) return dayOk(weekday);
  return nowMinutes < e && dayOk(weekday === 1 ? 7 : weekday - 1);
}

/** Betriebsart jetzt: das erste zutreffende Zeitfenster, sonst die Grundeinstellung. */
export function activeScheduleMode(schedule: EmsSchedule, nowMinutes: number, weekday: number): { mode: ScheduleMode; window: ScheduleWindow | null } {
  const window = schedule.windows.find((w) => windowActive(w, nowMinutes, weekday)) ?? null;
  return { mode: window?.mode ?? schedule.default_mode, window };
}

/** Minutenbereiche eines Fensters je Wochentag (1–7); über Mitternacht fällt der zweite Teil auf den Folgetag. */
export function windowDaySegments(w: { start: string; end: string; days?: number[] }): Array<{ day: number; from: number; to: number }> {
  if (!validWindow(w)) return [];
  const s = minutesOfDay(w.start);
  const e = minutesOfDay(w.end);
  const days = w.days?.length ? w.days : [1, 2, 3, 4, 5, 6, 7];
  return days.flatMap((d) => (s < e
    ? [{ day: d, from: s, to: e }]
    : [{ day: d, from: s, to: 1440 }, ...(e > 0 ? [{ day: d === 7 ? 1 : d + 1, from: 0, to: e }] : [])]));
}

/** Überschneiden sich zwei Zeitfenster an irgendeinem Wochentag? */
export function windowsOverlap(a: { start: string; end: string; days?: number[] }, b: { start: string; end: string; days?: number[] }): boolean {
  const sb = windowDaySegments(b);
  return windowDaySegments(a).some((x) => sb.some((y) => x.day === y.day && x.from < y.to && y.from < x.to));
}

const hhmmOf = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * Wandelt eine andere Grundeinstellung als „Ruhe“ in Zeitfenster um: je Wochentag werden nur die nicht belegten Zeiten
 * mit der bisherigen Grundeinstellung gefüllt, bestehende Fenster bleiben unverändert. Ergebnis: Grundeinstellung „Ruhe“,
 * in jeder Minute der Woche dieselbe Betriebsart wie vorher. null = es würden mehr als EMS_MAX_WINDOWS Fenster.
 * Dieselbe Regel wie die Datenbankfunktion `ems_schedule_fill_default`.
 */
export function fillDefaultMode(schedule: EmsSchedule): EmsSchedule | null {
  if (schedule.default_mode === "idle") return schedule;
  const segments = schedule.windows.flatMap(windowDaySegments);
  // Freie Minutenbereiche je Wochentag; ein ganz freier Tag wird in zwei Fenster geteilt (Start = Ende wäre ungültig).
  const byRange = new Map<string, { from: number; to: number; days: number[] }>();
  for (let day = 1; day <= 7; day++) {
    const busy = segments.filter((x) => x.day === day).sort((a, b) => a.from - b.from);
    const free: Array<[number, number]> = [];
    let cursor = 0;
    for (const b of busy) {
      if (b.from > cursor) free.push([cursor, b.from]);
      cursor = Math.max(cursor, b.to);
    }
    if (cursor < 1440) free.push([cursor, 1440]);
    for (const [from, to] of free.flatMap(([f, t]): Array<[number, number]> => (f === 0 && t === 1440 ? [[0, 720], [720, 1440]] : [[f, t]]))) {
      const key = `${from}-${to}`;
      const entry = byRange.get(key) ?? { from, to, days: [] };
      entry.days.push(day);
      byRange.set(key, entry);
    }
  }
  const added: ScheduleWindow[] = [...byRange.values()].sort((a, b) => a.from - b.from || a.to - b.to).map((r) => ({
    start: hhmmOf(r.from), end: hhmmOf(r.to), days: r.days.length === 7 ? [] : r.days,
    mode: schedule.default_mode, power_mode: "fixed", power_kw: null, target_soc_pct: 100,
  }));
  if (schedule.windows.length + added.length > EMS_MAX_WINDOWS) return null;
  return { default_mode: "idle", windows: [...schedule.windows, ...added] };
}

/** Wochentag in Europe/Berlin: 1 = Montag … 7 = Sonntag. */
export function berlinWeekday(d: Date): number {
  const name = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" }).format(d);
  return Math.max(1, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name) + 1);
}

export interface EmsSettings {
  hasBattery: boolean;
  houseFuseA: number | null;
  stationLimitA: number | null;
  marginKw: number;
  schedule: EmsSchedule;
  priority: EmsPriority;
  /** Sicherheitspuffer des PV-Überschussladens in kW. */
  pvBufferKw: number | null;
  /** Mindest-Überschuss, ab dem das PV-Laden startet, in kW. */
  pvMinKw: number | null;
  /** Mindestleistung der Station in kW (Laden und Entladen); undefined = nicht Teil dieser Prüfung (Vorgabe 5 kW). */
  minKw?: number | null;
  /** Kleinerer der Werte aus Register 1074 und 1076; null = Grenzen nicht verfügbar, Obergrenze wird nicht geprüft. */
  minLimitKw?: number | null;
  /** Unter 5 kW: bestätigt, dass in der ELMI derselbe Mindestwert eingestellt ist. */
  minConfirmed?: boolean;
  /** Messung am Hausanschluss; undefined = nicht Teil dieser Prüfung. */
  houseMeasureMode?: HouseMeasureMode;
  housePhaseBindings?: HousePhaseBindings | null;
  /** PV-Konto, Akkukapazität und Wirkungsgrad; undefined = nicht Teil dieser Prüfung (dann ist die Betriebsart „nur mit PV-Strom“ nicht speicherbar). */
  pvCredit?: PvCreditSettings;
  /** Lastmanagement; undefined = dynamisch. */
  loadMode?: LoadManagementMode;
}
export interface EmsSettingsContext {
  hasRefMeter: boolean;
}
export type EmsSettingsError =
  | "fuse_invalid" | "limits_required" | "ref_meter_required" | "schedule_mode_invalid" | "plan_window_invalid" | "plan_windows_overlap"
  | "plan_windows_too_many" | "plan_power_required" | "plan_target_invalid" | "pv_min_invalid" | "pv_buffer_invalid"
  | "min_power_invalid" | "min_power_above_limit" | "min_power_confirm_required" | "phase_power_required" | "phase_optional_incomplete"
  | "static_mode_needs_meter"
  | PvCreditSettingsError;

/** Betriebsarten, die im Wochenplan vorkommen (Zeitfenster und Grundeinstellung). */
export function scheduleModes(s: EmsSchedule): ScheduleMode[] {
  return [...new Set([s.default_mode, ...s.windows.map((w) => w.mode)])];
}

/** Braucht die Einstellung Netzleistung zur Station (Sicherungen und Zähler am Hausanschluss sind dann Pflicht)? */
export function emsUsesGrid(s: Pick<EmsSettings, "hasBattery" | "schedule" | "priority">): boolean {
  const modes = scheduleModes(s.schedule);
  return modes.includes("grid_charge") || modes.includes("pv_surplus") || modes.includes("grid_max") || (s.hasBattery && s.priority === "vehicle");
}

/** Pflichtangaben und Sperren je Bereich; leere Liste = speicherbar. Gilt gleich in Oberfläche und Server. */
export function validateEmsSettings(s: EmsSettings, ctx: EmsSettingsContext): EmsSettingsError[] {
  const errors: EmsSettingsError[] = [];
  const bad = (v: number | null) => v !== null && !(v > 0 && v <= 10000);
  if (bad(s.houseFuseA) || bad(s.stationLimitA) || !(s.marginKw >= 0)) errors.push("fuse_invalid");
  const usesGrid = emsUsesGrid(s);
  if (usesGrid && (fuseKw(s.houseFuseA) === null || fuseKw(s.stationLimitA) === null)) errors.push("limits_required");
  const isStatic = s.loadMode === "static";
  // Statisch: kein Zähler am Hausanschluss nötig; dafür sind Betriebsarten gesperrt, die ohne ihn nicht rechnen können.
  if (usesGrid && !isStatic && !ctx.hasRefMeter) errors.push("ref_meter_required");
  if (!isStatic) errors.push(...phaseBindingErrors(s.houseMeasureMode, s.housePhaseBindings));
  if (isStatic && (scheduleModes(s.schedule).some(needsHouseMeter) || (s.hasBattery && s.pvCredit?.enabled))) errors.push("static_mode_needs_meter");

  const windows = s.schedule.windows;
  const windowModes = s.hasBattery ? BATTERY_WINDOW_MODES : STATION_ONLY_MODES;
  // Mit Speicher gilt außerhalb der Zeitfenster immer „Ruhe“; ohne Speicher bleibt die Wahl (ohne Netzleistung lädt kein Fahrzeug).
  const defaultModes: ScheduleMode[] = s.hasBattery ? ["idle"] : STATION_ONLY_MODES;
  if (!defaultModes.includes(s.schedule.default_mode) || windows.some((w) => !windowModes.includes(w.mode))) errors.push("schedule_mode_invalid");
  if (windows.length > EMS_MAX_WINDOWS) errors.push("plan_windows_too_many");
  if (windows.some((w) => !validWindow(w))) errors.push("plan_window_invalid");
  else if (windows.some((a, i) => windows.some((b, j) => j > i && windowsOverlap(a, b)))) errors.push("plan_windows_overlap");
  const charge = windows.filter((w) => w.mode === "grid_charge");
  const minKw = s.minKw ?? EMS_MIN_POWER_KW;
  if (s.hasBattery && s.minKw !== undefined) {
    if (!(s.minKw !== null && s.minKw >= EMS_MIN_POWER_FLOOR_KW && s.minKw <= 1000)) errors.push("min_power_invalid");
    else {
      if (s.minLimitKw !== null && s.minLimitKw !== undefined && s.minKw > s.minLimitKw) errors.push("min_power_above_limit");
      if (s.minKw < EMS_MIN_CONFIRM_BELOW_KW && !s.minConfirmed) errors.push("min_power_confirm_required");
    }
  }
  if (charge.some((w) => w.power_mode === "fixed" && !((w.power_kw ?? 0) >= minKw))) errors.push("plan_power_required");
  if (charge.some((w) => !(w.target_soc_pct >= 10 && w.target_soc_pct <= 100))) errors.push("plan_target_invalid");

  if (scheduleModes(s.schedule).includes("pv_surplus")) {
    if (!(s.pvMinKw !== null && s.pvMinKw >= minKw && s.pvMinKw <= 1000)) errors.push("pv_min_invalid");
    if (!(s.pvBufferKw !== null && s.pvBufferKw >= 0 && s.pvBufferKw <= 1000)) errors.push("pv_buffer_invalid");
  }
  // PV-Konto: die Betriebsart „nur mit PV-Strom“ braucht ein eingeschaltetes Konto.
  const usesPvCredit = s.hasBattery && scheduleModes(s.schedule).includes("pv_zero_grid");
  if (s.hasBattery && s.pvCredit) errors.push(...pvCreditErrors(s.pvCredit, usesPvCredit));
  else if (usesPvCredit) errors.push("pv_credit_required");
  return errors;
}

export interface EmsInput extends Omit<StorageSetpointInput, "gridKw" | "allowSelfDischarge" | "stationKw">, Omit<EmsLimitInput, "gridKw" | "currentSetpointKw" | "stationKw"> {
  /** Netzleistung am Hausanschluss (+ Bezug, − Einspeisung); null = kein aktueller Wert. */
  gridKw: number | null;
  /** Gemessene Netzleistung der Station (1070/1072) aus derselben Lieferung wie gridKw; null = nicht verwendbar. */
  stationMeasuredKw?: number | null;
  nowMinutes: number;
  /** 1 = Montag … 7 = Sonntag (Europe/Berlin). */
  weekday: number;
  /** false, wenn ein Heartbeat-Eingang hinterlegt, der Heartbeat aber ausgeschaltet ist. */
  heartbeatOk: boolean;
  hasBattery: boolean;
  /** Anschluss A oder B meldet „lädt“. */
  vehicleCharging: boolean;
  priority: EmsPriority;
  schedule: EmsSchedule;
  /** Sicherheitspuffer des PV-Überschussladens. bufferKw bleibt der Puffer der Nullregelung. */
  pvBufferKw: number;
  /** Mindest-Überschuss für den Start des PV-Ladens. */
  pvMinKw: number;
  /** Einzelphasen-Messung am Hausanschluss (siehe EmsLimitInput); undefined = Gesamtleistung. */
  housePhases?: PhaseReading[] | null;
  /** Der letzte Lauf hat im PV-Betrieb geladen. */
  pvCharging?: boolean;
  /** Zeitpunkt (ms), seit dem der Überschuss unter der Mindestleistung liegt; null = liegt nicht darunter. */
  pvLowSinceMs?: number | null;
  nowMs?: number;
  /** Guthaben des PV-Kontos in kWh; null/undefined = nicht lesbar – „Nullregelung nur mit PV-Strom“ geht dann in Ruhe. */
  pvCreditKwh?: number | null;
}
export interface EmsDecision {
  setpointKw: number;
  /** Anzeige-Zustand (elmiCtl.state.*). */
  state: string;
  mode: EmsMode;
  /** Grund einer Begrenzung, null = keine oder von der Nullregelung selbst bestimmt. */
  limiting: string | null;
  /** Maximal verfügbare Netzleistung; null = Sicherungen nicht eingetragen. */
  capKw: number | null;
  /** Betriebsart aus dem Wochenplan. */
  scheduleMode: ScheduleMode;
  /** Für den nächsten Lauf zu speichern: seit wann der PV-Überschuss unter der Mindestleistung liegt. */
  pvLowSinceMs: number | null;
  /** Im PV-Betrieb: Überschuss nach Abzug des Puffers; sonst null. */
  pvSurplusKw: number | null;
  /** In der Rechnung verwendete Leistung der Station und ihre Herkunft. */
  stationKw: number;
  stationSource: StationPowerSource;
  /** Phasenrechnung am Hausanschluss; null = Messung über die Gesamtleistung oder Sicherungen fehlen. */
  phase: PhaseEvaluation | null;
  /** Nur statisches Lastmanagement: ok oder station_missing (fester Höchstwert ohne Stationswerte); sonst null. */
  staticStatus: StaticStatus | null;
}

/** Eine Entscheidung je Regellauf. */
export function decideEms(i: EmsInput): EmsDecision {
  const station = stationPower({ measuredKw: i.stationMeasuredKw, lastSetpointKw: i.currentSetpointKw });
  const cap = availableGridKw({ ...i, stationKw: station.kw });
  const active = activeScheduleMode(i.schedule, i.nowMinutes, i.weekday);
  const extra = { pvLowSinceMs: null as number | null, pvSurplusKw: null as number | null };
  const done = (kw: number, state: string, mode: EmsMode, limiting: string | null = null): EmsDecision => ({
    setpointKw: kw === 0 ? 0 : kw, state, mode, limiting, capKw: cap?.capKw ?? null,
    scheduleMode: active.mode, ...extra, stationKw: station.kw, stationSource: station.source, phase: cap?.phase ?? null,
    staticStatus: cap?.staticStatus ?? null,
  });
  const min = Math.max(0, i.minKw);
  const isStatic = i.loadMode === "static";
  // Statisch gibt es keinen Zähler am Hausanschluss: die Grenze ist der feste Höchstwert, „kein Messwert“ sperrt nicht.
  const noGrid = !isStatic && (i.gridKw === null || !Number.isFinite(i.gridKw));
  // Betriebsarten, die einen Messwert am Hausanschluss brauchen, senden statisch 0 kW (gespeichert werden sie dort nicht).
  const staticBlocked = isStatic && needsHouseMeter(active.mode);
  const socUnknown = i.socPct === null || !Number.isFinite(i.socPct);

  /** Netzbezug der Station: nie über Register 1074 und nie über der kleinsten Sicherung; unter Mindestleistung 0. */
  const limited = (want: number): { kw: number; by: string | null } => {
    let kw = want;
    let by: string | null = null;
    const register = Math.max(0, i.maxChargeKw);
    // Grenze der ELMI (1074) wurde unter die Mindestleistung verkleinert: in dieser Richtung nichts senden.
    if (register > 0 && register < min) return { kw: 0, by: "min_above_limit" };
    if (kw > register) { kw = register; by = "charge_limit"; }
    if (cap && kw > cap.capKw) { kw = cap.capKw; by = cap.by; }
    kw = floor1(kw);
    return kw < min || kw <= 0 ? { kw: 0, by: by ?? "min_power" } : { kw, by };
  };

  /** PV-Überschuss: Start ab Mindest-Überschuss, weiter ab Mindestleistung, Ende erst nach der Duldungszeit. Nie Netzstrom, nie Entladen. */
  const pvSurplus = (): EmsDecision => {
    const raw = -((i.gridKw as number) - station.kw);
    const available = raw - Math.max(0, i.pvBufferKw);
    extra.pvSurplusKw = round1(available);
    // Sperre bei Netzbezug während des Ladens – wie bisher nur mit Speicher.
    if (i.hasBattery && isChargeImportGuard(i.gridKw, i.currentSetpointKw)) return done(0, "pv_surplus", "pv_surplus", "import_guard");
    const want = i.hasBattery ? round1(Math.min(available, Math.max(0, i.maxChargeKw))) : available;
    const charge = (): EmsDecision => {
      const r = limited(want);
      return done(r.kw, "pv_surplus", "pv_surplus", r.by ?? (available > Math.max(0, i.maxChargeKw) ? "charge_limit" : null));
    };
    if (!i.pvCharging) {
      if (available < Math.max(min, i.pvMinKw)) return done(0, "pv_surplus", "pv_surplus", available < min ? "min_power" : "pv_min_threshold");
      return charge();
    }
    if (available >= min) return charge();
    // Unter der Mindestleistung: kurz mit der Mindestleistung weiterladen – nur solange die Einspeisung ohne Puffer dafür reicht.
    const nowMs = i.nowMs ?? 0;
    const since = i.pvLowSinceMs ?? nowMs;
    if (nowMs - since < EMS_PV_HOLD_MS && raw >= min) {
      const r = limited(min);
      if (r.kw > 0) {
        extra.pvLowSinceMs = since;
        return done(r.kw, "pv_surplus", "pv_surplus", "pv_hold");
      }
      return done(0, "pv_surplus", "pv_surplus", r.by);
    }
    return done(0, "pv_surplus", "pv_surplus", "min_power");
  };

  if (!i.heartbeatOk) return done(0, "heartbeat_off", "idle");

  // Station ohne Speicher: nur das Fahrzeug wird versorgt.
  if (!i.hasBattery) {
    if (!i.vehicleCharging) return done(0, "idle", "idle");
    if (noGrid) return done(0, "no_data", "idle");
    if (!cap) return done(0, "limits_missing", "idle");
    if (staticBlocked) return done(0, "static_needs_meter", "idle", "static_needs_meter");
    if (active.mode === "pv_surplus") return pvSurplus();
    const r = limited(Number.POSITIVE_INFINITY);
    return done(r.kw, "vehicle_priority", "vehicle_priority", r.by);
  }

  // Ladendes Fahrzeug: der Akku lädt das Auto, die Netzleistung aus 1200 kommt dazu und lädt nicht den Akku.
  if (i.vehicleCharging) {
    const socLow = socUnknown || (i.socPct as number) <= (i.minSocPct ?? 5);
    if (i.priority === "vehicle" || socLow) {
      if (noGrid) return done(0, "no_data", "vehicle_priority");
      if (!cap) return done(0, "limits_missing", "vehicle_priority");
      const r = limited(Number.POSITIVE_INFINITY);
      // Leerer oder unbekannter Akku: das Netz übernimmt, auch bei „Speicher hat Vorrang“ (eigener Anzeige-Zustand).
      return done(r.kw, i.priority === "vehicle" ? "vehicle_priority" : "vehicle_soc_low", "vehicle_priority", r.by);
    }
    if (staticBlocked) return done(0, "static_needs_meter", "idle", "static_needs_meter");
    // Speicher hat Vorrang: die Betriebsart des Fensters bleibt, die Netzleistung bleibt gering.
    if (active.mode === "grid_charge") {
      if (noGrid) return done(0, "no_data", "charge_plan");
      if (!cap) return done(0, "limits_missing", "charge_plan");
      const r = limited(windowPowerKw(active.window));
      return done(r.kw, "charge_plan", "charge_plan", r.by);
    }
    if (active.mode === "pv_surplus") return pvWithBattery();
    if (active.mode === "zero_grid" || active.mode === "pv_zero_grid") {
      const z = active.mode === "zero_grid" ? zeroGrid() : pvZeroGrid();
      // Kein Entladen ins Haus, solange ein Fahrzeug lädt.
      return z.setpointKw < 0 ? done(0, z.state, z.mode, "vehicle_no_discharge") : z;
    }
    return done(0, "idle", "idle");
  }

  if (staticBlocked) return done(0, "static_needs_meter", "idle", "static_needs_meter");
  if (active.mode === "zero_grid") return zeroGrid();
  if (active.mode === "pv_zero_grid") return pvZeroGrid();

  if (active.mode === "grid_charge") {
    if (noGrid) return done(0, "no_data", "charge_plan");
    if (socUnknown) return done(0, "soc_unknown", "charge_plan", "soc_unknown");
    if ((i.socPct as number) >= Math.min(100, active.window?.target_soc_pct ?? 100)) return done(0, "charge_plan", "charge_plan", "target_soc");
    if (!cap) return done(0, "limits_missing", "charge_plan");
    const r = limited(windowPowerKw(active.window));
    return done(r.kw, "charge_plan", "charge_plan", r.by);
  }

  if (active.mode === "pv_surplus") return pvWithBattery();

  return done(0, "outside_window", "idle");

  /** PV-Überschuss mit Speicher: bei vollem oder unbekanntem Ladestand wird nicht geladen – mit und ohne Fahrzeug. */
  function pvWithBattery(): EmsDecision {
    if (noGrid) return done(0, "no_data", "pv_surplus");
    if (socUnknown) return done(0, "soc_unknown", "pv_surplus", "soc_unknown");
    if (!cap) return done(0, "limits_missing", "pv_surplus");
    if ((i.socPct as number) >= 100) {
      extra.pvSurplusKw = round1(-((i.gridKw as number) - station.kw) - Math.max(0, i.pvBufferKw));
      return done(0, "pv_surplus", "pv_surplus", "soc_full");
    }
    return pvSurplus();
  }

  /** Nullregelung – Rechnung unverändert (elmiAio.ts), nur der Ladewert wird auf die Sicherungen begrenzt. */
  function zeroGrid(): EmsDecision {
    const z = computeZeroGridSetpoint({ ...i, stationKw: station.kw, scheduleMode: "always", windowStart: "00:00", windowEnd: "00:00" });
    // Grenze der ELMI (1074/1076) liegt unter der Mindestleistung: in dieser Richtung 0 kW statt eines Werts unter der Mindestleistung.
    const directionLimit = z.setpointKw > 0 ? i.maxChargeKw : i.maxDischargeKw;
    if (z.state === "active" && z.setpointKw !== 0 && Math.max(0, directionLimit) < min) return done(0, "active", "zero_grid", "min_above_limit");
    if (z.state !== "active" || z.setpointKw <= 0 || !cap || z.setpointKw <= cap.capKw) return done(z.setpointKw, z.state, "zero_grid");
    const kw = floor1(cap.capKw);
    return done(kw < min ? 0 : kw, "active", "zero_grid", cap.by);
  }

  /**
   * Nullregelung nur mit PV-Strom: dieselbe Rechnung wie die Nullregelung; entladen wird höchstens,
   * was das PV-Konto für einen Lauf deckt (Guthaben ÷ Laufzeit). Darunter oder ohne lesbares Konto: 0 kW.
   */
  function pvZeroGrid(): EmsDecision {
    const credit = i.pvCreditKwh;
    if (credit === null || credit === undefined || !Number.isFinite(credit)) return done(0, "active", "pv_zero_grid", "pv_credit_unreadable");
    const z: EmsDecision = { ...zeroGrid(), mode: "pv_zero_grid" };
    if (z.setpointKw >= 0) return z;
    const capKw = dischargeCapKw(credit);
    if (capKw < min || capKw <= 0) return done(0, "active", "pv_zero_grid", "pv_credit_empty");
    return -z.setpointKw <= capKw ? z : done(-capKw, "active", "pv_zero_grid", "pv_credit_limit");
  }
}

/** Gewünschte Netzleistung eines Fensters „Batterie laden“. */
function windowPowerKw(w: ScheduleWindow | null): number {
  if (!w) return 0;
  if (w.power_mode === "max") return Number.POSITIVE_INFINITY;
  const kw = Number(w.power_kw ?? 0);
  return Number.isNaN(kw) ? 0 : kw;
}

const sensorNumber = (bindings: Record<string, string | null | undefined> | null | undefined, sensors: LoxoneSensorValue[], key: string) => {
  const id = bindings?.[key];
  const sensor = id ? sensors.find((v) => v.id === id) : undefined;
  return sensor && String(sensor.status ?? "").toLowerCase() !== "offline" ? sensor : undefined;
};

/**
 * Fahrzeug lädt: Status 3 an Anschluss A (1308) oder B (1358). Melden beide Anschlüsse keinen
 * verwertbaren Status (0 = Unknown), zählt eine Ladeleistung ab 1 kW (1306/1356, in kW).
 */
export function vehicleChargingFromSensors(bindings: Record<string, string | null | undefined> | null | undefined, sensors: LoxoneSensorValue[]): boolean {
  const read = (key: string) => finite(sensorNumber(bindings, sensors, key)?.rawValue);
  const statuses = [read("cp_a_status"), read("cp_b_status")];
  if (statuses.some((v) => v === 3)) return true;
  if (statuses.some((v) => v !== null && v !== 0)) return false;
  return [read("cp_a_power_w"), read("cp_b_power_w")].some((v) => v !== null && v >= 1);
}

/** Ladeleistung der Ladepunkte A und B zusammen in kW (1306/1356); null = kein Wert an beiden Anschlüssen. */
export function vehiclePowerKwFromSensors(bindings: Record<string, string | null | undefined> | null | undefined, sensors: LoxoneSensorValue[]): number | null {
  const values = ["cp_a_power_w", "cp_b_power_w"].map((key) => finite(sensorNumber(bindings, sensors, key)?.rawValue)).filter((v): v is number => v !== null);
  return values.length ? values.reduce((sum, v) => sum + Math.max(0, v), 0) : null;
}

/** Netzleistung der Station aus 1070 (Bezug) und 1072 (Abgabe): + Bezug, − Abgabe. */
export function stationGridKwFromSensors(bindings: Record<string, string | null | undefined> | null | undefined, sensors: LoxoneSensorValue[]): number | null {
  const imp = sensorPowerKw(sensorNumber(bindings, sensors, "grid_import_w"));
  const exp = sensorPowerKw(sensorNumber(bindings, sensors, "grid_export_w"));
  if (imp !== null && imp > 0) return imp;
  if (exp !== null && exp !== 0) return -Math.abs(exp);
  return imp ?? exp;
}

/** Sofort-Regellauf nötig? Fahrzeugstatus hat gewechselt oder der Hausanschluss liegt über der Grenze. */
export function needsFastRun(i: { vehicleCharging: boolean; storedVehicleCharging: boolean | null | undefined; lastSetpointKw: number; cap: { capKw: number } | null }): "vehicle_change" | "over_limit" | null {
  if (i.vehicleCharging !== !!i.storedVehicleCharging) return "vehicle_change";
  if (i.cap && i.lastSetpointKw > 0 && i.lastSetpointKw > i.cap.capKw + 0.05) return "over_limit";
  return null;
}
