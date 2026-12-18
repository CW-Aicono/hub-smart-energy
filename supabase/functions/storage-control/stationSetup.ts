import { z } from "https://esm.sh/zod@3.23.8";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { canAdminTenant, jsonResponse, type Caller } from "../_shared/authz.ts";
import { EMS_MAX_WINDOWS, normalizeSchedule, type EmsSchedule } from "../_shared/storageEms.ts";
import { minPowerConfirmed, validateStationSetup } from "../_shared/stationSetup.ts";
import { PHASE_BINDING_KEYS, type PhaseBindingKey } from "../_shared/phaseLimit.ts";
import { fetchStoragePowerLimitsOrNull, minPowerLimitKw } from "../_shared/elmiRegisterSettings.ts";
import { isElmiTemplate } from "../_shared/stationTemplates.ts";

const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const sensorId = z.string().trim().max(100);

const MODE = z.enum(["grid_charge", "zero_grid", "pv_zero_grid", "pv_surplus", "idle", "grid_max"]);

/** Wochenplan: Grundeinstellung und Zeitfenster mit je einer Betriebsart. */
export const ScheduleBody = z.object({
  default_mode: MODE,
  windows: z.array(z.object({
    start: TIME, end: TIME, days: z.array(z.number().int().min(1).max(7)).max(7).optional(),
    mode: MODE,
    power_mode: z.enum(["fixed", "max"]).default("fixed"),
    power_kw: z.number().finite().min(0).max(1000).nullable().default(null),
    target_soc_pct: z.number().finite().min(1).max(100).default(100),
  })).max(EMS_MAX_WINDOWS),
});

/** Einrichtung einer ELMI-Station: alle Schritte der Seite in einem Speichern. */
export const StationSetupBody = z.object({
  action: z.literal("station_setup"),
  chargePointId: z.string().uuid(),
  source: z.enum(["ocpp", "loxone"]),
  integrationId: z.string().uuid().nullable(),
  bindings: z.object({
    power_sensor_id: sensorId.optional(), energy_sensor_id: sensorId.optional(), power_kind: z.enum(["grid"]).optional(),
    vehicle_power_sensor_id: sensorId.optional(), vehicle_status_sensor_id: sensorId.optional(),
    charging_values: sensorId.optional(), connected_values: sensorId.optional(), heartbeat_ack_sensor_id: sensorId.optional(),
  }).strict(),
  setpointControlUuid: z.string().trim().max(100).nullable(),
  heartbeatControlUuid: z.string().trim().max(100).nullable(),
  heartbeatMode: z.enum(["pulse", "counter", "enable"]),
  refMeterId: z.string().uuid().nullable(),
  zeroBufferKw: z.number().finite().min(0).max(1000),
  minSocPct: z.number().finite().min(0).max(100),
  registerBindings: z.record(z.string().regex(/^[a-z0-9_]{1,60}$/), sensorId)
    .refine((r) => Object.keys(r).length <= 120, "Zu viele Zuordnungen"),
  hasBattery: z.boolean(),
  houseFuseA: z.number().finite().positive().max(10000).nullable(),
  stationLimitA: z.number().finite().positive().max(10000).nullable(),
  marginKw: z.number().finite().min(0).max(1000),
  priority: z.enum(["storage", "vehicle"]),
  schedule: ScheduleBody,
  pvBufferKw: z.number().finite().min(0).max(1000),
  pvMinKw: z.number().finite().min(0).max(1000),
  /** Mindestleistung der Station (Laden und Entladen); Pflicht mit Speicher. */
  minSetpointKw: z.number().finite().min(0).max(1000).nullable().optional(),
  /** Unter 5 kW: „In der ELMI ist derselbe Wert eingestellt“. */
  minConfirmed: z.boolean().optional(),
  /** Messung am Hausanschluss: Gesamtleistung oder Einzelphasen (Wirkleistung L1–L3 Pflicht, Strom/Spannung optional). */
  houseMeasureMode: z.enum(["total", "phase"]).optional(),
  /** Lastmanagement: dynamisch (Zähler am Hausanschluss) oder statisch (fester Höchstwert); fehlt die Angabe, bleibt der gespeicherte Wert. */
  loadManagementMode: z.enum(["dynamic", "static"]).optional(),
  /** PV-Konto, Akkukapazität und Wirkungsgrad (Hin und Rück); fehlt die Angabe (ältere Oberfläche), bleiben die gespeicherten Werte. */
  pvCredit: z.object({
    enabled: z.boolean(),
    validityHours: z.number().int().min(1).max(168).nullable(),
    deductVehicle: z.boolean(),
    capacityKwh: z.number().finite().min(0).max(100000).nullable(),
    efficiencyPct: z.number().finite().min(1).max(100),
  }).optional(),
  housePhaseBindings: z.object(Object.fromEntries(PHASE_BINDING_KEYS.map((k) => [k, sensorId.optional()])) as Record<PhaseBindingKey, z.ZodOptional<typeof sensorId>>).strict().optional(),
});
export type StationSetupRequest = z.infer<typeof StationSetupBody>;

/**
 * Prüft Berechtigung, Zugehörigkeit aller IDs zum Tenant und die Pflichtangaben und speichert danach
 * Ladepunkt, Standort-Sicherung und Stations-Einstellungen in einer Transaktion (save_station_energy_setup).
 */
export async function handleStationSetup(svc: SupabaseClient, caller: Caller, body: StationSetupRequest, cors: Record<string, string>): Promise<Response> {
  const { data: cp } = await svc.from("charge_points")
    .select("id, tenant_id, location_id, name, station_template").eq("id", body.chargePointId).maybeSingle();
  if (!cp || !(await canAdminTenant(svc, caller, cp.tenant_id))) return jsonResponse({ error: "Forbidden" }, 403, cors);

  const { data: storage } = await svc.from("energy_storages")
    .select("id, device_template, current_soc_pct, soc_updated_at, min_setpoint_kw, min_setpoint_confirmed_at, min_setpoint_guard_since, load_management_mode")
    .eq("charge_point_id", cp.id).eq("tenant_id", cp.tenant_id).order("created_at").limit(1).maybeSingle();
  // Erkennung an der Vorlage; der Name spielt keine Rolle. Ein vorhandener ELMI-Steuerungs-Eintrag gilt weiter.
  const elmi = isElmiTemplate(cp) || storage?.device_template === "elmi_aio";
  if (!elmi) return jsonResponse({ success: false, error: "Nur für die ELMI-Vorlage verfügbar" }, 409, cors);

  const modbus = body.source === "loxone";
  // IDs aus der Anfrage gelten erst, wenn sie zum Tenant des Ladepunkts gehören.
  if (modbus && body.integrationId) {
    const { data: li } = await svc.from("location_integrations")
      .select("id, locations!inner(tenant_id)").eq("id", body.integrationId).eq("locations.tenant_id", cp.tenant_id).maybeSingle();
    if (!li) return jsonResponse({ error: "Forbidden" }, 403, cors);
  }
  if (modbus && body.refMeterId) {
    const { data: meter } = await svc.from("meters").select("id").eq("id", body.refMeterId).eq("tenant_id", cp.tenant_id).maybeSingle();
    if (!meter) return jsonResponse({ error: "Forbidden" }, 403, cors);
  }

  // Unbekannte oder zur Station nicht passende Betriebsarten werden nicht stillschweigend entfernt, sondern von der Prüfung abgelehnt.
  const schedule = normalizeSchedule(body.schedule) as EmsSchedule;
  // Mindestleistung nur mit Speicher: 2 kW bis min(1074, 1076); fehlende oder alte Grenzen sperren nicht (null = nicht prüfen).
  const withMin = modbus && body.hasBattery;
  const minKw = withMin ? body.minSetpointKw ?? null : undefined;
  const minLimitKw = withMin ? minPowerLimitKw(await fetchStoragePowerLimitsOrNull(svc, {
    device_template: "elmi_aio", tenant_id: cp.tenant_id, setpoint_integration_id: body.integrationId, register_bindings: body.registerBindings,
  })) : null;
  const ems = {
    hasBattery: body.hasBattery, houseFuseA: body.houseFuseA, stationLimitA: body.stationLimitA, marginKw: body.marginKw,
    schedule, priority: body.hasBattery ? body.priority : "storage" as const, pvBufferKw: body.pvBufferKw, pvMinKw: body.pvMinKw,
    minKw, minLimitKw,
    // Fehlt die Angabe (ältere Oberfläche), gilt der gespeicherte Wert – auch für die Prüfung der Betriebsarten.
    loadMode: (body.loadManagementMode ?? (storage?.load_management_mode === "static" ? "static" : "dynamic")) as "dynamic" | "static",
    // Fehlt die Angabe (ältere Oberfläche), bleibt die gespeicherte Messart unverändert und wird nicht geprüft.
    ...(body.houseMeasureMode ? { houseMeasureMode: body.houseMeasureMode, housePhaseBindings: body.housePhaseBindings ?? {} } : {}),
    // Nur mit Speicher; ohne Angabe ist die Betriebsart „nur mit PV-Strom“ nicht speicherbar.
    ...(withMin && body.pvCredit ? { pvCredit: {
      enabled: body.pvCredit.enabled, validityHours: body.pvCredit.validityHours,
      capacityKwh: body.pvCredit.capacityKwh, efficiencyPct: body.pvCredit.efficiencyPct,
    } } : {}),
    minConfirmed: minPowerConfirmed({
      minKw: minKw ?? null, checked: body.minConfirmed === true,
      storedMinKw: storage?.min_setpoint_kw, storedConfirmedAt: storage?.min_setpoint_confirmed_at, guardSince: storage?.min_setpoint_guard_since,
    }),
  };
  const effectiveMinKw = minKw ?? Number(storage?.min_setpoint_kw ?? 5);
  const errors = validateStationSetup({
    source: body.source, integrationId: body.integrationId, setpointControlUuid: body.setpointControlUuid, refMeterId: body.refMeterId,
    zeroBufferKw: body.zeroBufferKw,
    hasLocation: !!cp.location_id, minSocPct: body.minSocPct, ems,
  }, { pct: storage?.current_soc_pct ?? null, updatedAt: storage?.soc_updated_at ?? null });
  if (errors.length > 0) return jsonResponse({ success: false, error: "Einstellungen unvollständig", errors }, 200, cors);

  const { data, error } = await svc.rpc("save_station_energy_setup", {
    p_charge_point_id: cp.id,
    p_tenant_id: cp.tenant_id,
    p_actor: { user_id: caller.userId, email: caller.email, role: caller.roles.join(",") || null },
    p_charge_point: { data_source: body.source, loxone_integration_id: body.integrationId, loxone_bindings: body.bindings },
    p_storage: modbus ? {
      name: `Speicher ${cp.name}`,
      setpoint_integration_id: body.integrationId,
      setpoint_control_uuid: body.setpointControlUuid, heartbeat_control_uuid: body.heartbeatControlUuid, heartbeat_mode: body.heartbeatMode,
      zero_ref_meter_id: body.refMeterId,
      zero_buffer_kw: body.zeroBufferKw, min_soc_pct: body.minSocPct,
      has_battery: ems.hasBattery, station_limit_a: body.stationLimitA, ems_margin_kw: body.marginKw,
      ems_schedule: schedule, ems_pv_buffer_kw: body.pvBufferKw, ems_pv_min_kw: Math.max(effectiveMinKw, body.pvMinKw), ems_priority: ems.priority,
      ...(withMin && minKw != null ? { min_setpoint_kw: minKw, min_setpoint_confirm: body.minConfirmed === true && minKw < 5 } : {}),
      register_bindings: body.registerBindings,
      ...(withMin && body.pvCredit ? {
        pv_credit_enabled: body.pvCredit.enabled, pv_credit_validity_hours: body.pvCredit.validityHours,
        pv_credit_deduct_vehicle: body.pvCredit.deductVehicle, capacity_kwh: body.pvCredit.capacityKwh ?? 0, efficiency_pct: body.pvCredit.efficiencyPct,
      } : {}),
      ...(body.houseMeasureMode ? { house_measure_mode: body.houseMeasureMode, house_phase_bindings: body.housePhaseBindings ?? {} } : {}),
      ...(body.loadManagementMode ? { load_management_mode: body.loadManagementMode } : {}),
    } : null,
    p_house_fuse_a: body.houseFuseA,
  });
  if (error) throw error;
  return jsonResponse({ success: true, storageId: (data as { storage_id?: string } | null)?.storage_id ?? null }, 200, cors);
}
