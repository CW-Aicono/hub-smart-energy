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

// ── Zähler-Freigaben je Benutzer (Benutzerverwaltung) ─────────────────────────

/** Weg, über den ein Benutzer einen Zähler sieht. */
export type MeterAccessPath = "all" | "grant" | "contract";

export interface UserMeterRow {
  meterId: string;
  name: string;
  locationId: string | null;
  mode: MeterVisibilityMode;
  grant: { valid_from: string | null; valid_to: string | null } | null;
  contract: { move_in_date: string | null; move_out_date: string | null } | null;
}

export interface UserMeterSource {
  meters: { id: string; name: string; location_id: string | null; visibility_mode: string | null }[];
  grants: { meter_id: string; valid_from: string | null; valid_to: string | null }[];
  contracts: { meter_ids: string[]; move_in_date: string | null; move_out_date: string | null }[];
}

export function buildUserMeterRows(source: UserMeterSource): UserMeterRow[] {
  const grants = new Map(source.grants.map((g) => [g.meter_id, g]));
  return source.meters.map((m) => {
    const grant = grants.get(m.id);
    const contract = source.contracts.find((c) => c.meter_ids.includes(m.id));
    return {
      meterId: m.id,
      name: m.name,
      locationId: m.location_id,
      mode: m.visibility_mode === "restricted" ? "restricted" : "all",
      grant: grant ? { valid_from: grant.valid_from, valid_to: grant.valid_to } : null,
      contract: contract ? { move_in_date: contract.move_in_date, move_out_date: contract.move_out_date } : null,
    };
  });
}

/** „Alle Benutzer“ hat Vorrang; sonst Vertrag und/oder Freigabe. Leere Liste = Benutzer sieht den Zähler nicht. */
export function meterAccessPaths(row: Pick<UserMeterRow, "mode" | "grant" | "contract">): MeterAccessPath[] {
  if (row.mode === "all") return ["all"];
  const paths: MeterAccessPath[] = [];
  if (row.contract) paths.push("contract");
  if (row.grant) paths.push("grant");
  return paths;
}

export interface GrantDraft {
  checked: boolean;
  validFrom: string;
  validTo: string;
}

export type GrantDraftMap = Record<string, GrantDraft>;

/** Bearbeitbar sind nur Zähler auf „Nur ausgewählte Benutzer“. */
export function initialGrantDraft(rows: UserMeterRow[]): GrantDraftMap {
  const draft: GrantDraftMap = {};
  for (const row of rows) {
    if (row.mode !== "restricted") continue;
    draft[row.meterId] = {
      checked: !!row.grant,
      validFrom: row.grant?.valid_from ?? "",
      validTo: row.grant?.valid_to ?? "",
    };
  }
  return draft;
}

export interface MeterAccessChange {
  meter_id: string;
  action: "grant" | "revoke";
  valid_from: string | null;
  valid_to: string | null;
}

/** Nur die Unterschiede zum gespeicherten Stand; die Datenbank speichert sie alle oder keine. */
export function buildMeterAccessChanges(rows: UserMeterRow[], draft: GrantDraftMap): MeterAccessChange[] {
  const changes: MeterAccessChange[] = [];
  for (const row of rows) {
    if (row.mode !== "restricted") continue;
    const d = draft[row.meterId];
    if (!d) continue;
    if (d.checked) {
      const from = d.validFrom || null;
      const to = d.validTo || null;
      if (!row.grant || row.grant.valid_from !== from || row.grant.valid_to !== to) {
        changes.push({ meter_id: row.meterId, action: "grant", valid_from: from, valid_to: to });
      }
    } else if (row.grant) {
      changes.push({ meter_id: row.meterId, action: "revoke", valid_from: null, valid_to: null });
    }
  }
  return changes;
}

/** Zähler-IDs, deren angehakter Zeitraum nicht gespeichert werden darf. */
export function invalidGrantDrafts(draft: GrantDraftMap): string[] {
  return Object.entries(draft)
    .filter(([, d]) => d.checked && validateGrantRange(d.validFrom || null, d.validTo || null) !== null)
    .map(([id]) => id);
}

export type LocationSelection = "all" | "some" | "none" | "na";

export function locationSelection(rows: UserMeterRow[], draft: GrantDraftMap, locationId: string | null): LocationSelection {
  const editable = rows.filter((r) => r.locationId === locationId && r.mode === "restricted");
  if (editable.length === 0) return "na";
  const checked = editable.filter((r) => draft[r.meterId]?.checked).length;
  return checked === 0 ? "none" : checked === editable.length ? "all" : "some";
}

/** „Alle Zähler dieses Standorts“: neu angehakte gelten ab heute unbefristet, bestehende Zeiträume bleiben. */
export function setLocationChecked(
  rows: UserMeterRow[],
  draft: GrantDraftMap,
  locationId: string | null,
  checked: boolean,
  today: string = berlinToday(),
): GrantDraftMap {
  const next: GrantDraftMap = { ...draft };
  for (const row of rows) {
    if (row.locationId !== locationId || row.mode !== "restricted") continue;
    const current = next[row.meterId] ?? { checked: false, validFrom: "", validTo: "" };
    if (current.checked === checked) continue;
    next[row.meterId] = checked ? checkedDraft(row, today) : { ...current, checked: false };
  }
  return next;
}

/** Haken setzen: gespeicherter Zeitraum bleibt, eine abgelaufene oder neue Freigabe beginnt heute und ist unbefristet. */
export function checkedDraft(row: UserMeterRow, today: string = berlinToday()): GrantDraft {
  if (row.grant && grantStatus(row.grant, today) !== "expired") {
    return { checked: true, validFrom: row.grant.valid_from ?? "", validTo: row.grant.valid_to ?? "" };
  }
  return { checked: true, validFrom: today, validTo: "" };
}

/** Namen der Zähler mit nicht abgelaufener Freigabe auf einem eingeschränkten Zähler (Badge in der Benutzerliste). */
export function grantedMeterNames(
  grants: { meter_id: string; valid_from: string | null; valid_to: string | null }[],
  meters: Map<string, { name: string; mode: string | null }>,
  today: string = berlinToday(),
): string[] {
  const names: string[] = [];
  for (const g of grants) {
    const meter = meters.get(g.meter_id);
    if (!meter || meter.mode !== "restricted") continue;
    if (grantStatus(g, today) === "expired") continue;
    names.push(meter.name);
  }
  return names.sort((a, b) => a.localeCompare(b, "de"));
}
