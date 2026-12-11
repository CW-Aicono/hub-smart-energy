import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ocppLinkOf, type OcppLink } from "@/lib/chargePointConnection";

interface Props { chargePoint: { id: string; data_source?: string | null; ocpp_link?: string | null }; isAdmin: boolean }

/**
 * Anbindung einer Station mit Modbus-Regelung: kein OCPP oder OCPP an ein fremdes Backend.
 * Die Datenbank prüft und protokolliert die Änderung. „OCPP an AICONO“ wird über den Reiter „OCPP“ eingerichtet.
 */
export default function OcppLinkSetting({ chargePoint, isAdmin }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const link = ocppLinkOf(chargePoint);

  const save = async (next: OcppLink) => {
    if (next === link) return;
    setSaving(true);
    const { error } = await supabase.from("charge_points").update({ ocpp_link: next } as any).eq("id", chargePoint.id);
    setSaving(false);
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    if (error) toast({ title: t("ocppLink.saveFailed" as any), description: error.message, variant: "destructive" });
    else toast({ title: t("ocppLink.saved" as any) });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-medium text-sm">{t("ocppLink.title" as any)}</p>
          <p className="text-xs text-muted-foreground">{t("ocppLink.subtitle" as any)}</p>
        </div>
        <Select value={link} onValueChange={(v) => void save(v as OcppLink)} disabled={!isAdmin || saving}>
          <SelectTrigger className="w-64 h-9 text-sm" aria-label={t("ocppLink.title" as any)}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("ocppLink.none" as any)}</SelectItem>
            <SelectItem value="external">{t("ocppLink.external" as any)}</SelectItem>
            <SelectItem value="aicono" disabled={link !== "aicono"}>{t("ocppLink.aicono" as any)}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">{t(`ocppLink.hint.${link}` as any)}</p>
    </div>
  );
}
