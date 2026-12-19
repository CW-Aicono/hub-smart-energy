// Rechte nur noch aus Paketen (v1.72.0): reine Regeln für Modulliste und Anzeige „Rechte aus Paketen“.
export const BASE_MODULE_FALLBACK = ["dashboard", "locations", "floor_plans", "documentation"];

export interface StoredModuleRow { id?: string; tenant_id?: string; module_code: string; is_enabled: boolean; individual_grant?: boolean | null; [key: string]: unknown }
export interface EffectiveModule { module_code: string; is_enabled: boolean; valid_until: string | null }
export interface TenantModule extends StoredModuleRow {
  /** Sichtbar laut Rechteberechnung – nicht der gespeicherte Schalter. */
  is_enabled: boolean;
  valid_until: string | null;
  /** Gespeicherter Schalter: zählt nur noch für die Abrechnung von Altverträgen. */
  billed_legacy: boolean;
}

/**
 * Modulliste der App. Quelle ist die Rechteberechnung; gespeicherte Zeilen liefern nur Zusatzfelder (Preise).
 * Ohne Ergebnis der Rechteberechnung (Fehler) bleiben nur die Basismodule sichtbar.
 */
export function mergeModuleRights(tenantId: string, rows: StoredModuleRow[], effective: EffectiveModule[] | null): TenantModule[] {
  const stored = new Map(rows.map((r) => [r.module_code, r]));
  const codes = new Set<string>(rows.map((r) => r.module_code));
  if (effective) effective.forEach((e) => codes.add(e.module_code));
  else BASE_MODULE_FALLBACK.forEach((c) => codes.add(c));
  return [...codes].map((code) => {
    const row = stored.get(code);
    const eff = effective?.find((e) => e.module_code === code);
    return {
      ...(row ?? { tenant_id: tenantId, module_code: code }),
      module_code: code,
      is_enabled: effective ? eff?.is_enabled === true : BASE_MODULE_FALLBACK.includes(code),
      valid_until: eff?.valid_until ?? null,
      billed_legacy: row?.is_enabled === true,
      individual_grant: row?.individual_grant === true,
    };
  });
}

export type ModuleSourceKind = "base" | "booking" | "package" | "unit" | "grant";
export interface ModuleSource { module_code: string; kind: ModuleSourceKind; ref: string | null; ended_on: string | null; valid: boolean }
export interface RightsRow {
  code: string; label: string; visible: boolean; base: boolean; grant: boolean; beta: boolean;
  sources: ModuleSource[]; expired: ModuleSource[]; validUntil: string | null;
}

/** Je Modul die Quellen der Sichtbarkeit. `showAll` listet auch Module ohne Quelle (für die Einzelfreischaltung). */
export function buildRightsRows(
  modules: readonly { code: string; label: string }[], sources: ModuleSource[], flags: Record<string, string>, showAll: boolean,
): RightsRow[] {
  const known = new Set(modules.map((m) => m.code));
  const extra = [...new Set(sources.map((s) => s.module_code))].filter((c) => !known.has(c)).sort().map((code) => ({ code, label: code }));
  const rows = [...modules, ...extra].map((m) => {
    const seen = new Set<string>();
    const own = sources.filter((s) => s.module_code === m.code).filter((s) => {
      const key = `${s.kind}:${s.ref ?? ""}:${s.ended_on ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });
    const valid = own.filter((s) => s.valid);
    const grant = valid.some((s) => s.kind === "grant");
    const open = valid.some((s) => !s.ended_on);
    const validUntil = valid.length === 0 || open ? null : valid.map((s) => s.ended_on as string).sort().slice(-1)[0];
    return {
      code: m.code, label: m.label, visible: valid.length > 0, base: valid.some((s) => s.kind === "base"), grant,
      beta: grant && ["on_request", "hidden"].includes(flags[m.code] ?? ""),
      sources: valid, expired: own.filter((s) => !s.valid), validUntil,
    };
  });
  return showAll ? rows : rows.filter((r) => r.sources.length > 0 || r.expired.length > 0);
}

/** Hinweis im Dialog: nur bei Altverträgen ändert die Einzelfreischaltung die Monatsrechnung. */
export function grantBillingNotice(legacyContract: boolean, grant: boolean): "legacyOn" | "legacyOff" | "packageNote" {
  if (!legacyContract) return "packageNote";
  return grant ? "legacyOn" : "legacyOff";
}
