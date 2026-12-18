import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildMeterAccessChanges,
  buildUserMeterRows,
  checkedDraft,
  grantedMeterNames,
  initialGrantDraft,
  invalidGrantDrafts,
  locationSelection,
  meterAccessPaths,
  setLocationChecked,
} from "@/lib/meterAccess";

const today = "2026-12-14";
const rows = buildUserMeterRows({
  meters: [
    { id: "m1", name: "Strom Whg 3", location_id: "l1", visibility_mode: "restricted" },
    { id: "m2", name: "Wärme Whg 3", location_id: "l1", visibility_mode: "restricted" },
    { id: "m3", name: "Allgemeinstrom", location_id: "l1", visibility_mode: "all" },
    { id: "m4", name: "PV Mieter", location_id: "l2", visibility_mode: "restricted" },
    { id: "m5", name: "Wasser alt", location_id: "l2", visibility_mode: "restricted" },
  ],
  grants: [
    { meter_id: "m1", valid_from: "2026-12-01", valid_to: null },
    { meter_id: "m5", valid_from: "2026-01-01", valid_to: "2026-11-30" },
    { meter_id: "m3", valid_from: null, valid_to: null },
  ],
  contracts: [{ meter_ids: ["m4"], move_in_date: "2026-03-01", move_out_date: null }],
});
const row = (id: string) => rows.find((r) => r.meterId === id)!;

describe("Zähler-Freigaben je Benutzer: Zugriffsweg", () => {
  it("„Alle Benutzer“ hat Vorrang, sonst Freigabe und/oder Mieterstrom-Vertrag", () => {
    expect(meterAccessPaths(row("m3"))).toEqual(["all"]);
    expect(meterAccessPaths(row("m1"))).toEqual(["grant"]);
    expect(meterAccessPaths(row("m4"))).toEqual(["contract"]);
    expect(meterAccessPaths(row("m2"))).toEqual([]);
    expect(row("m4").contract).toEqual({ move_in_date: "2026-03-01", move_out_date: null });
  });

  it("bearbeitbar sind nur eingeschränkte Zähler", () => {
    const draft = initialGrantDraft(rows);
    expect(Object.keys(draft).sort()).toEqual(["m1", "m2", "m4", "m5"]);
    expect(draft.m1).toEqual({ checked: true, validFrom: "2026-12-01", validTo: "" });
    expect(draft.m2.checked).toBe(false);
  });
});

describe("Zähler-Freigaben je Benutzer: Änderungen für das Speichern in einem Schritt", () => {
  it("ohne Änderung wird nichts gesendet", () => {
    expect(buildMeterAccessChanges(rows, initialGrantDraft(rows))).toEqual([]);
  });

  it("sendet nur Unterschiede: neu, geändert, entfernt", () => {
    const draft = initialGrantDraft(rows);
    draft.m2 = { checked: true, validFrom: "2026-12-14", validTo: "" };
    draft.m1 = { ...draft.m1, validTo: "2027-01-31" };
    draft.m5 = { ...draft.m5, checked: false };
    expect(buildMeterAccessChanges(rows, draft)).toEqual([
      { meter_id: "m1", action: "grant", valid_from: "2026-12-01", valid_to: "2027-01-31" },
      { meter_id: "m2", action: "grant", valid_from: "2026-12-14", valid_to: null },
      { meter_id: "m5", action: "revoke", valid_from: null, valid_to: null },
    ]);
  });

  it("Zähler auf „Alle Benutzer“ werden nie geändert, auch wenn eine alte Freigabe gespeichert ist", () => {
    const draft = { ...initialGrantDraft(rows), m3: { checked: false, validFrom: "", validTo: "" } };
    expect(buildMeterAccessChanges(rows, draft).some((c) => c.meter_id === "m3")).toBe(false);
  });

  it("„Gültig ab“ nach „Gültig bis einschließlich“ sperrt das Speichern", () => {
    const draft = initialGrantDraft(rows);
    draft.m2 = { checked: true, validFrom: "2026-12-20", validTo: "2026-12-19" };
    expect(invalidGrantDrafts(draft)).toEqual(["m2"]);
    draft.m2.checked = false;
    expect(invalidGrantDrafts(draft)).toEqual([]);
  });

  it("neuer Haken gilt ab heute unbefristet; ein gespeicherter, nicht abgelaufener Zeitraum bleibt", () => {
    expect(checkedDraft(row("m2"), today)).toEqual({ checked: true, validFrom: today, validTo: "" });
    expect(checkedDraft(row("m1"), today)).toEqual({ checked: true, validFrom: "2026-12-01", validTo: "" });
    expect(checkedDraft(row("m5"), today)).toEqual({ checked: true, validFrom: today, validTo: "" });
  });

  it("„Alle Zähler dieses Standorts“ hakt nur die eingeschränkten Zähler dieses Standorts an", () => {
    const draft = initialGrantDraft(rows);
    expect(locationSelection(rows, draft, "l1")).toBe("some");
    expect(locationSelection(rows, draft, "l3")).toBe("na");
    const all = setLocationChecked(rows, draft, "l1", true, today);
    expect(locationSelection(rows, all, "l1")).toBe("all");
    expect(all.m1).toEqual(draft.m1);
    expect(all.m2).toEqual({ checked: true, validFrom: today, validTo: "" });
    expect(all.m4).toEqual(draft.m4);
    expect(all.m3).toBeUndefined();
    const none = setLocationChecked(rows, all, "l1", false, today);
    expect(locationSelection(rows, none, "l1")).toBe("none");
    expect(buildMeterAccessChanges(rows, none)).toEqual([{ meter_id: "m1", action: "revoke", valid_from: null, valid_to: null }]);
  });
});

describe("Zähler-Freigaben je Benutzer: Badge in der Benutzerliste", () => {
  it("zählt nicht abgelaufene Freigaben auf eingeschränkten Zählern", () => {
    const meters = new Map(rows.map((r) => [r.meterId, { name: r.name, mode: r.mode }]));
    const grants = [
      { meter_id: "m1", valid_from: "2026-12-01", valid_to: null },
      { meter_id: "m2", valid_from: "2026-12-20", valid_to: null },
      { meter_id: "m5", valid_from: "2026-01-01", valid_to: "2026-11-30" },
      { meter_id: "m3", valid_from: null, valid_to: null },
      { meter_id: "gone", valid_from: null, valid_to: null },
    ];
    expect(grantedMeterNames(grants, meters, today)).toEqual(["Strom Whg 3", "Wärme Whg 3"]);
  });
});

describe("Zähler-Freigaben je Benutzer: Datenbank-Funktion", () => {
  const supa = readFileSync(join(process.cwd(), "supabase/migrations/20261214073000_meter_access_bulk.sql"), "utf8");
  const drizzle = readFileSync(join(process.cwd(), "drizzle/migrations/0135_meter_access_bulk.sql"), "utf8");
  const selftest = readFileSync(join(process.cwd(), "supabase/migrations/20261214074500_meter_access_bulk_selftest.sql"), "utf8");
  const body = supa.slice(supa.indexOf("FUNCTION public.set_user_meter_access_bulk"));

  it("liegt in beiden Migrationsordnern identisch und ist wiederholbar", () => {
    expect(drizzle).toBe(supa);
    expect(readFileSync(join(process.cwd(), "drizzle/migrations/0136_meter_access_bulk_selftest.sql"), "utf8")).toBe(selftest);
    expect(supa).not.toMatch(/CREATE FUNCTION|CREATE TABLE (?!IF NOT EXISTS)/);
  });

  it("prüft Tenant des Benutzers, Admin-Ziel und jeden Zähler, bevor etwas geschrieben wird", () => {
    const firstWrite = body.search(/INSERT INTO public\.user_meter_access|DELETE FROM public\.user_meter_access/);
    const checks = body.slice(0, firstWrite);
    expect(checks).toContain("can_manage_meter_access(v_tenant)");
    expect(checks).toContain("can_manage_meter_access(v_meter_tenant)");
    expect(checks).toContain("v_meter_tenant IS DISTINCT FROM v_tenant");
    expect(checks).toContain("'target_is_admin'");
    expect(checks).toContain("'invalid_range'");
    expect(body).not.toMatch(/EXCEPTION\s+WHEN\s+OTHERS/i);
  });

  it("schreibt genau einen Audit-Eintrag mit vorher/nachher und unterdrückt die Einzel-Einträge nur währenddessen", () => {
    expect(body.match(/INSERT INTO public\.audit_logs/g)).toHaveLength(1);
    expect(body).toContain("'meter_access.bulk_updated'");
    expect(body).toContain("jsonb_build_object('grants', v_before), jsonb_build_object('grants', v_after)");
    expect(body.indexOf("set_config('app.meter_access_bulk', '1', true)")).toBeLessThan(body.indexOf("set_config('app.meter_access_bulk', '', true)"));
    expect(supa).toContain("current_setting('app.meter_access_bulk', true)");
  });

  it("ist nur für angemeldete Benutzer und den Server ausführbar; Einzel-Funktionen bleiben", () => {
    expect(supa).toContain("REVOKE ALL ON FUNCTION public.set_user_meter_access_bulk(uuid, jsonb) FROM PUBLIC, anon");
    expect(supa).not.toMatch(/DROP FUNCTION/);
    expect(supa).toContain("meter_visibility_guard()");
  });

  it("der Selbsttest deckt ungültigen Zähler, fremden Tenant und Nicht-Admin ab", () => {
    for (const name of ["03 Unbekannter Zähler", "04 Zähler eines fremden Tenants", "09 Nicht-Admin", "10 Admin eines fremden Tenants", "02 Benutzer-Dialog und Zähler-Dialog"]) {
      expect(selftest).toContain(name);
    }
  });
});
