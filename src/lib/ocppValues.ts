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
