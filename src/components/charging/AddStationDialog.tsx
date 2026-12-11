import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/useTenant";
import { useTranslation } from "@/hooks/useTranslation";
import { useChargePoints } from "@/hooks/useChargePoints";
import { useLocations } from "@/hooks/useLocations";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Check } from "lucide-react";
import { newStationRow, STATION_FORM_EMPTY, stationFormErrors, CONNECTION_AVAILABLE, type StationForm } from "@/lib/stationTemplates";
import { STATION_TEMPLATES, type StationConnection, type StationTemplateKey } from "../../../supabase/functions/_shared/stationTemplates";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** „Standard-Wallbox (OCPP)“: das bisherige Formular. */
  onStandardOcpp: () => void;
  /** „Standard-Wallbox (Modbus)“: die bisherige Modbus-Maske. */
  onStandardModbus: () => void;
  onCreated?: (id: string) => void;
}

const NONE = "__none__";

/** Auswahlkarte für Vorlage und Anbindung. */
function Choice({ selected, disabled, title, hint, onClick }: { selected: boolean; disabled?: boolean; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}>
      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? "border-primary bg-primary text-primary-foreground" : ""}`}>
        {selected && <Check className="h-3 w-3" />}
      </span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}

/**
 * Ladepunkt anlegen in drei Schritten: Vorlage → Anbindung (nur die Arten, die die Vorlage kann) → Angaben.
 * Die Vorlage „ELMI Power AiO 360“ wird hier vollständig angelegt; Standard-Wallboxen gehen in die bisherigen Masken.
 */
export default function AddStationDialog({ open, onOpenChange, onStandardOcpp, onStandardModbus, onCreated }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const { tenant } = useTenant();
  const { locations } = useLocations();
  const { addChargePoint } = useChargePoints();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [template, setTemplate] = useState<StationTemplateKey>("elmi_aio_360");
  const [form, setForm] = useState<StationForm>(STATION_FORM_EMPTY);
  const set = (patch: Partial<StationForm>) => setForm((f) => ({ ...f, ...patch }));
  const tpl = STATION_TEMPLATES.find((x) => x.key === template)!;
  const modbus = form.connection !== "ocpp_only";

  const { data: miniservers = [] } = useQuery({
    queryKey: ["tenant-loxone-miniservers", tenant?.id],
    enabled: open && !!tenant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("location_integrations")
        .select("id, custom_name, location_id, integrations(name, type), locations!inner(name, tenant_id)")
        .eq("locations.tenant_id", tenant!.id);
      if (error) throw error;
      return (data ?? []).filter((r: any) => String(r.integrations?.type ?? "").toLowerCase().includes("loxone")) as any[];
    },
  });

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) { setStep(1); setTemplate("elmi_aio_360"); setForm(STATION_FORM_EMPTY); }
  };
  const nextFromTemplate = () => {
    if (tpl.guided) { setStep(2); return; }
    close(false);
    if (template === "ocpp_generic") onStandardOcpp(); else onStandardModbus();
  };

  const errors = stationFormErrors(form);
  const create = async () => {
    if (!tenant?.id || errors.length > 0) return;
    const miniserver = miniservers.find((m: any) => m.id === form.integrationId);
    try {
      const row = newStationRow(tpl, form, { tenantId: tenant.id, miniserverLocationId: miniserver?.location_id ?? null });
      const created: any = await addChargePoint.mutateAsync(row as any);
      toast({ title: t("stTpl.created"), description: t(modbus ? "stTpl.createdModbusHint" : "stTpl.createdOcppHint") });
      close(false);
      if (created?.id) onCreated?.(created.id);
    } catch (e) {
      toast({ title: t("common.error"), description: (e as Error).message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("stTpl.dialogTitle")}</DialogTitle>
          <DialogDescription>{t("stTpl.step").replace("{n}", String(step)).replace("{of}", tpl.guided ? "3" : "1")} · {t(`stTpl.step${step}`)}</DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-2" role="radiogroup" aria-label={t("stTpl.step1")}>
            {STATION_TEMPLATES.map((x) => (
              <Choice key={x.key} selected={template === x.key} title={x.name} hint={t(`stTpl.tpl.${x.key}`)} onClick={() => setTemplate(x.key)} />
            ))}
            <p className="text-xs text-muted-foreground">{t("stTpl.moreLater")}</p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2" role="radiogroup" aria-label={t("stTpl.step2")}>
            {tpl.connections.map((c: StationConnection) => (
              <Choice key={c} selected={form.connection === c} disabled={!CONNECTION_AVAILABLE[c]} title={t(`stTpl.conn.${c}`)}
                hint={CONNECTION_AVAILABLE[c] ? t(`stTpl.connHint.${c}`) : `${t(`stTpl.connHint.${c}`)} ${t("stTpl.connLater")}`}
                onClick={() => set({ connection: c })} />
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div>
              <Label htmlFor="st-new-name">{t("stTpl.name")} *</Label>
              <Input id="st-new-name" value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder={tpl.name} />
            </div>
            <div>
              <Label>{t("usageType.title")}</Label>
              <div className="mt-1 inline-flex rounded-full border p-0.5" role="group" aria-label={t("usageType.title")}>
                {(["private", "public"] as const).map((u) => (
                  <Button key={u} type="button" size="sm" className="rounded-full" variant={form.usageType === u ? "default" : "ghost"} aria-pressed={form.usageType === u}
                    onClick={() => set({ usageType: u })}>{t(`usageType.${u}`)}</Button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("usageType.scopeNote")}</p>
            </div>
            {modbus ? (
              <div>
                <Label>{t("stTpl.miniserver")} *</Label>
                <Select value={form.integrationId || NONE} onValueChange={(v) => set({ integrationId: v === NONE ? "" : v })}>
                  <SelectTrigger aria-label={t("stTpl.miniserver")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>–</SelectItem>
                    {miniservers.map((m: any) => <SelectItem key={m.id} value={m.id}>{m.custom_name || m.integrations?.name || "Loxone"} – {m.locations?.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">{t(miniservers.length ? "stTpl.miniserverHint" : "stTpl.noMiniserver")}</p>
              </div>
            ) : (
              <>
                <div>
                  <Label>{t("stTpl.location")}</Label>
                  <Select value={form.locationId || NONE} onValueChange={(v) => set({ locationId: v === NONE ? "" : v })}>
                    <SelectTrigger aria-label={t("stTpl.location")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>–</SelectItem>
                      {locations.map((l: any) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="st-new-ocpp">{t("stTpl.ocppId")} *</Label>
                  <Input id="st-new-ocpp" value={form.ocppId} maxLength={64} onChange={(e) => set({ ocppId: e.target.value })} placeholder="ELMIA1311…" />
                  <p className="mt-1 text-xs text-muted-foreground">{t("stTpl.ocppIdHint")}</p>
                </div>
              </>
            )}
            <p className="rounded-md border p-3 text-xs text-muted-foreground">
              {t("stTpl.fromTemplate").replace("{n}", String(tpl.defaults?.connectorCount ?? 1)).replace("{type}", tpl.defaults?.connectorType ?? "").replace("{kw}", (tpl.defaults?.maxPowerKw ?? 0).toLocaleString("de-DE"))}
            </p>
            {errors.length > 0 && form.name.trim() !== "" && <ul className="list-disc pl-5 text-xs text-destructive">{errors.map((e) => <li key={e}>{t(`stTpl.err.${e}`)}</li>)}</ul>}
          </div>
        )}

        <DialogFooter className="gap-2">
          {step > 1 && <Button variant="outline" onClick={() => setStep((s) => (s - 1) as 1 | 2)}>{t("stTpl.back")}</Button>}
          {step === 1 && <Button onClick={nextFromTemplate}>{t("stTpl.next")}</Button>}
          {step === 2 && <Button onClick={() => setStep(3)} disabled={!CONNECTION_AVAILABLE[form.connection]}>{t("stTpl.next")}</Button>}
          {step === 3 && <Button onClick={create} disabled={errors.length > 0 || addChargePoint.isPending}>{t("common.create")}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
