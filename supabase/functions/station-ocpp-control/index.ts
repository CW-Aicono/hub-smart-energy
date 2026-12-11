import { z } from "https://esm.sh/zod@3.23.8";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolveCaller, canAdminTenant, serviceClient, jsonResponse } from "../_shared/authz.ts";
import { usesSingleOcppProfile } from "../_shared/chargePointControl.ts";
import { heartbeatOffValue } from "../_shared/elmiAio.ts";
import { sendHeartbeatWithRetry } from "../_shared/heartbeatReliability.ts";
import { sendLoxoneValue } from "../_shared/loxoneCommand.ts";
import { applySingleProfile } from "../_shared/singleProfileRunner.ts";
import { ocppStaticLimitErrors, type OcppStaticLimit } from "../_shared/singleProfileLimit.ts";
import { connectionChangeErrors, connectionChangePatch, connectionChangeSteps, type ConnectionChangeStep } from "../_shared/stationConnectionChange.ts";
import { STATION_CONNECTIONS, stationConnectionOf, type StationConnection } from "../_shared/stationTemplates.ts";
import { effectiveSocPct } from "../_shared/storageSoc.ts";
import { writeControlLog } from "../_shared/storageControlLog.ts";

/**
 * OCPP-Steuerung einer Station, die nicht über einzelne Regler läuft:
 *  - save_static_limit: statische Grenze (Absicherung − Reserve) einer Ein-Profil-Station speichern und das gemeinsame Profil sofort neu bilden
 *  - apply_limit:       das gemeinsame Profil sofort neu bilden
 *  - change_connection: Anbindung wechseln, in fester Reihenfolge (stationConnectionChange.ts); bricht vor dem Umstellen ab,
 *                       wenn ein Schritt nicht bestätigt ist
 * Der Tenant kommt aus dem Ladepunkt in der Datenbank, nie vom Browser.
 */
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_static_limit"), chargePointId: z.string().uuid(), enabled: z.boolean(),
    fuseA: z.number().finite().nullable(), reserveKw: z.number().finite().nullable(),
  }),
  z.object({ action: z.literal("apply_limit"), chargePointId: z.string().uuid() }),
  z.object({
    action: z.literal("change_connection"), chargePointId: z.string().uuid(),
    connection: z.enum(STATION_CONNECTIONS as [StationConnection, ...StationConnection[]]),
    ocppId: z.string().trim().max(64).optional(), integrationId: z.string().uuid().optional(),
  }),
]);

/** Wie lange auf die Bestätigung der Station für das Löschen der Ladeprofile gewartet wird. */
const CLEAR_CONFIRM_MS = 25_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class StepError extends Error {
  constructor(public code: string) { super(code); }
}

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = serviceClient();
    const caller = await resolveCaller(req, svc);
    if (!caller) return jsonResponse({ error: "unauthorized" }, 401, cors);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse({ error: "invalid_body", fields: parsed.error.flatten().fieldErrors }, 400, cors);
    const body = parsed.data;

    const { data: cp } = await svc.from("charge_points")
      .select("id, tenant_id, name, ocpp_id, status, data_source, ocpp_link, station_template, controlled_by_charge_point_id, loxone_integration_id, ws_connected, location_id")
      .eq("id", body.chargePointId).maybeSingle();
    if (!cp) return jsonResponse({ error: "forbidden" }, 403, cors);
    // Portal-Zugriff nur mit Schreibrecht im technischen Bereich (can_portal_write), nicht allein über die Rolle.
    const portalRole = caller.roles.some((r) => r === "super_admin" || r.startsWith("portal_"));
    let allowed = caller.internal;
    if (!allowed && portalRole && caller.userId) {
      const { data } = await svc.rpc("can_portal_write", { _uid: caller.userId, _area: "technical" });
      allowed = data === true;
    }
    if (!allowed && !caller.roles.includes("super_admin")) allowed = await canAdminTenant(svc, caller, cp.tenant_id);
    if (!allowed) return jsonResponse({ error: "forbidden" }, 403, cors);

    if (body.action === "apply_limit" || body.action === "save_static_limit") {
      if (!usesSingleOcppProfile(cp)) return jsonResponse({ error: "not_single_profile" }, 409, cors);
      if (body.action === "save_static_limit") {
        const setting: OcppStaticLimit = { enabled: body.enabled, fuse_a: body.fuseA, reserve_kw: body.reserveKw };
        const errors = ocppStaticLimitErrors(setting);
        if (errors.length) return jsonResponse({ error: "invalid_static_limit", errors }, 400, cors);
        const { data: before } = await svc.from("charge_points").select("ocpp_static_limit").eq("id", cp.id).maybeSingle();
        const { error } = await svc.from("charge_points").update({ ocpp_static_limit: setting }).eq("id", cp.id);
        if (error) throw error;
        await svc.from("audit_logs").insert({
          actor_user_id: caller.userId ?? null, tenant_id: cp.tenant_id, action: "charge_point.ocpp_static_limit", entity_type: "charge_point",
          entity_id: cp.id, entity_label: cp.name, before: { ocpp_static_limit: before?.ocpp_static_limit ?? null }, after: { ocpp_static_limit: setting }, metadata: {},
        });
      }
      const result = await applySingleProfile(svc, cp.id);
      return jsonResponse({ ok: result.action !== "error", profile: result }, 200, cors);
    }

    // --- Anbindung wechseln ---
    const from = stationConnectionOf(cp);
    const to = body.connection;
    const input = {
      template: cp.station_template, from, to, currentOcppId: cp.ocpp_id, currentIntegrationId: cp.loxone_integration_id,
      ocppId: body.ocppId ?? null, integrationId: body.integrationId ?? null,
      marked: !!cp.controlled_by_charge_point_id, archived: cp.status === "archived",
    };
    const steps = connectionChangeSteps(from, to);
    if (steps.length === 0) return jsonResponse({ ok: true, connection: to, steps: [] }, 200, cors);
    const errors = connectionChangeErrors(input);
    if (errors.length) return jsonResponse({ error: "invalid_change", errors }, 400, cors);

    const patch = connectionChangePatch(input);
    if (typeof patch.ocpp_id === "string") {
      const { data: taken } = await svc.from("charge_points").select("id").ilike("ocpp_id", patch.ocpp_id).neq("id", cp.id).limit(1);
      if (taken?.length) return jsonResponse({ error: "invalid_change", errors: ["ocpp_id_taken"] }, 409, cors);
    }
    if (typeof patch.loxone_integration_id === "string") {
      // Der Miniserver muss zum Tenant des Ladepunkts gehören.
      const { data: li } = await svc.from("location_integrations").select("id, location_id, locations!inner(tenant_id)")
        .eq("id", patch.loxone_integration_id).eq("locations.tenant_id", cp.tenant_id).maybeSingle();
      if (!li) return jsonResponse({ error: "invalid_change", errors: ["miniserver_required"] }, 400, cors);
      if (!cp.location_id) patch.location_id = li.location_id;
    }

    const done: ConnectionChangeStep[] = [];
    let clearIds: string[] = [];
    let hadProfiles = false;
    // deno-lint-ignore no-explicit-any
    let storages: any[] = [];
    try {
      for (const step of steps) {
        if (step === "clear_ocpp_profiles") {
          const { data: markers, error } = await svc.from("charge_point_active_profile")
            .select("connector_id, profile_purpose, source, metadata").eq("charge_point_id", cp.id);
          if (error) throw error;
          // deno-lint-ignore no-explicit-any
          const real = (markers ?? []).filter((m: any) => m?.metadata?.intent_only !== true);
          hadProfiles = (markers ?? []).length > 0;
          if (real.length) {
            // Eine Grenze über ChangeConfiguration lässt sich nicht als Profil löschen: erst die Begrenzung ausschalten.
            // deno-lint-ignore no-explicit-any
            if (real.some((m: any) => m?.metadata?.command === "ChangeConfiguration")) throw new StepError("config_limit_active");
            if (!cp.ws_connected) throw new StepError("station_offline");
            const seen = new Set<string>();
            // deno-lint-ignore no-explicit-any
            const rows = real.filter((m: any) => { const k = `${m.connector_id}|${m.profile_purpose}`; if (seen.has(k)) return false; seen.add(k); return true; })
              // deno-lint-ignore no-explicit-any
              .map((m: any) => ({
                charge_point_ocpp_id: cp.ocpp_id, command: "ClearChargingProfile",
                payload: { connectorId: m.connector_id, chargingProfilePurpose: m.profile_purpose }, status: "pending",
              }));
            const { data: inserted, error: insErr } = await svc.from("pending_ocpp_commands").insert(rows).select("id");
            if (insErr) throw insErr;
            // deno-lint-ignore no-explicit-any
            clearIds = (inserted ?? []).map((r: any) => r.id);
          }
        } else if (step === "confirm_profiles_cleared") {
          if (clearIds.length) {
            const until = Date.now() + CLEAR_CONFIRM_MS;
            let confirmed = false;
            while (Date.now() < until && !confirmed) {
              await sleep(1000);
              const { data: rows } = await svc.from("pending_ocpp_commands").select("status").in("id", clearIds);
              // deno-lint-ignore no-explicit-any
              if ((rows ?? []).some((r: any) => r.status === "failed" || r.status === "rejected")) throw new StepError("profile_clear_rejected");
              // deno-lint-ignore no-explicit-any
              confirmed = (rows ?? []).length === clearIds.length && (rows ?? []).every((r: any) => r.status === "completed");
            }
            if (!confirmed) throw new StepError("profile_clear_unconfirmed");
          }
          if (hadProfiles) {
            const { error } = await svc.from("charge_point_active_profile").delete().eq("charge_point_id", cp.id);
            if (error) throw error;
          }
        } else if (step === "stop_heartbeat") {
          const { data, error } = await svc.from("energy_storages")
            .select("id, tenant_id, device_template, register_bindings, control_mode, last_setpoint_kw, setpoint_integration_id, setpoint_control_uuid, heartbeat_control_uuid, heartbeat_mode, heartbeat_enabled, current_soc_pct, soc_updated_at, location_id, charge_point_id")
            .eq("charge_point_id", cp.id);
          if (error) throw error;
          storages = data ?? [];
          for (const s of storages) {
            // Erst speichern (der laufende Takt liest die Einstellung bei jedem Schlag neu), dann 0 senden.
            // Die Automatik geht im selben Schritt aus, damit kein Regellauf zwischen Heartbeat-Stopp und Sollwert 0 neu sendet.
            const { error: upErr } = await svc.from("energy_storages")
              .update({ heartbeat_enabled: false, control_mode: "monitor_only", zero_last_state: null }).eq("id", s.id);
            if (upErr) throw upErr;
            if (s.setpoint_integration_id && s.heartbeat_control_uuid) {
              const off = heartbeatOffValue(s.heartbeat_mode);
              const err = await sendHeartbeatWithRetry(() => sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, off));
              await svc.from("energy_storages").update({ heartbeat_last_error: err }).eq("id", s.id);
            }
          }
        } else if (step === "send_zero_setpoint") {
          const nowIso = new Date().toISOString();
          for (const s of storages) {
            const err = s.setpoint_integration_id && s.setpoint_control_uuid
              ? await sendLoxoneValue(s.setpoint_integration_id, s.setpoint_control_uuid, 0) : null;
            await svc.from("energy_storages").update({
              last_setpoint_kw: err ? Number(s.last_setpoint_kw ?? 0) : 0, last_setpoint_at: nowIso, last_setpoint_error: err,
            }).eq("id", s.id);
            await writeControlLog(svc, s, {
              event: "mode_manual", state: err ? "error" : "manual", prevSetpointKw: Number(s.last_setpoint_kw ?? 0), setpointKw: 0, sentRaw: 0,
              socPct: effectiveSocPct(s.current_soc_pct, s.soc_updated_at), sendError: err,
            });
            // Ohne bestätigte 0 wird nicht umgestellt; der Heartbeat ist bereits aus, die Station geht von selbst auf 0.
            if (err) throw new StepError("setpoint_zero_failed");
          }
        } else if (step === "stop_station_control") {
          // Gegenprobe: Heartbeat und Automatik sind aus und der Sollwert steht auf 0 – sonst wird nicht umgestellt.
          const { data: still, error } = await svc.from("energy_storages").select("id, heartbeat_enabled, control_mode, last_setpoint_kw").eq("charge_point_id", cp.id);
          if (error) throw error;
          // deno-lint-ignore no-explicit-any
          if ((still ?? []).some((s: any) => s.heartbeat_enabled || s.control_mode !== "monitor_only" || Number(s.last_setpoint_kw ?? 0) !== 0)) throw new StepError("station_control_active");
        } else if (step === "require_no_open_ocpp_session") {
          const { count, error } = await svc.from("charging_sessions").select("id", { count: "exact", head: true })
            .eq("charge_point_id", cp.id).eq("status", "active").eq("source", "ocpp");
          if (error) throw error;
          if ((count ?? 0) > 0) throw new StepError("ocpp_session_open");
        } else if (step === "switch") {
          const { error } = await svc.from("charge_points").update(patch).eq("id", cp.id);
          if (error) {
            const known = ["ocpp_profiles_active", "station_control_active", "station_template_connection", "ocpp_link_requires_modbus"].find((c) => error.message.includes(c));
            if (known) throw new StepError(known);
            throw error;
          }
        } else if (step === "close_modbus_sessions") {
          // Ab jetzt kommen Ladevorgänge über OCPP: offene Ladevorgänge aus Modbus enden hier, damit keiner doppelt entsteht.
          const { error } = await svc.from("charging_sessions")
            .update({ status: "completed", stop_time: new Date().toISOString(), stop_reason: "ConnectionChanged" })
            .eq("charge_point_id", cp.id).eq("source", "modbus").eq("status", "active");
          if (error) console.warn("[station-ocpp-control] close modbus sessions:", error.message);
        }
        done.push(step);
      }
    } catch (e) {
      if (e instanceof StepError) {
        return jsonResponse({ error: e.code, failedStep: steps[done.length], done, switched: done.includes("switch") }, 409, cors);
      }
      throw e;
    }

    await svc.from("audit_logs").insert({
      actor_user_id: caller.userId ?? null, tenant_id: cp.tenant_id, action: "charge_point.connection_change", entity_type: "charge_point",
      entity_id: cp.id, entity_label: cp.name, before: { connection: from }, after: { connection: to }, metadata: { steps: done },
    });
    // Nach dem Wechsel auf „Nur OCPP“ gilt sofort das eine gemeinsame Profil (z. B. die statische Grenze).
    const profile = to === "ocpp_only" ? await applySingleProfile(svc, cp.id) : null;
    return jsonResponse({ ok: true, connection: to, steps: done, profile }, 200, cors);
  } catch (e) {
    console.error("[station-ocpp-control]", (e as Error).message);
    return jsonResponse({ error: "internal_error" }, 500, cors);
  }
});
