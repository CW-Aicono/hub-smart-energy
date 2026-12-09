import { isOcppControlled } from "../_shared/chargePointControl.ts";
import { fetchStoragePowerLimits, storageSetpointFactor } from "../_shared/elmiRegisterSettings.ts";
import { rejectIfNotInternal } from "../_shared/internalAuth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "../_shared/cors.ts";
import { fetchLatestMeterPowerKw } from "../_shared/meterPower.ts";
import { computeStorageSetpointKw } from "../_shared/elmiAio.ts";
import { computeSurplus, isStorageCoupled } from "../_shared/pvSurplusDecision.ts";
import { runZeroGridStorages } from "../_shared/zeroGrid.ts";
import { runStorageHeartbeats } from "../_shared/storageHeartbeat.ts";
import { toMiniserverSetpoint } from "../_shared/elmiAio.ts";

/**
 * Setzt den Speicher-Sollwert (kW, + laden / − entladen) auf einen virtuellen
 * Eingang des Loxone Miniservers. Der Miniserver schreibt ihn per Modbus TCP
 * in Register 1200 und erzeugt den Heartbeat (1204) lokal.
 * Netzentladung ist ausgeschlossen (siehe computeStorageSetpointKw).
 */
async function dispatchStorageSetpoint(admin: any, config: any, gridKw: number, evCharging: boolean) {
  const { data: s } = await admin
    .from("energy_storages")
    .select("id, tenant_id, device_template, register_bindings, control_mode, allow_self_discharge, min_setpoint_kw, max_charge_kw, max_discharge_kw, current_soc_pct, last_setpoint_kw, setpoint_integration_id, setpoint_control_uuid, setpoint_send_factor")
    .eq("id", config.storage_id)
    .eq("tenant_id", config.tenant_id)
    .maybeSingle();
  if (!s) return null;
  const coupled = isStorageCoupled(config.storage_coupled, s.device_template);
  if (s.control_mode !== "pv_surplus" || !s.setpoint_integration_id || !s.setpoint_control_uuid) {
    return { targetKw: null, deltaKw: 0, error: "Speicher ist nicht auf PV-Überschuss gestellt oder ohne Sollwert-Ausgang", coupled, socPct: s.current_soc_pct, skipped: true };
  }
  // ELMI: Speicher gehört zur Ladestation und darf beim Laden immer entladen.
  const forceDischarge = coupled && evCharging;

  const current = Number(s.last_setpoint_kw ?? 0);
  const limits = await fetchStoragePowerLimits(admin, s);
  const target = computeStorageSetpointKw({
    gridKw,
    currentSetpointKw: current,
    bufferKw: Number(config.safety_buffer_w ?? 0) / 1000,
    minKw: Number(s.min_setpoint_kw ?? 5),
    maxChargeKw: limits.maxChargeKw,
    maxDischargeKw: limits.maxDischargeKw,
    socPct: s.current_soc_pct != null ? Number(s.current_soc_pct) : null,
    allowSelfDischarge: forceDischarge || !!s.allow_self_discharge,
    minSocPct: forceDischarge ? 0 : 5,
  });

  let error: string | null = null;
  try {
    // Jede Minute senden: der Miniserver setzt den Sollwert auf 0, wenn 5 min nichts kommt.
    const resp = await fetch(`${supabaseUrl}/functions/v1/loxone-api`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serviceRoleKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "executeCommand",
        locationIntegrationId: s.setpoint_integration_id,
        controlUuid: s.setpoint_control_uuid,
        commandValue: String(toMiniserverSetpoint(target, storageSetpointFactor(s))),
      }),
    });
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok || body?.success === false) error = body?.error || `HTTP ${resp.status}`;
  } catch (e) {
    error = (e as Error).message;
  }

  await admin.from("energy_storages").update({
    last_setpoint_kw: error ? current : target,
    last_setpoint_at: new Date().toISOString(),
    last_setpoint_error: error,
  }).eq("id", s.id);

  return { targetKw: error ? current : target, deltaKw: error ? 0 : target - current, error, coupled, socPct: s.current_soc_pct, skipped: false };
}

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  { const __deny = rejectIfNotInternal(req); if (__deny) return __deny; }
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    if (token !== serviceRoleKey) {
      const sb = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error } = await sb.auth.getUser(token);
      if (error || !user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
      }
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    // Heartbeat der Speicher: alle 10 s bis zum nächsten Lauf, läuft im Hintergrund weiter.
    const heartbeats = runStorageHeartbeats(admin).catch((e) => console.error("[storage-heartbeat]", (e as Error).message));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(heartbeats);

    // Nullregelung (unabhängig von PV-Überschuss-Konfigurationen)
    let zeroGrid: unknown[] = [];
    try {
      zeroGrid = await runZeroGridStorages(admin);
    } catch (e) {
      console.error("[zero-grid]", (e as Error).message);
    }

    // Get all active solar charging configs (now group-based)
    const { data: configs, error: cfgErr } = await admin
      .from("solar_charging_config")
      .select("*")
      .eq("is_active", true)
      .not("reference_meter_id", "is", null);

    if (cfgErr) throw cfgErr;
    if (!configs || configs.length === 0) {
      return new Response(JSON.stringify({ message: "No active configs", processed: 0, zeroGrid }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const results: any[] = [];

    for (const config of configs) {
      try {
        const latestKw = await fetchLatestMeterPowerKw(admin, config.reference_meter_id);
        if (latestKw === null) {
          await logExecution(admin, config, 0, 0, 0, "no_data", "Keine aktuellen Messwerte vom Bezugszähler", undefined, {
            reason: "Bezugszähler liefert seit über 5 Minuten keine Werte. Ohne aktuellen Wert wird nicht geregelt.",
            steps: [],
          });
          results.push({ group_id: config.group_id, status: "no_data" });
          continue;
        }

        // Ladepunkte des Geltungsbereichs
        let chargePoints: { id: string }[] | null = null;
        if (config.group_id) {
          const { data } = await admin.from("charge_points").select("id")
            .eq("group_id", config.group_id).eq("tenant_id", config.tenant_id);
          chargePoints = data;
        } else if (config.charge_point_id) {
          const { data } = await admin.from("charge_points").select("id")
            .eq("id", config.charge_point_id).eq("tenant_id", config.tenant_id);
          chargePoints = data;
        }
        const cpIds = (chargePoints ?? []).map((cp: any) => cp.id);

        let pvConnectors: any[] = [];
        if (cpIds.length > 0) {
          const { data } = await admin.from("charge_point_connectors").select("*")
            .in("charge_point_id", cpIds).in("charging_mode", ["pv_surplus_only", "pv_priority"]);
          pvConnectors = data ?? [];
        }
        const activeConnectors = pvConnectors.filter((c: any) => c.status === "charging");

        // Speicher (optional). Ohne Speicher regelt nur der Bezugszähler.
        let st: any = null;
        if (config.storage_id) {
          st = await dispatchStorageSetpoint(admin, config, latestKw, activeConnectors.length > 0);
        }
        const surplus = computeSurplus({
          gridKw: latestKw,
          bufferW: Number(config.safety_buffer_w ?? 0),
          storageTargetKw: st?.targetKw ?? null,
          storageDeltaKw: st?.deltaKw ?? null,
          storagePriority: config.storage_priority,
          storageCoupled: !!st?.coupled,
        });
        const availableSurplus = surplus.availableW;
        const baseDecision = {
          grid_kw: latestKw,
          steps: surplus.steps,
          storage: st ? {
            target_kw: st.targetKw, delta_kw: st.deltaKw, coupled: st.coupled,
            soc_pct: st.socPct, error: st.error ?? null,
          } : null,
          mode: config.storage_id ? "with_storage" : "meter_only",
        };

        if (cpIds.length === 0) {
          await logExecution(admin, config, availableSurplus, 0, 0, "success", null, undefined, { ...baseDecision, reason: "Keine Ladepunkte im Geltungsbereich." });
          results.push({ group_id: config.group_id, status: "no_chargepoints" });
          continue;
        }
        if (activeConnectors.length === 0) {
          await logExecution(admin, config, availableSurplus, 0, 0, "success", null, undefined, {
            ...baseDecision,
            reason: pvConnectors.length === 0
              ? "Kein Ladepunkt steht auf PV-Modus."
              : "Kein Fahrzeug lädt gerade an einem Ladepunkt im PV-Modus.",
          });
          results.push({ group_id: config.group_id, status: "no_active_pv_sessions" });
          continue;
        }

        let allocatedW = 0;
        const actions: any[] = [];
        if (config.priority_mode === "equal_split") {
          const perConnector = Math.floor(availableSurplus / activeConnectors.length);
          for (const conn of activeConnectors) {
            const assignedW = Math.max(perConnector, conn.charging_mode === "pv_priority" ? config.min_charge_power_w : 0);
            allocatedW += assignedW;
            actions.push({ connector_id: conn.id, charge_point_id: conn.charge_point_id, assigned_w: assignedW,
              action: assignedW >= config.min_charge_power_w ? "charge" : "pause" });
          }
        } else {
          let remaining = availableSurplus;
          for (const conn of activeConnectors) {
            const minW = config.min_charge_power_w;
            if (remaining >= minW) {
              allocatedW += remaining;
              actions.push({ connector_id: conn.id, charge_point_id: conn.charge_point_id, assigned_w: remaining, action: "charge" });
              remaining = 0;
            } else if (conn.charging_mode === "pv_priority") {
              allocatedW += config.min_charge_power_w;
              actions.push({ connector_id: conn.id, charge_point_id: conn.charge_point_id, assigned_w: config.min_charge_power_w, action: "charge_min" });
            } else {
              actions.push({ connector_id: conn.id, charge_point_id: conn.charge_point_id, assigned_w: 0, action: "pause" });
            }
          }
        }

        await dispatchPvSurplus(admin, actions, cpIds);

        const paused = actions.filter((a) => a.action === "pause").length;
        await logExecution(admin, config, availableSurplus, allocatedW, activeConnectors.length, "success", null, actions, {
          ...baseDecision,
          steps: [...surplus.steps, { key: "allocated", label: "Zugeteilt an Ladepunkte", w: allocatedW }],
          reason: paused === actions.length
            ? `Überschuss unter Mindestleistung (${config.min_charge_power_w} W) – Laden pausiert.`
            : `Überschuss auf ${actions.length - paused} Ladepunkt(e) verteilt.`,
        });
        results.push({ group_id: config.group_id, surplus_w: availableSurplus, allocated_w: allocatedW, connectors: activeConnectors.length });
      } catch (err) {
        await logExecution(admin, config, 0, 0, 0, "error", (err as Error).message);
        results.push({ group_id: config.group_id, charge_point_id: config.charge_point_id, status: "error", error: (err as Error).message });
      }
    }

    return new Response(JSON.stringify({ processed: results.length, results }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});

async function logExecution(
  admin: any,
  config: any,
  surplusW: number,
  allocatedW: number,
  activeConnectors: number,
  status: string,
  errorMessage: string | null,
  actions?: any[],
  decision?: Record<string, unknown>,
) {
  await admin.from("solar_charging_log").insert({
    tenant_id: config.tenant_id,
    group_id: config.group_id,
    surplus_w: surplusW,
    allocated_w: allocatedW,
    active_connectors: activeConnectors,
    status,
    error_message: errorMessage,
    actions_taken: actions || null,
    config_id: config.id,
    charge_point_id: config.charge_point_id ?? null,
    decision: decision ?? null,
  });
}

const STACK_LEVEL_PV = 1;
const PROFILE_ID_PV = 50;

function kwToAmps(kw: number): number {
  // 3-phase 400 V (matches power-limit/dlm schedulers)
  return Math.max(6, Math.round((kw * 1000) / (400 * Math.sqrt(3))));
}

async function dispatchPvSurplus(
  admin: any,
  actions: Array<{ connector_id: string; charge_point_id: string; assigned_w: number; action: string }>,
  cpIds: string[],
) {
  // Aggregate per charge point: if any of its connectors gets >0 W, the CP-level
  // profile uses the maximum of those (TxDefaultProfile is per CP, not connector).
  const perCp = new Map<string, number>();
  for (const a of actions) {
    const w = a.action === "pause" ? 0 : a.assigned_w;
    perCp.set(a.charge_point_id, Math.max(perCp.get(a.charge_point_id) ?? 0, w));
  }

  // Load CP metadata for capability + connection state
  const { data: cps } = await admin
    .from("charge_points")
    .select("id, ocpp_id, ws_connected, supports_charging_profile, max_power_kw, data_source")
    .in("id", cpIds);

  // Modbus-Ladepunkte regelt das Energiemanagement der Station, nie OCPP.
  for (const cp of (cps ?? []).filter(isOcppControlled)) {
    const targetW = perCp.get(cp.id) ?? null;
    const targetAmps = targetW && targetW > 0 ? kwToAmps(targetW / 1000) : null;

    // Idempotency
    const { data: active } = await admin
      .from("charge_point_active_profile")
      .select("current_limit_a")
      .eq("charge_point_id", cp.id)
      .eq("connector_id", 0)
      .eq("source", "pv_surplus")
      .maybeSingle();
    const activeAmps = active?.current_limit_a != null ? Number(active.current_limit_a) : null;
    if (activeAmps === targetAmps) continue;
    if (!cp.ws_connected) continue;

    const useChangeConfig = cp.supports_charging_profile === false;
    let command: string;
    let payload: Record<string, unknown>;

    if (targetAmps === null) {
      if (useChangeConfig) {
        const maxA = kwToAmps(Number(cp.max_power_kw ?? 22));
        command = "ChangeConfiguration";
        payload = { key: "MaxChargingCurrent", value: String(maxA) };
      } else {
        command = "ClearChargingProfile";
        payload = { id: PROFILE_ID_PV, connectorId: 0, chargingProfilePurpose: "TxDefaultProfile", stackLevel: STACK_LEVEL_PV };
      }
    } else if (useChangeConfig) {
      command = "ChangeConfiguration";
      payload = { key: "MaxChargingCurrent", value: String(targetAmps) };
    } else {
      command = "SetChargingProfile";
      payload = {
        connectorId: 0,
        csChargingProfiles: {
          chargingProfileId: PROFILE_ID_PV,
          stackLevel: STACK_LEVEL_PV,
          chargingProfilePurpose: "TxDefaultProfile",
          chargingProfileKind: "Absolute",
          chargingSchedule: {
            chargingRateUnit: "A",
            chargingSchedulePeriod: [{ startPeriod: 0, limit: targetAmps }],
          },
        },
      };
    }

    await admin.from("pending_ocpp_commands").insert({
      charge_point_ocpp_id: cp.ocpp_id, command, payload, status: "pending",
    });

    if (targetAmps === null) {
      await admin
        .from("charge_point_active_profile")
        .delete()
        .eq("charge_point_id", cp.id)
        .eq("connector_id", 0)
        .eq("source", "pv_surplus");
    } else {
      await admin.from("charge_point_active_profile").upsert({
        charge_point_id: cp.id,
        connector_id: 0,
        profile_purpose: "TxDefaultProfile",
        source: "pv_surplus",
        current_limit_a: targetAmps,
        applied_at: new Date().toISOString(),
        metadata: { command, watts: targetW },
      }, { onConflict: "charge_point_id,connector_id,profile_purpose" });
    }
  }
}
