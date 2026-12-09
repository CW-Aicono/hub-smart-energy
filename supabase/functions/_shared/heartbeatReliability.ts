/** Retry only idempotent heartbeat writes, never arbitrary commands. */
export const HEARTBEAT_RETRY_MS = 500;
export const HEARTBEAT_FAILURE_THRESHOLD = 2;
export function isTransientHeartbeatError(error: string): boolean {
  return /peer closed|connection (error|reset|closed)|tcp.?reset|sendrequest|timed? ?out|timeout|HTTP (502|503|504)/i.test(error);
}
export async function sendHeartbeatWithRetry(send: () => Promise<string | null>, wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))): Promise<string | null> {
  const error = await send();
  if (!error || !isTransientHeartbeatError(error)) return error;
  await wait(HEARTBEAT_RETRY_MS);
  return send();
}
export function heartbeatFailureState(previousFailures: number, error: string | null) {
  const failures = error ? previousFailures + 1 : 0;
  return { failures, visibleError: failures >= HEARTBEAT_FAILURE_THRESHOLD ? "heartbeat_connection_failed" : null };
}
/** Absolute Sollwerte (Register 1200) sind wiederholbar: derselbe Sofort-Wiederholversuch wie beim Heartbeat. */
export const sendSetpointWithRetry = sendHeartbeatWithRetry;
