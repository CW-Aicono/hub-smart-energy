import { normalizeChargePlan, validateEmsSettings } from "../_shared/storageEms.ts";
import { fetchStoragePowerLimits, storageSetpointFactor } from "../_shared/elmiRegisterSettings.ts";
import { z } from "https://esm.sh/zod@3.23.8";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolveCaller, canAdminTenant, serviceClient, jsonResponse } from "../_shared/authz.ts";
import { resolveMeterPower } from "../_shared/meterPower.ts";
import { effectiveSocPct } from "../_shared/storageSoc.ts";
import { backfillSetpointAck, fetchStorageDiagnostics, writeControlLog } from "../_shared/storageControlLog.ts";
import { clampManualSetpointKw, HEARTBEAT_OFF_REPEAT_MS, heartbeatCommand, heartbeatOffValue, toMiniserverSetpoint } from "../_shared/elmiAio.ts";
import { runStorageHeartbeats } from "../_shared/storageHeartbeat.ts";
import { sendHeartbeatWithRetry } from "../_shared/heartbeatReliability.ts";
import { sendLoxoneValue } from "../_shared/loxoneCommand.ts";
import { runZeroGridStorages } from "../_shared/zeroGrid.ts";
import { ChargePlanBody, handleStationSetup, StationSetupBody } from "./stationSetup.ts";

/**
 * Schreibbefehle an einen Batteriespeicher (ELMI AiO) über den Loxone Miniserver:
 *  - heartbeat: Heartbeat (Register 1204) ein-/ausschalten; beim Ausschalten geht sofort 0 an den Eingang; je nach Art sendet AICONO
 *               alle 10 s Impuls/Zähler oder nur die Freigabe 1/0
 *  - setpoint:  Sollwert in kW von Hand senden (Register 1200), nie ins Netz entladen;
 *               gesendet wird kW × Umrechnungsfaktor des Speichers. Schaltet auf Handbetrieb,
 *               damit die Automatik den Wert nicht überschreibt.
 *  - mode:      auto   → Nullregelung einschalten und sofort den eigenen Sollwert senden
 *               manual → Automatik aus, Sollwert 0 kW senden (neutral)
 *  - station_setup: ganze Einrichtung einer ELMI-Station (Datenquelle, Miniserver, Sensoren, Leistungsbegrenzung,
 *               Speicher ja/nein, Funktionen) geprüft und in einer Transaktion gespeichert; legt den Steuerungs-Eintrag bei Bedarf an
 * Nur Tenant-Admins des Speichers (bzw. Partner/Portal mit Admin-Recht).
 */
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("heartbeat"), storageId: z.string().uuid(), enabled: z.boolean() }),
  z.object({ action: z.literal("setpoint"), storageId: z.string().uuid(), kw: z.number().finite().min(-1000).max(1000) }),
  z.object({ action: z.literal("mode"), storageId: z.string().uuid(), mode: z.enum(["auto", "manual"]) }),
  z.object({
    action: z.literal("ems_settings"), storageId: z.string().uuid(),
    hasBattery: z.boolean(),
    houseFuseA: z.number().finite().positive().max(10000).nullable(),
    stationLimitA: z.number().finite().positive().max(10000).nullable(),
    marginKw: z.number().finite().min(0).max(1000),
    pvSurplus: z.boolean(),
    priority: z.enum(["storage", "vehicle"]),
    plan: ChargePlanBody,
  }),
  StationSetupBody,
]);

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = serviceClient();
    const caller = await resolveCaller(req, svc);
    if (!caller) return jsonResponse({ error: "Unauthorized" }, 401, cors);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse({ error: parsed.error.flatten() }, 400, cors);
    const body = parsed.data;

    if (body.action === "station_setup") return await handleStationSetup(svc, caller, body, cors);

    const { data: s } = await svc
      .from("energy_storages")
      .select("id, tenant_id, device_template, register_bindings, control_mode, max_charge_kw, max_discharge_kw, last_setpoint_kw, setpoint_integration_id, setpoint_control_uuid, heartbeat_control_uuid, zero_ref_meter_id, setpoint_send_factor, heartbeat_mode, heartbeat_enabled, current_soc_pct, soc_updated_at, min_soc_pct, location_id, charge_point_id, zero_grid_enabled, zero_schedule_mode, zero_window_start, zero_window_end")
      .eq("id", body.storageId)
      .maybeSingle();
    if (!s || !(await canAdminTenant(svc, caller, s.tenant_id))) return jsonResponse({ error: "Forbidden" }, 403, cors);

    // Einstellungen des Energiemanagements: Pflichtangaben und Sperren prüft der Server, nicht nur die Oberfläche.
    if (body.action === "ems_settings") {
      const plan = normalizeChargePlan(body.plan);
      const settings = {
        hasBattery: body.hasBattery, houseFuseA: body.houseFuseA, stationLimitA: body.stationLimitA, marginKw: body.marginKw,
        plan, pvSurplus: body.pvSurplus, priority: body.hasBattery ? body.priority : "storage" as const,
      };
      const errors = validateEmsSettings(settings, {
        hasRefMeter: !!s.zero_ref_meter_id,
        zeroEnabled: s.zero_grid_enabled !== false,
        zeroScheduleMode: s.zero_schedule_mode === "window" ? "window" : "always",
        zeroWindowStart: String(s.zero_window_start ?? "22:00"), zeroWindowEnd: String(s.zero_window_end ?? "08:00"),
      });
      if (errors.length > 0) return jsonResponse({ success: false, error: "Einstellungen unvollständig", errors }, 200, cors);
      let locationId = s.location_id ?? null;
      if (!locationId && s.charge_point_id) {
        const { data: cp } = await svc.from("charge_points").select("location_id").eq("id", s.charge_point_id).eq("tenant_id", s.tenant_id).maybeSingle();
        locationId = cp?.location_id ?? null;
      }
      if (!locationId) return jsonResponse({ success: false, error: "Kein Standort hinterlegt", errors: ["location_required"] }, 200, cors);
      const { error: locErr } = await svc.from("locations").update({ grid_fuse_a: body.houseFuseA }).eq("id", locationId).eq("tenant_id", s.tenant_id);
      if (locErr) throw locErr;
      const { error: upErr } = await svc.from("energy_storages").update({
        has_battery: settings.hasBattery, station_limit_a: body.stationLimitA, ems_margin_kw: body.marginKw,
        ems_charge_plan: plan, ems_pv_surplus: body.pvSurplus, ems_priority: settings.priority,
      }).eq("id", s.id);
      if (upErr) throw upErr;
      return jsonResponse({ success: true }, 200, cors);
    }
    if (!s.setpoint_integration_id) return jsonResponse({ error: "Kein Miniserver hinterlegt" }, 409, cors);

    const nowIso = new Date().toISOString();

    if (body.action === "heartbeat") {
      if (!s.heartbeat_control_uuid) return jsonResponse({ error: "Kein Heartbeat-Eingang hinterlegt" }, 409, cors);
      // Ausschalten: zuerst speichern (der laufende Takt liest die Einstellung bei jedem Schlag neu),
      // dann in jeder Signalart 0 senden – sonst bliebe der letzte Zählerwert bzw. die 1 stehen.
      if (!body.enabled) {
        await svc.from("energy_storages").update({ heartbeat_enabled: false }).eq("id", s.id);
        const off = heartbeatOffValue(s.heartbeat_mode);
        const err = await sendHeartbeatWithRetry(() => sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, off));
        await svc.from("energy_storages").update({ heartbeat_last_error: err }).eq("id", s.id);
        // Ein Schlag, der beim Ausschalten schon unterwegs war, kann die 0 überschreiben: kurz danach wiederholen.
        const again = new Promise((r) => setTimeout(r, HEARTBEAT_OFF_REPEAT_MS))
          .then(() => sendHeartbeatWithRetry(() => sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, off)))
          .catch((e) => console.error("[storage-control] heartbeat off", (e as Error).message));
        // deno-lint-ignore no-explicit-any
        (globalThis as any).EdgeRuntime?.waitUntil?.(again);
        return jsonResponse({ success: !err, enabled: false, error: err }, 200, cors);
      }
      // Einschalten – Freigabe: 1. Impuls/Zähler: sofort senden, danach übernimmt der Takt.
      const first = s.heartbeat_mode === "enable" ? 1 : heartbeatCommand(s.heartbeat_mode, Date.now());
      const err = first === null ? null : await sendHeartbeatWithRetry(() => sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, first));
      // Die Einstellung wird auch bei Sendefehler gespeichert: der Regler sendet beim nächsten Lauf erneut.
      await svc.from("energy_storages").update({
        heartbeat_enabled: true,
        heartbeat_last_error: s.heartbeat_mode === "enable" && err ? "heartbeat_connection_failed" : null,
        ...(err ? {} : { heartbeat_last_sent_at: nowIso }),
      }).eq("id", s.id);
      if (s.heartbeat_mode !== "enable") {
        // Takt sofort starten, bis der Regler ihn beim nächsten Lauf übernimmt.
        const loop = runStorageHeartbeats(svc, { storageId: s.id }).catch((e) => console.error("[storage-control] heartbeat", (e as Error).message));
        // deno-lint-ignore no-explicit-any
        (globalThis as any).EdgeRuntime?.waitUntil?.(loop);
      }
      return jsonResponse({ success: !err, enabled: body.enabled, error: err }, 200, cors);
    }

    if (!s.setpoint_control_uuid) return jsonResponse({ error: "Kein Sollwert-Eingang hinterlegt" }, 409, cors);

    if (body.action === "mode") {
      if (body.mode === "auto") {
        if (!s.zero_ref_meter_id) return jsonResponse({ error: "Kein Referenzzähler hinterlegt" }, 409, cors);
        const { data: saved, error: upErr } = await svc.from("energy_storages")
          .update({ control_mode: "zero_grid", allow_self_discharge: true, zero_last_state: null }).eq("id", s.id)
          .select("control_mode").single();
        if (upErr) throw upErr;
        if (saved?.control_mode !== "zero_grid") {
          return jsonResponse({ success: false, error: "Automatik konnte nicht gespeichert werden. Die Speicher-Schutzregel muss aktualisiert werden (Migration 0100)." }, 409, cors);
        }
        // Sofort regeln: der von Hand gesetzte Wert wird durch den eigenen Sollwert ersetzt.
        const [r] = await runZeroGridStorages(svc, new Date(), { storageId: s.id, event: "mode_auto" });
        const ok = !!r && r.state !== "error" && r.state !== "not_configured";
        return jsonResponse({ success: ok, mode: "auto", state: r?.state ?? "error", appliedKw: r?.setpoint_kw ?? null, error: ok ? null : "Sollwert konnte nicht gesendet werden" }, 200, cors);
      }
      // Handbetrieb: Automatik aus und neutral stellen, bis ein Wert von Hand gesendet wird.
      const err = await sendLoxoneValue(s.setpoint_integration_id, s.setpoint_control_uuid, 0);
      await svc.from("energy_storages").update({
        control_mode: "monitor_only", zero_last_state: null,
        last_setpoint_kw: err ? Number(s.last_setpoint_kw ?? 0) : 0, last_setpoint_at: nowIso, last_setpoint_error: err,
      }).eq("id", s.id);
      const diagnostics = await fetchStorageDiagnostics(svc, s);
      await backfillSetpointAck(svc, s.id, diagnostics);
      await writeControlLog(svc, s, {
        event: "mode_manual", state: err ? "error" : "manual", prevSetpointKw: Number(s.last_setpoint_kw ?? 0), setpointKw: 0, sentRaw: 0,
        socPct: effectiveSocPct(s.current_soc_pct, s.soc_updated_at), sendError: err, diagnostics,
      });
      return jsonResponse({ success: !err, mode: "manual", appliedKw: 0, error: err }, 200, cors);
    }

    const current = Number(s.last_setpoint_kw ?? 0);
    const reference = s.zero_ref_meter_id ? await resolveMeterPower(svc, s.zero_ref_meter_id) : null;
    const gridKw = reference?.kw ?? null;
    const limits = await fetchStoragePowerLimits(svc, s);
    // Akkuschutz auch von Hand: fehlender oder über 15 Minuten alter Ladestand gilt als unbekannt.
    const socPct = effectiveSocPct(s.current_soc_pct, s.soc_updated_at);
    const minSocPct = Number(s.min_soc_pct ?? 5);
    const applied = clampManualSetpointKw({
      requestedKw: body.kw, gridKw, currentSetpointKw: current,
      maxChargeKw: limits.maxChargeKw, maxDischargeKw: limits.maxDischargeKw, socPct, minSocPct,
    });
    const limiting = applied === body.kw ? null
      : body.kw > 0 ? (socPct !== null && socPct >= 100 ? "soc_full" : "charge_limit")
      : socPct === null ? "soc_unknown"
      : socPct <= minSocPct ? "soc_min"
      : Math.abs(applied) >= limits.maxDischargeKw ? "discharge_limit" : "grid_export_guard";
    const sentValue = toMiniserverSetpoint(applied, storageSetpointFactor(s));
    const err = await sendLoxoneValue(s.setpoint_integration_id, s.setpoint_control_uuid, sentValue);
    await svc.from("energy_storages").update({
      last_setpoint_kw: err ? current : applied,
      last_setpoint_at: nowIso,
      last_setpoint_error: err,
      // Wert von Hand → Automatik aus, sonst überschreibt der nächste Regellauf den Wert.
      ...(s.control_mode === "monitor_only" ? {} : { control_mode: "monitor_only", zero_last_state: null }),
    }).eq("id", s.id);
    const diagnostics = await fetchStorageDiagnostics(svc, s);
    await backfillSetpointAck(svc, s.id, diagnostics);
    await writeControlLog(svc, s, {
      event: "manual_setpoint", state: err ? "error" : "manual", reference, prevSetpointKw: current, setpointKw: applied, sentRaw: sentValue,
      limiting,
      maxChargeKw: limits.maxChargeKw, maxDischargeKw: limits.maxDischargeKw,
      socPct, sendError: err, diagnostics,
    });
    return jsonResponse({ success: !err, switchedToManual: s.control_mode !== "monitor_only", requestedKw: body.kw, appliedKw: applied, limiting, sentValue, gridKw, error: err }, 200, cors);
  } catch (e) {
    console.error("[storage-control]", (e as Error).message);
    return jsonResponse({ error: "Interner Fehler" }, 500, cors);
  }
});
