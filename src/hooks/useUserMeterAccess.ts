import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { buildUserMeterRows, grantedMeterNames, type MeterAccessChange, type UserMeterRow } from "@/lib/meterAccess";

/** Alle Abfragen zu Zähler-Freigaben beginnen mit „meter-access“ und werden gemeinsam erneuert. */
export const isMeterAccessQuery = (queryKey: readonly unknown[]) =>
  typeof queryKey[0] === "string" && queryKey[0].startsWith("meter-access");

/**
 * Zähler eines Tenants mit dem Zugriffsweg eines Benutzers. Liest dieselbe Tabelle wie der Bereich
 * „Sichtbarkeit & Zugriff“ am Zähler; gespeichert wird in einem Schritt über set_user_meter_access_bulk.
 */
export function useUserMeterAccess(userId: string | null | undefined, enabled = true) {
  const { tenantId, ready } = useTenantQuery();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["meter-access-user", tenantId, userId],
    enabled: enabled && ready && !!tenantId && !!userId,
    queryFn: async (): Promise<UserMeterRow[]> => {
      const [metersRes, grantsRes, contractsRes] = await Promise.all([
        supabase.from("meters").select("id, name, location_id, visibility_mode").eq("tenant_id", tenantId!).eq("is_archived", false).order("name"),
        supabase.from("user_meter_access").select("meter_id, valid_from, valid_to").eq("tenant_id", tenantId!).eq("user_id", userId!),
        supabase
          .from("tenant_electricity_tenants")
          .select("id, meter_id, move_in_date, move_out_date")
          .eq("tenant_id", tenantId!)
          .eq("auth_user_id", userId!)
          .eq("status", "active"),
      ]);
      if (metersRes.error) throw metersRes.error;
      if (grantsRes.error) throw grantsRes.error;
      if (contractsRes.error) throw contractsRes.error;

      const contracts = (contractsRes.data ?? []) as { id: string; meter_id: string | null; move_in_date: string | null; move_out_date: string | null }[];
      let extra: { tenant_electricity_tenant_id: string; meter_id: string }[] = [];
      if (contracts.length > 0) {
        const res = await supabase
          .from("tenant_electricity_tenant_meters")
          .select("tenant_electricity_tenant_id, meter_id")
          .in("tenant_electricity_tenant_id", contracts.map((c) => c.id));
        if (res.error) throw res.error;
        extra = (res.data ?? []) as typeof extra;
      }

      return buildUserMeterRows({
        meters: (metersRes.data ?? []) as any[],
        grants: (grantsRes.data ?? []) as any[],
        contracts: contracts.map((c) => ({
          meter_ids: [c.meter_id, ...extra.filter((e) => e.tenant_electricity_tenant_id === c.id).map((e) => e.meter_id)].filter(Boolean) as string[],
          move_in_date: c.move_in_date,
          move_out_date: c.move_out_date,
        })),
      });
    },
  });

  const save = useMutation({
    mutationFn: async (changes: MeterAccessChange[]) => {
      const { data, error } = await supabase.rpc("set_user_meter_access_bulk", { p_user_id: userId!, p_changes: changes as any });
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ predicate: (q) => isMeterAccessQuery(q.queryKey) }),
  });

  return { ...query, save };
}

/** Je Benutzer die Namen der Zähler mit nicht abgelaufener Freigabe – für das Badge in der Benutzerliste. */
export function useMeterAccessSummary(enabled = true) {
  const { tenantId, ready } = useTenantQuery();
  return useQuery({
    queryKey: ["meter-access-summary", tenantId],
    enabled: enabled && ready && !!tenantId,
    queryFn: async () => {
      const [grantsRes, metersRes] = await Promise.all([
        supabase.from("user_meter_access").select("user_id, meter_id, valid_from, valid_to").eq("tenant_id", tenantId!),
        supabase.from("meters").select("id, name, visibility_mode").eq("tenant_id", tenantId!).eq("is_archived", false),
      ]);
      if (grantsRes.error) throw grantsRes.error;
      if (metersRes.error) throw metersRes.error;
      const meters = new Map((metersRes.data ?? []).map((m: any) => [m.id as string, { name: m.name as string, mode: m.visibility_mode as string | null }]));
      const byUser = new Map<string, any[]>();
      for (const g of (grantsRes.data ?? []) as any[]) {
        byUser.set(g.user_id, [...(byUser.get(g.user_id) ?? []), g]);
      }
      const names: Record<string, string[]> = {};
      byUser.forEach((grants, user) => { names[user] = grantedMeterNames(grants, meters); });
      return names;
    },
  });
}
