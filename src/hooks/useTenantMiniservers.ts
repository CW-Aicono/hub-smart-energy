import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/useTenant";

export interface TenantMiniserver { id: string; custom_name: string | null; location_id: string | null; integrations?: { name?: string | null; type?: string | null } | null; locations?: { name?: string | null } | null }

/** Loxone Miniserver des Tenants – für die Auswahl beim Anlegen einer Station und beim Wechsel der Anbindung. */
export function useTenantMiniservers(enabled: boolean) {
  const { tenant } = useTenant();
  return useQuery({
    queryKey: ["tenant-loxone-miniservers", tenant?.id],
    enabled: enabled && !!tenant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("location_integrations")
        .select("id, custom_name, location_id, integrations(name, type), locations!inner(name, tenant_id)")
        .eq("locations.tenant_id", tenant!.id);
      if (error) throw error;
      return (data ?? []).filter((r: any) => String(r.integrations?.type ?? "").toLowerCase().includes("loxone")) as unknown as TenantMiniserver[];
    },
  });
}
