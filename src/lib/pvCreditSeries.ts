import { berlinDayStartIso } from "@/lib/storageControlLog";

/** Stundenwerte des PV-Kontos (storage_pv_credit_hourly). */
export interface PvCreditHour {
  hour_start: string;
  credited_kwh: number | string;
  withdrawn_kwh: number | string;
  expired_kwh: number | string;
  capped_kwh: number | string;
  reset_kwh: number | string;
  balance_kwh: number | string;
}
export type PvCreditView = "day" | "week" | "month" | "year";
export const PV_CREDIT_VIEWS: PvCreditView[] = ["day", "week", "month", "year"];

export interface PvCreditBucket {
  /** Beginn des Abschnitts als ISO-Zeit. */
  start: string;
  /** Stunde (0–23), Tag des Monats oder Monat (1–12) in Europe/Berlin. */
  label: string;
  credited: number;
  withdrawn: number;
  expired: number;
  capped: number;
  reset: number;
  /** abgelaufen + durch die Obergrenze gestrichen + zurückgesetzt. */
  lapsed: number;
  /** Guthaben am Ende des Abschnitts; null = noch kein Wert bis dahin. */
  balance: number | null;
}

const berlinYmd = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const addDaysYmd = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const addMonthsYm = (ym: string, months: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1, 12));
  return d.toISOString().slice(0, 7);
};
const start = (ymd: string) => berlinDayStartIso(ymd) as string;

/** Kalendertag (JJJJ-MM-TT) in Europe/Berlin, an dem der Zeitraum beginnt; `shift` blättert um ganze Zeiträume. */
export function pvCreditPeriodStart(view: PvCreditView, now: Date, shift = 0): string {
  const today = berlinYmd(now);
  if (view === "day") return addDaysYmd(today, shift);
  if (view === "week") {
    const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Montag = 0
    return addDaysYmd(today, -weekday + shift * 7);
  }
  if (view === "month") return `${addMonthsYm(today.slice(0, 7), shift)}-01`;
  return `${Number(today.slice(0, 4)) + shift}-01-01`;
}

/** Abschnitte eines Zeitraums: Tag in Stunden, Woche und Monat in Tagen, Jahr in Monaten – mit Berliner Grenzen (auch über die Zeitumstellung). */
export function pvCreditBucketStarts(view: PvCreditView, periodStart: string): { starts: string[]; end: string } {
  if (view === "day") {
    const from = new Date(start(periodStart)).getTime();
    const end = new Date(start(addDaysYmd(periodStart, 1))).getTime();
    const starts: string[] = [];
    for (let t = from; t < end; t += 3_600_000) starts.push(new Date(t).toISOString());
    return { starts, end: new Date(end).toISOString() };
  }
  if (view === "year") {
    const ym = periodStart.slice(0, 7);
    return { starts: Array.from({ length: 12 }, (_, i) => start(`${addMonthsYm(ym, i)}-01`)), end: start(`${addMonthsYm(ym, 12)}-01`) };
  }
  const endYmd = view === "week" ? addDaysYmd(periodStart, 7) : `${addMonthsYm(periodStart.slice(0, 7), 1)}-01`;
  const starts: string[] = [];
  for (let d = periodStart; d < endYmd; d = addDaysYmd(d, 1)) starts.push(start(d));
  return { starts, end: start(endYmd) };
}

const n = (v: number | string | null | undefined) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Fasst die Stundenwerte zu den Abschnitten des Zeitraums zusammen; `before` = letzter Guthabenstand vor dem Zeitraum. */
export function aggregatePvCredit(rows: PvCreditHour[], view: PvCreditView, periodStart: string, before: number | null = null): PvCreditBucket[] {
  const { starts, end } = pvCreditBucketStarts(view, periodStart);
  const edges = [...starts.map((s) => new Date(s).getTime()), new Date(end).getTime()];
  const sorted = [...rows].sort((a, b) => new Date(a.hour_start).getTime() - new Date(b.hour_start).getTime());
  let balance = before;
  let i = 0;
  while (i < sorted.length && new Date(sorted[i].hour_start).getTime() < edges[0]) { balance = n(sorted[i].balance_kwh); i++; }
  return starts.map((s, b) => {
    const bucket: PvCreditBucket = { start: s, label: bucketLabel(view, s), credited: 0, withdrawn: 0, expired: 0, capped: 0, reset: 0, lapsed: 0, balance: null };
    for (; i < sorted.length && new Date(sorted[i].hour_start).getTime() < edges[b + 1]; i++) {
      const row = sorted[i];
      bucket.credited += n(row.credited_kwh);
      bucket.withdrawn += n(row.withdrawn_kwh);
      bucket.expired += n(row.expired_kwh);
      bucket.capped += n(row.capped_kwh);
      bucket.reset += n(row.reset_kwh);
      balance = n(row.balance_kwh);
    }
    for (const k of ["credited", "withdrawn", "expired", "capped", "reset"] as const) bucket[k] = r3(bucket[k]);
    bucket.lapsed = r3(bucket.expired + bucket.capped + bucket.reset);
    bucket.balance = balance === null ? null : r3(balance);
    return bucket;
  });
}

function bucketLabel(view: PvCreditView, iso: string): string {
  const d = new Date(iso);
  if (view === "day") return d.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  if (view === "year") return d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", month: "short" });
  return d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", ...(view === "week" ? { weekday: "short" } : {}), day: "2-digit", month: "2-digit" });
}

/** Summen eines Zeitraums für die Zeile unter dem Diagramm. */
export function pvCreditTotals(buckets: PvCreditBucket[]) {
  const sum = (k: "credited" | "withdrawn" | "lapsed") => r3(buckets.reduce((s, b) => s + b[k], 0));
  return { credited: sum("credited"), withdrawn: sum("withdrawn"), lapsed: sum("lapsed") };
}

/** Überschrift des Zeitraums, z. B. „10.12.2026“, „07.12.–13.12.2026“, „Dezember 2026“, „2026“. */
export function pvCreditPeriodLabel(view: PvCreditView, periodStart: string): string {
  const d = new Date(`${periodStart}T12:00:00Z`);
  const date = (x: Date, year = true) => x.toLocaleDateString("de-DE", { timeZone: "UTC", day: "2-digit", month: "2-digit", ...(year ? { year: "numeric" } : {}) });
  if (view === "day") return date(d);
  if (view === "week") return `${date(d, false)}–${date(new Date(`${addDaysYmd(periodStart, 6)}T12:00:00Z`))}`;
  if (view === "month") return d.toLocaleDateString("de-DE", { timeZone: "UTC", month: "long", year: "numeric" });
  return periodStart.slice(0, 4);
}
