/**
 * Gemeinsames Energiemanagement einer ELMI-Station über Modbus – reine Rechenlogik.
 * Eine Entscheidung je Regellauf für Register 1200 (Netzleistung der Station):
 * Leistungsbegrenzung → Fahrzeugvorrang → Nullregelung → Ladeplan → PV-Überschuss → 0 kW.
 * Keine Deno-/Node-Abhängigkeiten, damit Edge Functions, Oberfläche und Vitest sie teilen.
 */
import { computeStorageSetpointKw, computeZeroGridSetpoint, isChargeImportGuard, isWithinWindow, minutesOfDay, type ZeroGridInput } from "./elmiAio.ts";
import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";

export const EMS_GRID_VOLTAGE = 400;
/** Mindestleistung der Station je Richtung (Anleitung v1.4). */
export const EMS_MIN_POWER_KW = 5;
export const EMS_VEHICLE_MAX_AGE_MS = 5 * 60_000;
export const EMS_LOCK_MS = 45_000;

export type EmsMode = "vehicle_priority" | "zero_grid" | "charge_plan" | "pv_surplus" | "idle";
export type EmsPriority = "storage" | "vehicle";
export type EmsCapSource = "house_fuse" | "station_limit";

export interface ChargeWindow {
  start: string;
  end: string;
  /** 1 = Montag … 7 = Sonntag; leer = jeden Tag. Bei Fenstern über Mitternacht zählt der Starttag. */
  days?: number[];
}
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
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Gespeicherter Ladeplan → vollständige, gültig typisierte Form. */
export function normalizeChargePlan(raw: unknown): ChargePlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const windows = Array.isArray(r.windows) ? r.windows : [];
  const target = finite(r.target_soc_pct);
  return {
    enabled: r.enabled === true,
    windows: windows.map((w) => {
      const x = (w && typeof w === "object" ? w : {}) as Record<string, unknown>;
      const days = Array.isArray(x.days) ? x.days.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7) : [];
      return { start: String(x.start ?? "").slice(0, 5), end: String(x.end ?? "").slice(0, 5), days: [...new Set(days)].sort() };
    }),
    power_mode: r.power_mode === "max" ? "max" : "fixed",
    power_kw: finite(r.power_kw),
    target_soc_pct: target === null ? 100 : target,
  };
}

/** Sicherung in Ampere → Leistung in kW, dreiphasig 400 V (63 A ≈ 43,6 kW). */
export function fuseKw(amps: unknown): number | null {
  const a = finite(amps);
  return a !== null && a > 0 ? Math.round(Math.sqrt(3) * EMS_GRID_VOLTAGE * a) / 1000 : null;
}

export interface EmsLimitInput {
  houseFuseA: number | null;
  stationLimitA: number | null;
  marginKw: number;
  /** Netzleistung am Hausanschluss (+ Bezug, − Einspeisung); null = kein aktueller Wert. */
  gridKw: number | null;
  /** Zuletzt gesendeter Wert für Register 1200 (in gridKw enthalten). */
  currentSetpointKw: number;
}

/**
 * Maximal verfügbare Netzleistung für die Station. null = Sicherungen nicht eingetragen.
 * Ohne aktuellen Zählerwert ist nichts verfügbar.
 */
export function availableGridKw(i: EmsLimitInput): { capKw: number; by: EmsCapSource } | null {
  const house = fuseKw(i.houseFuseA);
  const station = fuseKw(i.stationLimitA);
  if (house === null || station === null) return null;
  if (i.gridKw === null || !Number.isFinite(i.gridKw)) return { capKw: 0, by: "house_fuse" };
  const margin = Math.max(0, i.marginKw || 0);
  // Bezug des Gebäudes ohne die Station
  const houseRoom = house - margin - (i.gridKw - i.currentSetpointKw);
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

const overlaps = (a: Array<[number, number]>, b: Array<[number, number]>) =>
  a.some(([as, ae]) => b.some(([bs, be]) => as < be && bs < ae));

/** Gilt jetzt ein Fenster des Ladeplans? weekday: 1 = Montag … 7 = Sonntag (Europe/Berlin). */
export function chargePlanActive(plan: ChargePlan, nowMinutes: number, weekday: number): boolean {
  if (!plan.enabled) return false;
  return plan.windows.some((w) => {
    if (!TIME.test(w.start) || !TIME.test(w.end) || w.start === w.end) return false;
    const s = minutesOfDay(w.start);
    const e = minutesOfDay(w.end);
    const dayOk = (d: number) => !w.days?.length || w.days.includes(d);
    if (s < e) return nowMinutes >= s && nowMinutes < e && dayOk(weekday);
    if (nowMinutes >= s) return dayOk(weekday);
    return nowMinutes < e && dayOk(weekday === 1 ? 7 : weekday - 1);
  });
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
  plan: ChargePlan;
  pvSurplus: boolean;
  priority: EmsPriority;
}
export interface EmsSettingsContext {
  hasRefMeter: boolean;
  /** Nullregelung eingeschaltet; fehlt die Angabe, gilt sie als eingeschaltet. */
  zeroEnabled?: boolean;
  zeroScheduleMode: "always" | "window";
  zeroWindowStart: string;
  zeroWindowEnd: string;
}
export type EmsSettingsError =
  | "fuse_invalid" | "limits_required" | "ref_meter_required" | "plan_pv_exclusive" | "plan_needs_battery"
  | "plan_window_required" | "plan_window_invalid" | "plan_power_required" | "plan_target_invalid" | "plan_overlaps_zero";

/** Pflichtangaben und Sperren je Bereich; leere Liste = speicherbar. Gilt gleich in Oberfläche und Server. */
export function validateEmsSettings(s: EmsSettings, ctx: EmsSettingsContext): EmsSettingsError[] {
  const errors: EmsSettingsError[] = [];
  const bad = (v: number | null) => v !== null && !(v > 0 && v <= 10000);
  if (bad(s.houseFuseA) || bad(s.stationLimitA) || !(s.marginKw >= 0)) errors.push("fuse_invalid");
  const usesGrid = s.plan.enabled || s.pvSurplus || (s.hasBattery && s.priority === "vehicle");
  if (usesGrid && (fuseKw(s.houseFuseA) === null || fuseKw(s.stationLimitA) === null)) errors.push("limits_required");
  if (usesGrid && !ctx.hasRefMeter) errors.push("ref_meter_required");
  if (s.plan.enabled && s.pvSurplus) errors.push("plan_pv_exclusive");
  if (s.plan.enabled) {
    if (!s.hasBattery) errors.push("plan_needs_battery");
    if (s.plan.windows.length === 0) errors.push("plan_window_required");
    else if (s.plan.windows.some((w) => !TIME.test(w.start) || !TIME.test(w.end) || w.start === w.end)) errors.push("plan_window_invalid");
    else if (ctx.zeroEnabled !== false) {
      const zero = ctx.zeroScheduleMode === "always" ? [[0, 1440] as [number, number]] : windowSegments(ctx.zeroWindowStart, ctx.zeroWindowEnd);
      if (s.plan.windows.some((w) => overlaps(windowSegments(w.start, w.end), zero))) errors.push("plan_overlaps_zero");
    }
    if (s.plan.power_mode === "fixed" && !((s.plan.power_kw ?? 0) >= EMS_MIN_POWER_KW)) errors.push("plan_power_required");
    if (!(s.plan.target_soc_pct >= 1 && s.plan.target_soc_pct <= 100)) errors.push("plan_target_invalid");
  }
  return errors;
}

export interface EmsInput extends ZeroGridInput, Omit<EmsLimitInput, "gridKw" | "currentSetpointKw"> {
  hasBattery: boolean;
  /** Nullregelung eingeschaltet; false = die Stufe wird übersprungen, Ladeplan und PV-Überschuss laufen weiter. */
  zeroEnabled?: boolean;
  /** Anschluss A oder B meldet „lädt“. */
  vehicleCharging: boolean;
  priority: EmsPriority;
  plan: ChargePlan;
  pvSurplus: boolean;
  /** 1 = Montag … 7 = Sonntag (Europe/Berlin). */
  weekday: number;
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
}

/** Eine Entscheidung je Regellauf; es gilt die erste zutreffende Stufe. */
export function decideEms(i: EmsInput): EmsDecision {
  const cap = availableGridKw(i);
  const done = (kw: number, state: string, mode: EmsMode, limiting: string | null = null): EmsDecision =>
    ({ setpointKw: kw === 0 ? 0 : kw, state, mode, limiting, capKw: cap?.capKw ?? null });
  const min = Math.max(0, i.minKw);
  const noGrid = i.gridKw === null || !Number.isFinite(i.gridKw);

  /** Netzbezug der Station: nie über Register 1074 und nie über der kleinsten Sicherung; unter Mindestleistung 0. */
  const limited = (want: number): { kw: number; by: string | null } => {
    let kw = want;
    let by: string | null = null;
    const register = Math.max(0, i.maxChargeKw);
    if (kw > register) { kw = register; by = "charge_limit"; }
    if (cap && kw > cap.capKw) { kw = cap.capKw; by = cap.by; }
    kw = floor1(kw);
    return kw < min || kw <= 0 ? { kw: 0, by: by ?? "min_power" } : { kw, by };
  };

  if (!i.heartbeatOk) return done(0, "heartbeat_off", "idle");

  // Station ohne Speicher: nur das Fahrzeug wird versorgt.
  if (!i.hasBattery) {
    if (!i.vehicleCharging) return done(0, "idle", "idle");
    if (noGrid) return done(0, "no_data", "idle");
    if (!cap) return done(0, "limits_missing", "idle");
    if (i.pvSurplus) {
      const r = limited(-((i.gridKw as number) - i.currentSetpointKw) - i.bufferKw);
      return done(r.kw, "pv_surplus", "pv_surplus", r.by);
    }
    const r = limited(Number.POSITIVE_INFINITY);
    return done(r.kw, "vehicle_priority", "vehicle_priority", r.by);
  }

  // Fahrzeug lädt und hat Vorrang: der Akku lädt das Auto, das Netz kommt dazu.
  if (i.vehicleCharging && i.priority === "vehicle") {
    if (noGrid) return done(0, "no_data", "vehicle_priority");
    if (!cap) return done(0, "limits_missing", "vehicle_priority");
    const r = limited(Number.POSITIVE_INFINITY);
    return done(r.kw, "vehicle_priority", "vehicle_priority", r.by);
  }

  // Nullregelung im Zeitfenster – unverändert, nur der Ladewert wird auf die Sicherungen begrenzt.
  if (i.zeroEnabled !== false && (i.scheduleMode === "always" || isWithinWindow(i.nowMinutes, i.windowStart, i.windowEnd))) {
    const z = computeZeroGridSetpoint(i);
    if (z.state !== "active" || z.setpointKw <= 0 || !cap || z.setpointKw <= cap.capKw) return done(z.setpointKw, z.state, "zero_grid");
    const kw = floor1(cap.capKw);
    return done(kw < min ? 0 : kw, "active", "zero_grid", cap.by);
  }

  if (chargePlanActive(i.plan, i.nowMinutes, i.weekday)) {
    if (noGrid) return done(0, "no_data", "charge_plan");
    if (i.socPct === null || !Number.isFinite(i.socPct)) return done(0, "soc_unknown", "charge_plan", "soc_unknown");
    if (i.socPct >= Math.min(100, i.plan.target_soc_pct)) return done(0, "charge_plan", "charge_plan", "target_soc");
    if (!cap) return done(0, "limits_missing", "charge_plan");
    const want = i.plan.power_mode === "max" ? Number.POSITIVE_INFINITY : Number(i.plan.power_kw ?? 0);
    const r = limited(Number.isNaN(want) ? 0 : want);
    return done(r.kw, "charge_plan", "charge_plan", r.by);
  }

  if (i.pvSurplus) {
    if (noGrid) return done(0, "no_data", "pv_surplus");
    if (i.socPct === null || !Number.isFinite(i.socPct)) return done(0, "soc_unknown", "pv_surplus", "soc_unknown");
    if (!cap) return done(0, "limits_missing", "pv_surplus");
    // Nur laden, nie entladen und nie mit Netzstrom.
    const computed = computeStorageSetpointKw({ ...i, gridKw: i.gridKw as number, allowSelfDischarge: false });
    if (isChargeImportGuard(i.gridKw, i.currentSetpointKw)) return done(0, "pv_surplus", "pv_surplus", "import_guard");
    if (computed <= 0) return done(0, "pv_surplus", "pv_surplus", i.socPct >= 100 ? "soc_full" : "min_power");
    const r = limited(computed);
    return done(r.kw, "pv_surplus", "pv_surplus", r.by);
  }

  return done(0, "outside_window", "idle");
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
