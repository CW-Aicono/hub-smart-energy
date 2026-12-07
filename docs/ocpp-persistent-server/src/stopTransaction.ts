/**
 * StopTransaction-Verarbeitung.
 *
 * Regel: Die Ladestation bekommt IMMER eine Bestätigung (StopTransaction.conf).
 * Stationen (z. B. MENNEKES Amedio/AMTRON) behalten unbestätigte Stopps im Speicher,
 * senden sie nach jedem Verbindungsaufbau erneut und trennen nach einem Timeout die
 * Verbindung — ein Backend-Fehler darf deshalb nie als CALLERROR zurückgehen.
 * Schlägt das Speichern fehl, wird es im Hintergrund wiederholt.
 */

export interface StopTransactionDeps {
  getSession: (chargePointPk: string, transactionId: number) => Promise<{ id: string; meter_start: number | null } | null>;
  updateSession: (id: string, patch: Record<string, unknown>) => Promise<void>;
  warn: (msg: string, meta?: Record<string, unknown>) => void;
  error: (msg: string, meta?: Record<string, unknown>) => void;
  /** Wartezeiten der Hintergrund-Wiederholungen in ms. */
  retryDelaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
}

export interface StopTransactionResult {
  response: { idTagInfo: { status: "Accepted" } };
  /** Wird erfüllt, sobald das Speichern (inkl. Wiederholungen) abgeschlossen ist. */
  settled: Promise<"saved" | "not_found" | "failed">;
}

const DEFAULT_RETRY_DELAYS_MS = [2_000, 10_000, 30_000, 120_000];
const ACCEPTED = { idTagInfo: { status: "Accepted" as const } };

async function persist(
  deps: StopTransactionDeps,
  chargePointPk: string,
  payload: Record<string, unknown>,
): Promise<"saved" | "not_found"> {
  const transactionId = Number(payload.transactionId);
  const meterStop = Number(payload.meterStop);
  const ts = (payload.timestamp as string) ?? new Date().toISOString();
  const reason = (payload.reason as string) ?? null;
  const row = await deps.getSession(chargePointPk, transactionId);
  if (!row) return "not_found";
  const energyKwh = Number.isFinite(meterStop)
    ? Math.max(0, (meterStop - (row.meter_start ?? 0)) / 1000)
    : 0;
  await deps.updateSession(row.id, {
    meter_stop: Number.isFinite(meterStop) ? meterStop : null,
    stop_time: ts,
    stop_reason: reason,
    status: "completed",
    energy_kwh: energyKwh,
  });
  return "saved";
}

export async function processStopTransaction(
  deps: StopTransactionDeps,
  chargePointPk: string,
  chargePointId: string,
  payload: Record<string, unknown>,
): Promise<StopTransactionResult> {
  const meta = { chargePointId, transactionId: payload.transactionId };
  try {
    const outcome = await persist(deps, chargePointPk, payload);
    if (outcome === "not_found") {
      deps.warn("StopTransaction for unknown session confirmed without saving", meta);
    }
    return { response: ACCEPTED, settled: Promise.resolve(outcome) };
  } catch (e) {
    deps.error("StopTransaction save failed, confirming anyway and retrying in background", {
      ...meta, error: (e as Error).message,
    });
  }

  const delays = deps.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const settled = (async (): Promise<"saved" | "not_found" | "failed"> => {
    for (let i = 0; i < delays.length; i++) {
      await sleep(delays[i]);
      try {
        const outcome = await persist(deps, chargePointPk, payload);
        if (outcome === "not_found") deps.warn("StopTransaction retry: session not found", meta);
        return outcome;
      } catch (e) {
        deps.warn("StopTransaction retry failed", { ...meta, attempt: i + 1, error: (e as Error).message });
      }
    }
    deps.error("StopTransaction could not be saved after retries — session stays open", {
      ...meta, payload: JSON.stringify(payload).substring(0, 500),
    });
    return "failed";
  })();
  return { response: ACCEPTED, settled };
}
