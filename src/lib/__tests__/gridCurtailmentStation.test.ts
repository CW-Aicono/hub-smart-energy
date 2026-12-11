import { describe, expect, it } from "vitest";
import { availableGridKw, decideEms, type EmsInput, type EmsSchedule, type ScheduleWindow } from "../../../supabase/functions/_shared/storageEms";
import { CURTAILMENT_MIN_KW, curtailmentCapKw, fetchStationCurtailmentKw, strictestCurtailmentKw } from "../../../supabase/functions/_shared/gridCurtailment";

const win = (p: Partial<ScheduleWindow> = {}): ScheduleWindow => ({
  start: "00:00", end: "23:59", days: [], mode: "grid_charge", power_mode: "fixed", power_kw: 30, target_soc_pct: 90, ...p,
});
const sched = (windows: ScheduleWindow[]): EmsSchedule => ({ default_mode: "idle", windows });
/** „Batterie laden“ mit 30 kW, Sicherungen 100 A Haus und 63 A Station (41,6 kW frei). */
const base = (p: Partial<EmsInput> = {}): EmsInput => ({
  gridKw: 10, currentSetpointKw: 0, bufferKw: 2, minKw: 5, maxChargeKw: 50, maxDischargeKw: 30, socPct: 50, minSocPct: 10,
  nowMinutes: 12 * 60, weekday: 3, heartbeatOk: true,
  hasBattery: true, vehicleCharging: false, priority: "storage", schedule: sched([win()]), pvBufferKw: 2, pvMinKw: 5,
  houseFuseA: 100, stationLimitA: 63, marginKw: 2, ...p,
});
const LIMITS = { houseFuseA: 100, stationLimitA: 63, marginKw: 2, gridKw: 10, currentSetpointKw: 0 };

describe("§ 14a an einer Station mit Modbus-Regelung", () => {
  it("erlaubter Netzbezug = Anteil der Nennleistung, nie unter 4,2 kW", () => {
    expect(curtailmentCapKw({ percent: 50, maxPowerKw: 22, minPowerKw: 4.2 })).toBe(11);
    expect(curtailmentCapKw({ percent: 0, maxPowerKw: 360, minPowerKw: null })).toBe(CURTAILMENT_MIN_KW);
    expect(curtailmentCapKw({ percent: 10, maxPowerKw: 22, minPowerKw: 6 })).toBe(6);
    expect(curtailmentCapKw({ percent: 150, maxPowerKw: 22, minPowerKw: 4.2 })).toBe(22);
  });
  it("bei mehreren Vorgaben gilt die strengste, ohne Vorgabe keine", () => {
    expect(strictestCurtailmentKw([11, 4.2, null])).toBe(4.2);
    expect(strictestCurtailmentKw([null, undefined])).toBeNull();
  });
  it("Abregelung aktiv → die Grenze der Station sinkt und heißt „curtailment“", () => {
    expect(availableGridKw(LIMITS)).toMatchObject({ capKw: 41.6, by: "station_limit" });
    expect(availableGridKw({ ...LIMITS, curtailmentKw: 11 })).toMatchObject({ capKw: 11, by: "curtailment" });
  });
  it("eine Abregelung über der Sicherungsgrenze ändert nichts", () => {
    expect(availableGridKw({ ...LIMITS, curtailmentKw: 60 })).toMatchObject({ capKw: 41.6, by: "station_limit" });
  });
  it("ohne eingetragene Sicherungen bleibt es bei „Grenzen fehlen“", () => {
    expect(availableGridKw({ ...LIMITS, houseFuseA: null, curtailmentKw: 11 })).toBeNull();
    expect(decideEms(base({ houseFuseA: null, curtailmentKw: 11 }))).toMatchObject({ setpointKw: 0, state: "limits_missing" });
  });
  it("Abregelung aktiv → Sollwert der ELMI begrenzt; Abregelung beendet → alte Grenze gilt wieder", () => {
    expect(decideEms(base())).toMatchObject({ setpointKw: 30, limiting: null });
    expect(decideEms(base({ curtailmentKw: 11 }))).toMatchObject({ setpointKw: 11, limiting: "curtailment", capKw: 11 });
    expect(decideEms(base({ curtailmentKw: null }))).toMatchObject({ setpointKw: 30, limiting: null });
  });
  it("eine Abregelung unter der Mindestleistung der Station sendet 0 kW statt eines zu großen Werts", () => {
    expect(decideEms(base({ curtailmentKw: 4.2 }))).toMatchObject({ setpointKw: 0, limiting: "curtailment" });
  });
  it("die Abregelung ändert das Entladen nicht", () => {
    const night = { schedule: sched([win({ mode: "zero_grid" })]), gridKw: 20 };
    expect(decideEms(base({ ...night, curtailmentKw: 4.2 })).setpointKw).toBe(decideEms(base(night)).setpointKw);
    expect(decideEms(base(night)).setpointKw).toBeLessThan(0);
  });
});

/** Kleiner Ersatz für den Datenbank-Client: gibt je Tabelle feste Zeilen zurück. */
function fakeAdmin(tables: Record<string, unknown[] | Error>) {
  return {
    from(name: string) {
      const rows = tables[name];
      const result = rows instanceof Error ? { data: null, error: rows } : { data: rows ?? [], error: null };
      const q: any = { select: () => q, eq: () => q, in: () => q, lte: () => q, gte: () => q, order: () => q,
        maybeSingle: () => Promise.resolve({ data: Array.isArray(rows) ? rows[0] ?? null : null, error: null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
      return q;
    },
  };
}

describe("Abregelung für die Station lesen", () => {
  const s = { tenant_id: "t", charge_point_id: "cp" };
  it("keine Zuordnung zum Netzbetreiber → keine Grenze", async () => {
    expect(await fetchStationCurtailmentKw(fakeAdmin({ steuve_devices: [] }), s)).toBeNull();
  });
  it("aktive Vorgabe → Grenze aus Anteil und Nennleistung der Station", async () => {
    const admin = fakeAdmin({
      steuve_devices: [{ connection_id: "c1", min_power_kw: 4.2 }],
      grid_curtailment_events: [{ connection_id: "c1", curtailment_percent: 10, received_at: "2026-12-11T06:00:00Z" }],
      charge_points: [{ max_power_kw: 360 }],
    });
    expect(await fetchStationCurtailmentKw(admin, s)).toBe(36);
  });
  it("Zuordnung ohne aktive Vorgabe → keine Grenze", async () => {
    const admin = fakeAdmin({ steuve_devices: [{ connection_id: "c1", min_power_kw: 4.2 }], grid_curtailment_events: [], charge_points: [{ max_power_kw: 360 }] });
    expect(await fetchStationCurtailmentKw(admin, s)).toBeNull();
  });
  it("ein Lesefehler wirft nicht und stoppt die Regelung nicht", async () => {
    expect(await fetchStationCurtailmentKw(fakeAdmin({ steuve_devices: new Error("down") }), s)).toBeNull();
  });
  it("Speicher ohne Ladepunkt → keine Grenze", async () => {
    expect(await fetchStationCurtailmentKw(fakeAdmin({}), { tenant_id: "t", charge_point_id: null })).toBeNull();
  });
});
