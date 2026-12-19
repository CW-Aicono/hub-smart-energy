import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { getT } from "@/i18n/getT";
import { mergeModuleRights, type EffectiveModule } from "@/lib/tenantModuleRights";

export const ALL_MODULES = [
  { code: "dashboard", label: "Dashboard", alwaysOn: true },
  { code: "locations", label: "Standortverwaltung (alle Liegenschaften)" },
  { code: "integrations", label: "Integrationen" },
  { code: "floor_plans", label: "Grundrisse" },
  { code: "energy_monitoring", label: "Energiemonitoring" },
  { code: "reporting", label: "Berichte" },
  { code: "automation_building", label: "Automation (Gebäudeebene)" },
  { code: "automation_multi", label: "Multi-Location Automation" },
  { code: "ev_charging", label: "Ladeinfrastruktur" },
  { code: "alerts", label: "Alarmregeln" },
  { code: "meter_scanning", label: "Zähler-Scanning (OCR)" },
  { code: "live_values", label: "Live-Sensorwerte" },
  { code: "network_infra", label: "Netzwerkinfrastruktur" },
  { code: "task_management", label: "Aufgabenverwaltung" },
  { code: "brighthub_api", label: "BrightHub API" },
  { code: "arbitrage_trading", label: "Arbitragehandel (Strom)" },
  { code: "peak_shaving", label: "Peak-Shaving (Lastspitzenkappung)" },
  { code: "tenant_electricity", label: "Mieterstrom" },
  { code: "energy_report", label: "Energiebericht" },
  { code: "energy_sharing", label: "Energy-Sharing (Communitys)" },
  { code: "ppa_onsite", label: "PPA On-site (Power Purchase Agreements)" },
  { code: "ppa_offsite", label: "PPA Off-site (Power Purchase Agreements)" },
  { code: "remote_support", label: "Remote-Support (Flatrate)" },
  { code: "support_billing", label: "Support (mit Berechnung)" },
  { code: "c_level_dashboard", label: "C-Level Dashboard (board.aicono.org)" },
  { code: "gain_sharing", label: "Gain-Sharing (Einsparbeteiligung)" },
  { code: "documentation", label: "Dokumentation" },
  { code: "adhoc_payment", label: "Ad-Hoc Payment (Kartenzahlung Ladepunkt)" },
  { code: "analytics_studio", label: "Analyse-Studio" },
] as const;


export function useTenantModules(tenantId: string | null) {
  const queryClient = useQueryClient();

  const { data: modules = [], isLoading } = useQuery({
    queryKey: ["tenant-modules", tenantId],
    enabled: !!tenantId,
    refetchInterval: 60000,
    retry: 1,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("tenant_modules")
        .select("*")
        .eq("tenant_id", tenantId);
      if (error) throw error;
      // Sichtbarkeit kommt allein aus der Rechteberechnung (Basis, Pakete, Einheiten, Einzelfreischaltung).
      const { data: effective, error: effectiveError } = await (supabase as any).rpc("effective_tenant_modules", { p_tenant: tenantId });
      if (effectiveError) {
        // Fail closed but never block the app: only base areas stay usable.
        console.error("effective_tenant_modules failed", effectiveError);
        return mergeModuleRights(tenantId, data ?? [], null);
      }
      return mergeModuleRights(tenantId, data ?? [], (effective ?? []) as EffectiveModule[]);
    },
  });

  /** Einzelfreischaltung: nur kaufmännische Portal-Admins, mit Begründung; der Server prüft und protokolliert. */
  const setIndividualGrant = useMutation({
    mutationFn: async ({ moduleCode, grant, reason }: { moduleCode: string; grant: boolean; reason: string }) => {
      if (!tenantId) throw new Error("No tenant");
      const { data, error } = await (supabase as any).rpc("set_tenant_module_grant", {
        p_tenant: tenantId, p_module: moduleCode, p_grant: grant, p_reason: reason,
      });
      if (error) throw error;
      return data as { individual_grant: boolean; is_enabled: boolean; legacy_contract: boolean };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenant-modules", tenantId] });
      queryClient.invalidateQueries({ queryKey: ["tenant-module-sources", tenantId] });
      queryClient.invalidateQueries({ queryKey: ["partner-tenant-modules", tenantId] });
    },
    onError: (e: Error) => {
      const t = getT();
      toast({ title: t("common.error"), description: e.message, variant: "destructive" });
    },
  });

  const isModuleEnabled = (code: string): boolean => {
    const mod = modules.find((m) => m.module_code === code);
    return mod ? mod.is_enabled : false;
  };

  return { modules, isLoading, setIndividualGrant, isModuleEnabled };
}
