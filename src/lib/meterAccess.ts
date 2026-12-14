// Zähler-Sichtbarkeit: Regeln für die Anzeige der Freigaben.
// Die Durchsetzung liegt in der Datenbank (can_read_meter / readable_meter_windows);
// diese Funktionen spiegeln dieselben Datumsregeln nur für die Oberfläche.

export type MeterVisibilityMode = "all" | "restricted";

export interface MeterAccessGrant {
  id: string;
  meter_id: string;
  user_id: string;
  valid_from: string | null;
  valid_to: string | null;
}

export type GrantStatus = "active" | "upcoming" | "expired";

/** Heutiges Datum in Europe/Berlin als JJJJ-MM-TT (so rechnet auch die Datenbank). */
export function berlinToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
}

/** Leeres „gültig bis“ heißt unbefristet; beide Grenzen zählen als ganzer Tag mit. */
export function grantStatus(grant: Pick<MeterAccessGrant, "valid_from" | "valid_to">, today: string = berlinToday()): GrantStatus {
  if (grant.valid_from && grant.valid_from > today) return "upcoming";
  if (grant.valid_to && grant.valid_to < today) return "expired";
  return "active";
}

/** Liefert einen Fehlerschlüssel oder null, wenn der Zeitraum gespeichert werden darf. */
export function validateGrantRange(validFrom: string | null, validTo: string | null): "meterAccess.rangeError" | null {
  if (validFrom && validTo && validFrom > validTo) return "meterAccess.rangeError";
  return null;
}

export function formatGrantDate(value: string | null): string | null {
  if (!value) return null;
  const [y, m, d] = value.split("-");
  return `${d}.${m}.${y}`;
}
