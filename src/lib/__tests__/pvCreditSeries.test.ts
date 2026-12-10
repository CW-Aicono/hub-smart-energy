import { describe, expect, it } from "vitest";
import { aggregatePvCredit, pvCreditBucketStarts, pvCreditPeriodLabel, pvCreditPeriodStart, pvCreditTotals, type PvCreditHour } from "../pvCreditSeries";

const row = (hour_start: string, p: Partial<Record<"c" | "w" | "e" | "cap" | "r" | "b", number>> = {}): PvCreditHour => ({
  hour_start, credited_kwh: p.c ?? 0, withdrawn_kwh: p.w ?? 0, expired_kwh: p.e ?? 0, capped_kwh: p.cap ?? 0, reset_kwh: p.r ?? 0, balance_kwh: p.b ?? 0,
});

describe("Diagramm des PV-Kontos", () => {
  it("bildet Zeiträume in Berliner Zeit: Tag, Woche ab Montag, Monat, Jahr", () => {
    const now = new Date("2026-12-10T13:00:00Z"); // Donnerstag
    expect(pvCreditPeriodStart("day", now)).toBe("2026-12-10");
    expect(pvCreditPeriodStart("day", now, -1)).toBe("2026-12-09");
    expect(pvCreditPeriodStart("week", now)).toBe("2026-12-07");
    expect(pvCreditPeriodStart("week", now, -1)).toBe("2026-11-30");
    expect(pvCreditPeriodStart("month", now, -1)).toBe("2026-11-01");
    expect(pvCreditPeriodStart("year", now, -1)).toBe("2025-01-01");
    // 23:30 UTC ist in Berlin schon der nächste Tag.
    expect(pvCreditPeriodStart("day", new Date("2026-12-10T23:30:00Z"))).toBe("2026-12-11");
    expect(pvCreditPeriodLabel("week", "2026-12-07")).toBe("07.12.–13.12.2026");
    expect(pvCreditPeriodLabel("year", "2026-01-01")).toBe("2026");
  });

  it("zählt Stunden über die Zeitumstellung richtig (25 und 23 Stunden)", () => {
    expect(pvCreditBucketStarts("day", "2026-12-10").starts).toHaveLength(24);
    expect(pvCreditBucketStarts("day", "2026-10-25").starts).toHaveLength(25);
    expect(pvCreditBucketStarts("day", "2027-03-28").starts).toHaveLength(23);
    expect(pvCreditBucketStarts("day", "2026-12-10")).toMatchObject({ end: "2026-12-10T23:00:00.000Z" });
    expect(pvCreditBucketStarts("week", "2026-12-07").starts).toHaveLength(7);
    expect(pvCreditBucketStarts("month", "2026-02-01").starts).toHaveLength(28);
    const year = pvCreditBucketStarts("year", "2026-01-01");
    expect(year.starts).toHaveLength(12);
    expect(year.starts[6]).toBe("2026-06-30T22:00:00.000Z");
    expect(year.end).toBe("2026-12-31T23:00:00.000Z");
  });

  it("fasst Stundenwerte zu Tagen zusammen; die Summe der Säulen entspricht den Buchungen", () => {
    const rows = [
      row("2026-12-07T09:00:00Z", { c: 1, b: 1 }),
      row("2026-12-07T22:00:00Z", { w: 0.4, b: 0.6 }),   // 23 Uhr Berlin → Montag
      row("2026-12-07T23:00:00Z", { c: 0.5, b: 1.1 }),   // 0 Uhr Berlin → Dienstag
      row("2026-12-09T10:00:00Z", { e: 0.2, cap: 0.3, r: 0.6, b: 0 }),
    ];
    const week = aggregatePvCredit(rows, "week", "2026-12-07");
    expect(week.map((b) => [b.credited, b.withdrawn, b.lapsed, b.balance])).toEqual([
      [1, 0.4, 0, 0.6], [0.5, 0, 0, 1.1], [0, 0, 1.1, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    ]);
    expect(week[2]).toMatchObject({ expired: 0.2, capped: 0.3, reset: 0.6 });
    const totals = pvCreditTotals(week);
    expect(totals).toEqual({ credited: 1.5, withdrawn: 0.4, lapsed: 1.1 });
    // eingezahlt − entnommen − verfallen = Änderung des Guthabens (hier von 0 auf 0)
    expect(totals.credited - totals.withdrawn - totals.lapsed).toBeCloseTo(0, 6);
  });

  it("führt den Guthabenstand über Abschnitte ohne Buchung weiter und übernimmt den Stand vor dem Zeitraum", () => {
    const day = aggregatePvCredit([row("2026-12-10T10:00:00Z", { c: 0.5, b: 2.5 })], "day", "2026-12-10", 2);
    expect(day[0].balance).toBe(2);
    expect(day[10].balance).toBe(2);
    expect(day[11]).toMatchObject({ credited: 0.5, balance: 2.5 });
    expect(day[23].balance).toBe(2.5);
    expect(aggregatePvCredit([], "day", "2026-12-10")[0].balance).toBeNull();
  });

  it("fasst ein Jahr in Monaten zusammen", () => {
    const year = aggregatePvCredit([row("2026-01-31T22:59:00Z", { c: 1, b: 1 }), row("2026-01-31T23:00:00Z", { c: 2, b: 3 }), row("2026-12-31T22:00:00Z", { w: 1, b: 2 })], "year", "2026-01-01");
    expect(year.map((b) => b.credited)).toEqual([1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(year[11]).toMatchObject({ withdrawn: 1, balance: 2 });
  });
});
