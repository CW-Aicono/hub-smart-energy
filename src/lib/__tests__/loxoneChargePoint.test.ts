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
  });
});
