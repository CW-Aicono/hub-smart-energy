import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Sun } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import PvCreditChart from "@/components/charging/PvCreditChart";
import { parseDe, type StationSetupForm } from "@/lib/stationEnergySetup";
import { berlinDayStartIso } from "@/lib/storageControlLog";
import { PV_VALIDITY_MAX_HOURS } from "../../../supabase/functions/_shared/pvCredit";

interface Props {
  form: StationSetupForm;
  onChange: (patch: Partial<StationSetupForm>) => void;
  canEdit: boolean;
  busy: boolean;
  /** Gespeicherter Eintrag der Station; null = noch nicht gespeichert. */
  storage: { id: string; tenant_id: string; pv_credit_enabled?: boolean | null; pv_credit_validity_hours?: number | null } | null;
  /** Ein Zeitfenster nutzt „Nullregelung nur mit PV-Strom“. */
  usesMode: boolean;
  errors: string[];
}

const kwh = (v: number) => `${v.toLocaleString("de-DE", { maximumFractionDigits: 2 })} kWh`;

/** PV-Konto der Station: Einstellungen, aktuelles Guthaben, Zurücksetzen und Diagramm. Standardmäßig aus. */
export default function PvCreditSection({ form, onChange, canEdit, busy, storage, usesMode, errors }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const qc = useQueryClient();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const stored = !!storage?.pv_credit_enabled;
  const capacity = parseDe(form.capacityKwh);

  const { data: account } = useQuery({
    queryKey: ["pv-credit-account", storage?.id],
    enabled: !!storage?.id && stored,
    refetchInterval: 60_000,
    queryFn: async () => {
      const today = berlinDayStartIso(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" })) as string;
      const [lots, hours] = await Promise.all([
        (supabase as any).from("storage_pv_credit_lots").select("hour_start, credited_kwh, used_kwh").eq("tenant_id", storage!.tenant_id).eq("storage_id", storage!.id).order("hour_start"),
        (supabase as any).from("storage_pv_credit_hourly").select("credited_kwh, withdrawn_kwh").eq("tenant_id", storage!.tenant_id).eq("storage_id", storage!.id).gte("hour_start", today),
      ]);
      if (lots.error) throw lots.error;
      if (hours.error) throw hours.error;
      const open = ((lots.data ?? []) as Array<{ hour_start: string; credited_kwh: number; used_kwh: number }>)
        .filter((l) => Number(l.credited_kwh) > Number(l.used_kwh));
      const sum = (rows: any[], key: string) => rows.reduce((s, r) => s + Number(r[key] ?? 0), 0);
      return {
        balance: open.reduce((s, l) => s + Number(l.credited_kwh) - Number(l.used_kwh), 0),
        oldest: open[0]?.hour_start ?? null,
        creditedToday: sum(hours.data ?? [], "credited_kwh"),
        withdrawnToday: sum(hours.data ?? [], "withdrawn_kwh"),
      };
    },
  });

  const expiresAt = account?.oldest && storage?.pv_credit_validity_hours
    ? new Date(new Date(account.oldest).getTime() + storage.pv_credit_validity_hours * 3_600_000) : null;

  const reset = async () => {
    if (!storage) return;
    setResetting(true);
    const { data, error } = await supabase.functions.invoke("storage-control", { body: { action: "pv_credit_reset", storageId: storage.id } });
    setResetting(false);
    setConfirmReset(false);
    if (error || !data?.success) {
      toast({ title: t("common.error"), description: data?.error || error?.message || t("pvc.resetFailed"), variant: "destructive" });
      return;
    }
    toast({ title: t("pvc.resetDone") });
    qc.invalidateQueries({ queryKey: ["pv-credit-account", storage.id] });
    qc.invalidateQueries({ queryKey: ["pv-credit-hourly", storage.id] });
  };

  return (
    <section className="space-y-3" data-testid="pv-credit-section">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Sun className="h-4 w-4" />{t("pvc.title")}</h3>
          <p className="text-xs text-muted-foreground">{t("pvc.desc")}</p>
        </div>
        <Switch id="pvc-enabled" checked={form.pvCreditEnabled} disabled={!canEdit || busy || (usesMode && form.pvCreditEnabled)} aria-label={t("pvc.enable")}
          onCheckedChange={(v) => onChange({ pvCreditEnabled: v })} />
      </div>
      {usesMode && form.pvCreditEnabled && <p className="text-xs text-muted-foreground" data-testid="pv-credit-in-use">{t("pvc.inUse")}</p>}

      {form.pvCreditEnabled && (<>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          <div>
            <Label htmlFor="pvc-validity">{t("pvc.validity")}</Label>
            <Select value={form.pvValidityMode} onValueChange={(v) => onChange({ pvValidityMode: v as StationSetupForm["pvValidityMode"] })} disabled={!canEdit}>
              <SelectTrigger id="pvc-validity"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="until_used">{t("pvc.validity.until_used")}</SelectItem>
                <SelectItem value="hours">{t("pvc.validity.hours")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.pvValidityMode === "hours" && (
            <div>
              <Label htmlFor="pvc-hours">{t("pvc.hours").replace("{max}", String(PV_VALIDITY_MAX_HOURS))}</Label>
              <Input id="pvc-hours" inputMode="numeric" value={form.pvValidityHours} onChange={(e) => onChange({ pvValidityHours: e.target.value })} disabled={!canEdit}
                aria-invalid={errors.includes("pv_validity_invalid")} />
            </div>
          )}
        </div>
        <div className="flex items-start justify-between gap-3 rounded-md border p-3">
          <div>
            <Label htmlFor="pvc-vehicle">{t("pvc.deductVehicle")}</Label>
            <p className="text-xs text-muted-foreground">{t("pvc.deductVehicleHint")}</p>
          </div>
          <Switch id="pvc-vehicle" checked={form.pvDeductVehicle} disabled={!canEdit || busy} onCheckedChange={(v) => onChange({ pvDeductVehicle: v })} />
        </div>
        <p className="text-xs text-muted-foreground" data-testid="pv-credit-basis">
          {t("pvc.basis").replace("{eff}", form.efficiencyPct || "–").replace("{cap}", capacity && capacity > 0 ? `${form.capacityKwh} kWh` : "–")}
        </p>
        {!(capacity && capacity > 0) && (
          <p className="flex items-start gap-1.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="status" data-testid="pv-credit-capacity-hint">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{t("pvc.capacityMissing")}
          </p>
        )}

        {stored && storage ? (<>
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4" data-testid="pv-credit-balance">
            <div><dt className="text-xs text-muted-foreground">{t("pvc.balance")}</dt><dd className="text-lg font-semibold tabular-nums">{account ? kwh(account.balance) : "–"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("pvc.creditedToday")}</dt><dd className="font-medium tabular-nums">{account ? kwh(account.creditedToday) : "–"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("pvc.withdrawnToday")}</dt><dd className="font-medium tabular-nums">{account ? kwh(account.withdrawnToday) : "–"}</dd></div>
            {expiresAt && <div><dt className="text-xs text-muted-foreground">{t("pvc.nextExpiry")}</dt><dd className="font-medium tabular-nums">{expiresAt.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</dd></div>}
          </dl>
          {canEdit && <Button type="button" variant="outline" size="sm" disabled={busy || resetting || !account || account.balance <= 0} onClick={() => setConfirmReset(true)}>{t("pvc.resetButton")}</Button>}
          <PvCreditChart storageId={storage.id} tenantId={storage.tenant_id} />
        </>) : <p className="text-xs text-muted-foreground">{t("pvc.saveFirst")}</p>}
      </>)}

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("pvc.resetTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("pvc.resetText").replace("{kwh}", account ? kwh(account.balance) : "–")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); reset(); }} disabled={resetting}>{t("pvc.resetConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
