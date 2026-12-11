/**
 * Aufbereitung der OCPP-Daten eines Ladepunkts für den Reiter „OCPP“:
 * letzter Wert je Anschluss/Messgröße/Phase, „veraltet“-Regel und Konfigurationswerte der Wallbox.
 * Rein, ohne Datenbank.
 */

export interface OcppSampleRow {
  connector_id: number | null;
  measurand: string;
  phase: string | null;
  unit: string | null;
  value: number;
  context?: string | null;
  sampled_at: string;
}

/** „Veraltet“ heißt: älter als das doppelte Sendeintervall der Wallbox, mindestens 2 Minuten. */
export const MIN_STALE_SECONDS = 120;
export function staleAfterSeconds(sampleIntervalS: number | null | undefined): number {
  const interval = Number(sampleIntervalS);
  return Math.max(MIN_STALE_SECONDS, Number.isFinite(interval) && interval > 0 ? 2 * interval : 0);
}

/** Ohne Zeitpunkt gilt ein Wert nicht als veraltet (z. B. Herstellerdaten aus der Anmeldung). */
export function isStale(at: string | null | undefined, nowMs: number, sampleIntervalS?: number | null): boolean {
  if (!at) return false;
  const t = new Date(at).getTime();
  if (!Number.isFinite(t)) return false;
  return nowMs - t > staleAfterSeconds(sampleIntervalS) * 1000;
}

type RawConfig = { configuration?: Record<string, { value?: unknown; readonly?: boolean } | null> | null } | null | undefined;

/** Sendeintervall der Messwerte (`MeterValueSampleInterval`) in Sekunden; null, wenn unbekannt oder 0 (aus). */
export function sampleIntervalSeconds(rawConfig: unknown): number | null {
  const v = Number((rawConfig as RawConfig)?.configuration?.MeterValueSampleInterval?.value);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Der jüngste Wert je Anschluss, Messgröße und Phase, sortiert nach Anschluss, Messgröße, Phase. */
export function latestSamples(rows: OcppSampleRow[]): OcppSampleRow[] {
  const byKey = new Map<string, OcppSampleRow>();
  for (const r of rows) {
    const key = `${r.connector_id ?? 0}|${r.measurand}|${r.phase ?? ""}`;
    const prev = byKey.get(key);
    if (!prev || new Date(prev.sampled_at).getTime() < new Date(r.sampled_at).getTime()) byKey.set(key, r);
  }
  return [...byKey.values()].sort((a, b) =>
    (a.connector_id ?? 0) - (b.connector_id ?? 0)
    || a.measurand.localeCompare(b.measurand)
    || (a.phase ?? "").localeCompare(b.phase ?? ""));
}

/** Schlüssel, deren Wert ein Zugangsgeheimnis sein kann, werden nie angezeigt. */
export function isSecretConfigKey(key: string): boolean {
  return /(authorizationkey|password|passwd|secret|token|pin$|bindpin|privatekey|apikey)/i.test(key);
}

export interface OcppConfigRow { key: string; value: string; readonly: boolean; secret: boolean }

/** Konfigurationswerte der Wallbox, alphabetisch; geheime Werte sind durch „••••“ ersetzt. */
export function configRows(rawConfig: unknown): OcppConfigRow[] {
  const cfg = (rawConfig as RawConfig)?.configuration;
  if (!cfg || typeof cfg !== "object") return [];
  return Object.entries(cfg)
    .map(([key, entry]) => {
      const secret = isSecretConfigKey(key);
      const raw = entry?.value;
      const value = raw === null || raw === undefined ? "" : String(raw);
      return { key, value: secret && value ? "••••" : value, readonly: entry?.readonly === true, secret };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** Adresse, die in der Wallbox einzutragen ist. */
export function ocppConnectionUrl(o: { protocol: string | null | undefined; wssBase: string; wsBase: string; ocppId: string | null | undefined }): string {
  const base = o.protocol === "ws" ? o.wsBase : o.wssBase;
  return `${base}/${o.ocppId ?? ""}`;
}

/** Eine Zeile des Vergleichs „OCPP und Modbus nebeneinander“ je Anschluss. */
export interface OcppModbusRow {
  connectorId: number;
  ocppStatus: string | null;
  modbusStatus: string | null;
  statusDiffers: boolean;
  ocppKw: number | null;
  modbusKw: number | null;
  powerDiffers: boolean;
}

/** Leistungen gelten als abweichend ab 1 kW und zugleich 10 % Unterschied. */
export const COMPARE_POWER_ABS_KW = 1;
export const COMPARE_POWER_REL = 0.1;
/** Grobe Klasse eines Zustands: OCPP kennt mehr Zwischenzustände als Modbus, verglichen wird deshalb nur frei / angeschlossen / lädt. */
export function stateClass(status: string | null | undefined): "free" | "connected" | "charging" | null {
  const s = String(status ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (s === "available") return "free";
  if (s === "charging") return "charging";
  if (["preparing", "suspendedev", "suspendedevse", "finishing", "occupied"].includes(s)) return "connected";
  return null;
}

/**
 * Station mit Modbus + OCPP an AICONO: Zustand und Ladeleistung je Anschluss aus beiden Quellen nebeneinander.
 * Markiert wird nur, wenn beide Quellen einen Wert haben; „unbekannt“, „offline“ und Störungen sind keine Abweichung.
 */
export function compareOcppModbus(
  connectorIds: number[],
  ocpp: Record<number, { status?: string | null; powerKw?: number | null } | undefined>,
  modbus: Record<number, { status?: string | null; powerKw?: number | null } | undefined>,
): OcppModbusRow[] {
  const kw = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return [...connectorIds].sort((a, b) => a - b).map((id) => {
    const o = ocpp[id], m = modbus[id];
    const ocppStatus = o?.status ? String(o.status).toLowerCase() : null;
    const modbusStatus = m?.status ? String(m.status).toLowerCase() : null;
    const ocppKw = kw(o?.powerKw), modbusKw = kw(m?.powerKw);
    const oc = stateClass(ocppStatus), mc = stateClass(modbusStatus);
    const statusDiffers = oc !== null && mc !== null && oc !== mc;
    const diff = ocppKw !== null && modbusKw !== null ? Math.abs(ocppKw - modbusKw) : 0;
    const powerDiffers = diff > COMPARE_POWER_ABS_KW && diff > COMPARE_POWER_REL * Math.max(Math.abs(ocppKw ?? 0), Math.abs(modbusKw ?? 0));
    return { connectorId: id, ocppStatus, modbusStatus, statusDiffers, ocppKw, modbusKw, powerDiffers };
  });
}
