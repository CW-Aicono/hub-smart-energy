import { isProfileControlled } from "../_shared/chargePointControl.ts";
import { fetchStoragePowerLimits, storageSetpointFactor } from "../_shared/elmiRegisterSettings.ts";
import { rejectIfNotInternal } from "../_shared/internalAuth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "../_shared/cors.ts";
import { fetchLatestMeterPowerKw } from "../_shared/meterPower.ts";
import { computeStorageSetpointKw } from "../_shared/elmiAio.ts";
import { computeSurplus, isStorageCoupled } from "../_shared/pvSurplusDecision.ts";
import {
  allocatePv, ampsToW, connectorChargingW, connectorPowerW, effectiveChargingMode, effectiveMinW, holdAllocation,
  isConnectorActive, targetAmps, wToAmps, type MeterSample, type PvAllocation, type PvChargingMode,
} from "../_shared/chargingMode.ts";
import { runZeroGridStorages } from "../_shared/zeroGrid.ts";
import { runModbusSessions } from "../_shared/modbusSessionRunner.ts";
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

    // Sofort-Lauf für einen Ladepunkt (nach dem Umschalten eines Lademodus): nur der PV-Teil für Wallboxen.
    // Nullregelung und Heartbeat der Stationen laufen dabei nicht ein zweites Mal.
    let onlyChargePointId: string | null = null;
    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      const id = body && typeof body === "object" ? (body as Record<string, unknown>).charge_point_id : null;
      if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) onlyChargePointId = id;
    }

    let zeroGrid: unknown[] = [];
    if (!onlyChargePointId) {
      // Heartbeat der Speicher: alle 10 s bis zum nächsten Lauf, läuft im Hintergrund weiter.
      const heartbeats = runStorageHeartbeats(admin).catch((e) => console.error("[storage-heartbeat]", (e as Error).message));
      // deno-lint-ignore no-explicit-any
      (globalThis as any).EdgeRuntime?.waitUntil?.(heartbeats);

      // Nullregelung (unabhängig von PV-Überschuss-Konfigurationen)
      try {
        zeroGrid = await runZeroGridStorages(admin);
      } catch (e) {
        console.error("[zero-grid]", (e as Error).message);
      }
      // Ladevorgänge aus Modbus: erst nach dem Senden der Sollwerte, unabhängig von Betriebsart und Pause.
      // Ein Fehler hier bricht den Lauf nicht ab.
      try {
        await runModbusSessions(admin);
      } catch (e) {
        console.error("[modbus-sessions]", (e as Error).message);
      }
    }

    // Der PV-Teil für Wallboxen darf die Nullregelung nie stoppen: sie ist hier schon gelaufen,
    // und jeder Fehler ab hier bleibt in diesem Block.
    try {
      const wallboxes = await runWallboxPvCharging(admin, onlyChargePointId);
      return new Response(JSON.stringify({ ...wallboxes, zeroGrid }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    } catch (e) {
      console.error("[pv-wallbox]", (e as Error).message);
      return new Response(JSON.stringify({ processed: 0, error: (e as Error).message, zeroGrid }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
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
/** Bisheriges Profil für die ganze Wallbox (Anschluss 0); je Anschluss gilt PROFILE_ID_PV + Anschlussnummer. */
const PROFILE_ID_PV = 50;
const PV_SOURCE = "pv_surplus";
const PURPOSE = "TxDefaultProfile";

type Cp = {
  id: string; ocpp_id: string; group_id: string | null; ws_connected: boolean | null; supports_charging_profile: boolean | null;
  max_power_kw: number | null; data_source: string | null; controlled_by_charge_point_id: string | null; usage_type: string | null; station_template?: string | null; ocpp_link?: string | null;
};
type Marker = { charge_point_id: string; connector_id: number; source: string; current_limit_a: number | null };
const CP_COLUMNS = "id, ocpp_id, group_id, ws_connected, supports_charging_profile, max_power_kw, data_source, controlled_by_charge_point_id, usage_type, station_template, ocpp_link";

/** PV-Überschussladen der Wallboxen (OCPP): Zuteilung je Anschluss nach Lademodus. */
async function runWallboxPvCharging(admin: any, onlyChargePointId: string | null) {
  let query = admin.from("solar_charging_config").select("*").eq("is_active", true).not("reference_meter_id", "is", null);
  let only: Cp | null = null;
  if (onlyChargePointId) {
    const { data } = await admin.from("charge_points").select(CP_COLUMNS).eq("id", onlyChargePointId).maybeSingle();
    only = data ?? null;
    if (!only) return { processed: 0, results: [], message: "charge point not found" };
    query = only.group_id
      ? query.or(`charge_point_id.eq.${only.id},group_id.eq.${only.group_id}`)
      : query.eq("charge_point_id", only.id);
  }
  const { data: configs, error: cfgErr } = await query;
  if (cfgErr) throw cfgErr;

  const results: any[] = [];
  const handled = new Set<string>();

  for (const config of configs ?? []) {
    try {
      // Ladepunkte des Geltungsbereichs; Modbus-Stationen und markierte Einträge regelt nie OCPP.
      let cpQuery = admin.from("charge_points").select(CP_COLUMNS).eq("tenant_id", config.tenant_id);
      cpQuery = config.group_id ? cpQuery.eq("group_id", config.group_id) : cpQuery.eq("id", config.charge_point_id);
      const { data: cpRows } = await cpQuery;
      const cps: Cp[] = ((cpRows ?? []) as Cp[]).filter(isProfileControlled);
      const cpIds = cps.map((cp) => cp.id);
      for (const id of cpIds) handled.add(id);

      const latestKw = await fetchLatestMeterPowerKw(admin, config.reference_meter_id);
      if (latestKw === null) {
        // Ohne Messwert wird nicht geregelt: bestehende Grenzwerte bleiben, nichts wird erhöht.
        await logExecution(admin, config, 0, 0, 0, "no_data", "Keine aktuellen Messwerte vom Bezugszähler", undefined, {
          reason: "Bezugszähler liefert seit über 5 Minuten keine Werte. Ohne aktuellen Wert wird nicht geregelt.",
          steps: [],
        });
        results.push({ group_id: config.group_id, status: "no_data" });
        continue;
      }

      const state = await loadConnectorState(admin, cps);
      const minW = effectiveMinW(config.min_charge_power_w);
      const pv = state.connectors.filter((c) => c.mode !== "immediate");
      const active = pv.filter((c) => c.active);
      const unknown = active.some((c) => c.chargingW === null);
      const pvChargingW = active.reduce((sum, c) => sum + (c.chargingW ?? 0), 0);

      // Speicher (optional). Ohne Speicher regelt nur der Bezugszähler.
      let st: any = null;
      if (config.storage_id) st = await dispatchStorageSetpoint(admin, config, latestKw, active.length > 0);
      const surplus = computeSurplus({
        gridKw: latestKw,
        bufferW: Number(config.safety_buffer_w ?? 0),
        storageTargetKw: st?.targetKw ?? null,
        storageDeltaKw: st?.deltaKw ?? null,
        storagePriority: config.storage_priority,
        storageCoupled: !!st?.coupled,
        pvChargingW,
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
        min_charge_power_w: minW,
        hold: unknown,
      };

      const gridW = Math.round(latestKw * 1000);
      const allocations: PvAllocation[] = unknown
        ? holdAllocation({
          minW, gridImportW: Math.max(0, gridW), feedInW: Math.max(0, -gridW - Number(config.safety_buffer_w ?? 0)),
          connectors: pv.map((c) => ({ key: c.key, mode: c.mode as PvChargingMode, active: c.active, maxW: c.maxW, previousW: c.previousW })),
        })
        : allocatePv({
          availableW: availableSurplus, minW, priorityMode: config.priority_mode,
          connectors: pv.map((c) => ({ key: c.key, mode: c.mode as PvChargingMode, active: c.active, maxW: c.maxW })),
        });
      const byKey = new Map(allocations.map((a) => [a.key, a]));
      const actions = state.connectors.map((c) => {
        const a = byKey.get(c.key);
        return {
          connector_id: c.id, connector_no: c.connectorNo, charge_point_id: c.cp.id, mode: c.mode,
          assigned_w: a?.assignedW ?? null, action: a?.action ?? "immediate", measured_w: c.chargingW,
        };
      });

      await dispatchPvProfiles(admin, cps, state, byKey);

      const allocatedW = allocations.filter((a) => a.action === "charge" || a.action === "charge_min").reduce((s, a) => s + a.assignedW, 0);
      const paused = allocations.filter((a) => a.action === "pause").length;
      const reason = cpIds.length === 0 ? "Keine Ladepunkte im Geltungsbereich."
        : pv.length === 0 ? "Kein Ladepunkt steht auf PV-Modus."
        : active.length === 0 ? "Kein Fahrzeug lädt gerade an einem Ladepunkt im PV-Modus."
        : unknown ? "Kein frischer Messwert der Ladeleistung – Grenzwerte gehalten, nur bei Netzbezug gesenkt."
        : paused === active.length ? `Überschuss unter Mindestleistung (${minW} W) – Laden pausiert.`
        : `Überschuss auf ${active.length - paused} Ladepunkt(e) verteilt.`;
      await logExecution(admin, config, availableSurplus, allocatedW, active.length, "success", null, actions, {
        ...baseDecision,
        steps: [...surplus.steps, { key: "allocated", label: "Zugeteilt an Ladepunkte", w: allocatedW }],
        reason,
      });
      results.push({ group_id: config.group_id, surplus_w: availableSurplus, allocated_w: allocatedW, connectors: active.length, hold: unknown });
    } catch (err) {
      await logExecution(admin, config, 0, 0, 0, "error", (err as Error).message);
      results.push({ group_id: config.group_id, charge_point_id: config.charge_point_id, status: "error", error: (err as Error).message });
    }
  }

  // Übrig gebliebene PV-Begrenzungen entfernen: Ladepunkte, für die keine aktive PV-Einstellung mehr gilt.
  let leftover = admin.from("charge_point_active_profile").select("charge_point_id").eq("source", PV_SOURCE);
  if (only) leftover = leftover.eq("charge_point_id", only.id);
  const { data: markerRows } = await leftover;
  const orphanIds = Array.from(new Set(((markerRows ?? []) as { charge_point_id: string }[]).map((m) => m.charge_point_id))).filter((id) => !handled.has(id));
  if (orphanIds.length > 0) {
    const { data: orphanCps } = await admin.from("charge_points").select(CP_COLUMNS).in("id", orphanIds);
    const cps = (orphanCps ?? []) as Cp[];
    const state = await loadConnectorState(admin, cps);
    await dispatchPvProfiles(admin, cps, state, new Map(), true);
  }

  return { processed: results.length, results };
}

type ConnectorState = {
  key: string; id: string; connectorNo: number; cp: Cp; mode: string; active: boolean;
  chargingW: number | null; maxW: number; previousW: number | null;
};

/** Anschlüsse mit wirksamem Modus, offenem Ladevorgang, gemessener Ladeleistung und bisherigem Grenzwert. */
async function loadConnectorState(admin: any, cps: Cp[]) {
  const cpIds = cps.map((cp) => cp.id);
  const cpById = new Map(cps.map((cp) => [cp.id, cp]));
  if (cpIds.length === 0) return { connectors: [] as ConnectorState[], markers: [] as Marker[] };
  const nowMs = Date.now();
  const [{ data: connRows }, { data: sessions }, { data: samples }, { data: markers }] = await Promise.all([
    admin.from("charge_point_connectors").select("id, charge_point_id, connector_id, status, charging_mode, max_power_kw, display_order")
      .in("charge_point_id", cpIds).order("display_order").order("connector_id"),
    admin.from("charging_sessions").select("charge_point_id, connector_id").in("charge_point_id", cpIds).eq("status", "active").is("stop_time", null),
    admin.from("ocpp_meter_samples").select("charge_point_id, connector_id, measurand, phase, unit, value, sampled_at, created_at")
      .in("charge_point_id", cpIds).eq("measurand", "Power.Active.Import")
      .gte("sampled_at", new Date(nowMs - 10 * 60 * 1000).toISOString()).order("sampled_at", { ascending: false }).limit(2000),
    admin.from("charge_point_active_profile").select("charge_point_id, connector_id, source, current_limit_a")
      .in("charge_point_id", cpIds).in("source", [PV_SOURCE, "power_limit"]),
  ]);
  const open = new Set(((sessions ?? []) as any[]).map((s) => `${s.charge_point_id}:${s.connector_id}`));
  const markerList = (markers ?? []) as Marker[];
  const connectors: ConnectorState[] = ((connRows ?? []) as any[]).map((c) => {
    const cp = cpById.get(c.charge_point_id)!;
    const mode = effectiveChargingMode(c.charging_mode, cp);
    const active = isConnectorActive(c.status, open.has(`${c.charge_point_id}:${c.connector_id}`));
    const cpSamples = ((samples ?? []) as (MeterSample & { charge_point_id: string })[]).filter((s) => s.charge_point_id === c.charge_point_id);
    const previous = markerList.find((m) => m.charge_point_id === c.charge_point_id && m.source === PV_SOURCE && m.connector_id === c.connector_id);
    return {
      key: c.id, id: c.id, connectorNo: Number(c.connector_id), cp, mode, active,
      chargingW: connectorChargingW(c.status, active, connectorPowerW(cpSamples, Number(c.connector_id), nowMs)),
      maxW: Math.round(Number(c.max_power_kw ?? cp.max_power_kw ?? 22) * 1000),
      previousW: previous?.current_limit_a != null ? ampsToW(Number(previous.current_limit_a)) : null,
    };
  });
  return { connectors, markers: markerList };
}

async function queue(admin: any, cp: Cp, command: string, payload: Record<string, unknown>) {
  const { error } = await admin.from("pending_ocpp_commands").insert({ charge_point_ocpp_id: cp.ocpp_id, command, payload, status: "pending" });
  if (error) console.error("[pv-wallbox] command rejected", cp.ocpp_id, command, error.message);
  return !error;
}
const markerFilter = (admin: any, cpId: string, connectorNo: number) =>
  admin.from("charge_point_active_profile").delete().eq("charge_point_id", cpId).eq("connector_id", connectorNo).eq("source", PV_SOURCE);

/**
 * Sendet die PV-Begrenzung je Anschluss. Sofortladen (auch öffentliche Ladepunkte) bekommt keine PV-Begrenzung:
 * ein vorhandenes Profil wird entfernt. Einmalig je Wallbox wird das frühere Profil für die ganze Wallbox
 * (Anschluss 0) gelöscht. Wallboxen ohne Ladeprofile bekommen einen Grenzwert für die ganze Wallbox (höchster Wert).
 */
async function dispatchPvProfiles(
  admin: any, cps: Cp[], state: { connectors: ConnectorState[]; markers: Marker[] }, byKey: Map<string, PvAllocation>, clearAll = false,
) {
  for (const cp of cps.filter(isProfileControlled)) {
    if (!cp.ws_connected) continue;
    const conns = state.connectors.filter((c) => c.cp.id === cp.id);
    const pvMarkers = state.markers.filter((m) => m.charge_point_id === cp.id && m.source === PV_SOURCE);
    const powerLimitA = state.markers.find((m) => m.charge_point_id === cp.id && m.source === "power_limit")?.current_limit_a ?? null;
    const wanted = new Map<number, number>();
    if (!clearAll) {
      for (const c of conns) {
        const a = byKey.get(c.key);
        if (c.mode !== "immediate" && a) wanted.set(c.connectorNo, targetAmps(a.assignedW, powerLimitA));
      }
    }

    if (cp.supports_charging_profile === false) {
      // Nur als Ganzes begrenzbar: der höchste Wert gilt, mindestens 6 A (Pause ist hier nicht möglich).
      const legacy = pvMarkers.find((m) => m.connector_id === 0);
      const target = wanted.size > 0 ? Math.max(wToAmps(0), ...wanted.values()) : null;
      const current = legacy?.current_limit_a != null ? Number(legacy.current_limit_a) : null;
      if (target === current) continue;
      const value = target ?? wToAmps(Number(cp.max_power_kw ?? 22) * 1000);
      if (!(await queue(admin, cp, "ChangeConfiguration", { key: "MaxChargingCurrent", value: String(value) }))) continue;
      if (target === null) await markerFilter(admin, cp.id, 0);
      else await upsertMarker(admin, cp.id, 0, target, { command: "ChangeConfiguration" });
      continue;
    }

    // Umstellung: früheres Profil für die ganze Wallbox einmal löschen, erst danach je Anschluss begrenzen.
    if (pvMarkers.some((m) => m.connector_id === 0)) {
      if (await queue(admin, cp, "ClearChargingProfile", { id: PROFILE_ID_PV, connectorId: 0, chargingProfilePurpose: PURPOSE, stackLevel: STACK_LEVEL_PV })) {
        await markerFilter(admin, cp.id, 0);
      }
    }
    const numbers = new Set<number>([...conns.map((c) => c.connectorNo), ...pvMarkers.filter((m) => m.connector_id > 0).map((m) => m.connector_id)]);
    for (const no of numbers) {
      const target = wanted.has(no) ? wanted.get(no)! : null;
      const marker = pvMarkers.find((m) => m.connector_id === no);
      const current = marker?.current_limit_a != null ? Number(marker.current_limit_a) : null;
      if (target === current) continue;
      const profileId = PROFILE_ID_PV + no;
      if (target === null) {
        if (await queue(admin, cp, "ClearChargingProfile", { id: profileId, connectorId: no, chargingProfilePurpose: PURPOSE, stackLevel: STACK_LEVEL_PV })) {
          await markerFilter(admin, cp.id, no);
        }
        continue;
      }
      const sent = await queue(admin, cp, "SetChargingProfile", {
        connectorId: no,
        csChargingProfiles: {
          chargingProfileId: profileId,
          stackLevel: STACK_LEVEL_PV,
          chargingProfilePurpose: PURPOSE,
          chargingProfileKind: "Absolute",
          chargingSchedule: { chargingRateUnit: "A", chargingSchedulePeriod: [{ startPeriod: 0, limit: target }] },
        },
      });
      if (sent) await upsertMarker(admin, cp.id, no, target, { command: "SetChargingProfile", watts: byKey.get(conns.find((c) => c.connectorNo === no)?.key ?? "")?.assignedW ?? null });
    }
  }
}

async function upsertMarker(admin: any, cpId: string, connectorNo: number, amps: number, metadata: Record<string, unknown>) {
  await admin.from("charge_point_active_profile").upsert({
    charge_point_id: cpId, connector_id: connectorNo, profile_purpose: PURPOSE, source: PV_SOURCE,
    current_limit_a: amps, applied_at: new Date().toISOString(), metadata,
  }, { onConflict: "charge_point_id,connector_id,profile_purpose,source" });
}
