import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/useTenant";
import { resolveLoxoneChargePointLive, type LoxoneChargePointLive } from "@/lib/loxoneChargePoint";

interface LoxoneChargePointRef {
  id: string;
  data_source?: string | null;
  loxone_integration_id?: string | null;
  loxone_bindings?: unknown;
}

/**
 * Live-Werte aller über einen Loxone Miniserver angebundenen Ladestationen.
 * Liest nur den gespeicherten Miniserver-Stand (kein direkter Miniserver-Zugriff).
 */
export function useLoxoneChargePointLive(chargePoints: LoxoneChargePointRef[]): Map<string, LoxoneChargePointLive> {
  const { tenant } = useTenant();
  const loxone = chargePoints.filter((cp) => cp.data_source === "loxone");
  const ids = Array.from(new Set(loxone.map((cp) => cp.loxone_integration_id).filter(Boolean) as string[])).sort();
  const key = ids.join(",");

  const { data, dataUpdatedAt, isPending } = useQuery({
    queryKey: ["loxone-charge-point-snapshots", tenant?.id, key],
    enabled: ids.length > 0 && !!tenant?.id,
    staleTime: 10_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gateway_sensor_snapshots")
        .select("location_integration_id, sensors, fetched_at")
        .eq("tenant_id", tenant!.id)
        .in("location_integration_id", ids);
      if (error) throw error;
      return data ?? [];
    },
  });

  const refs = loxone.map((cp) => `${cp.id}:${cp.loxone_integration_id}:${JSON.stringify(cp.loxone_bindings ?? {})}`).join("|");
  return useMemo(() => {
    const byIntegration = new Map((data ?? []).map((row: any) => [row.location_integration_id, row]));
    const map = new Map<string, LoxoneChargePointLive>();
    for (const cp of loxone) {
      // Solange der Miniserver-Stand noch lädt, nichts behaupten (weder „offline“ noch der alte OCPP-Zustand).
      if (isPending && ids.length > 0) {
        map.set(cp.id, { status: "unknown", online: false, powerKw: null, gridKw: null, energyKwh: null, updatedAt: null, heartbeatOk: null });
        continue;
      }
      const snap: any = cp.loxone_integration_id ? byIntegration.get(cp.loxone_integration_id) : null;
      map.set(cp.id, resolveLoxoneChargePointLive({
        bindings: cp.loxone_bindings as any,
        sensors: Array.isArray(snap?.sensors) ? snap.sensors : [],
        fetchedAt: snap?.fetched_at ?? null,
      }));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dataUpdatedAt, isPending, refs]);
}
