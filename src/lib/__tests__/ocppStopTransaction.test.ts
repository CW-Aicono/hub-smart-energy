import { describe, it, expect, vi } from "vitest";
import { processStopTransaction } from "../../../docs/ocpp-persistent-server/src/stopTransaction";
import { pickSessionForTransaction } from "../../../supabase/functions/ocpp-persistent-api/sessionLookup";

const payload = { transactionId: 1794990506, meterStop: 8741981, timestamp: "2026-11-18T15:10:34Z", reason: "EVDisconnected" };
const noLog = { warn: () => {}, error: () => {} };

describe("OCPP StopTransaction is always confirmed", () => {
  it("saves the stop and confirms it", async () => {
    const updateSession = vi.fn(async () => {});
    const r = await processStopTransaction(
      { ...noLog, getSession: async () => ({ id: "s1", meter_start: 8741407 }), updateSession },
      "pk", "cp", payload,
    );
    expect(r.response).toEqual({ idTagInfo: { status: "Accepted" } });
    expect(await r.settled).toBe("saved");
    expect(updateSession).toHaveBeenCalledWith("s1", expect.objectContaining({
      meter_stop: 8741981, status: "completed", energy_kwh: 0.574, stop_reason: "EVDisconnected",
    }));
  });

  it("confirms a stop for an unknown session", async () => {
    const updateSession = vi.fn(async () => {});
    const r = await processStopTransaction({ ...noLog, getSession: async () => null, updateSession }, "pk", "cp", payload);
    expect(r.response.idTagInfo.status).toBe("Accepted");
    expect(await r.settled).toBe("not_found");
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("confirms even when the backend fails and saves on a later retry", async () => {
    let calls = 0;
    const updateSession = vi.fn(async () => {});
    const r = await processStopTransaction({
      ...noLog,
      getSession: async () => {
        calls++;
        if (calls < 3) throw new Error("JSON object requested, multiple (or no) rows returned");
        return { id: "s1", meter_start: 8741407 };
      },
      updateSession, retryDelaysMs: [0, 0, 0], sleep: async () => {},
    }, "pk", "cp", payload);
    expect(r.response.idTagInfo.status).toBe("Accepted");
    expect(await r.settled).toBe("saved");
    expect(updateSession).toHaveBeenCalledTimes(1);
  });

  it("still confirms when every retry fails", async () => {
    const r = await processStopTransaction({
      ...noLog,
      getSession: async () => { throw new Error("backend down"); },
      updateSession: async () => {}, retryDelaysMs: [0, 0], sleep: async () => {},
    }, "pk", "cp", payload);
    expect(r.response.idTagInfo.status).toBe("Accepted");
    expect(await r.settled).toBe("failed");
  });
});

describe("session lookup tolerates duplicate rows", () => {
  it("returns null without rows", () => {
    expect(pickSessionForTransaction([])).toBeNull();
    expect(pickSessionForTransaction(null)).toBeNull();
  });
  it("prefers the open session over a closed duplicate", () => {
    const picked = pickSessionForTransaction([
      { id: "closed", meter_start: 1, start_time: "2026-11-18T06:05:10Z", stop_time: "2026-11-18T07:00:00Z" },
      { id: "open", meter_start: 2, start_time: "2026-11-18T06:05:09Z", stop_time: null },
    ]);
    expect(picked?.id).toBe("open");
  });
  it("takes the newest when all duplicates are closed", () => {
    const picked = pickSessionForTransaction([
      { id: "old", meter_start: 1, start_time: "2026-11-18T06:05:09Z", stop_time: "2026-11-18T07:00:00Z" },
      { id: "new", meter_start: 2, start_time: "2026-11-18T06:05:12Z", stop_time: "2026-11-18T07:00:00Z" },
    ]);
    expect(picked?.id).toBe("new");
  });
});
