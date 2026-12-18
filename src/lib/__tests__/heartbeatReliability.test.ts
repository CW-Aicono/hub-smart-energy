import { describe, expect, it, vi } from "vitest";
import { heartbeatFailureState, sendHeartbeatWithRetry } from "../../../supabase/functions/_shared/heartbeatReliability";

describe("Heartbeat reliability", () => {
  it("retries a peer-closed heartbeat after exactly 500 ms", async () => {
    const send = vi.fn().mockResolvedValueOnce("peer closed connection").mockResolvedValueOnce(null);
    const wait = vi.fn().mockResolvedValue(undefined);
    expect(await sendHeartbeatWithRetry(send, wait)).toBeNull();
    expect(wait).toHaveBeenCalledWith(500);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("shows the warning only after two failed ticks and clears it after success", () => {
    const first = heartbeatFailureState(0, "peer closed");
    expect(first).toEqual({ failures: 1, visibleError: null });
    const second = heartbeatFailureState(first.failures, "peer closed");
    expect(second).toEqual({ failures: 2, visibleError: "heartbeat_connection_failed" });
    expect(heartbeatFailureState(second.failures, null)).toEqual({ failures: 0, visibleError: null });
  });
  it("does not retry denied or invalid commands", async () => {
    const send = vi.fn().mockResolvedValue("HTTP 403");
    const wait = vi.fn();
    expect(await sendHeartbeatWithRetry(send, wait)).toBe("HTTP 403");
    expect(send).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });
  it("limits retries to one even during a persistent outage", async () => {
    const send = vi.fn().mockResolvedValue("connection reset");
    expect(await sendHeartbeatWithRetry(send, vi.fn().mockResolvedValue(undefined))).toBe("connection reset");
    expect(send).toHaveBeenCalledTimes(2);
  });
});
