import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const db = vi.hoisted(() => ({
  tables: {} as Record<string, any[]>,
  rpc: null as any,
  writes: [] as string[],
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const filters: [string, any][] = [];
    const ins: [string, any[]][] = [];
    const run = () =>
      (db.tables[table] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v) && ins.every(([k, vs]) => vs.includes(r[k])));
    const b: any = {
      select: () => b,
      order: () => b,
      eq: (k: string, v: any) => { filters.push([k, v]); return b; },
      in: (k: string, vs: any[]) => { ins.push([k, vs]); return b; },
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      insert: () => { db.writes.push(`insert ${table}`); return b; },
      update: () => { db.writes.push(`update ${table}`); return b; },
      delete: () => { db.writes.push(`delete ${table}`); return b; },
      then: (ok: any, fail: any) => Promise.resolve({ data: run(), error: null }).then(ok, fail),
    };
    return b;
  };
  return { supabase: { from: (t: string) => builder(t), rpc: (...args: any[]) => db.rpc(...args) } };
});
vi.mock("@/hooks/useTenantQuery", () => ({ useTenantQuery: () => ({ tenantId: "t1", ready: true }) }));
vi.mock("@/hooks/useLocations", () => ({ useLocations: () => ({ locations: [{ id: "l1", name: "Haus A" }] }) }));
vi.mock("@/hooks/useAnalysisWorkspaceShares", () => ({
  useTenantUsers: () => ({ data: [{ id: "u1", contact_person: "Mia Mieter", email: "mia@example.org" }] }),
}));
vi.mock("@/hooks/useTranslation", async () => {
  const { translations } = await import("@/i18n/translations");
  return { useTranslation: () => ({ t: (key: string) => (translations as any)[key]?.de ?? key, language: "de" }) };
});
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { EditUserMetersDialog } from "../EditUserMetersDialog";
import { MeterAccessSection } from "@/components/locations/MeterAccessSection";

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T09:00:00Z"));
  db.writes = [];
  db.rpc = vi.fn().mockResolvedValue({ data: { changed: true }, error: null });
  toast.success.mockClear();
  toast.error.mockClear();
  const meter = (id: string, name: string, visibility_mode: string) => ({ id, name, visibility_mode, location_id: "l1", tenant_id: "t1", is_archived: false });
  db.tables = {
    meters: [
      meter("m1", "Strom Whg 3", "restricted"),
      meter("m2", "Wärme Whg 3", "restricted"),
      meter("m3", "Allgemeinstrom", "all"),
      meter("m4", "PV Mieter", "restricted"),
      meter("m5", "Wasser alt", "restricted"),
    ],
    user_meter_access: [
      { id: "g1", tenant_id: "t1", meter_id: "m1", user_id: "u1", valid_from: "2026-12-01", valid_to: "2026-12-31" },
      { id: "g5", tenant_id: "t1", meter_id: "m5", user_id: "u1", valid_from: "2026-01-01", valid_to: "2026-11-30" },
      { id: "gx", tenant_id: "t1", meter_id: "m2", user_id: "u2", valid_from: null, valid_to: null },
    ],
    tenant_electricity_tenants: [
      { id: "c1", tenant_id: "t1", auth_user_id: "u1", status: "active", meter_id: "m4", move_in_date: "2026-03-01", move_out_date: null },
    ],
    tenant_electricity_tenant_meters: [],
  };
});
afterEach(() => vi.useRealTimers());

const openDialog = async (onOpenChange = vi.fn()) => {
  wrap(<EditUserMetersDialog userId="u1" userName="Mia Mieter" open onOpenChange={onOpenChange} />);
  await screen.findByText("Strom Whg 3");
  return onOpenChange;
};
const rowOf = (id: string) => within(screen.getByTestId(`user-meter-row-${id}`));

describe("Zähler-Freigaben in der Benutzerverwaltung", () => {
  it("zeigt je Zähler den Zugriffsweg: Alle Benutzer, Freigabe, Mieterstrom-Vertrag", async () => {
    await openDialog();
    expect(screen.getByText("Haus A")).toBeInTheDocument();

    expect(rowOf("m3").getByText("Alle Benutzer")).toBeInTheDocument();
    expect(rowOf("m3").getByRole("checkbox")).toBeDisabled();

    expect(rowOf("m1").getByText("Freigabe")).toBeInTheDocument();
    expect(rowOf("m1").getByRole("checkbox")).toBeChecked();
    expect(rowOf("m1").getByLabelText("Gültig ab")).toHaveValue("2026-12-01");
    expect(rowOf("m1").getByLabelText("Gültig bis einschließlich")).toHaveValue("2026-12-31");

    expect(rowOf("m4").getByText("Mieterstrom-Vertrag")).toBeInTheDocument();
    expect(rowOf("m4").getByText(/Einzug 01\.03\.2026 – Auszug offen/)).toBeInTheDocument();
    expect(rowOf("m4").getByRole("checkbox")).not.toBeChecked();

    // Freigabe eines anderen Benutzers erscheint hier nicht
    expect(rowOf("m2").getByRole("checkbox")).not.toBeChecked();
  });

  it("zeigt abgelaufene Freigaben mit Datum", async () => {
    await openDialog();
    expect(rowOf("m5").getByText("Abgelaufen am 30.11.2026")).toBeInTheDocument();
    expect(rowOf("m5").getByRole("checkbox")).toBeChecked();
    expect(rowOf("m1").queryByText(/Abgelaufen am/)).toBeNull();
  });

  it("Benutzer-Dialog und Zähler-Dialog zeigen denselben Stand", async () => {
    await openDialog();
    wrap(<MeterAccessSection meterId="m1" />);
    const section = within(await screen.findByTestId("meter-access-section"));
    expect(await section.findByText("Mia Mieter")).toBeInTheDocument();
    expect(section.getByText("01.12.2026 – 31.12.2026")).toBeInTheDocument();
    expect(rowOf("m1").getByLabelText("Gültig ab")).toHaveValue("2026-12-01");
    expect(rowOf("m1").getByLabelText("Gültig bis einschließlich")).toHaveValue("2026-12-31");
    expect(section.getByText("Gültig bis einschließlich")).toBeInTheDocument();
  });

  it("speichert alle Änderungen in genau einem Aufruf und schreibt nie direkt in die Tabelle", async () => {
    const onOpenChange = await openDialog();
    expect(screen.getByRole("button", { name: "Speichern" })).toBeDisabled();

    fireEvent.click(screen.getByLabelText("Alle Zähler dieses Standorts"));
    fireEvent.click(rowOf("m5").getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));

    await waitFor(() => expect(db.rpc).toHaveBeenCalledTimes(1));
    expect(db.rpc).toHaveBeenCalledWith("set_user_meter_access_bulk", {
      p_user_id: "u1",
      p_changes: [
        { meter_id: "m2", action: "grant", valid_from: "2026-12-14", valid_to: null },
        { meter_id: "m4", action: "grant", valid_from: "2026-12-14", valid_to: null },
        { meter_id: "m5", action: "revoke", valid_from: null, valid_to: null },
      ],
    });
    expect(db.writes).toEqual([]);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("lehnt die Datenbank ab, bleibt der Dialog offen und meldet, dass nichts geändert wurde", async () => {
    db.rpc = vi.fn().mockResolvedValue({ data: null, error: new Error("forbidden_meter") });
    const onOpenChange = await openDialog();
    fireEvent.click(rowOf("m2").getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][0]).toContain("es wurde nichts geändert");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sperrt das Speichern bei „Gültig ab“ nach „Gültig bis einschließlich“", async () => {
    await openDialog();
    fireEvent.change(rowOf("m1").getByLabelText("Gültig bis einschließlich"), { target: { value: "2026-11-01" } });
    expect(screen.getByRole("button", { name: "Speichern" })).toBeDisabled();
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
