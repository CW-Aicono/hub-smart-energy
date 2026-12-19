import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const db = vi.hoisted(() => ({ tables: {} as Record<string, any[]>, rpc: null as any, writes: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const filters: [string, any][] = [];
    const run = () => (db.tables[table] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v));
    const b: any = {
      select: () => b, order: () => b,
      eq: (k: string, v: any) => { filters.push([k, v]); return b; },
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      insert: () => { db.writes.push(`insert ${table}`); return b; },
      update: () => { db.writes.push(`update ${table}`); return b; },
      upsert: () => { db.writes.push(`upsert ${table}`); return b; },
      delete: () => { db.writes.push(`delete ${table}`); return b; },
      then: (ok: any, fail: any) => Promise.resolve({ data: run(), error: null }).then(ok, fail),
    };
    return b;
  };
  return { supabase: { from: (t: string) => builder(t), rpc: (...args: any[]) => db.rpc(...args), functions: { invoke: () => { db.writes.push("invoke"); return Promise.resolve({ data: null, error: null }); } } } };
});
vi.mock("@/hooks/useTranslation", async () => {
  const { translations } = await import("@/i18n/translations");
  return { useTranslation: () => ({ t: (key: string) => (translations as any)[key]?.de ?? key, language: "de" }) };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TenantRightsCard } from "@/components/billing/TenantRightsCard";

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const grantCalls: any[] = [];

beforeEach(() => {
  grantCalls.length = 0; db.writes.length = 0;
  db.tables = {
    tenants: [{ id: "t1", package_billing: true, package_billing_from: null }],
    tenant_modules: [],
    pricing_packages: [{ code: "p1", name: "Monitoring & Alarmierung" }],
    pricing_unit_prices: [{ code: "charge_point", name: "Ladepunkt" }],
    module_catalog_flags: [{ module_code: "tenant_electricity", visibility: "on_request" }],
  };
  db.rpc = (name: string, args: any) => {
    if (name === "tenant_module_sources") return Promise.resolve({ error: null, data: [
      { module_code: "dashboard", kind: "base", ref: "basis", ended_on: null, valid: true },
      { module_code: "alerts", kind: "package", ref: "p1", ended_on: "2027-01-31", valid: true },
      { module_code: "ev_charging", kind: "unit", ref: "charge_point", ended_on: null, valid: true },
      { module_code: "tenant_electricity", kind: "grant", ref: null, ended_on: null, valid: true },
    ] });
    if (name === "effective_tenant_modules") return Promise.resolve({ data: [], error: null });
    if (name === "set_tenant_module_grant") { grantCalls.push(args); return Promise.resolve({ data: { individual_grant: args.p_grant, is_enabled: false, legacy_contract: false }, error: null }); }
    return Promise.resolve({ data: null, error: null });
  };
});

describe("Rechte aus Paketen", () => {
  it("zeigt Quelle und „gültig bis“ je Modul und kennzeichnet Beta / Pilot", async () => {
    wrap(<TenantRightsCard tenantId="t1" canGrant={false} />);
    const alerts = await screen.findByTestId("rights-row-alerts");
    expect(within(alerts).getByText("Paket: Monitoring & Alarmierung")).toBeInTheDocument();
    expect(within(alerts).getByText("31.1.2027")).toBeInTheDocument();
    expect(within(screen.getByTestId("rights-row-ev_charging")).getByText("Einheit: Ladepunkt")).toBeInTheDocument();
    expect(within(screen.getByTestId("rights-row-dashboard")).getByText("Basis")).toBeInTheDocument();
    const beta = screen.getByTestId("rights-row-tenant_electricity");
    expect(within(beta).getByText("Einzelfreischaltung")).toBeInTheDocument();
    expect(within(beta).getByText("Beta / Pilot")).toBeInTheDocument();
  });
  it("Partner-Ansicht: reine Anzeige ohne jeden Schalter, Module ohne Quelle fehlen", async () => {
    wrap(<TenantRightsCard tenantId="t1" canGrant={false} />);
    await screen.findByTestId("rights-row-alerts");
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(screen.queryByTestId("rights-row-peak_shaving")).toBeNull();
  });
  it("Portal: Einzelfreischaltung nur mit Begründung, ein Aufruf der geprüften Funktion, keine direkten Schreibzugriffe", async () => {
    wrap(<TenantRightsCard tenantId="t1" canGrant />);
    const row = await screen.findByTestId("rights-row-peak_shaving");
    expect(within(screen.getByTestId("rights-row-dashboard")).queryByRole("switch")).toBeNull();
    fireEvent.click(within(row).getByRole("switch"));
    const save = await screen.findByRole("button", { name: "Speichern" });
    expect(save).toBeDisabled();
    expect(screen.getByTestId("grant-billing-notice")).toHaveTextContent("Die Abrechnung ändert sich dadurch nicht.");
    fireEvent.change(screen.getByLabelText("Begründung (Pflicht)"), { target: { value: "abc" } });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Begründung (Pflicht)"), { target: { value: "Pilotkunde Lastspitzen" } });
    fireEvent.click(save);
    await waitFor(() => expect(grantCalls).toHaveLength(1));
    expect(grantCalls[0]).toEqual({ p_tenant: "t1", p_module: "peak_shaving", p_grant: true, p_reason: "Pilotkunde Lastspitzen" });
    expect(db.writes).toEqual([]);
  });
  it("Altvertrag: der Dialog sagt deutlich, dass das Modul berechnet bzw. nicht mehr berechnet wird", async () => {
    db.tables.tenants = [{ id: "t1", package_billing: false, package_billing_from: null }];
    wrap(<TenantRightsCard tenantId="t1" canGrant />);
    fireEvent.click(within(await screen.findByTestId("rights-row-peak_shaving")).getByRole("switch"));
    await waitFor(() => expect(screen.getByTestId("grant-billing-notice")).toHaveTextContent("Altvertrag: Modul wird ab sofort monatlich berechnet"));
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    fireEvent.click(within(screen.getByTestId("rights-row-tenant_electricity")).getByRole("switch"));
    await waitFor(() => expect(screen.getByTestId("grant-billing-notice")).toHaveTextContent("Altvertrag: Modul wird ab sofort nicht mehr berechnet"));
  });
});
