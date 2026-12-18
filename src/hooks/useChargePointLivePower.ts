import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/hooks/useTenant";
import { supabase } from "@/integrations/supabase/client";
import { connectorLivePower, LIVE_POWER_MAX_AGE_MS, type PowerSample } from "@/lib/chargePointLivePower";
/** Read stored OCPP samples only. Modbus stations are read only when they also report to AICONO via OCPP. */
export function useChargePointLivePower(points: { id: string; data_source?: string | null; ocpp_link?: string | null }[]) {
  const { tenant } = useTenant();
  const key = points.filter((cp) => cp.data_source !== "loxone" || cp.ocpp_link === "aicono").map((cp) => cp.id).sort().join(",");
  return useQuery({
    queryKey: ["connector-live-power", tenant?.id, key],
    enabled: !!tenant?.id && !!key,
    staleTime: 15_000, refetchInterval: 30_000,
    queryFn: async () => {
      if (!tenant) return {};
      const result: Record<string, ReturnType<typeof connectorLivePower>> = {};
      const ids = key.split(",");
      // Limit simultaneous requests; each station gets its own bounded recent sample window.
      for (let i = 0; i < ids.length; i += 4) {
        await Promise.all(ids.slice(i, i + 4).map(async (id) => {
          const { data, error } = await supabase.from("ocpp_meter_samples")
            .select("connector_id, measurand, phase, unit, value, sampled_at")
            .eq("tenant_id", tenant.id).eq("charge_point_id", id)
            .gte("sampled_at", new Date(Date.now() - LIVE_POWER_MAX_AGE_MS).toISOString())
            .in("measurand", ["Power.Active.Import", "Current.Import", "Voltage"])
            .order("sampled_at", { ascending: false }).limit(240);
          if (error) throw error;
          result[id] = connectorLivePower((data ?? []) as PowerSample[]);
        }));
      }
      return result;
    },
  }).data ?? {};
}
