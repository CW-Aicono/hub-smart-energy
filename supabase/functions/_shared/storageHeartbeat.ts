import { HEARTBEAT_INTERVAL_MS, HEARTBEAT_PULSE_MS, heartbeatCommand, heartbeatResetValue } from "./elmiAio.ts";
import { sendLoxoneValue } from "./loxoneCommand.ts";

/**
 * Der Regler (Cron alle 3 Minuten) startet jeweils einen neuen Takt; 18 Sendungen im
 * 10-s-Abstand decken die Zeit bis dahin lückenlos. Mit 12 entstand je Lauf eine Pause
 * von 60 s – länger als die 30 s, die die ELMI ohne Heartbeat-Änderung duldet.
 */
export const HEARTBEAT_BEATS_PER_RUN = 18;

/**
 * Heartbeat der Speicher (ELMI AiO Register 1204): AICONO sendet alle 10 s einen
 * Impuls (1, nach 2 s wieder 0) bzw. Zählerwert an den Heartbeat-Eingang des Miniservers. Fällt AICONO
 * oder die Verbindung aus, bleibt der Heartbeat aus und die Station geht nach
 * ihrem Watchdog in die eigene Standard-Strategie.
 */
// deno-lint-ignore no-explicit-any
export async function runStorageHeartbeats(admin: any, opts: { storageId?: string; beats?: number } = {}): Promise<number> {
  const beats = opts.beats ?? HEARTBEAT_BEATS_PER_RUN;
  const started = Date.now();
  const lastError = new Map<string, string | null>();
  let sent = 0;

  for (let i = 0; i < beats; i++) {
    const due = started + i * HEARTBEAT_INTERVAL_MS;
    const wait = due - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));

    // Bei jedem Takt neu lesen: Ausschalten wirkt innerhalb von 10 s.
    let q = admin
      .from("energy_storages")
      .select("id, setpoint_integration_id, heartbeat_control_uuid, heartbeat_mode")
      .eq("heartbeat_enabled", true)
      .in("heartbeat_mode", ["pulse", "counter"])
      .not("heartbeat_control_uuid", "is", null)
      .not("setpoint_integration_id", "is", null);
    if (opts.storageId) q = q.eq("id", opts.storageId);
    const { data: storages, error } = await q;
    if (error) throw error;
    if (!storages?.length) return sent;

    // deno-lint-ignore no-explicit-any
    await Promise.all(storages.map(async (s: any) => {
      const cmd = heartbeatCommand(s.heartbeat_mode, Date.now());
      if (cmd === null) return;
      const err = await sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, cmd);
      if (!err) sent++;
      // Impuls: nach kurzer Zeit selbst auf 0 zurücksetzen, sonst bliebe der Eingang dauerhaft auf 1.
      const reset = heartbeatResetValue(s.heartbeat_mode);
      if (!err && reset !== null) {
        await new Promise((r) => setTimeout(r, HEARTBEAT_PULSE_MS));
        await sendLoxoneValue(s.setpoint_integration_id, s.heartbeat_control_uuid, reset);
      }
      // Nur beim ersten und letzten Takt sowie bei geändertem Fehlerstand speichern (wenig Schreiblast).
      const changed = lastError.has(s.id) && lastError.get(s.id) !== err;
      lastError.set(s.id, err);
      if (i === 0 || i === beats - 1 || changed) {
        await admin.from("energy_storages").update({
          heartbeat_last_error: err,
          ...(err ? {} : { heartbeat_last_sent_at: new Date().toISOString() }),
        }).eq("id", s.id);
      }
    }));
  }
  return sent;
}
