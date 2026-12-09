import { fetchStoragePowerLimits, storageSetpointFactor } from "./elmiRegisterSettings.ts";
import { resolveMeterPower } from "./meterPower.ts";
import { effectiveSocPct } from "./storageSoc.ts";
import { backfillSetpointAck, fetchStorageDiagnostics, limitingFactor, writeControlLog, type ControlLogEvent } from "./storageControlLog.ts";
import { berlinMinutesOfDay, computeZeroGridSetpoint, toMiniserverSetpoint } from "./elmiAio.ts";
import { sendLoxoneValue } from "./loxoneCommand.ts";

/**
 * Nullregelung für Speicher mit control_mode = 'zero_grid' (z. B. ELMI AiO 360).
 * Sollwert und Heartbeat-Freigabe gehen an virtuelle Eingänge des Miniservers,
 * der sie per Modbus TCP in Register 1200/1204 schreibt.
 */
// deno-lint-ignore no-explicit-any
export async function runZeroGridStorages(admin: any, now = new Date(), opts: { storageId?: string; event?: ControlLogEvent } = {}): Promise<any[]> {
  let q = admin
    .from("energy_storages")
    .select("id, tenant_id, device_template, register_bindings, min_setpoint_kw, setpoint_send_factor, heartbeat_mode, max_charge_kw, max_discharge_kw, current_soc_pct, soc_updated_at, last_setpoint_kw, setpoint_integration_id, setpoint_control_uuid, zero_ref_meter_id, zero_schedule_mode, zero_window_start, zero_window_end, zero_buffer_kw, min_soc_pct, heartbeat_enabled, heartbeat_control_uuid")
    .eq("control_mode", "zero_grid")
    .eq("status", "active");
  // Einzelner Speicher: sofortiger Regellauf beim Umschalten auf Automatik.
  if (opts.storageId) q = q.eq("id", opts.storageId);
  const { data: storages, error } = await q;
  if (error) throw error;

  const results: any[] = [];
  for (const s of storages ?? []) {
    try {
      const patch: Record<string, unknown> = {};
      const event = opts.event ?? "run";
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

      // Heartbeat-Freigabe bei jedem Lauf bestätigen, damit Miniserver und Einstellung übereinstimmen.
      // Nur bei „Freigabe“: Impuls und Zähler sendet der Heartbeat-Takt alle 10 s selbst.
      if (s.heartbeat_control_uuid && s.heartbeat_mode === "enable") {
        patch.heartbeat_last_error = await sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, s.heartbeat_enabled ? 1 : 0);
        if (!patch.heartbeat_last_error) patch.heartbeat_last_sent_at = now.toISOString();
      }

      const reference = s.zero_ref_meter_id ? await resolveMeterPower(admin, s.zero_ref_meter_id) : null;
      const gridKw = reference?.kw ?? null;
      const current = Number(s.last_setpoint_kw ?? 0);
      const limits = await fetchStoragePowerLimits(admin, s, now);
      // Fehlender oder über 15 Minuten alter Ladestand gilt als unbekannt.
      const socPct = effectiveSocPct(s.current_soc_pct, s.soc_updated_at, now);
      const calc = {
        gridKw,
        currentSetpointKw: current,
        bufferKw: Number(s.zero_buffer_kw ?? 0),
        minKw: Number(s.min_setpoint_kw ?? 5),
        maxChargeKw: limits.maxChargeKw,
        maxDischargeKw: limits.maxDischargeKw,
        socPct,
        minSocPct: Number(s.min_soc_pct ?? 5),
      };
      const { setpointKw, state } = computeZeroGridSetpoint({
        ...calc,
        scheduleMode: s.zero_schedule_mode === "window" ? "window" : "always",
        windowStart: s.zero_window_start,
        windowEnd: s.zero_window_end,
        nowMinutes: berlinMinutesOfDay(now),
        heartbeatOk: !s.heartbeat_control_uuid || !!s.heartbeat_enabled,
      });

      const sentRaw = toMiniserverSetpoint(setpointKw, storageSetpointFactor(s));
      const sendError = await sendLoxoneValue(s.setpoint_integration_id, s.setpoint_control_uuid, sentRaw);
      await admin.from("energy_storages").update({
        ...patch,
        last_setpoint_kw: sendError ? current : setpointKw,
        last_setpoint_at: now.toISOString(),
        last_setpoint_error: sendError,
        zero_last_state: sendError ? "error" : state,
      }).eq("id", s.id);
      results.push({ storage_id: s.id, state: sendError ? "error" : state, setpoint_kw: setpointKw });

      // Regelverlauf: erst nach Versand und Speicherung; Fehler hier ändern nichts am Ablauf.
      const diagnostics = await fetchStorageDiagnostics(admin, s);
      await backfillSetpointAck(admin, s.id, diagnostics);
      await writeControlLog(admin, s, {
        event, state: sendError ? "error" : state, reference, prevSetpointKw: current, setpointKw, sentRaw,
        limiting: state === "active" ? limitingFactor(calc) : null,
        maxChargeKw: limits.maxChargeKw, maxDischargeKw: limits.maxDischargeKw, socPct, sendError, diagnostics,
      }, now);
    } catch (e) {
      console.error(`[zero-grid] storage ${s.id}:`, (e as Error).message);
      results.push({ storage_id: s.id, state: "error" });
    }
  }
  return results;
}
