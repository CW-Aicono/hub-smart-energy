import {
  activeScheduleMode, normalizeChargePlan, normalizeSchedule, scheduleForBattery, scheduleFromLegacy,
  type EmsPriority, type EmsSchedule, type EmsSettings, type ScheduleMode, type ScheduleWindow,
} from "../../supabase/functions/_shared/storageEms";
import { MIN_SOC_CEIL_PCT, MIN_SOC_FLOOR_PCT, minPowerConfirmed, type StationSetupInput } from "../../supabase/functions/_shared/stationSetup";
import { PHASE_BINDING_KEYS, type HouseMeasureMode, type HousePhaseBindings, type PhaseBindingKey } from "../../supabase/functions/_shared/phaseLimit";
import type { PvCreditSettings } from "../../supabase/functions/_shared/pvCredit";
import { needsHouseMeter, type LoadManagementMode } from "../../supabase/functions/_shared/staticLimit";
import type { LoxoneSourceValue } from "@/components/charging/LoxoneSourceFields";

/** Zeitfenster im Formular: Leistung und Ziel-Ladestand als Eingabetext. */
export interface FormWindow extends Omit<ScheduleWindow, "power_kw" | "target_soc_pct"> {
  power_kw: string;
  target_soc_pct: string;
}
export interface FormSchedule {
  default_mode: ScheduleMode;
  windows: FormWindow[];
}

/** Formular der Stations-Einrichtung (ELMI über Modbus): alle Schritte der Seite in einem Zustand. */
export interface StationSetupForm {
  source: "ocpp" | "loxone";
  lx: LoxoneSourceValue;
  setpointControlUuid: string;
  heartbeatControlUuid: string;
  heartbeatMode: "pulse" | "counter" | "enable";
  houseFuseA: string;
  stationLimitA: string;
  marginKw: string;
  refMeterId: string;
  hasBattery: boolean;
  priority: EmsPriority;
  /** Wochenplan: Grundeinstellung und Zeitfenster mit je einer Betriebsart. */
  schedule: FormSchedule;
  /** PV-Überschuss: eigener Puffer und Mindest-Überschuss für den Start. */
  pvBufferKw: string;
  pvMinKw: string;
  /** Puffer der Nullregelung. */
  zeroBufferKw: string;
  minSocPct: string;
  /** Mindestleistung der Station in kW (Laden und Entladen). */
  minSetpointKw: string;
  /** Unter 5 kW: „In der ELMI ist derselbe Wert eingestellt“. */
  minConfirmed: boolean;
  registerBindings: Record<string, string>;
  /** Lastmanagement: dynamisch (mit Zähler am Hausanschluss) oder statisch (fester Höchstwert ohne Messgerät). */
  loadMode: LoadManagementMode;
  /** Messung am Hausanschluss: Gesamtleistung oder Einzelphasen L1/L2/L3. */
  houseMeasureMode: HouseMeasureMode;
  housePhase: Record<PhaseBindingKey, string>;
  /** Akkukapazität in kWh und Wirkungsgrad Hin und Rück in Prozent (Punkt „Batteriespeicher“). */
  capacityKwh: string;
  efficiencyPct: string;
  /** PV-Konto: PV-Strom im Akku wird als Guthaben mitgezählt. */
  pvCreditEnabled: boolean;
  /** Gültigkeit jeder Einzahlung: bis verbraucht oder eine Zahl von Stunden. */
  pvValidityMode: "until_used" | "hours";
  pvValidityHours: string;
  /** Fahrzeugladung aus dem Akku vom PV-Konto abziehen. */
  pvDeductVehicle: boolean;
}

/** PV-Konto, Kapazität und Wirkungsgrad aus dem Formular – so werden sie geprüft und gespeichert. */
export function pvCreditSettings(f: Pick<StationSetupForm, "capacityKwh" | "efficiencyPct" | "pvCreditEnabled" | "pvValidityMode" | "pvValidityHours">): PvCreditSettings {
  const hours = parseDe(f.pvValidityHours);
  return {
    enabled: f.pvCreditEnabled,
    // Leeres Stundenfeld bei „läuft ab nach“ ist ungültig (NaN), nicht „bis verbraucht“.
    validityHours: f.pvValidityMode === "hours" ? (hours ?? Number.NaN) : null,
    capacityKwh: f.capacityKwh.trim() === "" ? null : (parseDe(f.capacityKwh) ?? Number.NaN),
    efficiencyPct: parseDe(f.efficiencyPct),
  };
}

/** Zuordnung ohne leere Felder – so wird sie gespeichert und geprüft. */
export const housePhaseBindings = (f: Pick<StationSetupForm, "housePhase">): HousePhaseBindings =>
  Object.fromEntries(PHASE_BINDING_KEYS.filter((k) => f.housePhase[k]).map((k) => [k, f.housePhase[k]]));

/** Was die Prüfung der Mindestleistung neben dem Formular braucht: Grenzen der ELMI und der gespeicherte Stand. */
export interface MinPowerContext {
  /** Kleinerer der Werte aus Register 1074 und 1076; null = derzeit nicht verfügbar. */
  limitKw: number | null;
  storedMinKw: number | string | null | undefined;
  confirmedAt: string | null | undefined;
  guardSince: string | null | undefined;
}

/** Zahl aus einer Eingabe im deutschen Format; leer oder ungültig = null. */
export const parseDe = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const de = (v: unknown, fallback = ""): string => (v == null || v === "" ? fallback : String(v).replace(".", ","));

export const toFormSchedule = (s: EmsSchedule): FormSchedule => ({
  default_mode: s.default_mode,
  windows: s.windows.map((w) => ({ ...w, power_kw: de(w.power_kw), target_soc_pct: String(w.target_soc_pct) })),
});
export const fromFormSchedule = (s: FormSchedule): EmsSchedule => ({
  default_mode: s.default_mode,
  windows: s.windows.map((w) => ({ ...w, power_kw: parseDe(w.power_kw), target_soc_pct: parseDe(w.target_soc_pct) ?? 100 })),
});

/** Neues Zeitfenster: die Betriebsart wird in der Zeile direkt gewählt. */
export const newFormWindow = (hasBattery: boolean): FormWindow => ({
  start: "10:00", end: "14:00", days: [], mode: hasBattery ? "grid_charge" : "pv_surplus", power_mode: "max", power_kw: "", target_soc_pct: "100",
});

/** Gespeicherter Wochenplan; ohne ihn (vor der Übernahme) die Umrechnung der alten Einstellungen. */
export function storedSchedule(storage: Record<string, any> | null): EmsSchedule {
  const hasBattery = storage?.has_battery !== false;
  const schedule = normalizeSchedule(storage?.ems_schedule) ?? scheduleFromLegacy({
    hasBattery,
    zeroEnabled: storage?.zero_grid_enabled !== false,
    zeroScheduleMode: storage?.zero_schedule_mode === "window" ? "window" : "always",
    zeroWindowStart: String(storage?.zero_window_start ?? "22:00"),
    zeroWindowEnd: String(storage?.zero_window_end ?? "08:00"),
    plan: normalizeChargePlan(storage?.ems_charge_plan),
    pvSurplus: !!storage?.ems_pv_surplus,
  });
  return scheduleForBattery(schedule, hasBattery);
}

type CpRow = { data_source?: string | null; loxone_integration_id?: string | null; loxone_bindings?: Record<string, string> | null };

export function buildStationSetupForm(cp: CpRow, storage: Record<string, any> | null, houseFuseA: number | null): StationSetupForm {
  const b = cp.loxone_bindings ?? {};
  const mode = storage?.heartbeat_mode;
  return {
    source: cp.data_source === "loxone" ? "loxone" : "ocpp",
    lx: {
      integrationId: cp.loxone_integration_id ?? storage?.setpoint_integration_id ?? "",
      powerSensorId: b.power_sensor_id ?? "", energySensorId: b.energy_sensor_id ?? "", powerKind: b.power_kind ?? "charging",
      vehiclePowerSensorId: b.vehicle_power_sensor_id ?? "", vehicleStatusSensorId: b.vehicle_status_sensor_id ?? "",
      chargingValues: b.charging_values ?? "", connectedValues: b.connected_values ?? "", heartbeatAckSensorId: b.heartbeat_ack_sensor_id ?? "",
    },
    setpointControlUuid: storage?.setpoint_control_uuid ?? "",
    heartbeatControlUuid: storage?.heartbeat_control_uuid ?? "",
    // Register 1204 der ELMI muss sich laufend ändern: neue Stationen starten mit „Zähler“.
    heartbeatMode: mode === "pulse" || mode === "enable" || mode === "counter" ? mode : "counter",
    houseFuseA: de(houseFuseA),
    stationLimitA: de(storage?.station_limit_a),
    marginKw: de(storage?.ems_margin_kw, "2"),
    refMeterId: storage?.zero_ref_meter_id ?? "",
    hasBattery: storage?.has_battery !== false,
    priority: storage?.ems_priority === "vehicle" ? "vehicle" : "storage",
    schedule: toFormSchedule(storedSchedule(storage)),
    pvBufferKw: de(storage?.ems_pv_buffer_kw ?? storage?.zero_buffer_kw, "0,5"),
    pvMinKw: de(storage?.ems_pv_min_kw, "5"),
    zeroBufferKw: de(storage?.zero_buffer_kw, "0,5"),
    minSocPct: de(storage?.min_soc_pct, String(MIN_SOC_FLOOR_PCT)),
    minSetpointKw: de(storage?.min_setpoint_kw, "5"),
    minConfirmed: false,
    registerBindings: Object.fromEntries(Object.entries(storage?.register_bindings ?? {}).filter(([, v]) => typeof v === "string" && v)) as Record<string, string>,
    loadMode: storage?.load_management_mode === "static" ? "static" : "dynamic",
    houseMeasureMode: storage?.house_measure_mode === "phase" ? "phase" : "total",
    housePhase: Object.fromEntries(PHASE_BINDING_KEYS.map((k) => [k, typeof storage?.house_phase_bindings?.[k] === "string" ? storage.house_phase_bindings[k] : ""])) as Record<PhaseBindingKey, string>,
    capacityKwh: Number(storage?.capacity_kwh ?? 0) > 0 ? de(storage?.capacity_kwh) : "",
    efficiencyPct: de(storage?.efficiency_pct, "90"),
    pvCreditEnabled: storage?.pv_credit_enabled === true,
    pvValidityMode: storage?.pv_credit_validity_hours != null ? "hours" : "until_used",
    pvValidityHours: de(storage?.pv_credit_validity_hours, "24"),
    pvDeductVehicle: storage?.pv_credit_deduct_vehicle === true,
  };
}

/** Schalter „Station hat einen Batteriespeicher“: der Wochenplan behält nur die Betriebsarten, die dazu passen. */
export function withBattery(f: StationSetupForm, hasBattery: boolean): StationSetupForm {
  return { ...f, hasBattery, schedule: toFormSchedule(scheduleForBattery(fromFormSchedule(f.schedule), hasBattery)) };
}

/**
 * Umschalten auf statisches Lastmanagement: Zeitfenster mit Betriebsarten, die einen Messwert am Hausanschluss brauchen,
 * entfallen, das PV-Konto geht aus, und ohne Speicher gilt außerhalb der Zeitfenster „Maximale Netzleistung“.
 */
export function withLoadMode(f: StationSetupForm, loadMode: LoadManagementMode): StationSetupForm {
  if (loadMode !== "static") return { ...f, loadMode };
  return {
    ...f, loadMode, pvCreditEnabled: false,
    schedule: {
      default_mode: needsHouseMeter(f.schedule.default_mode) ? (f.hasBattery ? "idle" : "grid_max") : f.schedule.default_mode,
      windows: f.schedule.windows.filter((w) => !needsHouseMeter(w.mode)),
    },
  };
}

/** Einstellungen des Energiemanagements; ohne Speicher gibt es keine Vorrangwahl. */
export function stationSetupEms(f: StationSetupForm, min?: MinPowerContext): EmsSettings {
  const schedule = fromFormSchedule(f.schedule);
  const minKw = parseDe(f.minSetpointKw);
  return {
    // Mindestleistung nur mit Speicher; ohne Angaben zum gespeicherten Stand zählt allein das Häkchen.
    ...(f.hasBattery ? {
      minKw, minLimitKw: min?.limitKw ?? null,
      minConfirmed: minPowerConfirmed({ minKw, checked: f.minConfirmed, storedMinKw: min?.storedMinKw, storedConfirmedAt: min?.confirmedAt, guardSince: min?.guardSince }),
    } : {}),
    hasBattery: f.hasBattery,
    houseFuseA: parseDe(f.houseFuseA),
    stationLimitA: parseDe(f.stationLimitA),
    marginKw: parseDe(f.marginKw) ?? 0,
    // Mit Speicher gilt außerhalb der Zeitfenster immer „Ruhe“ – auch wenn bisher etwas anderes gespeichert war.
    schedule: f.hasBattery ? { ...schedule, default_mode: "idle" } : schedule,
    priority: f.hasBattery ? f.priority : "storage",
    pvBufferKw: parseDe(f.pvBufferKw),
    pvMinKw: parseDe(f.pvMinKw),
    houseMeasureMode: f.houseMeasureMode,
    housePhaseBindings: housePhaseBindings(f),
    loadMode: f.loadMode,
    ...(f.hasBattery ? { pvCredit: pvCreditSettings(f) } : {}),
  };
}

export function stationSetupInput(f: StationSetupForm, hasLocation: boolean, min?: MinPowerContext): StationSetupInput {
  return {
    source: f.source, integrationId: f.lx.integrationId || null, setpointControlUuid: f.setpointControlUuid.trim() || null,
    refMeterId: f.refMeterId || null, zeroBufferKw: parseDe(f.zeroBufferKw),
    hasLocation, minSocPct: parseDe(f.minSocPct), ems: stationSetupEms(f, min),
  };
}

/** Anfrage an `storage-control` (`station_setup`): der Server prüft dieselben Regeln und speichert alles zusammen. */
export function stationSetupBody(chargePointId: string, f: StationSetupForm) {
  const ems = stationSetupEms(f);
  const lx = f.lx;
  const status = lx.vehicleStatusSensorId;
  return {
    action: "station_setup" as const,
    chargePointId,
    source: f.source,
    integrationId: lx.integrationId || null,
    bindings: {
      ...(lx.powerSensorId ? { power_sensor_id: lx.powerSensorId } : {}),
      ...(lx.energySensorId ? { energy_sensor_id: lx.energySensorId } : {}),
      ...(lx.powerKind === "grid" ? { power_kind: "grid" as const } : {}),
      ...(lx.vehiclePowerSensorId ? { vehicle_power_sensor_id: lx.vehiclePowerSensorId } : {}),
      ...(status ? { vehicle_status_sensor_id: status } : {}),
      ...(status && lx.chargingValues?.trim() ? { charging_values: lx.chargingValues.trim().slice(0, 100) } : {}),
      ...(status && lx.connectedValues?.trim() ? { connected_values: lx.connectedValues.trim().slice(0, 100) } : {}),
      ...(lx.heartbeatAckSensorId ? { heartbeat_ack_sensor_id: lx.heartbeatAckSensorId } : {}),
    },
    setpointControlUuid: f.setpointControlUuid.trim() || null,
    heartbeatControlUuid: f.heartbeatControlUuid.trim() || null,
    heartbeatMode: f.heartbeatMode,
    refMeterId: f.refMeterId || null,
    zeroBufferKw: Math.max(0, parseDe(f.zeroBufferKw) ?? 0),
    minSocPct: Math.min(MIN_SOC_CEIL_PCT, Math.max(MIN_SOC_FLOOR_PCT, parseDe(f.minSocPct) ?? MIN_SOC_FLOOR_PCT)),
    registerBindings: f.registerBindings,
    hasBattery: ems.hasBattery, houseFuseA: ems.houseFuseA, stationLimitA: ems.stationLimitA, marginKw: ems.marginKw, priority: ems.priority,
    schedule: ems.schedule,
    // Ohne PV-Überschuss im Plan sind die Felder ausgeblendet: dann die gespeicherten bzw. Standardwerte senden.
    pvBufferKw: Math.max(0, ems.pvBufferKw ?? 0),
    pvMinKw: ems.pvMinKw ?? 5,
    ...(f.hasBattery ? { minSetpointKw: ems.minKw ?? null, minConfirmed: f.minConfirmed } : {}),
    houseMeasureMode: f.houseMeasureMode,
    housePhaseBindings: housePhaseBindings(f),
    loadManagementMode: f.loadMode,
    ...(f.hasBattery && ems.pvCredit ? { pvCredit: {
      enabled: ems.pvCredit.enabled, validityHours: ems.pvCredit.validityHours, deductVehicle: f.pvDeductVehicle,
      capacityKwh: ems.pvCredit.capacityKwh, efficiencyPct: ems.pvCredit.efficiencyPct ?? 90,
    } } : {}),
  };
}

/** Tagesübersicht: Minutenbereiche je Betriebsart für einen Wochentag – Zeitfenster und Grundeinstellung in der übrigen Zeit. */
export function scheduleDayRows(schedule: EmsSchedule, weekday: number): Partial<Record<ScheduleMode, Array<[number, number]>>> {
  const rows: Partial<Record<ScheduleMode, Array<[number, number]>>> = {};
  let from = 0;
  let mode = activeScheduleMode(schedule, 0, weekday).mode;
  for (let m = 1; m <= 1440; m++) {
    const next = m < 1440 ? activeScheduleMode(schedule, m, weekday).mode : null;
    if (next === mode) continue;
    (rows[mode] ??= []).push([from, m]);
    from = m;
    if (next) mode = next;
  }
  return rows;
}
