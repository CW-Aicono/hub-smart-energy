import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useMemo } from "react";
import { useTenant } from "@/hooks/useTenant";

export interface ChargingSession {
  id: string;
  tenant_id: string;
  charge_point_id: string;
  connector_id: number;
  transaction_id: number | null;
  id_tag: string | null;
  start_time: string;
  stop_time: string | null;
  energy_kwh: number;
  meter_start: number | null;
  meter_stop: number | null;
  stop_reason: string | null;
  status: string;
  created_at: string;
  /** "ocpp" = von der Wallbox gemeldet, "modbus" = von AICONO aus Registerwerten gebildet (nie abgerechnet). */
  source?: string | null;
  energy_source?: string | null;
  peak_power_kw?: number | null;
  ev_soc_start_pct?: number | null;
  ev_soc_end_pct?: number | null;
  /** Nur Modbus: gesetzt, wenn Energie und Spitze nicht verwertbar sind (z. B. falsch skalierte Leistung). */
  invalid_reason?: string | null;
  modbus_state?: { incomplete?: boolean; implausible?: boolean } | null;
}

/** Resolves an id_tag to a charging user name (if known). */
export function useIdTagResolver() {
  const { tenant } = useTenant();
  const { data: chargingUsers = [] } = useQuery({
    queryKey: ["charging-users-for-tag-resolution", tenant?.id],
    enabled: !!tenant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("charging_users")
        .select("id, name, rfid_tag, rfid_label, app_tag")
        .eq("tenant_id", tenant!.id)
        .neq("status", "archived");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const { data: extraTags = [] } = useQuery({
    queryKey: ["charging-user-tags-for-resolution", tenant?.id],
    enabled: !!tenant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("charging_user_rfid_tags")
        .select("tag, user_id")
        .eq("tenant_id", tenant!.id);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const tagMap = useMemo(() => {
    const m = new Map<string, string>();
    const byId = new Map(chargingUsers.map((u: any) => [u.id, u.name]));
    for (const u of chargingUsers) {
      if (u.rfid_tag) m.set(u.rfid_tag.toUpperCase(), u.name);
      if (u.app_tag) m.set(u.app_tag.toUpperCase(), u.name);
    }
    for (const t of extraTags as any[]) {
      const name = byId.get(t.user_id);
      if (name && t.tag) m.set((t.tag as string).toUpperCase(), name);
    }
    return m;
  }, [chargingUsers, extraTags]);


  return (idTag: string | null): string | null => {
    if (!idTag) return null;
    return tagMap.get(idTag.toUpperCase()) ?? null;
  };
}

export function useChargingSessions(chargePointId?: string) {
  const queryClient = useQueryClient();
  const { tenant } = useTenant();

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ["charging-sessions", tenant?.id, chargePointId],
    enabled: !!tenant?.id,
    queryFn: async () => {
      let query = supabase
        .from("charging_sessions")
        .select("*")
        .eq("tenant_id", tenant!.id)
        .order("start_time", { ascending: false });
      if (chargePointId) query = query.eq("charge_point_id", chargePointId);
      const { data, error } = await query;
      if (error) throw error;
      return data as ChargingSession[];
    },
  });

  useEffect(() => {
    if (!tenant?.id) return;
    const channel = supabase
      .channel("charging-sessions-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "charging_sessions", filter: `tenant_id=eq.${tenant.id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["charging-sessions", tenant.id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient, tenant?.id]);

  return { sessions, isLoading };
}
