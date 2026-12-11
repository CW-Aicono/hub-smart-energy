import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CircleCheck, FileDown, GitMerge, Loader2, TriangleAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  buildMergeReportDocument, downloadReportBlob, mergeReportCsv, mergeReportFilename, reportDateTime, reportPassed,
  type MergeReportEntry,
} from "@/lib/stationMergeReport";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface SampleMove {
  status: "running" | "paused" | "completed" | "reverted" | "stopped";
  direction: "forward" | "back";
  pause_reason: string | null;
  expected_total: number; moved_total: number; batch_size: number; step_count: number;
  updated_at: string; finished_at: string | null; failed_steps: number;
  /** Anstöße, die am Zeitlimit o. Ä. abgebrochen und vollständig zurückgenommen wurden. */
  aborts?: { available: boolean; count: number; last_at: string | null; last_reason: "timeout" | "lock" | "error" | null } | null;
}

interface MergePreview {
  source: { id: string; name: string; ocpp_id: string | null; updated_at: string };
  target: { id: string; name: string; ocpp_link: string };
  counts: Record<string, number | string>;
  sessions: Array<{ id: string; connector_id: number; start_time: string; stop_time: string | null; energy_kwh: number; id_tag: string | null; invoice_linked: boolean }>;
  connectors_match: boolean;
  can_merge: boolean;
}

const int = (v: unknown) => Number(v ?? 0).toLocaleString("de-DE");
const kwh = (v: unknown) => Number(v ?? 0).toLocaleString("de-DE", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const when = (v: string | null) => v ? format(new Date(v), "dd.MM.yyyy HH:mm:ss") : "—";

/** Vorschau und bestätigtes Zusammenführen eines ausdrücklich markierten OCPP-Doppeleintrags. */
export default function StationMergeCard({ targetId, isAdmin }: { targetId: string; isAdmin: boolean }) {
  const { t } = useTranslation();
  const tr = (key: string) => t(key as any) as string;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [samplesLoading, setSamplesLoading] = useState(false);
  const [merging, setMerging] = useState(false);
  const [confirmation, setConfirmation] = useState("");

  const { data: candidates = [] } = useQuery({
    queryKey: ["station-merge-candidates", targetId],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("charge_points")
        .select("id, name, ocpp_id, status")
        .eq("controlled_by_charge_point_id", targetId)
        .neq("status", "archived")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: reports = [] } = useQuery({
    queryKey: ["station-merge-reports", targetId],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("charge_point_merge_reports", { p_charge_point_id: targetId });
      if (error) throw error;
      return (data ?? []) as MergeReportEntry[];
    },
  });

  const { data: move } = useQuery({
    queryKey: ["station-sample-move", targetId],
    enabled: isAdmin,
    refetchInterval: (query) => ((query.state.data as SampleMove | null | undefined)?.status === "running" ? 30_000 : false),
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("charge_point_sample_move_status", { p_charge_point_id: targetId });
      if (error) throw error;
      return (data ?? null) as SampleMove | null;
    },
  });
  const moveOpen = move?.status === "running" || move?.status === "paused";

  const exportReport = async (entry: MergeReportEntry, kind: "pdf" | "csv") => {
    try {
      const doc = buildMergeReportDocument(entry, tr);
      if (!doc) return;
      if (kind === "csv") {
        downloadReportBlob(new Blob([mergeReportCsv(doc)], { type: "text/csv;charset=utf-8" }), mergeReportFilename(entry, "csv"));
        return;
      }
      const { mergeReportPdf } = await import("@/lib/stationMergeReportPdf");
      downloadReportBlob(mergeReportPdf(doc, `${tr("stationMergeReport.footer")} ${reportDateTime(new Date().toISOString())}`), mergeReportFilename(entry, "pdf"));
    } catch (e) {
      toast({ title: tr("stationMergeReport.downloadFailed"), description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  };

  if (!isAdmin || (candidates.length === 0 && reports.length === 0)) return null;
  const statsComplete = !!preview && ["meter_samples", "cumulative_readings", "power_readings", "cumulative_conflicts", "power_conflicts"]
    .every((key) => Number(preview.counts[key]) >= 0);
  const mergeAllowed = !!preview?.can_merge && statsComplete
    && Number(preview.counts.cumulative_conflicts) === 0 && Number(preview.counts.power_conflicts) === 0;

  const showPreview = async (sourceId: string) => {
    setLoading(true);
    setConfirmation("");
    const { data, error } = await (supabase.rpc as any)("charge_point_merge_preview", { p_source_id: sourceId, p_target_id: targetId });
    setLoading(false);
    if (error) {
      toast({ title: tr("stationMerge.previewFailed"), description: error.message, variant: "destructive" });
      return;
    }
    setPreview(data as MergePreview);
    setOpen(true);
    setSamplesLoading(true);
    const [count, stats] = await Promise.all([
      (supabase.rpc as any)("charge_point_merge_sample_count", { p_source_id: sourceId, p_target_id: targetId }),
      (supabase.rpc as any)("charge_point_merge_meter_stats", { p_source_id: sourceId, p_target_id: targetId }),
    ]);
    setSamplesLoading(false);
    if (count.error || stats.error) {
      toast({ title: tr("stationMerge.previewFailed"), description: (count.error || stats.error).message, variant: "destructive" });
      return;
    }
    setPreview((current) => current ? { ...current, counts: { ...current.counts, ...stats.data, meter_samples: Number(count.data) } } : current);
  };

  const merge = async () => {
    if (!preview || confirmation !== preview.target.name || !mergeAllowed || samplesLoading) return;
    setMerging(true);
    const { error } = await (supabase.rpc as any)("merge_charge_point_into_station", {
      p_source_id: preview.source.id, p_target_id: preview.target.id, p_preview: preview,
    });
    setMerging(false);
    if (error) {
      toast({ title: tr("stationMerge.failed"), description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: tr("stationMerge.done") });
    setOpen(false);
    setPreview(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["charge-points"] }),
      queryClient.invalidateQueries({ queryKey: ["charge-point-connectors"] }),
      queryClient.invalidateQueries({ queryKey: ["charging-sessions"] }),
      queryClient.invalidateQueries({ queryKey: ["station-merge-candidates", targetId] }),
      queryClient.invalidateQueries({ queryKey: ["station-merge-reports", targetId] }),
    ]);
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><GitMerge className="h-4 w-4" />{tr(candidates.length > 0 ? "stationMerge.title" : "stationMergeReport.cardTitle")}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {candidates.length > 0 && <p className="text-sm text-muted-foreground">{tr("stationMerge.subtitle")}</p>}
        {candidates.map((source) => (
          <div key={source.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 flex-wrap">
            <div className="min-w-0">
              <p className="font-medium text-sm break-words">{source.name}</p>
              <p className="text-xs text-muted-foreground font-mono break-all">{source.ocpp_id || "—"}</p>
            </div>
            <Button variant="outline" onClick={() => void showPreview(source.id)} disabled={loading || moveOpen}>
              {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}{tr("stationMerge.preview")}
            </Button>
          </div>
        ))}
        {move && move.status !== "reverted" && candidates.length > 0 && (
          <div className="rounded-lg border p-3 space-y-2" data-testid="sample-move">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm font-medium">{tr("stationMove.title")}</p>
              <Badge variant={move.status === "paused" ? "destructive" : "outline"} className="gap-1">
                {move.status === "running" && <Loader2 className="h-3 w-3 animate-spin" />}
                {move.status === "completed" && <CircleCheck className="h-3 w-3" />}
                {move.status === "paused" && <TriangleAlert className="h-3 w-3" />}
                {tr(`stationMove.status.${move.status}${move.status === "running" && move.direction === "back" ? "Back" : ""}`)}
              </Badge>
            </div>
            <Progress value={move.expected_total > 0 ? (Number(move.moved_total) / Number(move.expected_total)) * 100 : 0} />
            <p className="text-xs text-muted-foreground tabular-nums">
              {int(move.moved_total)} / {int(move.expected_total)} · {tr("stationMove.steps")}: {int(move.step_count)} · {tr("stationMove.lastStep")}: {when(move.updated_at)}
            </p>
            {move.aborts?.available && (
              <p className={`text-xs tabular-nums ${Number(move.aborts.count) > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`} data-testid="sample-move-aborts">
                {tr("stationMove.aborts")}: {int(move.aborts.count)}
                {Number(move.aborts.count) > 0 && ` · ${tr("stationMove.lastAbort")}: ${when(move.aborts.last_at)} (${tr(`stationMove.abortReason.${move.aborts.last_reason ?? "error"}`)}) · ${tr("stationMove.abortsHint")}`}
              </p>
            )}
            {move.status === "paused" && <p className="text-xs text-destructive break-words">{tr(move.pause_reason === "manual" ? "stationMove.pausedManualHint" : "stationMove.pausedHint")} ({move.pause_reason ?? "—"})</p>}
            {move.status === "stopped" && <p className="text-xs text-muted-foreground">{tr("stationMove.stoppedHint")}</p>}
            {moveOpen && <p className="text-xs text-muted-foreground">{tr("stationMove.openHint")}</p>}
          </div>
        )}
        {reports.length > 0 && (
          <div className="space-y-3" data-testid="merge-reports">
            {candidates.length > 0 && <h3 className="text-sm font-semibold pt-2">{tr("stationMergeReport.cardTitle")}</h3>}
            <p className="text-sm text-muted-foreground">{tr("stationMergeReport.cardHint")}</p>
            {reports.map((entry) => {
              const passed = !!entry.report && reportPassed(entry.report);
              return (
                <div key={entry.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 flex-wrap">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-sm break-words">{entry.source_name || "—"}</p>
                    <p className="text-xs text-muted-foreground">{reportDateTime(entry.created_at)}{entry.actor_email ? ` · ${entry.actor_email}` : ""}</p>
                    {entry.report ? (
                      <Badge variant={passed ? "outline" : "destructive"} className="gap-1">
                        {passed ? <CircleCheck className="h-3 w-3" /> : <TriangleAlert className="h-3 w-3" />}
                        {tr(passed ? "stationMergeReport.passed" : "stationMergeReport.failed")}
                      </Badge>
                    ) : <p className="text-xs text-muted-foreground">{tr("stationMergeReport.noReport")}</p>}
                  </div>
                  {entry.report && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => void exportReport(entry, "pdf")}><FileDown className="h-4 w-4 mr-2" />PDF</Button>
                      <Button variant="outline" size="sm" onClick={() => void exportReport(entry, "csv")}><FileDown className="h-4 w-4 mr-2" />CSV</Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={(v) => { if (!merging) setOpen(v); }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tr("stationMerge.previewTitle")}</DialogTitle>
            <DialogDescription>{tr("stationMerge.previewDescription")}</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Summary label={tr("stationMerge.sessions")} value={int(preview.counts.sessions)} />
                <Summary label={tr("stationMerge.energy")} value={`${kwh(preview.counts.energy_kwh)} kWh`} />
                <Summary label={tr("stationMerge.samples")} value={samplesLoading || Number(preview.counts.meter_samples) < 0 ? "…" : int(preview.counts.meter_samples)} />
                <Summary label={tr("stationMerge.readings")} value={int(preview.counts.cumulative_readings)} />
              </div>
              <div className="rounded-lg border p-3 text-sm space-y-1">
                <p><span className="text-muted-foreground">{tr("stationMerge.source")}:</span> <strong>{preview.source.name}</strong></p>
                <p><span className="text-muted-foreground">{tr("stationMerge.target")}:</span> <strong>{preview.target.name}</strong></p>
                <p className="text-muted-foreground">{tr("stationMerge.keepLink")}</p>
              </div>
              {(!preview.can_merge || (statsComplete && !mergeAllowed)) && (
                <div className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" /><p>{tr("stationMerge.blocked")}</p>
                </div>
              )}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">{tr("stationMerge.affectedSessions")}</h3>
                <div className="overflow-x-auto border rounded-lg">
                  <Table>
                    <TableHeader><TableRow><TableHead>{tr("stationMerge.start")}</TableHead><TableHead>{tr("stationMerge.connector")}</TableHead><TableHead className="text-right">{tr("stationMerge.energy")}</TableHead><TableHead>RFID</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {preview.sessions.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="whitespace-nowrap">{when(s.start_time)}</TableCell>
                          <TableCell>{s.connector_id}</TableCell>
                          <TableCell className="text-right tabular-nums">{kwh(s.energy_kwh)} kWh</TableCell>
                          <TableCell className="font-mono text-xs">{s.id_tag || "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
              <div className="rounded-lg bg-muted p-3 text-sm space-y-1">
                <p>{tr("stationMerge.invoiceNote")}</p>
                <p>{tr("stationMerge.archiveNote")}</p>
                {Number(preview.counts.target_modbus_sessions ?? 0) > 0 && <Badge variant="outline">{tr("stationMerge.modbusUntouched")}</Badge>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="merge-confirmation">{tr("stationMerge.confirmLabel")} <strong>{preview.target.name}</strong></Label>
                <Input id="merge-confirmation" data-testid="merge-confirmation" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={merging}>{tr("stationMerge.cancel")}</Button>
            <Button data-testid="merge-execute" onClick={() => void merge()} disabled={!mergeAllowed || confirmation !== preview.target.name || merging || samplesLoading}>
              {merging && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}{tr("stationMerge.execute")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div>;
}
