import { describe, expect, it } from "vitest";
import { heartbeatAckOnline, heartbeatCounter, heartbeatFeedbackSeenAt } from "../../../supabase/functions/_shared/elmiAio";
import { resolveLoxoneChargePointLive } from "../../../supabase/functions/_shared/loxoneChargePointLive";
const now = Date.parse("2026-12-10T07:20:00Z");
describe("ELMI 1052 feedback, independent of sending", () => {
  it.each(["pulse", "counter", "enable"])("%s warns only after five minutes without matching feedback", (mode) => {
    const input = { mode, ackValue: 0, readAtMs: now, seenAtMs: now - 300_000, nowMs: now };
    expect(heartbeatAckOnline(input)).toBe(true);
    expect(heartbeatAckOnline({ ...input, seenAtMs: now - 300_001 })).toBe(false);
  });
  it("a fresh snapshot must not refresh an unmatched or missing 1052", () => {
    const input = { mode: "counter", ackValue: heartbeatCounter(now - 120_000), readAtMs: now, seenAtMs: now - 240_000, nowMs: now };
    expect(heartbeatFeedbackSeenAt(input)).toBe(now - 240_000);
    expect(heartbeatAckOnline(input)).toBe(true);
    expect(heartbeatFeedbackSeenAt({ ...input, ackValue: null })).toBe(now - 240_000);
  });
  it("a matching delivery refreshes feedback without a successful-send assumption", () => {
    expect(heartbeatFeedbackSeenAt({ mode: "counter", ackValue: heartbeatCounter(now - 10_000), readAtMs: now, nowMs: now })).toBe(now);
  });
  it("the station stays online during a polling gap and becomes offline after five minutes", () => {
    const input = { bindings: { power_sensor_id: "p", heartbeat_ack_sensor_id: "h" }, sensors: [{ id: "p", rawValue: 10, unit: "kW" }, { id: "h", rawValue: 0 }], fetchedAt: new Date(now).toISOString(), storage: { heartbeat_mode: "counter", heartbeat_ack_seen_at: new Date(now - 240_000).toISOString() }, now };
    expect(resolveLoxoneChargePointLive(input)).toMatchObject({ online: true, heartbeatOk: true });
    expect(resolveLoxoneChargePointLive({ ...input, now: now + 60_001 })).toMatchObject({ online: false, offlineReason: "heartbeat" });
  });
});
