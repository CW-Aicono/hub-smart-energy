import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MeterAccessGrant, MeterVisibilityMode } from "@/lib/meterAccess";
import { isMeterAccessQuery } from "@/hooks/useUserMeterAccess";

/** Sichtbarkeit eines Zählers und seine Freigaben. Änderungen laufen nur über die geprüften Datenbank-Funktionen. */
export function useMeterAccess(meterId: string | undefined, enabled = true) {
  const queryClient = useQueryClient();
  const key = ["meter-access", meterId];

  const query = useQuery({
    queryKey: key,
    enabled: enabled && !!meterId,
    queryFn: async () => {
      const [modeRes, grantsRes] = await Promise.all([
        supabase.from("meters").select("visibility_mode").eq("id", meterId!).maybeSingle(),
        supabase
          .from("user_meter_access")
          .select("id, meter_id, user_id, valid_from, valid_to")
          .eq("meter_id", meterId!)
          .order("created_at", { ascending: true }),
      ]);
      if (modeRes.error) throw modeRes.error;
      if (grantsRes.error) throw grantsRes.error;
      return {
        mode: ((modeRes.data?.visibility_mode as MeterVisibilityMode | undefined) ?? "all") as MeterVisibilityMode,
        grants: (grantsRes.data ?? []) as MeterAccessGrant[],
      };
    },
  });

  const refresh = async () => {
    // Auch die Ansichten je Benutzer (Benutzerverwaltung) zeigen danach denselben Stand.
    await Promise.all([
      queryClient.invalidateQueries({ predicate: (q) => isMeterAccessQuery(q.queryKey) }),
      queryClient.invalidateQueries({ queryKey: ["meters"] }),
    ]);
  };

  const setMode = useMutation({
    mutationFn: async (mode: MeterVisibilityMode) => {
      const { error } = await supabase.rpc("set_meter_visibility", { p_meter_id: meterId!, p_mode: mode });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const grant = useMutation({
    mutationFn: async (input: { userId: string; validFrom: string | null; validTo: string | null }) => {
      const { error } = await supabase.rpc("set_user_meter_access", {
        p_meter_id: meterId!,
        p_user_id: input.userId,
        p_valid_from: input.validFrom ?? undefined,
        p_valid_to: input.validTo ?? undefined,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const revoke = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc("revoke_user_meter_access", { p_meter_id: meterId!, p_user_id: userId });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { ...query, setMode, grant, revoke };
}
