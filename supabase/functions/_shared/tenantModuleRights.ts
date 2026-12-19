// Rechte nur noch aus Paketen (v1.72.0): Server-Stellen fragen die Rechteberechnung, nie den Modulschalter.
// Der Client muss mit dem Service-Schlüssel arbeiten. Bei einem Fehler gilt das Modul als nicht freigeschaltet.
// deno-lint-ignore no-explicit-any
export async function isTenantModuleActive(serviceClient: any, tenantId: string, moduleCode: string): Promise<boolean> {
  const { data, error } = await serviceClient.rpc("effective_tenant_modules", { p_tenant: tenantId });
  if (error) {
    console.error("[tenantModuleRights] effective_tenant_modules failed", error.message);
    return false;
  }
  return activeModuleCodes(data).includes(moduleCode);
}

export function activeModuleCodes(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((r) => r && r.is_enabled === true && typeof r.module_code === "string").map((r) => r.module_code as string);
}
