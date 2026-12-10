import { effectiveSocPct } from "./storageSoc.ts";
import { EMS_MIN_CONFIRM_BELOW_KW, emsUsesGrid, scheduleModes, validateEmsSettings, type EmsSettings, type EmsSettingsError } from "./storageEms.ts";

/**
 * Einrichtung einer ELMI-Station über Modbus: eine Prüfung für die ganze Abfolge der Seite
 * (Datenquelle → Miniserver → Sensoren → Leistungsbegrenzung → Speicher ja/nein → Funktionen).
 * Gilt gleich in Oberfläche und Server; gespeichert wird danach alles in einer Transaktion.
 */
export type StationSetupError =
  | EmsSettingsError | "miniserver_required" | "setpoint_input_required" | "battery_reported" | "location_required" | "min_soc_invalid" | "zero_buffer_invalid";

export interface StationSetupInput {
  source: "ocpp" | "loxone";
  integrationId: string | null;
  setpointControlUuid: string | null;
  refMeterId: string | null;
  /** Puffer der Nullregelung in kW; Pflicht, sobald der Wochenplan die Nullregelung benutzt. */
  zeroBufferKw: number | null;
  hasLocation: boolean;
  /** Mindest-Ladestand des Akkus in Prozent. */
  minSocPct: number | null;
  ems: EmsSettings;
}

/** Der Mindest-Ladestand des Akkus ist nur von 10 % bis 100 % einstellbar. */
export const MIN_SOC_FLOOR_PCT = 10;
export const MIN_SOC_CEIL_PCT = 100;

/**
 * Mindestleistung unter 5 kW: gilt die Bestätigung „In der ELMI ist derselbe Wert eingestellt“?
 * Ja, wenn sie jetzt abgegeben wird – oder der Wert unverändert, bereits bestätigt und der Schutz bei wiederholter Abweichung nicht aktiv ist.
 */
export function minPowerConfirmed(i: {
  minKw: number | null; checked: boolean;
  storedMinKw: number | string | null | undefined; storedConfirmedAt: string | null | undefined; guardSince: string | null | undefined;
}): boolean {
  if (i.minKw === null || i.minKw >= EMS_MIN_CONFIRM_BELOW_KW) return true;
  if (i.checked) return true;
  return i.storedMinKw !== null && i.storedMinKw !== undefined && Number(i.storedMinKw) === i.minKw && !!i.storedConfirmedAt && !i.guardSince;
}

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
  if (emsUsesGrid(i.ems) && !i.setpointControlUuid?.trim()) errors.push("setpoint_input_required");
  if (i.ems.houseFuseA !== null && !i.hasLocation) errors.push("location_required");
  if (i.ems.hasBattery && scheduleModes(i.ems.schedule).includes("zero_grid") && !(i.zeroBufferKw !== null && i.zeroBufferKw >= 0 && i.zeroBufferKw <= 1000)) errors.push("zero_buffer_invalid");
  if (i.ems.hasBattery && !(i.minSocPct !== null && i.minSocPct >= MIN_SOC_FLOOR_PCT && i.minSocPct <= MIN_SOC_CEIL_PCT)) errors.push("min_soc_invalid");
  // Akkuschutz: der Schalter „ohne Speicher“ darf einen vorhandenen Akku nicht ungeschützt lassen.
  if (!i.ems.hasBattery && batteryReported(soc.pct, soc.updatedAt, now)) errors.push("battery_reported");
  errors.push(...validateEmsSettings(i.ems, { hasRefMeter: !!i.refMeterId }));
  return [...new Set(errors)];
}
