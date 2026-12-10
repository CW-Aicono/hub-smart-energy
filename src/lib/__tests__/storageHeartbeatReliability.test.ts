import { afterEach, expect, it, vi } from "vitest";
const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../../../supabase/functions/_shared/loxoneCommand.ts", () => ({ sendLoxoneValue: send, readLoxoneValue: vi.fn().mockResolvedValue(null) }));
import { runStorageHeartbeats } from "../../../supabase/functions/_shared/storageHeartbeat";
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });
it("persists warnings only on the second failed tick and clears them on recovery", async () => {
  vi.useFakeTimers();
  send.mockResolvedValueOnce("peer closed").mockResolvedValueOnce("peer closed")
    .mockResolvedValueOnce("peer closed").mockResolvedValueOnce("peer closed").mockResolvedValueOnce(null);
  const updates: Record<string, unknown>[] = [];
  const storage = { id: "s", heartbeat_mode: "counter", setpoint_integration_id: "i", heartbeat_control_uuid: "h" };
  const admin = { from: () => {
    const q: any = { select: () => q, eq: () => q, in: () => q, not: () => q,
      update: (value: Record<string, unknown>) => { updates.push(value); return q; },
      then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [storage], error: null }).then(resolve) };
    return q;
  }};
  const task = runStorageHeartbeats(admin, { beats: 3 });
  await vi.runAllTimersAsync();
  expect(await task).toBe(1);
  expect(updates.map((u) => u.heartbeat_last_error)).toEqual([null, "heartbeat_connection_failed", null]);
  expect(updates[0].heartbeat_last_sent_at).toBeUndefined();
  expect(updates[2].heartbeat_last_sent_at).toEqual(expect.any(String));
});
it("counts a failed pulse reset as a failed tick instead of silently reporting success", async () => {
  vi.useFakeTimers();
  send.mockResolvedValueOnce(null).mockResolvedValueOnce("HTTP 403")
    .mockResolvedValueOnce(null).mockResolvedValueOnce("HTTP 403");
  const errors: unknown[] = [];
  const admin = { from: () => {
    const q: any = { select: () => q, eq: () => q, in: () => q, not: () => q,
      update: (value: any) => { errors.push(value.heartbeat_last_error); return q; },
      then: (resolve: any) => Promise.resolve({ data: [{ id: "s", heartbeat_mode: "pulse", setpoint_integration_id: "i", heartbeat_control_uuid: "h" }], error: null }).then(resolve) };
    return q;
  }};
  const task = runStorageHeartbeats(admin, { beats: 2 });
  await vi.runAllTimersAsync(); await task;
  expect(errors).toEqual([null, "heartbeat_connection_failed"]);
  expect(send.mock.calls.map((call) => call[2])).toEqual(["1", "0", "1", "0"]);
});

it("records every successful 10-second heartbeat tick for the separate send display", async () => {
  vi.useFakeTimers();
  send.mockResolvedValue(null);
  const updates: Record<string, unknown>[] = [];
  const admin = { from: () => {
    const q: any = { select: () => q, eq: () => q, in: () => q, not: () => q,
      update: (value: Record<string, unknown>) => { updates.push(value); return q; },
      then: (resolve: any) => Promise.resolve({ data: [{ id: "s", heartbeat_mode: "counter", setpoint_integration_id: "i", heartbeat_control_uuid: "h" }], error: null }).then(resolve) };
    return q;
  }};
  const task = runStorageHeartbeats(admin, { beats: 3 });
  await vi.runAllTimersAsync();
  expect(await task).toBe(3);
  expect(updates).toHaveLength(3);
  const times = updates.map((u) => Date.parse(String(u.heartbeat_last_sent_at)));
  expect(times[1] - times[0]).toBe(10_000);
  expect(times[2] - times[1]).toBe(10_000);
});
