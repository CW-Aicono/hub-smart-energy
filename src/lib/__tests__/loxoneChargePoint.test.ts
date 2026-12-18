import { shouldSaveOnlineState } from "../../../supabase/functions/_shared/loxoneChargePointOnline";
import { describe, expect, it } from "vitest";
import { resolveLoxoneChargePointLive } from "../loxoneChargePoint";
import { validateLoxoneBindings } from "../../../supabase/functions/wallbox-template-control/configuration";

const now = Date.parse("2026-12-08T11:00:00Z");
const fresh = "2026-12-08T10:59:00Z";
const meter = { id: "p", rawValue: 11, unit: "kW", status: "online", secondaryValue: 704, secondaryUnit: "kWh" };

describe("Ladestation über Loxone Miniserver", () => {
  it("zeigt Ladeleistung, Zählerstand und „lädt“ aus dem Leistungssensor", () => {
    const live = resolveLoxoneChargePointLive({ bindings: { power_sensor_id: "p" }, sensors: [meter], fetchedAt: fresh, now });
    expect(live).toMatchObject({ status: "charging", online: true, powerKw: 11, energyKwh: 704 });
  });
  it("rechnet Watt in kW um und meldet ohne Ladeleistung „frei“", () => {
    const live = resolveLoxoneChargePointLive({
      bindings: { power_sensor_id: "p" }, sensors: [{ id: "p", rawValue: 59, unit: "W" }], fetchedAt: fresh, now,
    });
    expect(live.powerKw).toBeCloseTo(0.059);
    expect(live.status).toBe("available");
  });
  it("nutzt einen eigenen Zählerstand-Sensor, auch in Wh", () => {
    const live = resolveLoxoneChargePointLive({
      bindings: { power_sensor_id: "p", energy_sensor_id: "e" },
      sensors: [meter, { id: "e", rawValue: 1500, unit: "Wh" }], fetchedAt: fresh, now,
    });
    expect(live.energyKwh).toBe(1.5);
  });
  it("ist ohne zugeordneten Leistungssensor nicht eingerichtet", () => {
    expect(resolveLoxoneChargePointLive({ bindings: {}, sensors: [meter], fetchedAt: fresh, now }).status).toBe("unconfigured");
  });
  it("ist offline bei veraltetem oder fehlendem Miniserver-Stand und fehlendem Sensor", () => {
    const b = { power_sensor_id: "p" };
    expect(resolveLoxoneChargePointLive({ bindings: b, sensors: [meter], fetchedAt: "2026-12-08T10:40:00Z", now }).status).toBe("offline");
    expect(resolveLoxoneChargePointLive({ bindings: b, sensors: [meter], fetchedAt: null, now }).status).toBe("offline");
    expect(resolveLoxoneChargePointLive({ bindings: b, sensors: [], fetchedAt: fresh, now }).status).toBe("offline");
    expect(resolveLoxoneChargePointLive({ bindings: b, sensors: [{ ...meter, status: "offline" }], fetchedAt: fresh, now }).status).toBe("offline");
  });
  it("rät bei unbekannter Einheit keine Leistung", () => {
    const live = resolveLoxoneChargePointLive({
      bindings: { power_sensor_id: "p" }, sensors: [{ id: "p", rawValue: 5, unit: "" }], fetchedAt: fresh, now,
    });
    expect(live).toMatchObject({ status: "unknown", powerKw: null });
  });
  it("lässt nur bekannte Sensor-Zuordnungen zu", () => {
    expect(validateLoxoneBindings({})).toBe(true);
    expect(validateLoxoneBindings({ power_sensor_id: "abc", energy_sensor_id: null })).toBe(true);
    expect(validateLoxoneBindings({ power_sensor_id: 5 })).toBe(false);
    expect(validateLoxoneBindings({ other: "x" })).toBe(false);
    expect(validateLoxoneBindings([])).toBe(false);
    expect(validateLoxoneBindings(null)).toBe(false);
  });

  describe("Station mit Speicher: Netzleistung, Fahrzeugstatus, Heartbeat-Rückmeldung", () => {
    const grid = { id: "p", rawValue: 1.5, unit: "kW", status: "online" };
    const readAt = Date.parse(fresh);
    const counter = (ms: number) => (Math.floor(ms / 10_000) % 9999) + 1;

    it("zeigt 0,4–1,5 kW Standby an der Netzleistung nicht als „lädt“", () => {
      for (const kw of [0.4, 1.5]) {
        const live = resolveLoxoneChargePointLive({
          bindings: { power_sensor_id: "p", power_kind: "grid" }, sensors: [{ ...grid, rawValue: kw }], fetchedAt: fresh, now,
        });
        expect(live).toMatchObject({ status: "available", online: true, powerKw: null, gridKw: kw });
      }
    });
    it("meldet „lädt“ nur laut Fahrzeugstatus, „angeschlossen“ als eigenen Zustand", () => {
      const b = { power_sensor_id: "p", power_kind: "grid", vehicle_status_sensor_id: "s" };
      const run = (v: number) => resolveLoxoneChargePointLive({ bindings: b, sensors: [grid, { id: "s", rawValue: v }], fetchedAt: fresh, now }).status;
      expect(run(3)).toBe("charging");
      expect(run(2)).toBe("preparing");
      expect(run(1)).toBe("available");
    });
    it("nimmt die Ladeleistung aus dem Fahrzeug-Sensor, nicht aus dem Netzzähler", () => {
      const live = resolveLoxoneChargePointLive({
        bindings: { power_sensor_id: "p", power_kind: "grid", vehicle_power_sensor_id: "v" },
        sensors: [grid, { id: "v", rawValue: 50, unit: "kW" }], fetchedAt: fresh, now,
      });
      expect(live).toMatchObject({ status: "charging", powerKw: 50, gridKw: 1.5 });
    });
    it("ist nur online, wenn die Heartbeat-Rückmeldung einen kürzlich gesendeten Zählerwert zeigt", () => {
      const b = { power_sensor_id: "p", power_kind: "grid", heartbeat_ack_sensor_id: "h" };
      const run = (v: unknown) => resolveLoxoneChargePointLive({ bindings: b, sensors: [grid, { id: "h", rawValue: v as any }], fetchedAt: fresh, now });
      expect(run(counter(readAt - 20_000))).toMatchObject({ online: true, heartbeatOk: true });
      expect(run(counter(readAt - 120_000))).toMatchObject({ online: false, status: "offline", heartbeatOk: false });
      expect(run(null)).toMatchObject({ online: false, status: "offline" });
      expect(resolveLoxoneChargePointLive({ bindings: b, sensors: [grid], fetchedAt: fresh, now }).online).toBe(false);
    });

    describe("Online-Regel je Heartbeat-Signal und Übernahme aus der Registertabelle", () => {
      const reg = { heartbeat_ack: "h", cp_a_status: "sa", cp_b_status: "sb", cp_a_power_w: "pa", cp_b_power_w: "pb" };
      const b = { power_sensor_id: "p", power_kind: "grid" };
      const run = (storage: any, extra: any[], bindings: any = b) =>
        resolveLoxoneChargePointLive({ bindings, sensors: [grid, ...extra], fetchedAt: fresh, now, storage, integrationId: "mini" });
      const iso = (ms: number) => new Date(ms).toISOString();

      it("Zählerwert: Rückmeldung 0 ist sofort offline", () => {
        const storage = { heartbeat_mode: "counter", register_bindings: reg };
        expect(run(storage, [{ id: "h", rawValue: 0 }])).toMatchObject({ online: false, status: "offline", heartbeatOk: false });
        expect(run(storage, [{ id: "h", rawValue: counter(readAt - 10_000) }])).toMatchObject({ online: true, heartbeatOk: true });
      });
      it("Impuls (1/0): eine 0 zwischen den Impulsen ist nicht offline", () => {
        const storage = { heartbeat_mode: "pulse", register_bindings: reg, heartbeat_ack_seen_at: iso(now - 30_000) };
        expect(run(storage, [{ id: "h", rawValue: 0 }])).toMatchObject({ online: true, heartbeatOk: true });
      });
      it("Impuls (1/0): offline erst nach fünf Minuten ohne passende Rückmeldung", () => {
        const at = (ageMs: number) => run({ heartbeat_mode: "pulse", register_bindings: reg, heartbeat_ack_seen_at: iso(now - ageMs) }, [{ id: "h", rawValue: 0 }]).online;
        expect(at(55_000)).toBe(true);
        expect(at(81_000)).toBe(true);
        expect(at(300_000)).toBe(true);
        expect(at(300_001)).toBe(false);
        expect(run({ heartbeat_mode: "pulse", register_bindings: reg, heartbeat_ack_seen_at: null }, [{ id: "h", rawValue: 0 }]).online).toBe(false);
      });
      it("übernimmt Status und Ladeleistung beider Ladepunkte aus der Registertabelle", () => {
        const storage = { heartbeat_mode: "pulse", heartbeat_ack_seen_at: iso(now - 5_000), register_bindings: reg };
        const live = run(storage, [
          { id: "h", rawValue: 0 }, { id: "sa", rawValue: 1 }, { id: "sb", rawValue: 3 },
          { id: "pa", rawValue: 0, unit: "kW" }, { id: "pb", rawValue: 22000, unit: "W" },
        ]);
        expect(live).toMatchObject({ status: "charging", online: true, powerKw: 22, gridKw: 1.5 });
        const idle = run({ register_bindings: { cp_a_status: "sa", cp_b_status: "sb" } }, [{ id: "sa", rawValue: 1 }, { id: "sb", rawValue: 2 }]);
        expect(idle.status).toBe("preparing");
      });
      it("lässt eine Auswahl am Ladepunkt vor der Registertabelle gelten", () => {
        const live = run({ register_bindings: { cp_a_status: "sa" } }, [{ id: "sa", rawValue: 3 }, { id: "own", rawValue: 1 }], { ...b, vehicle_status_sensor_id: "own" });
        expect(live.status).toBe("available");
      });
      it("übernimmt nichts von einem Speicher an einem anderen Miniserver", () => {
        const live = run({ setpoint_integration_id: "other", heartbeat_mode: "counter", register_bindings: reg }, [{ id: "h", rawValue: 0 }, { id: "sa", rawValue: 3 }]);
        expect(live).toMatchObject({ status: "available", online: true, heartbeatOk: null });
      });
    });
  });

  describe("Zählerstand eines Zweirichtungszählers (Loxone MrC / MrD)", () => {
    const fetchedAt = new Date(1_000_000).toISOString();
    const run = (sensor: Record<string, unknown>) => resolveLoxoneChargePointLive({
      bindings: { power_sensor_id: "m", energy_sensor_id: "m", power_kind: "grid" },
      sensors: [{ id: "m", rawValue: 0.06, unit: "kW", status: "online", ...sensor }] as any,
      fetchedAt, now: 1_000_000,
    });
    it("zeigt den Bezug als Zählerstand und die Lieferung getrennt", () => {
      const live = run({ secondaryValue: "26", secondaryUnit: "kWh", totalConsumption: 800.4, totalDelivery: 26.093 });
      expect(live.energyKwh).toBe(800.4);
      expect(live.deliveryKwh).toBe(26.093);
    });
    it("gibt die Lieferung nicht als Bezug aus, wenn der Bezugswert fehlt", () => {
      const live = run({ secondaryValue: "26", secondaryUnit: "kWh", totalConsumption: null, totalDelivery: 26.093 });
      expect(live.energyKwh).toBeNull();
      expect(live.deliveryKwh).toBe(26.093);
    });
    it("liest bei Zählern mit nur einer Richtung den Gesamtwert, auch mit Tausenderpunkt", () => {
      const live = run({ secondaryValue: "1.234", secondaryUnit: "kWh" });
      expect(live.energyKwh).toBe(1234);
      expect(live.deliveryKwh).toBeNull();
    });
  });

  describe("Online-Stand für die Statistik", () => {
    it("nennt den Grund für offline", () => {
      const base = { bindings: { power_sensor_id: "p" }, sensors: [{ id: "p", rawValue: 1, unit: "kW", status: "online" }] as any };
      expect(resolveLoxoneChargePointLive({ ...base, fetchedAt: new Date(0).toISOString(), now: 11 * 60_000 }))
        .toMatchObject({ online: false, offlineReason: "stale" });
      expect(resolveLoxoneChargePointLive({
        bindings: { power_sensor_id: "p", heartbeat_ack_sensor_id: "h" },
        sensors: [...base.sensors, { id: "h", rawValue: 0 }] as any,
        storage: { heartbeat_mode: "counter" }, fetchedAt: new Date(1_000_000).toISOString(), now: 1_000_000,
      })).toMatchObject({ online: false, offlineReason: "heartbeat" });
    });
    it("speichert nur bei Änderung oder nach vier Minuten", () => {
      expect(shouldSaveOnlineState(true, true, 0, 60_000)).toBe(false);
      expect(shouldSaveOnlineState(true, false, 0, 60_000)).toBe(true);
      expect(shouldSaveOnlineState(true, true, 0, 4 * 60_000)).toBe(true);
      expect(shouldSaveOnlineState(null, false, NaN, 0)).toBe(true);
    });
  });
});


describe("ELMI connector A/B identity", () => {
  const input = {
    bindings: { power_kind: "grid", power_sensor_id: "grid" },
    fetchedAt: fresh, now,
    storage: { register_bindings: { cp_a_power_w: "a", cp_b_power_w: "b", cp_a_status: "as", cp_b_status: "bs" } },
    sensors: [{ id: "grid", rawValue: 1.5, unit: "kW" }, { id: "a", rawValue: 11000, unit: "W" }, { id: "b", rawValue: 0, unit: "W" }, { id: "as", rawValue: 3 }, { id: "bs", rawValue: 1 }],
  };
  it("shows A charging at 11 kW and B available at 0 kW, not the 1.5 kW grid power", () => {
    const live = resolveLoxoneChargePointLive(input);
    expect(live.connectors?.[1]).toEqual({ status: "charging", powerKw: 11 });
    expect(live.connectors?.[2]).toEqual({ status: "available", powerKw: 0 });
    expect(live.gridKw).toBe(1.5);
  });
  it("does not shift connector B into A when A has no assignment", () => {
    const live = resolveLoxoneChargePointLive({ ...input, storage: { register_bindings: { cp_b_power_w: "b", cp_b_status: "bs" } } });
    expect(live.connectors?.[1]).toBeUndefined();
    expect(live.connectors?.[2]?.powerKw).toBe(0);
  });
  it("does not invent scaling for unit-less non-zero register readings", () => {
    const live = resolveLoxoneChargePointLive({ ...input, sensors: input.sensors.map((s) => s.id === "a" ? { ...s, unit: "" } : s) });
    expect(live.connectors?.[1]?.powerKw).toBeNull();
  });
});


it("uses the explicitly confirmed kW unit for unit-less ELMI A/B outputs (10 means 10 kW)", () => {
  const live = resolveLoxoneChargePointLive({ bindings: { power_kind: "grid", power_sensor_id: "grid" }, fetchedAt: fresh, now,
    storage: { cp_power_unit: "kW", register_bindings: { cp_a_power_w: "a", cp_b_power_w: "b" } },
    sensors: [{ id: "grid", rawValue: 1.5, unit: "kW" }, { id: "a", rawValue: 10, unit: "" }, { id: "b", rawValue: 22, unit: "" }] });
  expect(live.connectors?.[1]?.powerKw).toBe(10);
  expect(live.connectors?.[2]?.powerKw).toBe(22);
  expect(live.powerKw).toBe(32);
});
