import { beforeEach, describe, expect, it, vi } from "vitest";
import { runZeroGridStorages } from "../../../supabase/functions/_shared/zeroGrid";
import { resolveMeterPower } from "../../../supabase/functions/_shared/meterPower";
import { sendLoxoneValue } from "../../../supabase/functions/_shared/loxoneCommand";

// The browser test compiler has no Deno types; this mocked edge dependency never reads env at runtime.
declare global {
  var Deno: { env: { get(name: string): string | undefined } };
}

vi.mock("../../../supabase/functions/_shared/meterPower", () => ({ resolveMeterPower: vi.fn() }));
vi.mock("../../../supabase/functions/_shared/loxoneCommand", () => ({ sendLoxoneValue: vi.fn() }));

const storage = {
  id: "test-storage", tenant_id: "test-tenant", min_setpoint_kw: 5,
  setpoint_send_factor: 10000, max_charge_kw: 10, max_discharge_kw: 20,
  current_soc_pct: 60, soc_updated_at: "2026-12-09T04:58:00Z", last_setpoint_kw: 10, setpoint_integration_id: "test-miniserver",
  setpoint_control_uuid: "test-input", zero_ref_meter_id: "test-meter",
  zero_schedule_mode: "always", zero_buffer_kw: 0.5, min_soc_pct: 10,
  heartbeat_enabled: true, heartbeat_control_uuid: "test-heartbeat", heartbeat_mode: "counter",
};
function adminFixture() {
  // update(...).eq(...) und die Laufsperre update(...).eq(...).or(...).select(...) liefern beide ein Ergebnis.
  const update = vi.fn(() => {
    const chain: any = { eq: vi.fn(() => chain), or: vi.fn(() => chain), select: vi.fn(() => chain), maybeSingle: vi.fn(() => chain),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [{ id: storage.id }], error: null }).then(resolve) };
    return chain;
  });
  const q = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [storage], error: null }).then(resolve),
    update,
  };
  return { admin: { from: vi.fn(() => q) }, q, update };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sendLoxoneValue).mockResolvedValue(null);
});
describe("immediate automatic storage setpoint", () => {
  it("replaces the manual 10 kW with the calculated setpoint and converts only on send", async () => {
    const { admin, q, update } = adminFixture();
    vi.mocked(resolveMeterPower).mockResolvedValue({ kw: 20, source: "snapshot", measuredAt: null });
    const result = await runZeroGridStorages(admin, new Date("2026-12-09T05:00:00Z"), { storageId: storage.id });
    expect(q.eq).toHaveBeenCalledWith("id", storage.id);
    expect(sendLoxoneValue).toHaveBeenCalledWith("test-miniserver", "test-input", -95000);
    expect(result[0]).toMatchObject({ state: "active", setpoint_kw: -9.5 });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ last_setpoint_kw: -9.5, last_setpoint_error: null }));
  });
  it("keeps the last confirmed manual value when the Miniserver rejects the automatic command", async () => {
    const { admin, update } = adminFixture();
    vi.mocked(resolveMeterPower).mockResolvedValue({ kw: 20, source: "snapshot", measuredAt: null });
    vi.mocked(sendLoxoneValue).mockResolvedValue("HTTP 404");
    const result = await runZeroGridStorages(admin, new Date("2026-12-09T05:00:00Z"), { storageId: storage.id });
    expect(result[0].state).toBe("error");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ last_setpoint_kw: 10, last_setpoint_error: "HTTP 404", zero_last_state: "error" }));
  });
});