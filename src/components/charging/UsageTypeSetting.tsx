import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Globe, Home } from "lucide-react";
import { chargingModeErrorKey } from "@/components/charging/ChargingModePanel";

export type UsageType = "private" | "public";
export const usageTypeOf = (cp: { usage_type?: string | null } | null | undefined): UsageType =>
  cp?.usage_type === "public" ? "public" : "private";

/** Etikett „Privat“ / „Öffentlich“ für Kopfzeile und Liste. */
export function UsageTypeBadge({ usageType }: { usageType: UsageType }) {
  const { t } = useTranslation();
  const Icon = usageType === "public" ? Globe : Home;
  return (
    <Badge variant="outline" className="gap-1 text-xs">
      <Icon className="h-3 w-3" />
      {t(`usageType.${usageType}` as any)}
    </Badge>
  );
}

interface Props { chargePointId: string; usageType: UsageType; isAdmin: boolean }

/** Umschalter private/öffentliche Nutzung mit Rückfrage; die Datenbank setzt die Folgen (Sofortladen, Günstig-Laden aus). */
export default function UsageTypeSetting({ chargePointId, usageType, isAdmin }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<UsageType | null>(null);
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    if (!pending) return;
    setSaving(true);
    const { error } = await supabase.rpc("set_charge_point_usage_type" as any, { p_charge_point_id: chargePointId, p_usage_type: pending } as any);
    if (!error) await supabase.functions.invoke("charging-mode-run", { body: { chargePointId } }).catch(() => null);
    setSaving(false);
    setPending(null);
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    queryClient.invalidateQueries({ queryKey: ["charge-point-connectors", chargePointId] });
    if (error) toast({ title: t("chargingMode.saveFailed" as any), description: t(chargingModeErrorKey(error.message) as any), variant: "destructive" });
    else toast({ title: t("usageType.saved" as any) });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-medium text-sm">{t("usageType.title" as any)}</p>
          <p className="text-xs text-muted-foreground">{t("usageType.subtitle" as any)}</p>
        </div>
        <ToggleGroup type="single" value={usageType} disabled={!isAdmin}
          onValueChange={(v) => { if (v && v !== usageType) setPending(v as UsageType); }}>
          <ToggleGroupItem value="private" className="gap-1.5 text-xs"><Home className="h-3.5 w-3.5" />{t("usageType.private" as any)}</ToggleGroupItem>
          <ToggleGroupItem value="public" className="gap-1.5 text-xs"><Globe className="h-3.5 w-3.5" />{t("usageType.public" as any)}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p className="text-xs text-muted-foreground">{t("usageType.scopeNote" as any)}</p>

      <AlertDialog open={pending !== null} onOpenChange={(o) => { if (!o && !saving) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t((pending === "public" ? "usageType.confirmPublicTitle" : "usageType.confirmPrivateTitle") as any)}</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">{t((pending === "public" ? "usageType.confirmPublicBody" : "usageType.confirmPrivateBody") as any)}</span>
              <span className="block">{t("usageType.scopeNote" as any)}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>{t("common.cancel" as any)}</AlertDialogCancel>
            <AlertDialogAction disabled={saving} onClick={(e) => { e.preventDefault(); void confirm(); }}>
              {t("usageType.confirm" as any)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
