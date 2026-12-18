// Pure rules of the meter visibility for edge functions (no imports, testable).

/** Keeps sensors whose id belongs to a meter the caller may read (ids compared in lower case). */
export function keepReadableSensors<T>(sensors: T[], allowed: Set<string>): T[] {
  return sensors.filter((s) => {
    const id = String((s as { id?: unknown; uuid?: unknown })?.id ?? (s as { uuid?: unknown })?.uuid ?? "").toLowerCase();
    return id !== "" && allowed.has(id);
  });
}

/** A scheduled report shows every meter only when its creator is a tenant admin of that tenant or a portal admin. */
export function reportCreatorSeesAllMeters(roles: string[], creatorTenantId: string | null | undefined, tenantId: string): boolean {
  if (roles.includes("super_admin") || roles.includes("portal_technical")) return true;
  return roles.includes("admin") && !!creatorTenantId && creatorTenantId === tenantId;
}

/** Drops restricted meters and virtual meters that are built from a restricted meter. */
export function dropRestrictedMeters<T extends { id: string; visibility_mode?: string | null }>(
  meters: T[],
  virtualSources: Array<{ virtual_meter_id: string; source_visibility_mode?: string | null }>,
): T[] {
  const blocked = new Set(virtualSources.filter((s) => s.source_visibility_mode === "restricted").map((s) => s.virtual_meter_id));
  return meters.filter((m) => m.visibility_mode !== "restricted" && !blocked.has(m.id));
}

/** Totals of a calculation are returned only to callers who see every meter of the tenant. */
export function mayReturnTenantTotals(level: string): boolean {
  return level === "all" || level === "tenant_admin";
}
