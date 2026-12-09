import { effectiveSocPct } from "./storageSoc.ts";
import { validateEmsSettings, type EmsSettings, type EmsSettingsError } from "./storageEms.ts";

/**
 * Einrichtung einer ELMI-Station über Modbus: eine Prüfung für die ganze Abfolge der Seite
 * (Datenquelle → Miniserver → Sensoren → Leistungsbegrenzung → Speicher ja/nein → Funktionen).
 * Gilt gleich in Oberfläche und Server; gespeichert wird danach alles in einer Transaktion.
 */
export type StationSetupError =
  | EmsSettingsError | "miniserver_required" | "setpoint_input_required" | "zero_window_invalid" | "battery_reported" | "location_required" | "min_soc_invalid";

export interface StationSetupInput {
  source: "ocpp" | "loxone";
  integrationId: string | null;
  setpointControlUuid: string | null;
  refMeterId: string | null;
  /** Nullregelung eingeschaltet. */
  zeroEnabled: boolean;
  zeroScheduleMode: "always" | "window";
  zeroWindowStart: string;
  zeroWindowEnd: string;
  hasLocation: boolean;
  /** Mindest-Ladestand des Akkus in Prozent. */
  minSocPct: number | null;
  ems: EmsSettings;
}

/** Der Mindest-Ladestand des Akkus ist nur von 10 % bis 100 % einstellbar. */
export const MIN_SOC_FLOOR_PCT = 10;
export const MIN_SOC_CEIL_PCT = 100;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Die Station meldet einen Akku: aktueller Ladestand (höchstens 15 Minuten alt) über 0 %. */
export function batteryReported(pct: number | string | null | undefined, updatedAt: string | null | undefined, now: Date = new Date()): boolean {
  const soc = effectiveSocPct(pct, updatedAt, now);
  return soc !== null && soc > 0;
}

/** Pflichtangaben und Sperren der ganzen Abfolge; leere Liste = speicherbar. */
export function validateStationSetup(
  i: StationSetupInput,
  soc: { pct: number | string | null | undefined; updatedAt: string | null | undefined },
  now: Date = new Date(),
): StationSetupError[] {
  // OCPP: nur die Datenquelle wird gespeichert, alles Weitere gilt für Modbus.
  if (i.source === "ocpp") return [];
  const errors: StationSetupError[] = [];
  if (!i.integrationId) errors.push("miniserver_required");
  const usesGrid = i.ems.plan.enabled || i.ems.pvSurplus || (i.ems.hasBattery && i.ems.priority === "vehicle");
  if (usesGrid && !i.setpointControlUuid?.trim()) errors.push("setpoint_input_required");
  if (i.ems.houseFuseA !== null && !i.hasLocation) errors.push("location_required");
  if (i.ems.hasBattery && i.zeroEnabled && i.zeroScheduleMode === "window"
    && (!TIME.test(i.zeroWindowStart) || !TIME.test(i.zeroWindowEnd) || i.zeroWindowStart === i.zeroWindowEnd)) errors.push("zero_window_invalid");
  if (i.ems.hasBattery && !(i.minSocPct !== null && i.minSocPct >= MIN_SOC_FLOOR_PCT && i.minSocPct <= MIN_SOC_CEIL_PCT)) errors.push("min_soc_invalid");
  // Akkuschutz: der Schalter „ohne Speicher“ darf einen vorhandenen Akku nicht ungeschützt lassen.
  if (!i.ems.hasBattery && batteryReported(soc.pct, soc.updatedAt, now)) errors.push("battery_reported");
  errors.push(...validateEmsSettings(i.ems, {
    hasRefMeter: !!i.refMeterId, zeroEnabled: i.zeroEnabled, zeroScheduleMode: i.zeroScheduleMode, zeroWindowStart: i.zeroWindowStart, zeroWindowEnd: i.zeroWindowEnd,
  }));
  return [...new Set(errors)];
}
