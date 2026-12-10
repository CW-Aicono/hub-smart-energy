/**
 * PV-Konto (v1.64.0): Die Station zählt den PV-Strom mit, der in den Akku geladen wurde (kWh).
 * Die Betriebsart „Nullregelung nur mit PV-Strom“ (pv_zero_grid) entlädt nur dieses Guthaben.
 * Reine Rechenfunktionen; gebucht wird ausschließlich in der Datenbankfunktion book_storage_pv_credit.
 * Grundsatz: im Zweifel weniger gutschreiben und mehr abziehen.
 */

/** Einzahlen: höchstens diese Zeit je Buchung; für längere Lücken (ausgefallener Lauf) wird nichts gutgeschrieben. */
export const PV_CREDIT_MAX_GAP_S = 180;
/**
 * So lange wirkt ein Sollwert höchstens ohne neuen Lauf: 18 Heartbeat-Takte à 10 s (storageHeartbeat.ts)
 * plus 30 s, die die ELMI ohne Heartbeat-Änderung duldet (elmiAio.ts, Register 1204).
 * Der Regler läuft alle 180 s (Cron alle 3 Minuten); es gilt bewusst der längere Wert: mehr Abzug, engere Grenze je Lauf.
 */
export const PV_SETPOINT_EFFECT_S = 210;
/** Laufzeit für die Grenze „Guthaben ÷ Laufzeit“ – der längere Wert aus Laufabstand und Wirkdauer. */
export const PV_RUN_WINDOW_S = PV_SETPOINT_EFFECT_S;
/** Interner Mindest-Ladestand der ELMI in Prozent. */
export const ELMI_INTERNAL_MIN_SOC_PCT = 10;
export const PV_EFFICIENCY_MIN_PCT = 50;
export const PV_EFFICIENCY_MAX_PCT = 100;
export const PV_VALIDITY_MAX_HOURS = 168;

/** Betriebsarten des letzten Laufs, in denen Laden als PV-Einzahlung zählen kann. „Batterie laden“ (charge_plan) zahlt nie ein. */
export const PV_CREDIT_MODES = ["pv_surplus", "zero_grid", "pv_zero_grid"] as const;

const fin = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** Wirkungsgrad Hin und Rück in Prozent, auf 50–100 begrenzt; ungültig = 90. */
export function efficiencyPct(v: unknown): number {
  const n = fin(v);
  if (n === null || n <= 0) return 90;
  return Math.min(PV_EFFICIENCY_MAX_PCT, Math.max(PV_EFFICIENCY_MIN_PCT, n));
}

/**
 * Echter PV-Anteil der Ladeleistung: Ladeleistung der Station (1070) minus Netzbezug am Hausanschluss.
 * Der Netzbezug wird nur abgezogen, wenn er größer als 0 ist. Fehlt ein Wert: null.
 */
export function pvShareKw(chargeKw: number | null | undefined, houseGridKw: number | null | undefined): number | null {
  const c = fin(chargeKw), g = fin(houseGridKw);
  if (c === null || g === null) return null;
  return Math.max(0, c - Math.max(0, g));
}

export interface CreditInput {
  /** Betriebsart des letzten Laufs (ems_last_mode) – sie galt in der gebuchten Zeit. */
  mode: string | null | undefined;
  /** Gemessene Netzleistung der Station (+ Bezug 1070, − Abgabe 1072); null = kein frischer Wert. */
  stationKw: number | null | undefined;
  /** Netzleistung am Hausanschluss (+ Bezug); null = fehlt. */
  houseGridKw: number | null | undefined;
  /** Beide Werte stammen aus derselben Lieferung. */
  sameDelivery: boolean;
  vehicleCharging: boolean;
  /** Sekunden seit der letzten Buchung. */
  elapsedS: number;
  efficiencyPct: unknown;
}

/** Einzahlung in kWh für die Zeit seit der letzten Buchung; 0, sobald eine Bedingung fehlt. */
export function creditDeltaKwh(i: CreditInput): number {
  if (!(PV_CREDIT_MODES as readonly string[]).includes(String(i.mode ?? ""))) return 0;
  if (!i.sameDelivery || i.vehicleCharging) return 0;
  const station = fin(i.stationKw);
  if (station === null || station <= 0) return 0;
  const share = pvShareKw(station, i.houseGridKw);
  if (share === null || share <= 0) return 0;
  if (!(i.elapsedS > 0)) return 0;
  // Fällt ein Lauf aus, wird für die Lücke nichts gutgeschrieben: höchstens ein Laufabstand zählt.
  const seconds = Math.min(i.elapsedS, PV_CREDIT_MAX_GAP_S);
  return round4(share * (seconds / 3600) * (efficiencyPct(i.efficiencyPct) / 100));
}

/** Was der Akku an ladende Fahrzeuge abgibt: Ladeleistung A + B minus Netzbezug der Station, nur wenn größer 0. */
export function vehicleFromBatteryKw(vehicleKw: number | null | undefined, stationKw: number | null | undefined): number {
  const v = fin(vehicleKw);
  if (v === null || v <= 0) return 0;
  return Math.max(0, v - Math.max(0, fin(stationKw) ?? 0));
}

export interface DebitInput {
  /** Gemessene Netzleistung der Station (+ Bezug, − Abgabe); null = kein frischer Wert. */
  stationKw: number | null | undefined;
  /** Zuletzt gesendeter Sollwert (− = Entladen); zählt, wenn der Messwert fehlt. */
  lastSetpointKw: number;
  /** Sekunden seit der letzten Buchung; null = erste Buchung. */
  elapsedS: number;
  /** Schalter „Fahrzeugladung aus dem Akku abziehen“. */
  deductVehicle: boolean;
  /** Ladeleistung der Ladepunkte A und B zusammen in kW; null = unbekannt. */
  vehicleKw?: number | null;
}

/**
 * Entnahme in kWh: gemessene Abgabe (1072) über die ganze Zeit seit der letzten Buchung, höchstens so lange,
 * wie der Sollwert wirkt. Ohne Messwert zählt der gesendete Sollwert.
 */
export function debitDeltaKwh(i: DebitInput): number {
  if (!(i.elapsedS > 0)) return 0;
  const seconds = Math.min(i.elapsedS, PV_SETPOINT_EFFECT_S);
  const station = fin(i.stationKw);
  const exportKw = station !== null ? Math.max(0, -station) : Math.max(0, -(fin(i.lastSetpointKw) ?? 0));
  const vehicle = i.deductVehicle ? vehicleFromBatteryKw(i.vehicleKw, station) : 0;
  return round4((exportKw + vehicle) * (seconds / 3600));
}

/** Höchste Entladeleistung, die das Guthaben für einen Lauf deckt (Guthaben ÷ Laufzeit), auf 0,1 kW abgerundet. */
export function dischargeCapKw(balanceKwh: number | null | undefined): number {
  const b = fin(balanceKwh);
  if (b === null || b <= 0) return 0;
  return Math.floor((b / (PV_RUN_WINDOW_S / 3600)) * 10 + 1e-9) / 10;
}

/**
 * Obergrenze des Guthabens: (Ladestand abgerundet − Mindest-Ladestand) × Kapazität.
 * Mindest-Ladestand = größerer Wert aus AICONO-Einstellung und ELMI (10 %).
 * null = keine Obergrenze (Kapazität fehlt oder Ladestand unbekannt – dann sperrt ohnehin der Akkuschutz).
 */
export function socCapKwh(i: { socPct: number | null | undefined; minSocPct: number | null | undefined; capacityKwh: unknown }): number | null {
  const cap = fin(i.capacityKwh), soc = fin(i.socPct);
  if (cap === null || cap <= 0 || soc === null) return null;
  const floorPct = Math.max(fin(i.minSocPct) ?? 0, ELMI_INTERNAL_MIN_SOC_PCT);
  return round4(Math.max(0, (Math.floor(soc) - floorPct) / 100) * cap);
}

export type PvCreditSettingsError = "pv_credit_required" | "pv_efficiency_invalid" | "pv_validity_invalid" | "capacity_invalid";

export interface PvCreditSettings {
  enabled: boolean;
  /** null = bis verbraucht. */
  validityHours: number | null;
  capacityKwh: number | null;
  efficiencyPct: number | null;
}

/** Prüfung der PV-Konto-Angaben; `usesMode` = ein Zeitfenster nutzt „Nullregelung nur mit PV-Strom“. */
export function pvCreditErrors(s: PvCreditSettings, usesMode: boolean): PvCreditSettingsError[] {
  const errors: PvCreditSettingsError[] = [];
  if (usesMode && !s.enabled) errors.push("pv_credit_required");
  if (s.efficiencyPct === null || !(s.efficiencyPct >= PV_EFFICIENCY_MIN_PCT && s.efficiencyPct <= PV_EFFICIENCY_MAX_PCT)) errors.push("pv_efficiency_invalid");
  if (s.validityHours !== null && !(Number.isInteger(s.validityHours) && s.validityHours >= 1 && s.validityHours <= PV_VALIDITY_MAX_HOURS)) errors.push("pv_validity_invalid");
  if (s.capacityKwh !== null && !(s.capacityKwh >= 0 && s.capacityKwh <= 100000)) errors.push("capacity_invalid");
  return errors;
}

export interface PvBooking {
  booked: boolean;
  balanceKwh: number;
  creditedKwh: number;
  withdrawnKwh: number;
  expiredKwh: number;
  cappedKwh: number;
}

/** Ergebnis der Datenbankfunktion lesen; unlesbar = null (die neue Betriebsart geht dann in Ruhe). */
export function parseBooking(raw: unknown): PvBooking | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const balance = fin(r.balance_kwh);
  if (balance === null) return null;
  return {
    booked: r.booked === true, balanceKwh: balance,
    creditedKwh: fin(r.credited_kwh) ?? 0, withdrawnKwh: fin(r.withdrawn_kwh) ?? 0,
    expiredKwh: fin(r.expired_kwh) ?? 0, cappedKwh: fin(r.capped_kwh) ?? 0,
  };
}

/** Vermerk im Regelverlauf: was neben Einzahlung und Entnahme passiert ist. */
export function bookingNote(b: PvBooking | null): string | null {
  if (!b) return "unreadable";
  const parts = [b.cappedKwh > 0 ? "capped" : null, b.expiredKwh > 0 ? "expired" : null].filter(Boolean);
  return parts.length ? parts.join(",") : null;
}
