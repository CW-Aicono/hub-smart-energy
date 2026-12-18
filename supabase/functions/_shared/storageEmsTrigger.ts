import { resolveMeterPower } from "./meterPower.ts";
import { fetchStationCurtailmentKw } from "./gridCurtailment.ts";
import { availableGridKw, needsFastRun, stationGridKwFromSensors, stationPower, vehicleChargingFromSensors } from "./storageEms.ts";
import type { LoxoneSensorValue } from "./loxoneChargePointLive.ts";
import { fetchHouseFuseA, runZeroGridStorages } from "./zeroGrid.ts";
import { housePhasesFromSensors } from "./phaseLimit.ts";
import { stationPhasesFromSensors } from "./staticLimit.ts";

/**
 * Schnelle Reaktion: nach jeder Messwert-Lieferung des Miniservers prüfen, ob ein Anschluss
 * auf „lädt“ gewechselt hat (oder zurück) oder der Hausanschluss über der Grenze liegt.
 * Dann sofort ein Regellauf für diesen Speicher – derselbe Regler, dieselbe Sperre. Wirft nie.
 */
// deno-lint-ignore no-explicit-any
export async function triggerFastEmsRuns(admin: any, locationIntegrationId: string, sensors: LoxoneSensorValue[], now = new Date()): Promise<void> {
  try {
    const { data: storages } = await admin.from("energy_storages")
      .select("id, tenant_id, location_id, charge_point_id, register_bindings, last_setpoint_kw, zero_ref_meter_id, station_limit_a, ems_margin_kw, ems_vehicle_charging, house_measure_mode, house_phase_bindings, load_management_mode")
      .eq("setpoint_integration_id", locationIntegrationId)
      .eq("control_mode", "zero_grid")
      .eq("status", "active");
    for (const s of storages ?? []) {
      const vehicleCharging = vehicleChargingFromSensors(s.register_bindings, sensors);
      const lastSetpointKw = Number(s.last_setpoint_kw ?? 0);
      let cap = null;
      // Grenzprüfung nur, wenn gerade Netzleistung zur Station fließt.
      if (lastSetpointKw > 0 && s.station_limit_a && s.load_management_mode === "static") {
        // Statisch: dieselbe Rechnung wie im Regler, nur mit den Werten der Station aus dieser Lieferung.
        cap = availableGridKw({ houseFuseA: await fetchHouseFuseA(admin, s), stationLimitA: Number(s.station_limit_a), marginKw: Number(s.ems_margin_kw ?? 2),
          gridKw: null, currentSetpointKw: lastSetpointKw, loadMode: "static",
          stationMeasuredKw: stationGridKwFromSensors(s.register_bindings, sensors),
          stationPhases: s.house_measure_mode === "phase" ? stationPhasesFromSensors(s.register_bindings, sensors) : undefined,
          curtailmentKw: await fetchStationCurtailmentKw(admin, s, now) });
      } else if (lastSetpointKw > 0 && s.station_limit_a && s.zero_ref_meter_id) {
        const houseFuseA = await fetchHouseFuseA(admin, s);
        const reference = houseFuseA ? await resolveMeterPower(admin, s.zero_ref_meter_id) : null;
        if (reference && reference.kw !== null) {
          cap = availableGridKw({ houseFuseA, stationLimitA: Number(s.station_limit_a), marginKw: Number(s.ems_margin_kw ?? 2), gridKw: reference.kw, currentSetpointKw: lastSetpointKw,
            // Die Sensoren stammen aus der Lieferung, die diesen Lauf ausgelöst hat – nur mit einem Zählerwert aus dem Snapshot vergleichbar.
            stationKw: reference.source === "snapshot" ? stationPower({ measuredKw: stationGridKwFromSensors(s.register_bindings, sensors), lastSetpointKw }).kw : lastSetpointKw,
            // Einzelphasen-Messung: dieselbe Rechnung wie im Regler, mit den Werten dieser Lieferung.
            housePhases: s.house_measure_mode === "phase" ? housePhasesFromSensors(s.house_phase_bindings, s.register_bindings, sensors) : undefined,
            // § 14a: dieselbe Grenze wie im Regler.
            curtailmentKw: await fetchStationCurtailmentKw(admin, s, now) });
        }
      }
      const reason = needsFastRun({ vehicleCharging, storedVehicleCharging: s.ems_vehicle_charging, lastSetpointKw, cap });
      if (!reason) continue;
      console.log(`[ems-fast] storage ${s.id}: ${reason}`);
      await runZeroGridStorages(admin, now, { storageId: s.id, event: "fast" });
    }
  } catch (e) {
    console.warn("[ems-fast]", (e as Error).message);
  }
}
