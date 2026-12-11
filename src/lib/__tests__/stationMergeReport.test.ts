import { describe, expect, it } from "vitest";
import { buildMergeReportDocument, mergeReportCsv, mergeReportFilename, reportPassed, type MergeReportEntry } from "@/lib/stationMergeReport";

const tr = (k: string) => k;
const entry = (): MergeReportEntry => ({
  id: "a1", created_at: "2026-12-11T10:05:00+00:00", actor_email: "admin@example.org",
  source_name: "=ELMI alt", source_ocpp_id: "ELMI-OCPP", target_name: "ELMi AiO360", counts: null,
  report: {
    version: 1, started_at: "2026-12-11T10:00:00+00:00", finished_at: "2026-12-11T10:04:30.5+00:00",
    source_before: { name: "=ELMI alt", ocpp_id: "ELMI-OCPP", status: "available", linked_meter_id: "m1", last_heartbeat: "2026-12-04T07:39:58+00:00" },
    target_before: { name: "ELMi AiO360", ocpp_id: "lox-elmi", ocpp_link: "external", linked_meter_id: "m2", sessions: 1, modbus_sessions: 1, modbus_energy_kwh: 7.25, meter_samples: 0, message_logs: 0, cumulative_readings: 10, power_readings: 20 },
    expected: { sessions: 11, energy_kwh: 351.163, meter_samples: 628659, message_logs: 1425, meter_records: 0, access_logs: 0, cumulative_readings: 46357, power_readings: 8975 },
    moved: { sessions: 11, meter_samples: 628659, message_logs: 1425, meter_records: 0, access_logs: 0, cumulative_readings: 46357, power_readings: 8975 },
    after: {
      source: { status: "archived", ocpp_id: null, meter_archived: true, sessions: 0, meter_samples: 0, message_logs: 0, cumulative_readings: 0, power_readings: 0 },
      target: { ocpp_id: "ELMI-OCPP", ocpp_link: "external", linked_meter_id: "m2", sessions: 12, modbus_sessions: 1, modbus_energy_kwh: 7.25, moved_energy_kwh: 351.163, meter_samples: 628659, message_logs: 1425, cumulative_readings: 46367, power_readings: 8995 },
    },
    checks: [
      { key: "sessions_moved", expected: 11, actual: 11, ok: true },
      { key: "invoices_unchanged", expected: { count: 0, md5: "" }, actual: { count: 0, md5: "" }, ok: true },
    ],
    all_passed: true,
    sessions: [{ id: "s1", connector_id: 2, start_time: "2026-11-03T07:03:07+00:00", stop_time: "2026-11-03T07:48:44+00:00", energy_kwh: 55.482, transaction_id: 42 }],
  },
});

describe("Abschlussbericht der Zusammenführung", () => {
  it("zeigt Quelle, Ziel, übertragene Datensätze und Prüfungen im deutschen Zahlenformat und in Berliner Zeit", () => {
    const doc = buildMergeReportDocument(entry(), tr)!;
    expect(doc.passed).toBe(true);
    expect(doc.sections.map((s) => s.title)).toEqual([
      "stationMergeReport.title", "stationMergeReport.secSource", "stationMergeReport.secTarget",
      "stationMergeReport.secMoved", "stationMergeReport.secChecks", "stationMergeReport.secSessions",
    ]);
    const moved = doc.sections[3].rows;
    expect(moved[1]).toEqual(["stationMerge.samples", "628.659", "628.659", "0"]);
    expect(moved.at(-1)).toEqual(["stationMerge.energy", "351,163 kWh", "351,163 kWh", "—"]);
    expect(doc.sections[2].rows[4]).toEqual(["stationMerge.sessions", "1", "12"]);
    expect(doc.sections[0].rows[4][1]).toBe("270,5 s");
    expect(doc.sections[5].rows[0][0]).toBe("03.11.2026, 08:03:07");
  });

  it("gilt nur als bestanden, wenn jede Prüfung bestanden ist", () => {
    const e = entry();
    e.report!.checks[1].ok = false;
    expect(reportPassed(e.report!)).toBe(false);
    const doc = buildMergeReportDocument(e, tr)!;
    expect(doc.passed).toBe(false);
    expect(doc.sections[0].rows[5][1]).toBe("stationMergeReport.failed");
    expect(doc.sections[4].rows[1][3]).toBe("stationMergeReport.notOk");
    expect(reportPassed({ checks: [] })).toBe(false);
  });

  it("liefert ohne gespeicherten Bericht nichts und sichert CSV-Texte gegen Formeln", () => {
    expect(buildMergeReportDocument({ ...entry(), report: null }, tr)).toBeNull();
    const csv = mergeReportCsv(buildMergeReportDocument(entry(), tr)!);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(`"'=ELMI alt"`);
    expect(csv).toContain(`"stationMerge.samples";"628.659";"628.659";"0"`);
    expect(mergeReportFilename(entry(), "pdf")).toBe("abschlussbericht-zusammenfuehrung_elmi-aio360_2026-12-11.pdf");
  });
});

describe("Vorab verschobene Messwerte", () => {
  it("erscheinen als eigener Abschnitt mit Anzahl und Teilschritten", () => {
    const tr = (k: string) => k;
    const doc = buildMergeReportDocument({ ...entry(), sample_move: {
      expected_total: 628659, moved_total: 628659, steps: 130, failed_steps: 0,
      started_at: "2026-12-11T10:55:00Z", finished_at: "2026-12-11T13:05:00Z",
      sample_first_at: "2026-10-30T15:23:50Z", sample_last_at: "2026-12-04T07:40:00Z",
    } }, tr)!;
    const section = doc.sections.find((s) => s.title === "stationMove.reportTitle")!;
    expect(section.rows[0][1]).toBe("628.659");
    expect(section.rows[1][1]).toBe("628.659");
    expect(section.rows[2][1]).toBe("130");
    expect(section.rows.at(-1)![1]).toBe("stationMergeReport.passed");
    expect(buildMergeReportDocument(entry(), tr)!.sections.some((s) => s.title === "stationMove.reportTitle")).toBe(false);
  });
});
