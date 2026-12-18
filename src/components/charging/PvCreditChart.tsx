import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { Button } from "@/components/ui/button";
import {
  aggregatePvCredit, pvCreditBucketStarts, pvCreditPeriodLabel, pvCreditPeriodStart, pvCreditTotals, PV_CREDIT_VIEWS,
  type PvCreditHour, type PvCreditView,
} from "@/lib/pvCreditSeries";

const kwh = (v: number | null | undefined, digits = 2) => (v == null ? "–" : `${Number(v).toLocaleString("de-DE", { maximumFractionDigits: digits })} kWh`);
// PV-Werte sind im ganzen Produkt grün.
const PV_GREEN = "hsl(152 55% 42%)";

/** Diagramm des PV-Kontos: eingezahlt, entnommen, verfallen und Guthabenstand für Tag, Woche, Monat oder Jahr. Nur Anzeige. */
export default function PvCreditChart({ storageId, tenantId }: { storageId: string; tenantId: string }) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const [view, setView] = useState<PvCreditView>("day");
  const [shift, setShift] = useState(0);
  const periodStart = pvCreditPeriodStart(view, new Date(), shift);
  const range = useMemo(() => {
    const { starts, end } = pvCreditBucketStarts(view, periodStart);
    return { from: starts[0], to: end };
  }, [view, periodStart]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["pv-credit-hourly", storageId, range.from, range.to],
    refetchInterval: shift === 0 ? 60_000 : false,
    queryFn: async () => {
      const table = () => (supabase as any).from("storage_pv_credit_hourly");
      const [rows, before] = await Promise.all([
        table().select("hour_start, credited_kwh, withdrawn_kwh, expired_kwh, capped_kwh, reset_kwh, balance_kwh")
          .eq("tenant_id", tenantId).eq("storage_id", storageId).gte("hour_start", range.from).lt("hour_start", range.to).order("hour_start").limit(10000),
        table().select("balance_kwh").eq("tenant_id", tenantId).eq("storage_id", storageId).lt("hour_start", range.from).order("hour_start", { ascending: false }).limit(1),
      ]);
      if (rows.error) throw rows.error;
      if (before.error) throw before.error;
      return { rows: (rows.data ?? []) as PvCreditHour[], before: before.data?.[0] ? Number(before.data[0].balance_kwh) : null };
    },
  });

  const buckets = useMemo(() => aggregatePvCredit(data?.rows ?? [], view, periodStart, data?.before ?? null), [data, view, periodStart]);
  const totals = pvCreditTotals(buckets);
  const empty = !isLoading && (data?.rows.length ?? 0) === 0;

  return (
    <section className="space-y-3" data-testid="pv-credit-chart">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{t("pvc.chartTitle")}</h4>
        <div className="inline-flex rounded-full border p-0.5" role="group" aria-label={t("pvc.chartRange")}>
          {PV_CREDIT_VIEWS.map((v) => (
            <Button key={v} type="button" size="sm" className="rounded-full" variant={view === v ? "default" : "ghost"} aria-pressed={view === v}
              onClick={() => { setView(v); setShift(0); }}>{t(`pvc.view.${v}`)}</Button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 text-sm">
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={t("pvc.prev")} onClick={() => setShift((s) => s - 1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-[10rem] text-center font-medium tabular-nums" data-testid="pv-credit-period">{pvCreditPeriodLabel(view, periodStart)}</span>
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={t("pvc.next")} disabled={shift >= 0} onClick={() => setShift((s) => Math.min(0, s + 1))}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      {isError ? <p className="text-sm text-destructive" role="alert">{t("pvc.loadFailed")}</p> : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={buckets} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
              <YAxis tick={{ fontSize: 11 }} width={44} tickFormatter={(v: number) => v.toLocaleString("de-DE", { maximumFractionDigits: 1 })} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, color: "hsl(var(--popover-foreground))" }}
                content={({ active, payload, label }) => {
                  const b = payload?.[0]?.payload;
                  if (!active || !b) return null;
                  return (
                    <div className="rounded-lg border bg-popover p-2 text-xs text-popover-foreground shadow-md">
                      <p className="mb-1 font-medium">{label}</p>
                      <p>{t("pvc.credited")}: {kwh(b.credited)}</p>
                      <p>{t("pvc.withdrawn")}: {kwh(b.withdrawn)}</p>
                      <p>{t("pvc.lapsed")}: {kwh(b.lapsed)}</p>
                      {b.lapsed > 0 && <p className="text-muted-foreground">{t("pvc.expired")}: {kwh(b.expired)} · {t("pvc.capped")}: {kwh(b.capped)} · {t("pvc.reset")}: {kwh(b.reset)}</p>}
                      <p className="mt-1">{t("pvc.balance")}: {kwh(b.balance)}</p>
                    </div>
                  );
                }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="credited" name={t("pvc.credited")} fill={PV_GREEN} radius={[3, 3, 0, 0]} />
              <Bar dataKey="withdrawn" name={t("pvc.withdrawn")} fill="hsl(var(--chart-4))" radius={[3, 3, 0, 0]} />
              <Bar dataKey="lapsed" name={t("pvc.lapsed")} fill="hsl(var(--muted-foreground))" radius={[3, 3, 0, 0]} />
              <Line dataKey="balance" name={t("pvc.balance")} type="stepAfter" stroke="hsl(var(--foreground))" strokeWidth={2} dot={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {empty && <p className="text-xs text-muted-foreground">{t("pvc.chartEmpty")}</p>}
      <dl className="grid grid-cols-3 gap-3 text-sm" data-testid="pv-credit-totals">
        <div><dt className="text-xs text-muted-foreground">{t("pvc.credited")}</dt><dd className="font-medium tabular-nums">{kwh(totals.credited)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("pvc.withdrawn")}</dt><dd className="font-medium tabular-nums">{kwh(totals.withdrawn)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("pvc.lapsed")}</dt><dd className="font-medium tabular-nums">{kwh(totals.lapsed)}</dd></div>
      </dl>
    </section>
  );
}
