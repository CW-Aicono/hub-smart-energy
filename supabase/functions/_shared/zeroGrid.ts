import { fetchStoragePowerLimits, storageSetpointFactor } from "./elmiRegisterSettings.ts";
import { resolveMeterPower } from "./meterPower.ts";
import { effectiveSocPct } from "./storageSoc.ts";
import { backfillSetpointAck, diagnosticsFromSensors, fetchStorageSnapshot, limitingFactor, readMinGuardTrigger, resolveMinGuard, writeControlLog, type ControlLogEvent } from "./storageControlLog.ts";
import { berlinMinutesOfDay, toMiniserverSetpoint } from "./elmiAio.ts";
import { berlinWeekday, decideEms, EMS_LOCK_MS, EMS_VEHICLE_MAX_AGE_MS, normalizeChargePlan, normalizeSchedule, scheduleFromLegacy, stationGridKwFromSensors, vehicleChargingFromSensors, vehiclePowerKwFromSensors, type EmsSchedule } from "./storageEms.ts";
import { bookingNote, creditDeltaKwh, debitDeltaKwh, parseBooking, socCapKwh, type PvBooking } from "./pvCredit.ts";
import { sendSetpointWithRetry } from "./heartbeatReliability.ts";
import { sendLoxoneValue } from "./loxoneCommand.ts";
import { housePhasesFromSensors, stationCurrentDeviationA } from "./phaseLimit.ts";
import { fetchStationCurtailmentKw } from "./gridCurtailment.ts";
import { stationPhasesFromSensors } from "./staticLimit.ts";

const STORAGE_COLUMNS = "id, tenant_id, location_id, charge_point_id, device_template, register_bindings, min_setpoint_kw, setpoint_send_factor, heartbeat_mode, max_charge_kw, max_discharge_kw, current_soc_pct, soc_updated_at, last_setpoint_kw, setpoint_integration_id, setpoint_control_uuid, zero_ref_meter_id, zero_grid_enabled, zero_schedule_mode, zero_window_start, zero_window_end, zero_buffer_kw, min_soc_pct, heartbeat_enabled, heartbeat_control_uuid, has_battery, ems_charge_plan, ems_pv_surplus, ems_priority, station_limit_a, ems_margin_kw, ems_schedule, ems_pv_min_kw, ems_pv_buffer_kw, ems_pv_low_since, ems_last_mode, min_setpoint_guard_since, min_setpoint_confirmed_at, house_measure_mode, house_phase_bindings, ems_vehicle_charging, capacity_kwh, efficiency_pct, pv_credit_enabled, pv_credit_deduct_vehicle, pv_credit_last_booked_at, load_management_mode";

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Hausanschluss-Sicherung des Standorts (Standort des Speichers, sonst des Ladepunkts); wirft nie. */
// deno-lint-ignore no-explicit-any
export async function fetchHouseFuseA(admin: any, s: { tenant_id: string; location_id?: string | null; charge_point_id?: string | null }): Promise<number | null> {
  try {
    let locationId = s.location_id ?? null;
    if (!locationId && s.charge_point_id) {
      const { data } = await admin.from("charge_points").select("location_id").eq("id", s.charge_point_id).eq("tenant_id", s.tenant_id).maybeSingle();
      locationId = data?.location_id ?? null;
    }
    if (!locationId) return null;
    const { data } = await admin.from("locations").select("grid_fuse_a").eq("id", locationId).eq("tenant_id", s.tenant_id).maybeSingle();
    return num(data?.grid_fuse_a);
  } catch (e) {
    console.warn("[zero-grid] house fuse:", (e as Error).message);
    return null;
  }
}

/** Höchster Zeitabstand, bei dem Hausanschluss und Stationsleistung als dieselbe Miniserver-Lieferung gelten. */
const SAME_DELIVERY_MS = 1_000;

export interface PvBookingContext {
  now: Date;
  /** Netzleistung am Hausanschluss (+ Bezug); null = fehlt. */
  gridKw: number | null;
  /** Gemessene Netzleistung der Station aus dem frischen Snapshot; null = fehlt. */
  stationMeasuredKw: number | null;
  sameDelivery: boolean;
  vehicleCharging: boolean;
  vehicleKw: number | null;
  socPct: number | null;
}

/**
 * PV-Konto: bucht die Zeit seit der letzten Buchung (Einzahlung, Entnahme, Ablauf, Obergrenze) in einer
 * Datenbankfunktion mit Zeilensperre. In dieser Zeit galten die Betriebsart und der Sollwert des letzten Laufs.
 * Konto aus → undefined. Nicht lesbar → null (nur „Nullregelung nur mit PV-Strom“ geht dann in Ruhe). Wirft nie.
 */
// deno-lint-ignore no-explicit-any
export async function bookPvCredit(admin: any, s: any, c: PvBookingContext): Promise<PvBooking | null | undefined> {
  if (!s.pv_credit_enabled || s.has_battery === false) return undefined;
  try {
    const last = s.pv_credit_last_booked_at ? new Date(s.pv_credit_last_booked_at).getTime() : null;
    const elapsedS = last === null || !Number.isFinite(last) ? 0 : Math.max(0, (c.now.getTime() - last) / 1000);
    // Lädt ein Fahrzeug (jetzt oder im letzten Lauf), wird nichts gutgeschrieben.
    const vehicle = c.vehicleCharging || !!s.ems_vehicle_charging;
    const credit = creditDeltaKwh({
      mode: s.ems_last_mode, stationKw: c.stationMeasuredKw, houseGridKw: c.gridKw, sameDelivery: c.sameDelivery,
      vehicleCharging: vehicle, elapsedS, efficiencyPct: s.efficiency_pct,
    });
    const debit = debitDeltaKwh({
      stationKw: c.stationMeasuredKw, lastSetpointKw: Number(s.last_setpoint_kw ?? 0), elapsedS,
      deductVehicle: !!s.pv_credit_deduct_vehicle, vehicleKw: c.vehicleKw,
    });
    const { data, error } = await admin.rpc("book_storage_pv_credit", {
      p_storage_id: s.id,
      p_expected_last: s.pv_credit_last_booked_at ?? null,
      p_now: c.now.toISOString(),
      p_credit_kwh: credit,
      p_debit_kwh: debit,
      p_cap_kwh: socCapKwh({ socPct: c.socPct, minSocPct: Number(s.min_soc_pct ?? 5), capacityKwh: s.capacity_kwh }),
    });
    if (error) throw error;
    return parseBooking(data);
  } catch (e) {
    console.warn("[pv-credit] booking:", (e as Error).message);
    return null;
  }
}

/**
 * Wochenplan des Speichers. Ohne gespeicherten Plan (vor der Übernahme) gilt die Umrechnung der alten Einstellungen.
 */
// deno-lint-ignore no-explicit-any
export function storageSchedule(s: any): EmsSchedule {
  return normalizeSchedule(s.ems_schedule) ?? scheduleFromLegacy({
    hasBattery: s.has_battery !== false,
    zeroEnabled: s.zero_grid_enabled !== false,
    zeroScheduleMode: s.zero_schedule_mode === "window" ? "window" : "always",
    zeroWindowStart: String(s.zero_window_start ?? "22:00"),
    zeroWindowEnd: String(s.zero_window_end ?? "08:00"),
    plan: normalizeChargePlan(s.ems_charge_plan),
    pvSurplus: !!s.ems_pv_surplus,
  });
}

/**
 * Regellauf für Speicher/Stationen in Automatik (control_mode = 'zero_grid', z. B. ELMI AiO 360).
 * Eine gemeinsame Entscheidung (storageEms.ts) bestimmt den Wert für Register 1200:
 * Leistungsbegrenzung, ladendes Fahrzeug, Betriebsart des Wochenplans (Batterie laden, Nullregelung, PV-Überschuss, Ruhe).
 * Je Speicher läuft immer nur ein Regellauf (Sperre) – genau ein Schreiber für 1200.
 */
// deno-lint-ignore no-explicit-any
export async function runZeroGridStorages(admin: any, now = new Date(), opts: { storageId?: string; event?: ControlLogEvent } = {}): Promise<any[]> {
  let q = admin
    .from("energy_storages")
    .select(STORAGE_COLUMNS)
    .eq("control_mode", "zero_grid")
    .eq("status", "active");
  // Einzelner Speicher: sofortiger Regellauf beim Umschalten auf Automatik oder nach Fahrzeugwechsel.
  if (opts.storageId) q = q.eq("id", opts.storageId);
  const { data: storages, error } = await q;
  if (error) throw error;

  // deno-lint-ignore no-explicit-any
  const results: any[] = [];
  for (const s of storages ?? []) {
    const event = opts.event ?? "run";
    let locked = false;
    try {
      if (!s.setpoint_integration_id || !s.setpoint_control_uuid) {
        await admin.from("energy_storages").update({
          zero_last_state: "not_configured", last_setpoint_error: "Miniserver oder Sollwert-Eingang fehlt",
          last_setpoint_at: now.toISOString(),
        }).eq("id", s.id);
        results.push({ storage_id: s.id, state: "not_configured" });
        await writeControlLog(admin, s, {
          event, state: "not_configured", prevSetpointKw: Number(s.last_setpoint_kw ?? 0), setpointKw: null, sentRaw: null,
          sendError: "Miniserver oder Sollwert-Eingang fehlt",
        }, now);
        continue;
      }

      // Sperre: läuft bereits ein Regellauf für diesen Speicher, wird dieser übersprungen.
      const { data: lock, error: lockErr } = await admin.from("energy_storages")
        .update({ ems_lock_until: new Date(now.getTime() + EMS_LOCK_MS).toISOString() })
        .eq("id", s.id)
        .or(`ems_lock_until.is.null,ems_lock_until.lt.${now.toISOString()}`)
        .select("id");
      if (lockErr) throw lockErr;
      if (!lock?.length) {
        results.push({ storage_id: s.id, state: "locked" });
        await writeControlLog(admin, s, { event, state: "locked", prevSetpointKw: Number(s.last_setpoint_kw ?? 0), setpointKw: null, sentRaw: null }, now);
        continue;
      }
      locked = true;

      const patch: Record<string, unknown> = {};
      // Heartbeat-Freigabe bei jedem Lauf bestätigen, damit Miniserver und Einstellung übereinstimmen.
      // Nur bei „Freigabe“: Impuls und Zähler sendet der Heartbeat-Takt alle 10 s selbst.
      if (s.heartbeat_control_uuid && s.heartbeat_mode === "enable") {
        patch.heartbeat_last_error = await sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, s.heartbeat_enabled ? 1 : 0);
        if (!patch.heartbeat_last_error) patch.heartbeat_last_sent_at = now.toISOString();
      }

      // Statisches Lastmanagement: kein Zähler am Hausanschluss – ein noch gespeicherter Referenzzähler wird nicht gelesen.
      const isStatic = s.load_management_mode === "static";
      const reference = s.zero_ref_meter_id && !isStatic ? await resolveMeterPower(admin, s.zero_ref_meter_id) : null;
      const gridKw = reference?.kw ?? null;
      const current = Number(s.last_setpoint_kw ?? 0);
      const limits = await fetchStoragePowerLimits(admin, s, now);
      // Fehlender oder über 15 Minuten alter Ladestand gilt als unbekannt.
      const socPct = effectiveSocPct(s.current_soc_pct, s.soc_updated_at, now);
      // Fahrzeugstatus aus dem letzten Miniserver-Snapshot; ein alter Snapshot gilt als „kein Fahrzeug“.
      const before = await fetchStorageSnapshot(admin, s);
      const snapshotFresh = !!before.fetchedAt && now.getTime() - new Date(before.fetchedAt).getTime() <= EMS_VEHICLE_MAX_AGE_MS;
      const vehicleCharging = snapshotFresh && vehicleChargingFromSensors(s.register_bindings, before.sensors);
      const houseFuseA = await fetchHouseFuseA(admin, s);
      // § 14a: eine aktive Abregelung des Netzbetreibers begrenzt den Netzbezug der Station.
      const curtailmentKw = await fetchStationCurtailmentKw(admin, s, now);
      // Gemessene Stationsleistung (1070/1072) nur aus derselben Lieferung wie der Hausanschluss; sonst rechnet der Regler mit dem letzten Sollwert.
      const sameDelivery = snapshotFresh && reference?.source === "snapshot" && !!reference.measuredAt
        && Math.abs(new Date(reference.measuredAt).getTime() - new Date(before.fetchedAt as string).getTime()) <= SAME_DELIVERY_MS;
      const stationMeasuredKw = snapshotFresh ? stationGridKwFromSensors(s.register_bindings, before.sensors) : null;
      // Einzelphasen-Messung: Werte L1–L3 aus derselben frischen Lieferung; ein alter Snapshot zählt als „fehlt“ (Rückfall auf die Gesamtleistung).
      const housePhases = s.house_measure_mode === "phase" && !isStatic
        ? (snapshotFresh ? housePhasesFromSensors(s.house_phase_bindings, s.register_bindings, before.sensors) : null)
        : undefined;
      // Statisch nach L1/L2/L3: Ströme und Spannungen der Station (1030–1040); ein alter Snapshot zählt als „fehlt“.
      const stationPhases = isStatic && s.house_measure_mode === "phase"
        ? (snapshotFresh ? stationPhasesFromSensors(s.register_bindings, before.sensors) : null)
        : undefined;
      const pvLowSince = s.ems_pv_low_since ? new Date(s.ems_pv_low_since).getTime() : null;

      // Regelverlauf des vorherigen Sollwerts ergänzen (Rückmeldung 1078, Reaktion der Station) – der ist längst gesendet.
      await backfillSetpointAck(admin, s.id, diagnosticsFromSensors(s.register_bindings, before.sensors, before.fetchedAt));
      // Einzige Wirkung des Regelverlaufs auf die Regelung: Schutz bei wiederholter Abweichung beim Entladen.
      // Nicht lesbar (null) → der Regler läuft normal weiter, der Schutz behält seinen Zustand.
      const storedMinKw = Number(s.min_setpoint_kw ?? 5);
      const guardTrigger = s.min_setpoint_guard_since || storedMinKw >= 5 ? null : await readMinGuardTrigger(admin, s.id, s.min_setpoint_confirmed_at);
      const guard = resolveMinGuard({ minKw: storedMinKw, guardSince: s.min_setpoint_guard_since, trigger: guardTrigger, nowIso: now.toISOString() });
      if (guard.started) patch.min_setpoint_guard_since = guard.guardSince;

      // PV-Konto: Zeit seit der letzten Buchung buchen; der neue Stand gilt für diese Entscheidung.
      const pv = await bookPvCredit(admin, s, {
        now, gridKw, stationMeasuredKw, sameDelivery, vehicleCharging,
        vehicleKw: snapshotFresh ? vehiclePowerKwFromSensors(s.register_bindings, before.sensors) : null, socPct,
      });

      const calc = {
        gridKw,
        currentSetpointKw: current,
        bufferKw: Number(s.zero_buffer_kw ?? 0),
        minKw: guard.minKw,
        maxChargeKw: limits.maxChargeKw,
        maxDischargeKw: limits.maxDischargeKw,
        socPct,
        minSocPct: Number(s.min_soc_pct ?? 5),
      };
      const decision = decideEms({
        ...calc,
        // Statisch zählt der frische Wert der Station selbst (es gibt keinen Zähler, mit dem er zusammenpassen müsste).
        stationMeasuredKw: isStatic ? stationMeasuredKw : sameDelivery ? stationMeasuredKw : null,
        loadMode: isStatic ? "static" : "dynamic",
        stationPhases,
        housePhases,
        schedule: storageSchedule(s),
        pvBufferKw: Number(s.ems_pv_buffer_kw ?? s.zero_buffer_kw ?? 0),
        pvMinKw: Number(s.ems_pv_min_kw ?? 5),
        pvCharging: s.ems_last_mode === "pv_surplus" && current > 0,
        pvLowSinceMs: Number.isFinite(pvLowSince as number) ? pvLowSince : null,
        nowMs: now.getTime(),
        nowMinutes: berlinMinutesOfDay(now),
        weekday: berlinWeekday(now),
        heartbeatOk: !s.heartbeat_control_uuid || !!s.heartbeat_enabled,
        hasBattery: s.has_battery !== false,
        vehicleCharging,
        priority: s.ems_priority === "vehicle" ? "vehicle" : "storage",
        houseFuseA,
        stationLimitA: num(s.station_limit_a),
        marginKw: Number(s.ems_margin_kw ?? 2),
        curtailmentKw,
        pvCreditKwh: pv ? pv.balanceKwh : null,
      });
      const { setpointKw, state } = decision;

      const sentRaw = toMiniserverSetpoint(setpointKw, storageSetpointFactor(s));
      const sendError = await sendSetpointWithRetry(() => sendLoxoneValue(s.setpoint_integration_id, s.setpoint_control_uuid, sentRaw));
      await admin.from("energy_storages").update({
        ...patch,
        last_setpoint_kw: sendError ? current : setpointKw,
        last_setpoint_at: now.toISOString(),
        last_setpoint_error: sendError,
        zero_last_state: sendError ? "error" : state,
        ems_last_mode: decision.mode,
        ems_pv_low_since: decision.pvLowSinceMs === null ? null : new Date(decision.pvLowSinceMs).toISOString(),
        ems_vehicle_charging: vehicleCharging,
        ems_lock_until: null,
      }).eq("id", s.id);
      locked = false;
      results.push({ storage_id: s.id, state: sendError ? "error" : state, setpoint_kw: setpointKw, mode: decision.mode });

      // Regelverlauf: erst nach Versand und Speicherung; Fehler hier ändern nichts am Ablauf.
      const after = await fetchStorageSnapshot(admin, s);
      const diagnostics = diagnosticsFromSensors(s.register_bindings, after.sensors, after.fetchedAt);
      await writeControlLog(admin, s, {
        event, state: sendError ? "error" : state, reference, prevSetpointKw: current, setpointKw, sentRaw,
        limiting: decision.limiting ?? ((decision.mode === "zero_grid" || decision.mode === "pv_zero_grid") && state === "active" ? limitingFactor({ ...calc, stationKw: decision.stationKw }) : null),
        mode: decision.mode, vehicleCharging, capKw: decision.capKw,
        stationGridKw: stationMeasuredKw, stationSource: decision.stationSource,
        pvSurplusKw: decision.pvSurplusKw, pvMinKw: decision.mode === "pv_surplus" ? Number(s.ems_pv_min_kw ?? 5) : null,
        maxChargeKw: limits.maxChargeKw, maxDischargeKw: limits.maxDischargeKw, socPct, sendError, diagnostics,
        minGuard: guard.minKw !== storedMinKw,
        phase: decision.phase,
        loadMode: isStatic ? "static" : "dynamic", staticStatus: decision.staticStatus,
        // Nur Anzeige: Abweichung der Stationsströme (1030–1034) von der Stationsleistung; ändert den Sollwert nie.
        stationCurrentDevA: snapshotFresh ? stationCurrentDeviationA(s.register_bindings, before.sensors, stationMeasuredKw) : null,
        ...(pv === undefined ? {} : {
          pvCreditKwh: pv?.balanceKwh ?? null,
          pvCreditDeltaKwh: pv?.booked ? Math.round((pv.creditedKwh - pv.withdrawnKwh - pv.expiredKwh - pv.cappedKwh) * 10000) / 10000 : pv ? 0 : null,
          pvCreditNote: bookingNote(pv),
        }),
      }, now);
    } catch (e) {
      console.error(`[zero-grid] storage ${s.id}:`, (e as Error).message);
      results.push({ storage_id: s.id, state: "error" });
      if (locked) {
        try { await admin.from("energy_storages").update({ ems_lock_until: null }).eq("id", s.id); } catch { /* Sperre läuft von selbst ab */ }
      }
    }
  }
  return results;
}
