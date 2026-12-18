/**
 * Ein gemeinsames OCPP-Profil für Stationen, die über OCPP nur ein Ladeprofil annehmen (ELMI „Nur OCPP an AICONO“).
 * Diese Datei ist die einzige Stelle, die alle Grenzen zusammenfasst: Leistungsgrenze (Zeitplan), statische Grenze
 * (Absicherung − Reserve), Lastmanagement und Abregelung des Netzbetreibers (§ 14a). Der kleinste Wert gilt; daraus
 * entsteht genau ein Profil für die ganze Station (Anschluss 0). Reine Rechenlogik, geteilt von Server, Oberfläche und Vitest.
 * Die Datenbank lässt an solchen Stationen kein anderes Ladeprofil zu (reject_non_single_ocpp_profile).
 */
export const SINGLE_PROFILE_SOURCE = "single_limit";
/** Gilt für die ganze Station; in OCPP 1.6 nur an Anschluss 0 erlaubt. */
export const SINGLE_PROFILE_PURPOSE = "ChargePointMaxProfile";
export const SINGLE_PROFILE_ID = 1;
/** Quellen der Lastmanagement-Regler in charge_point_active_profile; an Ein-Profil-Stationen sind das nur Vorgaben, keine Profile. */
export const DLM_INTENT_SOURCES = ["dlm", "dlm_realtime"] as const;

export type SingleLimitSource = "power_limit" | "static" | "dlm" | "curtailment";
export const SINGLE_LIMIT_SOURCES: SingleLimitSource[] = ["power_limit", "static", "dlm", "curtailment"];

/** Einstellung „Statische Grenze“ am Ladepunkt (`charge_points.ocpp_static_limit`). */
export interface OcppStaticLimit { enabled: boolean; fuse_a: number | null; reserve_kw: number | null }
export type OcppStaticLimitError = "fuse_required" | "fuse_range" | "reserve_range" | "reserve_exceeds_fuse";

const SQRT3_400 = Math.sqrt(3) * 400;
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const floor1 = (v: number) => Math.floor(v * 10 + 1e-9) / 10;

export function parseOcppStaticLimit(raw: unknown): OcppStaticLimit {
  const o = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  return { enabled: o.enabled === true, fuse_a: num(o.fuse_a), reserve_kw: num(o.reserve_kw) };
}

/** Leistung einer dreiphasigen Absicherung in kW (400 V). */
export function fuseKw(a: number): number {
  return Math.round(SQRT3_400 * a) / 1000;
}

/** Dieselbe Prüfung in Oberfläche, Server und Datenbank; leere Liste = speicherbar. */
export function ocppStaticLimitErrors(s: OcppStaticLimit): OcppStaticLimitError[] {
  const errors: OcppStaticLimitError[] = [];
  if (s.fuse_a === null) { if (s.enabled) errors.push("fuse_required"); }
  else if (s.fuse_a < 1 || s.fuse_a > 2000) errors.push("fuse_range");
  if (s.reserve_kw !== null && (s.reserve_kw < 0 || s.reserve_kw > 1000)) errors.push("reserve_range");
  if (s.enabled && !errors.length && s.fuse_a !== null && (s.reserve_kw ?? 0) >= fuseKw(s.fuse_a)) errors.push("reserve_exceeds_fuse");
  return errors;
}

/**
 * Statische Grenze in kW: Absicherung − Reserve, auf 0,1 kW abgerundet. null = ausgeschaltet.
 * Eingeschaltet ohne gültige Absicherung gilt 0 kW (im Zweifel weniger Leistung).
 */
export function staticOcppLimitKw(s: OcppStaticLimit): number | null {
  if (!s.enabled) return null;
  if (s.fuse_a === null || s.fuse_a <= 0) return 0;
  return Math.max(0, floor1(fuseKw(s.fuse_a) - Math.max(0, s.reserve_kw ?? 0)));
}

/** Vorgabe eines Lastmanagement-Reglers in A (dreiphasig) als Leistung in kW. */
export function ampsToKw(a: number): number {
  return Math.round(SQRT3_400 * a) / 1000;
}

export interface SingleLimitInput {
  powerLimitKw: number | null;
  staticKw: number | null;
  dlmKw: number | null;
  curtailmentKw: number | null;
}
export interface SingleLimit {
  /** Kleinster Wert aller aktiven Grenzen in W (ganze Zahl). */
  limitW: number;
  limitKw: number;
  /** Die Grenze, die den Wert bestimmt. */
  by: SingleLimitSource;
  /** Alle aktiven Grenzen in kW. */
  parts: Partial<Record<SingleLimitSource, number>>;
}

/** Der kleinste Wert aller aktiven Grenzen; null = keine Grenze aktiv (Profil wird gelöscht). */
export function singleProfileLimit(i: SingleLimitInput): SingleLimit | null {
  const values: Record<SingleLimitSource, number | null> = {
    power_limit: num(i.powerLimitKw), static: num(i.staticKw), dlm: num(i.dlmKw), curtailment: num(i.curtailmentKw),
  };
  let by: SingleLimitSource | null = null;
  const parts: Partial<Record<SingleLimitSource, number>> = {};
  for (const key of SINGLE_LIMIT_SOURCES) {
    const v = values[key];
    if (v === null) continue;
    const kw = Math.max(0, v);
    parts[key] = kw;
    if (by === null || kw < (parts[by] as number)) by = key;
  }
  if (by === null) return null;
  const limitKw = parts[by] as number;
  return { limitW: Math.round(limitKw * 1000), limitKw, by, parts };
}

export interface SingleProfileShape { unit: "W" | "A" | null; stackLevel: number | null }

/**
 * Der eine OCPP-Befehl: Profil setzen (Anschluss 0, Stufe und Einheit der Vorlage) oder – ohne aktive Grenze – löschen.
 * Unterstützt wird die Einheit W; eine Vorlage mit anderer Einheit liefert null (nichts senden).
 */
export function singleProfileCommand(limitW: number | null, shape: SingleProfileShape): { command: string; payload: Record<string, unknown> } | null {
  if (shape.unit !== "W" || shape.stackLevel === null) return null;
  if (limitW === null) {
    return { command: "ClearChargingProfile", payload: { id: SINGLE_PROFILE_ID, connectorId: 0, chargingProfilePurpose: SINGLE_PROFILE_PURPOSE, stackLevel: shape.stackLevel } };
  }
  return {
    command: "SetChargingProfile",
    payload: {
      connectorId: 0,
      csChargingProfiles: {
        chargingProfileId: SINGLE_PROFILE_ID,
        stackLevel: shape.stackLevel,
        chargingProfilePurpose: SINGLE_PROFILE_PURPOSE,
        chargingProfileKind: "Absolute",
        chargingSchedule: { chargingRateUnit: "W", chargingSchedulePeriod: [{ startPeriod: 0, limit: Math.max(0, Math.round(limitW)) }] },
      },
    },
  };
}
