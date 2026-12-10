import { beforeEach, describe, expect, it, vi } from "vitest";
import { controlLogRow, diagnosticsFromSensors, limitingFactor, matchDelivery, matchSetpointAck, minGuardTriggered, readMinGuardTrigger, resolveMinGuard, stationResponse, writeControlLog } from "../../../supabase/functions/_shared/storageControlLog";
import { runZeroGridStorages } from "../../../supabase/functions/_shared/zeroGrid";
import { fetchLatestMeterPowerKw, resolveMeterPower } from "../../../supabase/functions/_shared/meterPower";
import { sendLoxoneValue } from "../../../supabase/functions/_shared/loxoneCommand";
import { ackKey, berlinDayStartIso, controlLogCsvRows, type ControlLogEntry } from "@/lib/storageControlLog";
import { safeCell } from "@/lib/spreadsheetSafe";

vi.mock("../../../supabase/functions/_shared/loxoneCommand", () => ({ sendLoxoneValue: vi.fn() }));

const now = new Date("2026-12-09T10:00:00Z");
const age = (s: number) => new Date(now.getTime() - s * 1000).toISOString();
type Row = Record<string, any>;

const storage = {
  id: "storage", tenant_id: "tenant", device_template: null, register_bindings: {}, min_setpoint_kw: 5, setpoint_send_factor: 10000,
  max_charge_kw: 10, max_discharge_kw: 30, current_soc_pct: 60, soc_updated_at: age(120), last_setpoint_kw: 0,
  setpoint_integration_id: "integration", setpoint_control_uuid: "input", zero_ref_meter_id: "meter", zero_schedule_mode: "always",
  zero_buffer_kw: 2, min_soc_pct: 10, heartbeat_enabled: true, heartbeat_control_uuid: null, heartbeat_mode: "counter",
  control_mode: "zero_grid", status: "active",
};
const meter = { id: "meter", tenant_id: "tenant", sensor_uuid: "sensor", location_integration_id: "integration", capture_type: "automatic" };
const snapshot = { tenant_id: "tenant", location_integration_id: "integration", source: "loxone-api", status: "fresh", fetched_at: age(90), sensors: [{ id: "sensor", rawValue: 20, unit: "kW", status: "online" }] };

function fixture(opts: { failLog?: boolean; storagePatch?: Row; gridKw?: number; logRows?: Row[]; failLogRead?: boolean } = {}) {
  const tables: Record<string, Row[]> = { energy_storages: [{ ...storage, ...opts.storagePatch }], meters: [meter], gateway_sensor_snapshots: [opts.gridKw === undefined ? snapshot : { ...snapshot, sensors: snapshot.sensors.map((x: Row) => ({ ...x, rawValue: opts.gridKw })) }], storage_control_log: opts.logRows ?? [] };
  const inserts: Row[] = [];
  const updates: Row[] = [];
  const from = vi.fn((table: string) => {
    let rows = [...(tables[table] ?? [])];
    const q: Row = {
      select: vi.fn(() => q),
      eq: vi.fn((k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q; }),
      gte: vi.fn((k: string, v: string) => { rows = rows.filter((r) => r[k] >= v); return q; }),
      order: vi.fn(() => q), limit: vi.fn(() => q), ilike: vi.fn(() => q), gt: vi.fn(() => q), in: vi.fn(() => q), is: vi.fn(() => q),
      or: vi.fn(() => q),
      // Die Laufsperre (nur ems_lock_until) zählt nicht als Sollwert-Speicherung.
      update: vi.fn((patch: Row) => { if (table === "energy_storages" && !(Object.keys(patch).length === 1 && "ems_lock_until" in patch)) updates.push(patch); return q; }),
      insert: vi.fn(async (row: Row) => {
        if (table === "storage_control_log") {
          if (opts.failLog) throw new Error("history table unavailable");
          inserts.push(row);
        }
        return { error: null };
      }),
      maybeSingle: vi.fn(async () => ({ data: rows[0] ?? null, error: null })),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(table === "storage_control_log" && opts.failLogRead ? { data: null, error: { message: "history unavailable" } } : { data: rows, error: null }).then(resolve),
    };
    return q;
  });
  return { admin: { from }, inserts, updates };
}

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(now); vi.clearAllMocks();
  vi.mocked(sendLoxoneValue).mockResolvedValue(null);
});

describe("control history of a control run", () => {
  it("Einzelphasen-Messung ohne Phasenwerte: gleicher Sollwert wie mit Gesamtleistung, keine Regelpause", async () => {
    const f = fixture({ storagePatch: { house_measure_mode: "phase", house_phase_bindings: { p_l1: "none-1", p_l2: "none-2", p_l3: "none-3" } } });
    const [result] = await runZeroGridStorages(f.admin, now);
    expect(result).toMatchObject({ state: "active", setpoint_kw: -18 });
    expect(sendLoxoneValue).toHaveBeenCalledWith("integration", "input", -180000);
    // In diesem Aufbau sind keine Sicherungen eingetragen: ohne Grenzrechnung gibt es auch keinen Phasenstatus (der Rückfall-Status selbst ist in phaseLimit.test.ts geprüft).
    expect(f.inserts[0]).toMatchObject({ setpoint_kw: -18, phase_status: null, station_current_dev_a: null });
  });
  it("Messung über die Gesamtleistung: kein Phasenstatus im Regelverlauf", async () => {
    const f = fixture();
    await runZeroGridStorages(f.admin, now);
    expect(f.inserts[0]).toMatchObject({ phase_status: null, phase_values: null });
  });
  it("schreibt Phasenwerte und Rückfallgrund in die Zeile", () => {
    const phase = { status: "mismatch" as const, capKw: null, phase: null, powerKw: [5, -5, 5], loadA: [21.7, -21.7, 21.7], voltageV: [230, 230, 230], sumKw: 5 };
    const row = controlLogRow(storage, { event: "run", state: "active", prevSetpointKw: 0, setpointKw: 0, sentRaw: 0, phase, stationCurrentDevA: 7.5 }, now);
    expect(row).toMatchObject({ phase_status: "mismatch", phase_values: { p_kw: [5, -5, 5], sum_kw: 5, cap_kw: null }, station_current_dev_a: 7.5 });
  });
  it("records the run after sending, with the same reference value the control used", async () => {
    const { admin, inserts, updates } = fixture();
    const [result] = await runZeroGridStorages(admin, now);
    expect(sendLoxoneValue).toHaveBeenCalledWith("integration", "input", -180000);
    expect(result).toMatchObject({ state: "active", setpoint_kw: -18 });
    expect(updates[0]).toMatchObject({ last_setpoint_kw: -18 });
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      tenant_id: "tenant", storage_id: "storage", event: "run", state: "active",
      ref_kw: 20, ref_source: "snapshot", ref_measured_at: snapshot.fetched_at, ref_age_s: 90,
      prev_setpoint_kw: 0, setpoint_kw: -18, sent_raw: -180000, limiting: null,
      max_charge_kw: 10, max_discharge_kw: 30, soc_pct: 60, send_error: null,
    });
  });
  it("uses one resolver: the wrapper returns exactly the resolver's value", async () => {
    const { admin } = fixture();
    const reading = await resolveMeterPower(admin, "meter");
    expect(await fetchLatestMeterPowerKw(admin, "meter")).toBe(reading.kw);
    expect(reading).toMatchObject({ kw: 20, source: "snapshot", measuredAt: snapshot.fetched_at });
  });
  it("sends and stores the same setpoint when the history cannot be written", async () => {
    const ok = fixture();
    const broken = fixture({ failLog: true });
    const [a] = await runZeroGridStorages(ok.admin, now);
    const [b] = await runZeroGridStorages(broken.admin, now);
    expect(b).toEqual(a);
    expect(broken.updates).toEqual(ok.updates);
    expect(vi.mocked(sendLoxoneValue).mock.calls[1]).toEqual(vi.mocked(sendLoxoneValue).mock.calls[0]);
  });
  it("pauses with 0 kW and records an unknown state of charge when it is missing or too old", async () => {
    for (const storagePatch of [{ current_soc_pct: null }, { soc_updated_at: age(16 * 60) }]) {
      vi.mocked(sendLoxoneValue).mockClear();
      const { admin, inserts } = fixture({ storagePatch });
      const [result] = await runZeroGridStorages(admin, now);
      expect(result).toMatchObject({ state: "soc_unknown", setpoint_kw: 0 });
      expect(sendLoxoneValue).toHaveBeenCalledWith("integration", "input", 0);
      expect(inserts[0]).toMatchObject({ state: "soc_unknown", soc_pct: null, setpoint_kw: 0 });
    }
  });
  it("records a send error and the event of a mode change", async () => {
    vi.mocked(sendLoxoneValue).mockResolvedValue("HTTP 404");
    const { admin, inserts } = fixture();
    await runZeroGridStorages(admin, now, { storageId: "storage", event: "mode_auto" });
    expect(inserts[0]).toMatchObject({ event: "mode_auto", state: "error", send_error: "HTTP 404", setpoint_kw: -18 });
  });
  it("never throws when writing fails", async () => {
    const admin = { from: () => { throw new Error("down"); } };
    await expect(writeControlLog(admin, storage, { event: "run", state: "active", prevSetpointKw: 0, setpointKw: 0, sentRaw: 0 }, now)).resolves.toBeUndefined();
  });
});

describe("limiting factor", () => {
  const base = { currentSetpointKw: 0, bufferKw: 2, minKw: 5, maxChargeKw: 10, maxDischargeKw: 30, socPct: 60, minSocPct: 10 };
  it.each([
    [12, null], [40, "discharge_limit"], [6, "min_power"], [-20, "charge_limit"], [-12, null],
  ])("grid %s kW → %s", (gridKw, expected) => expect(limitingFactor({ ...base, gridKw })).toBe(expected));
  it("names the charge lock on grid import", () => {
    expect(limitingFactor({ ...base, gridKw: 3, currentSetpointKw: 10 })).toBe("import_guard");
  });
  it("names the state of charge limits", () => {
    expect(limitingFactor({ ...base, gridKw: -20, socPct: 100 })).toBe("soc_full");
    expect(limitingFactor({ ...base, gridKw: 20, socPct: 10 })).toBe("soc_min");
  });
});

describe("feedback from register 1078", () => {
  const entry = { id: "e1", created_at: age(120), sent_raw: -268000, send_error: null, ack_state: null };
  it("confirms a matching value and flags a different one", () => {
    expect(matchSetpointAck(entry, now.getTime(), -268000)).toEqual({ id: "e1", state: "confirmed" });
    expect(matchSetpointAck(entry, now.getTime(), 0)).toEqual({ id: "e1", state: "deviating" });
  });
  it("assigns nothing when the feedback is not unambiguous", () => {
    expect(matchSetpointAck({ ...entry, created_at: age(10) }, now.getTime(), -268000)).toBeNull();
    expect(matchSetpointAck({ ...entry, created_at: age(11 * 60) }, now.getTime(), -268000)).toBeNull();
    expect(matchSetpointAck({ ...entry, send_error: "HTTP 404" }, now.getTime(), -268000)).toBeNull();
    expect(matchSetpointAck({ ...entry, ack_state: "confirmed" }, now.getTime(), -268000)).toBeNull();
    expect(matchSetpointAck(entry, now.getTime(), null)).toBeNull();
    expect(matchSetpointAck(null, now.getTime(), -268000)).toBeNull();
  });
  it("reads 1024, 1052 and 1078 only from assigned, online sensors", () => {
    const d = diagnosticsFromSensors({ inverter_power_w: "p", heartbeat_ack: "h", setpoint_ack_w: "a" }, [
      { id: "p", rawValue: -26.5, unit: "kW", status: "online" }, { id: "h", rawValue: 4711, status: "online" }, { id: "a", rawValue: -268000, status: "offline" },
    ], age(30));
    expect(d).toEqual({ fetchedAt: age(30), inverterKw: -26.5, inverterSource: "miniserver_snapshot:p", heartbeatAck: 4711, setpointAckRaw: null, stationGridKw: null });
    const row = controlLogRow(storage, { event: "run", state: "active", prevSetpointKw: 0, setpointKw: 0, sentRaw: 0, diagnostics: d }, now);
    expect(row).toMatchObject({ inverter_kw: -26.5, inverter_source: "miniserver_snapshot:p", inverter_at: age(30) });
  });
});

describe("history row and export", () => {
  it("keeps the tenant of the storage and stores the used and the saved state of charge", () => {
    const row = controlLogRow({ ...storage, current_soc_pct: 100, soc_updated_at: age(3600) }, { event: "run", state: "soc_unknown", prevSetpointKw: 0, setpointKw: 0, sentRaw: 0, socPct: null }, now);
    expect(row).toMatchObject({ tenant_id: "tenant", storage_id: "storage", soc_pct: null, soc_stored_pct: 100 });
  });
  it("exports German numbers and leaves formula protection to safeCell", () => {
    const e = { created_at: now.toISOString(), event: "run", state: "active", ref_kw: 20.5, ref_source: "snapshot", ref_measured_at: null, ref_age_s: 90, prev_setpoint_kw: 0, setpoint_kw: -18.5, sent_raw: -185000, limiting: null, inverter_kw: null, inverter_source: null, inverter_at: null, max_charge_kw: 10, max_discharge_kw: 30, soc_pct: 60, soc_stored_pct: 60, soc_updated_at: null, heartbeat_enabled: true, heartbeat_ack: null, ack_state: null, ack_raw: null, ack_at: null, send_error: "=HYPERLINK(1)" } as ControlLogEntry;
    const [row] = controlLogCsvRows([e], (_g, k) => k ?? "");
    // Spalten: Zeit, Ereignis, Betriebsart, Zustand, Fahrzeug, Referenzwert …
    expect(row.slice(0, 6)).toEqual(["09.12.2026, 11:00:00", "run", "", "active", "", "20,50"]);
    expect(row[10]).toBe("-18,5");
    expect(safeCell(String(row[row.length - 1]))).toBe("'=HYPERLINK(1)");
    expect(ackKey(e)).toBe("unclear");
  });
  it("starts a day at midnight in Berlin in winter and summer", () => {
    expect(berlinDayStartIso("2026-12-09")).toBe("2026-12-08T23:00:00.000Z");
    expect(berlinDayStartIso("2026-07-01")).toBe("2026-06-30T22:00:00.000Z");
    expect(berlinDayStartIso("2026-12-09", 1)).toBe("2026-12-09T23:00:00.000Z");
  });
});

describe("Zuordnung einer Lieferung zum gültigen Eintrag", () => {
  const e = (id: string, secondsAgo: number, sent: number, p: Row = {}) => ({ id, created_at: age(secondsAgo), sent_raw: sent, send_error: null, ack_state: null, ...p });
  it("Sofort-Regellauf direkt danach: die Rückmeldung gehört zum neueren Eintrag, der ältere ist ersetzt", () => {
    const m = matchDelivery([e("fast", 120, 264000), e("run", 123, 271000)], now.getTime(), 264000);
    expect(m.ack).toEqual({ id: "fast", state: "confirmed" });
    expect(m.superseded).toEqual(["run"]);
  });
  it("Lieferung 5 Sekunden nach dem Senden zählt nicht; kommt bis zum nächsten Lauf keine weitere, ist der Eintrag ersetzt", () => {
    // Fall 06:12:01: Lieferung um 06:12:06.
    expect(matchDelivery([e("a", 5, 0)], now.getTime(), 0)).toEqual({ target: null, ack: null, superseded: [] });
    // Nächster Lauf 06:15:03, nächste Lieferung 06:16:04.
    const m = matchDelivery([e("b", 61, -56000), e("a", 243, 0)], now.getTime(), -56000);
    expect(m.ack).toEqual({ id: "b", state: "confirmed" });
    expect(m.superseded).toEqual(["a"]);
  });
  it("eine ältere Lieferung wird dem damals gültigen Eintrag zugeordnet, nicht dem jüngsten", () => {
    const m = matchDelivery([e("new", 10, 100000), e("old", 200, 50000)], now.getTime() - 60_000, 50000);
    expect(m.ack).toEqual({ id: "old", state: "confirmed" });
    expect(m.superseded).toEqual([]);
  });
  it("bereits bestätigte oder fehlgeschlagene Einträge werden nicht überschrieben", () => {
    expect(matchDelivery([e("x", 120, 1000, { ack_state: "confirmed" })], now.getTime(), 1000).ack).toBeNull();
    expect(matchDelivery([e("new", 120, 1000), e("failed", 300, 2000, { send_error: "HTTP 404" }), e("done", 400, 3000, { ack_state: "confirmed" })], now.getTime(), 1000).superseded).toEqual([]);
  });
});

describe("Reaktion der Station laut 1070/1072", () => {
  it.each([
    [-3, -5, "deviating"], [-3, -3.2, "ok"], [-6.7, -0.3, "no_response"], [-3, 2, "no_response"],
    [27, 0.3, "no_response"], [27, 27.4, "ok"], [3, 5, "deviating"], [27, 28.5, "ok"],
    [0, 5, null], [-3, null, null], [null, -3, null],
  ])("Sollwert %s kW, gemessen %s kW → %s", (setpoint, measured, expected) => {
    expect(stationResponse(setpoint, measured)).toBe(expected);
  });
});

describe("Schutz bei wiederholter Abweichung beim Entladen", () => {
  const dev = (kw: number, state: string | null = "deviating") => ({ setpoint_kw: kw, response_state: state });
  it("löst nur bei zwei aufeinanderfolgenden Abweichungen beim Entladen mit Sollwert unter 5 kW aus", () => {
    expect(minGuardTriggered([dev(-3), dev(-2.5)])).toBe(true);
    // Nicht bewertete Einträge (0 kW, ersetzt) dazwischen unterbrechen die Folge nicht.
    expect(minGuardTriggered([dev(0, null), dev(-3), dev(-3, null), dev(-2.5)])).toBe(true);
    expect(minGuardTriggered([dev(-3)])).toBe(false);
    expect(minGuardTriggered([dev(-3), dev(-3, "ok"), dev(-3)])).toBe(false);
    expect(minGuardTriggered([dev(-3), dev(-6)])).toBe(false);
    expect(minGuardTriggered([dev(3), dev(3)])).toBe(false);
    expect(minGuardTriggered([])).toBe(false);
  });
  it("hebt die wirksame Mindestleistung auf 5 kW; nicht lesbarer Verlauf lässt den Zustand, wie er ist", () => {
    const nowIso = now.toISOString();
    expect(resolveMinGuard({ minKw: 2, guardSince: null, trigger: true, nowIso })).toEqual({ minKw: 5, guardSince: nowIso, started: true });
    expect(resolveMinGuard({ minKw: 2, guardSince: null, trigger: false, nowIso })).toEqual({ minKw: 2, guardSince: null, started: false });
    expect(resolveMinGuard({ minKw: 2, guardSince: null, trigger: null, nowIso })).toEqual({ minKw: 2, guardSince: null, started: false });
    expect(resolveMinGuard({ minKw: 2, guardSince: age(600), trigger: null, nowIso })).toEqual({ minKw: 5, guardSince: age(600), started: false });
    expect(resolveMinGuard({ minKw: 5, guardSince: null, trigger: true, nowIso })).toEqual({ minKw: 5, guardSince: null, started: false });
  });
  it("meldet einen nicht lesbaren Regelverlauf als unbekannt und wirft nie", async () => {
    expect(await readMinGuardTrigger(fixture({ failLogRead: true }).admin, "storage", null)).toBeNull();
    expect(await readMinGuardTrigger({ from: () => { throw new Error("down"); } }, "storage", null)).toBeNull();
    expect(await readMinGuardTrigger(fixture().admin, "storage", null)).toBe(false);
  });

  const sent = () => vi.mocked(sendLoxoneValue).mock.calls.filter((c) => c[1] === "input").map((c) => c[2]);
  const low = { min_setpoint_kw: 2, min_setpoint_guard_since: null, min_setpoint_confirmed_at: age(3600) };
  const deviating = [
    { id: "l2", storage_id: "storage", created_at: age(180), setpoint_kw: -3, sent_raw: -30000, send_error: null, ack_state: "confirmed", response_state: "deviating" },
    { id: "l1", storage_id: "storage", created_at: age(360), setpoint_kw: -3, sent_raw: -30000, send_error: null, ack_state: "confirmed", response_state: "deviating" },
  ];
  it("ohne Schutz entlädt der Regler bei 3 kW Bedarf mit der eingestellten Mindestleistung von 2 kW", async () => {
    const f = fixture({ storagePatch: low, gridKw: 5 });
    await runZeroGridStorages(f.admin, now);
    expect(sent()).toEqual([-30000]);
    expect(f.updates.some((u) => "min_setpoint_guard_since" in u)).toBe(false);
    expect(f.inserts[0]).toMatchObject({ setpoint_kw: -3, min_guard: false });
  });
  it("zwei Abweichungen in Folge lösen den Schutz aus: der Regler nutzt 5 kW und sendet 0 kW", async () => {
    const f = fixture({ storagePatch: low, gridKw: 5, logRows: deviating });
    await runZeroGridStorages(f.admin, now);
    expect(sent()).toEqual([0]);
    expect(f.updates.find((u) => "min_setpoint_guard_since" in u)?.min_setpoint_guard_since).toBe(now.toISOString());
    expect(f.inserts[0]).toMatchObject({ setpoint_kw: 0, min_guard: true });
  });
  it("Regelverlauf nicht lesbar, Schutz inaktiv: derselbe Sollwert wie sonst, der Schutz bleibt aus", async () => {
    const f = fixture({ storagePatch: low, gridKw: 5, logRows: deviating, failLogRead: true });
    await runZeroGridStorages(f.admin, now);
    expect(sent()).toEqual([-30000]);
    expect(f.updates.some((u) => "min_setpoint_guard_since" in u)).toBe(false);
  });
  it("Regelverlauf nicht lesbar, Schutz aktiv: der Schutz bleibt an", async () => {
    const f = fixture({ storagePatch: { ...low, min_setpoint_guard_since: age(600) }, gridKw: 5, failLogRead: true });
    await runZeroGridStorages(f.admin, now);
    expect(sent()).toEqual([0]);
    expect(f.updates.some((u) => "min_setpoint_guard_since" in u)).toBe(false);
    expect(f.inserts[0]).toMatchObject({ min_guard: true });
  });
});
