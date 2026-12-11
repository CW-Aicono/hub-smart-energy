import { describe, expect, it } from "vitest";
import { configProbeReadOnly, isOcppControlled, isProfileControlled, usesSingleOcppProfile } from "../../../supabase/functions/_shared/chargePointControl";
import { powerLimitTarget } from "../../../supabase/functions/_shared/powerLimitSchedule";
import {
  ampsToKw, ocppStaticLimitErrors, parseOcppStaticLimit, SINGLE_PROFILE_SOURCE, singleProfileCommand, singleProfileLimit, staticOcppLimitKw,
} from "../../../supabase/functions/_shared/singleProfileLimit";
import { applySingleProfile, writeSingleProfileIntent } from "../../../supabase/functions/_shared/singleProfileRunner";

const ELMI_OCPP = { id: "cp1", tenant_id: "t", ocpp_id: "ELMI-1", group_id: null, data_source: "ocpp", ocpp_link: "aicono", station_template: "elmi_aio_360", controlled_by_charge_point_id: null, ws_connected: true };
const ELMI_MODBUS = { ...ELMI_OCPP, data_source: "loxone", ocpp_link: "external" };
const ELMI_BOTH = { ...ELMI_OCPP, data_source: "loxone", ocpp_link: "aicono" };
const WALLBOX = { ...ELMI_OCPP, station_template: "ocpp_generic" };

/** Kleiner Tabellen-Ersatz für den Datenbank-Client: Filter eq/in/lte/gte, insert, upsert, delete. */
function fakeAdmin(tables: Record<string, any[]>) {
  const from = (table: string) => {
    const rows = () => (tables[table] ??= []);
    const filters: Array<(r: any) => boolean> = [];
    let mode: "select" | "delete" = "select";
    const run = () => {
      const hit = rows().filter((r) => filters.every((f) => f(r)));
      if (mode === "delete") { tables[table] = rows().filter((r) => !hit.includes(r)); return { data: null, error: null }; }
      return { data: hit, error: null };
    };
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return q; },
      in: (k: string, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return q; },
      lte: (k: string, v: string) => { filters.push((r) => r[k] <= v); return q; },
      gte: (k: string, v: string) => { filters.push((r) => r[k] >= v); return q; },
      order: () => q,
      delete: () => { mode = "delete"; return q; },
      maybeSingle: async () => ({ data: run().data?.[0] ?? null, error: null }),
      insert: async (row: any) => { rows().push(...(Array.isArray(row) ? row : [row])); return { error: null }; },
      upsert: async (row: any) => {
        const i = rows().findIndex((r) => r.charge_point_id === row.charge_point_id && r.connector_id === row.connector_id && r.profile_purpose === row.profile_purpose && r.source === row.source);
        if (i >= 0) rows()[i] = { ...rows()[i], ...row }; else rows().push(row);
        return { error: null };
      },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    };
    return q;
  };
  return { from };
}

const NOW = new Date("2026-12-11T12:00:00Z");
const curtailment = (percent: number) => ({
  steuve_devices: [{ tenant_id: "t", device_type: "charge_point", device_ref_id: "cp1", active: true, connection_id: "c1", min_power_kw: 4.2 }],
  grid_curtailment_events: [{ tenant_id: "t", connection_id: "c1", curtailment_percent: percent, received_at: "2026-12-11T11:00:00Z", valid_from: "2026-12-11T11:00:00.000Z", valid_until: "2026-12-11T13:00:00.000Z" }],
});
const sets = (t: Record<string, any[]>) => (t.pending_ocpp_commands ?? []).filter((c) => c.command === "SetChargingProfile");
const limitOf = (c: any) => c.payload.csChargingProfiles.chargingSchedule.chargingSchedulePeriod[0].limit;

describe("Welche Regler senden an welche Station", () => {
  it("ELMI nur mit OCPP nimmt allein das gemeinsame Profil", () => {
    expect(usesSingleOcppProfile(ELMI_OCPP)).toBe(true);
    expect(isProfileControlled(ELMI_OCPP)).toBe(false);
  });
  it("kein Regler sendet ein Ladeprofil an eine ELMI mit Modbus – auch nicht mit OCPP an AICONO", () => {
    for (const cp of [ELMI_MODBUS, ELMI_BOTH]) {
      expect(isOcppControlled(cp)).toBe(false);
      expect(isProfileControlled(cp)).toBe(false);
      expect(usesSingleOcppProfile(cp)).toBe(false);
    }
  });
  it("markierter Eintrag derselben Station bleibt gesperrt, auch mit ELMI-Vorlage", () => {
    const marked = { ...ELMI_OCPP, controlled_by_charge_point_id: "station" };
    expect(isProfileControlled(marked)).toBe(false);
    expect(usesSingleOcppProfile(marked)).toBe(false);
  });
  it("eine normale Wallbox bleibt bei den einzelnen Reglern", () => {
    expect(isProfileControlled(WALLBOX)).toBe(true);
    expect(usesSingleOcppProfile(WALLBOX)).toBe(false);
  });
  it("Konfigurationsabfrage: ELMI (jede Anbindung), Modbus-Station und markierter Eintrag nur lesend", () => {
    expect(configProbeReadOnly(ELMI_OCPP)).toBe(true);
    expect(configProbeReadOnly(ELMI_BOTH)).toBe(true);
    expect(configProbeReadOnly({ ...WALLBOX, controlled_by_charge_point_id: "x" })).toBe(true);
    expect(configProbeReadOnly(WALLBOX)).toBe(false);
  });
});

describe("Statische Grenze: Absicherung − Reserve", () => {
  it("63 A dreiphasig minus 3 kW Reserve = 40,6 kW (abgerundet)", () => {
    expect(staticOcppLimitKw({ enabled: true, fuse_a: 63, reserve_kw: 3 })).toBe(40.6);
  });
  it("ausgeschaltet → keine Grenze; eingeschaltet ohne Absicherung → 0 kW", () => {
    expect(staticOcppLimitKw({ enabled: false, fuse_a: 63, reserve_kw: 3 })).toBeNull();
    expect(staticOcppLimitKw(parseOcppStaticLimit({ enabled: true }))).toBe(0);
  });
  it("Prüfung: Absicherung Pflicht, Bereich, Reserve kleiner als die Absicherung", () => {
    expect(ocppStaticLimitErrors({ enabled: true, fuse_a: null, reserve_kw: 0 })).toEqual(["fuse_required"]);
    expect(ocppStaticLimitErrors({ enabled: true, fuse_a: 0, reserve_kw: 0 })).toEqual(["fuse_range"]);
    expect(ocppStaticLimitErrors({ enabled: true, fuse_a: 16, reserve_kw: 12 })).toEqual(["reserve_exceeds_fuse"]);
    expect(ocppStaticLimitErrors({ enabled: true, fuse_a: 63, reserve_kw: 3 })).toEqual([]);
    expect(ocppStaticLimitErrors({ enabled: false, fuse_a: null, reserve_kw: null })).toEqual([]);
  });
});

describe("Ein gemeinsames Profil: der kleinste Wert gilt", () => {
  it("keine Grenze aktiv → kein Profil", () => {
    expect(singleProfileLimit({ powerLimitKw: null, staticKw: null, dlmKw: null, curtailmentKw: null })).toBeNull();
  });
  it("Leistungsgrenze 50 kW und § 14a 36 kW → 36 kW durch die Abregelung", () => {
    const l = singleProfileLimit({ powerLimitKw: 50, staticKw: null, dlmKw: null, curtailmentKw: 36 })!;
    expect(l.limitW).toBe(36000);
    expect(l.by).toBe("curtailment");
    expect(l.parts).toEqual({ power_limit: 50, curtailment: 36 });
  });
  it("statische Grenze, Leistungsgrenze und § 14a → der kleinste Wert", () => {
    expect(singleProfileLimit({ powerLimitKw: 50, staticKw: 40.6, dlmKw: null, curtailmentKw: 72 })!).toMatchObject({ limitW: 40600, by: "static" });
    expect(singleProfileLimit({ powerLimitKw: 30, staticKw: 40.6, dlmKw: ampsToKw(32), curtailmentKw: 72 })!).toMatchObject({ limitW: 22170, by: "dlm" });
  });
  it("Befehl: Anschluss 0, Stufe 0, Watt, ganze Station; ohne Grenze wird gelöscht", () => {
    const set = singleProfileCommand(36000, { unit: "W", stackLevel: 0 })!;
    expect(set.command).toBe("SetChargingProfile");
    expect(set.payload).toMatchObject({ connectorId: 0, csChargingProfiles: { chargingProfileId: 1, stackLevel: 0, chargingProfilePurpose: "ChargePointMaxProfile", chargingSchedule: { chargingRateUnit: "W", chargingSchedulePeriod: [{ startPeriod: 0, limit: 36000 }] } } });
    expect(singleProfileCommand(null, { unit: "W", stackLevel: 0 })!.command).toBe("ClearChargingProfile");
    expect(singleProfileCommand(36000, { unit: "A", stackLevel: 0 })).toBeNull();
  });
  it("Leistungsgrenze: Ladepunkt vor Gruppe, Zeitfenster über Mitternacht", () => {
    const group = { enabled: true, mode: "allday", limit_type: "kw", limit_kw: 80 };
    expect(powerLimitTarget(null, group, "12:00").kw).toBe(80);
    expect(powerLimitTarget({ enabled: true, mode: "window", time_from: "18:00", time_to: "07:00", limit_type: "kw", limit_kw: 20 }, group, "23:30").kw).toBe(20);
    expect(powerLimitTarget({ enabled: true, mode: "window", time_from: "18:00", time_to: "07:00", limit_type: "kw", limit_kw: 20 }, group, "12:00").kw).toBeNull();
  });
});

describe("Lauf an einer ELMI nur mit OCPP", () => {
  it("Leistungsgrenze + § 14a → genau ein Profil mit dem kleineren Wert", async () => {
    const t: Record<string, any[]> = {
      charge_points: [{ ...ELMI_OCPP, power_limit_schedule: { enabled: true, mode: "allday", limit_type: "kw", limit_kw: 50 }, ocpp_static_limit: null, max_power_kw: 360 }],
      charge_point_active_profile: [], pending_ocpp_commands: [], ...curtailment(10),
    };
    const r = await applySingleProfile(fakeAdmin(t), "cp1", NOW);
    expect(r).toMatchObject({ action: "queued", limit_w: 36000, by: "curtailment" });
    expect(t.pending_ocpp_commands).toHaveLength(1);
    expect(limitOf(sets(t)[0])).toBe(36000);
    expect(t.charge_point_active_profile).toHaveLength(1);
    expect(t.charge_point_active_profile[0]).toMatchObject({ source: SINGLE_PROFILE_SOURCE, connector_id: 0, current_limit_w: 36000 });
    // Zweiter Lauf ohne Änderung sendet nichts.
    expect((await applySingleProfile(fakeAdmin(t), "cp1", NOW)).action).toBe("unchanged");
    expect(t.pending_ocpp_commands).toHaveLength(1);
  });
  it("statische Grenze, Leistungsgrenze und § 14a → ein Profil mit dem kleinsten Wert", async () => {
    const t: Record<string, any[]> = {
      charge_points: [{ ...ELMI_OCPP, power_limit_schedule: { enabled: true, mode: "allday", limit_type: "kw", limit_kw: 50 }, ocpp_static_limit: { enabled: true, fuse_a: 50, reserve_kw: 2 }, max_power_kw: 360 }],
      charge_point_active_profile: [], pending_ocpp_commands: [], ...curtailment(20),
    };
    const r = await applySingleProfile(fakeAdmin(t), "cp1", NOW);
    expect(r).toMatchObject({ action: "queued", limit_w: 32600, by: "static" });
    expect(sets(t)).toHaveLength(1);
  });
  it("Lastmanagement-Vorgabe ist nur eine Vorgabe und fließt in das eine Profil ein", async () => {
    const t: Record<string, any[]> = {
      charge_points: [{ ...ELMI_OCPP, power_limit_schedule: null, ocpp_static_limit: { enabled: true, fuse_a: 63, reserve_kw: 3 } }],
      charge_point_active_profile: [], pending_ocpp_commands: [], steuve_devices: [], grid_curtailment_events: [],
    };
    const admin = fakeAdmin(t);
    await writeSingleProfileIntent(admin, "cp1", "dlm_realtime", 16, { reason: "regular" });
    expect(t.pending_ocpp_commands).toHaveLength(0);
    const r = await applySingleProfile(admin, "cp1", NOW);
    expect(r).toMatchObject({ action: "queued", limit_w: 11085, by: "dlm" });
    // Vorgabe aufgehoben → die statische Grenze gilt wieder.
    await writeSingleProfileIntent(admin, "cp1", "dlm_realtime", null);
    expect(await applySingleProfile(admin, "cp1", NOW)).toMatchObject({ action: "queued", limit_w: 40600, by: "static" });
    expect(sets(t)).toHaveLength(2);
  });
  it("Abregelung beendet und keine andere Grenze → Profil wird gelöscht", async () => {
    const t: Record<string, any[]> = {
      charge_points: [{ ...ELMI_OCPP, power_limit_schedule: null, ocpp_static_limit: null }],
      charge_point_active_profile: [{ charge_point_id: "cp1", connector_id: 0, profile_purpose: "ChargePointMaxProfile", source: SINGLE_PROFILE_SOURCE, current_limit_w: 36000 }],
      pending_ocpp_commands: [], steuve_devices: [], grid_curtailment_events: [],
    };
    expect((await applySingleProfile(fakeAdmin(t), "cp1", NOW)).action).toBe("cleared");
    expect(t.pending_ocpp_commands.map((c) => c.command)).toEqual(["ClearChargingProfile"]);
    expect(t.charge_point_active_profile).toHaveLength(0);
  });
  it("getrennte Station: nichts senden, nichts merken", async () => {
    const t: Record<string, any[]> = {
      charge_points: [{ ...ELMI_OCPP, ws_connected: false, power_limit_schedule: null, ocpp_static_limit: { enabled: true, fuse_a: 63, reserve_kw: 3 } }],
      charge_point_active_profile: [], pending_ocpp_commands: [], steuve_devices: [], grid_curtailment_events: [],
    };
    expect((await applySingleProfile(fakeAdmin(t), "cp1", NOW)).action).toBe("skipped_offline");
    expect(t.pending_ocpp_commands).toHaveLength(0);
    expect(t.charge_point_active_profile).toHaveLength(0);
  });
  it("ELMI mit Modbus und normale Wallbox: der Lauf sendet nichts", async () => {
    for (const cp of [ELMI_MODBUS, ELMI_BOTH, WALLBOX]) {
      const t: Record<string, any[]> = { charge_points: [{ ...cp, power_limit_schedule: { enabled: true, mode: "allday", limit_type: "kw", limit_kw: 50 } }], charge_point_active_profile: [], pending_ocpp_commands: [] };
      expect((await applySingleProfile(fakeAdmin(t), "cp1", NOW)).action).toBe("not_single_profile");
      expect(t.pending_ocpp_commands).toHaveLength(0);
    }
  });
});
