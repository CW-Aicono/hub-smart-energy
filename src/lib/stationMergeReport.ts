import { safeRows } from "@/lib/spreadsheetSafe";

/** Abschlussbericht einer Zusammenführung, wie ihn `charge_point_merge_reports` liefert. */
export interface MergeCheck { key: string; expected: unknown; actual: unknown; ok: boolean }
export interface MergeReport {
  version: number;
  started_at: string;
  finished_at: string;
  source_before: Record<string, unknown>;
  target_before: Record<string, unknown>;
  expected: Record<string, unknown>;
  moved: Record<string, unknown>;
  after: { source: Record<string, unknown>; target: Record<string, unknown>; invoices?: unknown };
  checks: MergeCheck[];
  all_passed: boolean;
  sessions: Array<{ id: string; connector_id: number | null; start_time: string | null; stop_time: string | null; energy_kwh: number | null; transaction_id: number | null }>;
}
export interface MergeReportEntry {
  id: string;
  created_at: string;
  actor_email: string | null;
  source_name: string | null;
  source_ocpp_id: string | null;
  target_name: string | null;
  counts: Record<string, unknown> | null;
  report: MergeReport | null;
  /** Vorab in Teilschritten verschobene OCPP-Messwerte (falls es einen abgeschlossenen Umzug gab). */
  sample_move?: SampleMoveSummary | null;
}
export interface SampleMoveSummary {
  /** "stopped" = der Umzug wurde beendet, der Rest der Messwerte bleibt am alten Eintrag. */
  status?: "completed" | "stopped" | null;
  expected_total: number; moved_total: number; steps: number; failed_steps: number;
  started_at: string | null; finished_at: string | null; sample_first_at: string | null; sample_last_at: string | null;
}
export interface ReportSection { title: string; columns: string[]; rows: string[][] }
export interface ReportDocument { title: string; subtitle: string; passed: boolean; sections: ReportSection[] }
type Tr = (key: string) => string;

const DASH = "—";
const int = (v: unknown) => (v === null || v === undefined || v === "" ? DASH : Number(v).toLocaleString("de-DE"));
const kwh = (v: unknown) => (v === null || v === undefined ? DASH
  : `${Number(v).toLocaleString("de-DE", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kWh`);
const text = (v: unknown) => (v === null || v === undefined || v === "" ? DASH : String(v));
const berlin = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
export const reportDateTime = (iso: unknown) => {
  if (!iso) return DASH;
  const d = new Date(String(iso));
  return Number.isNaN(d.getTime()) ? DASH : berlin.format(d);
};

/** Dauer der Transaktion in Sekunden, deutsch formatiert. */
export function reportDuration(r: Pick<MergeReport, "started_at" | "finished_at">): string {
  const ms = new Date(r.finished_at).getTime() - new Date(r.started_at).getTime();
  if (!Number.isFinite(ms) || ms < 0) return DASH;
  return `${(ms / 1000).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

/** Ein Bericht gilt nur als bestanden, wenn es Prüfungen gibt und jede einzelne bestanden ist. */
export function reportPassed(r: Pick<MergeReport, "checks">): boolean {
  return Array.isArray(r.checks) && r.checks.length > 0 && r.checks.every((c) => c.ok === true);
}

function checkValue(v: unknown): string {
  if (v === null || v === undefined) return DASH;
  if (typeof v === "number") return v.toLocaleString("de-DE", { maximumFractionDigits: 3 });
  if (typeof v === "boolean") return v ? "ja" : "nein";
  if (Array.isArray(v)) return v.map(checkValue).join(" / ");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("count" in o && "md5" in o) return `${int(o.count)}${o.md5 ? ` (${String(o.md5).slice(0, 8)})` : ""}`;
    return JSON.stringify(v);
  }
  return String(v);
}

const MOVED_ROWS: Array<{ key: string; label: string; remaining: boolean }> = [
  { key: "sessions", label: "stationMerge.sessions", remaining: true },
  { key: "meter_samples", label: "stationMerge.samples", remaining: true },
  { key: "message_logs", label: "stationMergeReport.messageLogs", remaining: true },
  { key: "meter_records", label: "stationMergeReport.meterRecords", remaining: false },
  { key: "access_logs", label: "stationMergeReport.accessLogs", remaining: false },
  { key: "cumulative_readings", label: "stationMerge.readings", remaining: true },
  { key: "power_readings", label: "stationMergeReport.powerReadings", remaining: true },
];

function checkLabel(key: string, tr: Tr): string {
  if (key === "energy_moved") return `${tr("stationMerge.energy")}: ${tr("stationMergeReport.complete")}`;
  if (key === "meter_samples_kept") return tr("stationMergeReport.check.meter_samples_kept");
  if (key.endsWith("_moved")) {
    const row = MOVED_ROWS.find((m) => `${m.key}_moved` === key);
    if (row) return `${tr(row.label)}: ${tr("stationMergeReport.complete")}`;
  }
  const label = tr(`stationMergeReport.check.${key}`);
  return label === `stationMergeReport.check.${key}` ? key : label;
}

/** Baut den Bericht als Abschnitte mit Tabellen; PDF und CSV verwenden dieselben Zeilen. */
export function buildMergeReportDocument(entry: MergeReportEntry, tr: Tr): ReportDocument | null {
  const r = entry.report;
  if (!r) return null;
  const passed = reportPassed(r);
  const sb = r.source_before, tb = r.target_before, as = r.after.source, at = r.after.target;
  const sections: ReportSection[] = [
    {
      title: tr("stationMergeReport.title"),
      columns: [tr("stationMergeReport.colItem"), tr("stationMergeReport.colValue")],
      rows: [
        [tr("stationMerge.source"), text(entry.source_name ?? sb.name)],
        [tr("stationMerge.target"), text(entry.target_name ?? tb.name)],
        [tr("stationMergeReport.executedAt"), reportDateTime(r.finished_at)],
        [tr("stationMergeReport.executedBy"), text(entry.actor_email)],
        [tr("stationMergeReport.duration"), reportDuration(r)],
        [tr("stationMergeReport.result"), passed ? tr("stationMergeReport.passed") : tr("stationMergeReport.failed")],
      ],
    },
    {
      title: tr("stationMergeReport.secSource"),
      columns: [tr("stationMergeReport.colItem"), tr("stationMergeReport.colBefore"), tr("stationMergeReport.colAfter")],
      rows: [
        [tr("stationMergeReport.name"), text(sb.name), text(sb.name)],
        [tr("stationMergeReport.ocppId"), text(sb.ocpp_id), text(as.ocpp_id)],
        [tr("stationMergeReport.status"), text(sb.status), text(as.status)],
        [tr("stationMergeReport.meter"), text(sb.linked_meter_id), as.meter_archived ? tr("stationMergeReport.archived") : text(sb.linked_meter_id)],
        [tr("stationMergeReport.heartbeat"), reportDateTime(sb.last_heartbeat), DASH],
        [tr("stationMerge.sessions"), int(r.expected.sessions), int(as.sessions)],
        [tr("stationMerge.energy"), kwh(r.expected.energy_kwh), DASH],
        [tr("stationMerge.samples"), int(r.expected.meter_samples), int(as.meter_samples)],
        [tr("stationMergeReport.messageLogs"), int(r.expected.message_logs), int(as.message_logs)],
        [tr("stationMerge.readings"), int(r.expected.cumulative_readings), int(as.cumulative_readings)],
        [tr("stationMergeReport.powerReadings"), int(r.expected.power_readings), int(as.power_readings)],
      ],
    },
    {
      title: tr("stationMergeReport.secTarget"),
      columns: [tr("stationMergeReport.colItem"), tr("stationMergeReport.colBefore"), tr("stationMergeReport.colAfter")],
      rows: [
        [tr("stationMergeReport.name"), text(tb.name), text(tb.name)],
        [tr("stationMergeReport.ocppId"), text(tb.ocpp_id), text(at.ocpp_id)],
        [tr("stationMergeReport.ocppLink"), text(tb.ocpp_link), text(at.ocpp_link)],
        [tr("stationMergeReport.meter"), text(tb.linked_meter_id), text(at.linked_meter_id)],
        [tr("stationMerge.sessions"), int(tb.sessions), int(at.sessions)],
        [tr("stationMergeReport.modbusSessions"), `${int(tb.modbus_sessions)} / ${kwh(tb.modbus_energy_kwh)}`, `${int(at.modbus_sessions)} / ${kwh(at.modbus_energy_kwh)}`],
        [tr("stationMerge.samples"), int(tb.meter_samples), int(at.meter_samples)],
        [tr("stationMergeReport.messageLogs"), int(tb.message_logs), int(at.message_logs)],
        [tr("stationMerge.readings"), int(tb.cumulative_readings), int(at.cumulative_readings)],
        [tr("stationMergeReport.powerReadings"), int(tb.power_readings), int(at.power_readings)],
      ],
    },
    {
      title: tr("stationMergeReport.secMoved"),
      columns: [tr("stationMergeReport.colItem"), tr("stationMergeReport.colExpected"), tr("stationMergeReport.colMoved"), tr("stationMergeReport.colRemaining")],
      rows: [
        ...MOVED_ROWS.map((m) => [tr(m.label), int(r.expected[m.key]), int(r.moved[m.key]), m.remaining ? int(as[m.key]) : DASH]),
        [tr("stationMerge.energy"), kwh(r.expected.energy_kwh), kwh(at.moved_energy_kwh), DASH],
      ],
    },
    {
      title: tr("stationMergeReport.secChecks"),
      columns: [tr("stationMergeReport.colCheck"), tr("stationMergeReport.colExpected"), tr("stationMergeReport.colActual"), tr("stationMergeReport.colResult")],
      rows: r.checks.map((c) => [checkLabel(c.key, tr), checkValue(c.expected), checkValue(c.actual),
        c.ok === true ? tr("stationMergeReport.ok") : tr("stationMergeReport.notOk")]),
    },
    {
      title: tr("stationMergeReport.secSessions"),
      columns: [tr("stationMerge.start"), tr("stationMergeReport.end"), tr("stationMerge.connector"), tr("stationMerge.energy"), tr("stationMergeReport.transaction")],
      rows: (r.sessions ?? []).map((s) => [reportDateTime(s.start_time), reportDateTime(s.stop_time), text(s.connector_id), kwh(s.energy_kwh), text(s.transaction_id)]),
    },
  ];
  const sm = entry.sample_move;
  if (sm) {
    sections.splice(4, 0, {
      title: tr("stationMove.reportTitle"),
      columns: [tr("stationMergeReport.colItem"), tr("stationMergeReport.colValue")],
      rows: [
        [tr("stationMergeReport.colExpected"), int(sm.expected_total)],
        [tr("stationMergeReport.colMoved"), int(sm.moved_total)],
        [tr("stationMove.steps"), int(sm.steps)],
        [tr("stationMove.failedSteps"), int(sm.failed_steps)],
        [tr("stationMove.period"), `${reportDateTime(sm.sample_first_at)} – ${reportDateTime(sm.sample_last_at)}`],
        [tr("stationMove.startedAt"), reportDateTime(sm.started_at)],
        [tr("stationMove.finishedAt"), reportDateTime(sm.finished_at)],
        [tr("stationMergeReport.result"), sm.status === "stopped" ? tr("stationMove.stoppedResult")
          : Number(sm.moved_total) === Number(sm.expected_total) ? tr("stationMergeReport.passed") : tr("stationMergeReport.failed")],
      ],
    });
  }
  return {
    title: tr("stationMergeReport.title"),
    subtitle: `${text(entry.source_name ?? sb.name)} -> ${text(entry.target_name ?? tb.name)}`,
    passed, sections,
  };
}

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** CSV mit Semikolon und BOM (Excel, deutsches Zahlenformat); Texte gegen Formeln gesichert. */
export function mergeReportCsv(doc: ReportDocument): string {
  const lines: string[] = [];
  for (const s of doc.sections) {
    lines.push(csvCell(s.title));
    for (const row of safeRows([s.columns, ...s.rows])) lines.push(row.map(csvCell).join(";"));
    lines.push("");
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

export function mergeReportFilename(entry: MergeReportEntry, ext: "pdf" | "csv"): string {
  const name = (entry.target_name ?? "station").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "station";
  return `abschlussbericht-zusammenfuehrung_${name}_${String(entry.created_at).slice(0, 10)}.${ext}`;
}

export function downloadReportBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
