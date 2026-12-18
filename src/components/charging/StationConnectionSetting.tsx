import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { useTenantMiniservers } from "@/hooks/useTenantMiniservers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { stationConnectionOf, stationTemplateOf, type StationConnection } from "../../../supabase/functions/_shared/stationTemplates";
import { connectionChangeErrors, connectionChangeNeeds, connectionChangeSteps } from "../../../supabase/functions/_shared/stationConnectionChange";

interface Props {
  chargePoint: {
    id: string; ocpp_id?: string | null; status?: string | null; data_source?: string | null; ocpp_link?: string | null; station_template?: string | null;
    controlled_by_charge_point_id?: string | null; loxone_integration_id?: string | null;
  };
  isAdmin: boolean;
}

const NONE = "__none__";

/**
 * Anbindung der Station wechseln (die Arten, die ihre Vorlage kann). Vor dem Wechsel zeigt ein Dialog die Schritte in
 * ihrer festen Reihenfolge; ausgeführt werden sie auf dem Server (`station-ocpp-control`), die Datenbank prüft die Reihenfolge erneut.
 */
export default function StationConnectionSetting({ chargePoint: cp, isAdmin }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any) as string;
  const queryClient = useQueryClient();
  const tpl = stationTemplateOf(cp);
  const current = stationConnectionOf(cp);
  const [target, setTarget] = useState<StationConnection | null>(null);
  const [ocppId, setOcppId] = useState("");
  const [integrationId, setIntegrationId] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { data: miniservers = [] } = useTenantMiniservers(target !== null);

  if (!tpl || tpl.connections.length < 2 || cp.controlled_by_charge_point_id) return null;

  const open = (next: StationConnection) => {
    if (next === current) return;
    setOcppId(""); setIntegrationId(""); setFailure(null); setTarget(next);
  };
  const input = target && {
    template: cp.station_template, from: current, to: target, currentOcppId: cp.ocpp_id, currentIntegrationId: cp.loxone_integration_id,
    ocppId, integrationId: integrationId || null, marked: !!cp.controlled_by_charge_point_id, archived: cp.status === "archived",
  };
  const needs = input ? connectionChangeNeeds(input) : { ocppId: false, miniserver: false };
  const errors = input ? connectionChangeErrors(input) : [];
  const steps = target ? connectionChangeSteps(current, target) : [];

  const confirm = async () => {
    if (!target || errors.length) return;
    setSaving(true); setFailure(null);
    const { data, error } = await supabase.functions.invoke("station-ocpp-control", {
      body: { action: "change_connection", chargePointId: cp.id, connection: target, ...(needs.ocppId ? { ocppId: ocppId.trim() } : {}), ...(needs.miniserver ? { integrationId } : {}) },
    });
    // Bei einer Ablehnung steht der Grund im Antworttext der Funktion.
    let body: any = data;
    if (error) body = await (error as any)?.context?.json?.().catch(() => null);
    setSaving(false);
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    queryClient.invalidateQueries({ queryKey: ["energy-storages"] });
    if (body?.ok) {
      toast({ title: t("stConn.saved"), description: t(`stConn.after.${target}`) });
      setTarget(null);
      return;
    }
    const codes: string[] = Array.isArray(body?.errors) ? body.errors : [body?.error ?? "internal_error"];
    setFailure(codes.map((c) => { const text = t(`stConn.err.${c}`); return text === `stConn.err.${c}` ? t("stConn.err.internal_error") : text; }).join(" "));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-medium text-sm">{t("stConn.title")}</p>
          <p className="text-xs text-muted-foreground">{t("stConn.subtitle")}</p>
        </div>
        <Select value={current} onValueChange={(v) => open(v as StationConnection)} disabled={!isAdmin}>
          <SelectTrigger className="w-72 h-9 text-sm" aria-label={t("stConn.title")}><SelectValue /></SelectTrigger>
          <SelectContent>
            {tpl.connections.map((c) => <SelectItem key={c} value={c}>{t(`stTpl.conn.${c}`)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground" data-testid="station-connection-hint">{t(`stTpl.connHint.${current}`)}</p>

      <Dialog open={target !== null} onOpenChange={(o) => { if (!o && !saving) setTarget(null); }}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("stConn.dialogTitle")}</DialogTitle>
            <DialogDescription>{t(`stTpl.conn.${current}`)} → {target ? t(`stTpl.conn.${target}`) : ""}</DialogDescription>
          </DialogHeader>
          {target && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t(`stTpl.connHint.${target}`)}</p>
              <div>
                <p className="text-sm font-medium">{t("stConn.order")}</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm" data-testid="station-connection-steps">
                  {steps.map((s) => <li key={s}>{t(`stConn.step.${s}`)}</li>)}
                </ol>
                <p className="mt-2 text-xs text-muted-foreground">{t("stConn.orderNote")}</p>
              </div>
              {needs.ocppId && (
                <div>
                  <Label htmlFor="st-conn-ocpp">{t("stTpl.ocppId")} *</Label>
                  <Input id="st-conn-ocpp" value={ocppId} maxLength={64} onChange={(e) => setOcppId(e.target.value)} placeholder="ELMIA1311…" />
                  <p className="mt-1 text-xs text-muted-foreground">{t("stTpl.ocppIdHint")}</p>
                </div>
              )}
              {needs.miniserver && (
                <div>
                  <Label>{t("stTpl.miniserver")} *</Label>
                  <Select value={integrationId || NONE} onValueChange={(v) => setIntegrationId(v === NONE ? "" : v)}>
                    <SelectTrigger aria-label={t("stTpl.miniserver")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>–</SelectItem>
                      {miniservers.map((m) => <SelectItem key={m.id} value={m.id}>{m.custom_name || m.integrations?.name || "Loxone"} – {m.locations?.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {errors.length > 0 && (ocppId.trim() !== "" || !needs.ocppId) && (
                <ul className="list-disc pl-5 text-xs text-destructive">{errors.map((e) => <li key={e}>{t(`stConn.err.${e}`)}</li>)}</ul>
              )}
              {failure && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" data-testid="station-connection-failure">{failure}</p>}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setTarget(null)} disabled={saving}>{t("common.cancel")}</Button>
            <Button onClick={confirm} disabled={saving || errors.length > 0}>{saving ? t("stConn.running") : t("stConn.confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
