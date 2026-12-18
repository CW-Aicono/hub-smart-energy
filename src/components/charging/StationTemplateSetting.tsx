import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { usePortalAccess } from "@/hooks/usePortalAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { STATION_TEMPLATES, stationConnectionOf, stationTemplateOf } from "../../../supabase/functions/_shared/stationTemplates";

interface Props {
  chargePoint: { id: string; data_source?: string | null; ocpp_link?: string | null; station_template?: string | null; controlled_by_charge_point_id?: string | null };
}

const ERRORS = ["forbidden", "reason_required", "station_template_storage_linked", "station_template_marked_entry", "station_template_connection", "station_template_unknown"];

/**
 * Vorlage der Station: für alle sichtbar, korrigierbar nur durch Portal-Admins mit Schreibrecht „Technik“.
 * Die Datenbankfunktion prüft das Recht erneut, verlangt eine Begründung und protokolliert die Änderung.
 */
export default function StationTemplateSetting({ chargePoint: cp }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const queryClient = useQueryClient();
  const { canWrite } = usePortalAccess();
  const current = stationTemplateOf(cp);
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const connection = stationConnectionOf(cp);
  const marked = !!cp.controlled_by_charge_point_id;
  const options = STATION_TEMPLATES.filter((x) => x.key !== current?.key && x.connections.includes(connection));

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc("correct_station_template" as any, { p_charge_point_id: cp.id, p_template: target, p_reason: reason.trim() } as any);
    setSaving(false);
    setConfirm(false);
    if (error) {
      const key = ERRORS.find((e) => error.message.includes(e));
      toast({ title: t("stTpl.correctFailed"), description: key ? t(`stTpl.correctErr.${key}`) : error.message, variant: "destructive" });
      return;
    }
    toast({ title: t("stTpl.corrected") });
    setEditing(false); setTarget(""); setReason("");
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    queryClient.invalidateQueries({ queryKey: ["charge-point"] });
  };

  return (
    <div className="space-y-2" data-testid="station-template">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{t("stTpl.title")}</p>
          <p className="text-xs text-muted-foreground">{marked ? t("stTpl.markedHint") : t("stTpl.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{current?.name ?? t("stTpl.none")}</span>
          {canWrite("technical") && !marked && !editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>{t("stTpl.correct")}</Button>}
        </div>
      </div>
      {editing && (
        <div className="space-y-2 rounded-md border p-3">
          <div>
            <Label>{t("stTpl.newTemplate")}</Label>
            <Select value={target} onValueChange={setTarget}>
              <SelectTrigger aria-label={t("stTpl.newTemplate")}><SelectValue placeholder="–" /></SelectTrigger>
              <SelectContent>{options.map((x) => <SelectItem key={x.key} value={x.key}>{x.name}</SelectItem>)}</SelectContent>
            </Select>
            {options.length === 0 && <p className="mt-1 text-xs text-muted-foreground">{t("stTpl.noOption")}</p>}
          </div>
          <div>
            <Label htmlFor="st-tpl-reason">{t("stTpl.reason")} *</Label>
            <Input id="st-tpl-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setConfirm(true)} disabled={!target || reason.trim().length < 3 || saving}>{t("stTpl.correct")}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setTarget(""); setReason(""); }}>{t("common.cancel")}</Button>
          </div>
        </div>
      )}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("stTpl.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("stTpl.confirmText").replace("{from}", current?.name ?? t("stTpl.none")).replace("{to}", STATION_TEMPLATES.find((x) => x.key === target)?.name ?? "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void save(); }} disabled={saving}>{t("stTpl.correct")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
