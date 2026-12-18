import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  dropRestrictedMeters,
  keepReadableSensors,
  mayReturnTenantTotals,
  reportCreatorSeesAllMeters,
} from "../../../supabase/functions/_shared/meterAccessRules";
import { METER_ACCESS_INVENTORY } from "../../../supabase/functions/_shared/meterAccessInventory";

const FUNCTIONS = join(process.cwd(), "supabase/functions");
const METER_READ =
  /from\(\s*["'`](meters|meter_[a-z0-9_]+|sensor_readings_[a-z0-9]+|pv_actual_hourly|virtual_meter_sources|gateway_sensor_snapshots)["'`]\s*\)|rpc\(\s*["'`](get_meter|get_power|latest_meter|get_pv_actual|get_location_main)/;

function sources(name: string): string {
  const dir = join(FUNCTIONS, name);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".ts") && !f.includes("test"))
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");
}

describe("Zähler-Sichtbarkeit: Regeln der Server-Funktionen", () => {
  it("Nutzer bekommt nur Live-Sensoren seiner sichtbaren Zähler", () => {
    const sensors = [{ id: "AAA-1", value: 5 }, { id: "bbb-2", value: 7 }, { uuid: "ccc-3", value: 9 }, { value: 1 }];
    expect(keepReadableSensors(sensors, new Set(["aaa-1", "ccc-3"]))).toEqual([{ id: "AAA-1", value: 5 }, { uuid: "ccc-3", value: 9 }]);
    expect(keepReadableSensors(sensors, new Set())).toEqual([]);
  });

  it("Bericht enthält eingeschränkte Zähler nur, wenn ein Admin dieses Tenants ihn angelegt hat", () => {
    expect(reportCreatorSeesAllMeters(["admin"], "t1", "t1")).toBe(true);
    expect(reportCreatorSeesAllMeters(["admin"], "t2", "t1")).toBe(false);
    expect(reportCreatorSeesAllMeters(["user"], "t1", "t1")).toBe(false);
    expect(reportCreatorSeesAllMeters([], null, "t1")).toBe(false);
    expect(reportCreatorSeesAllMeters(["super_admin"], null, "t1")).toBe(true);
    expect(reportCreatorSeesAllMeters(["portal_commercial"], null, "t1")).toBe(false);
  });

  it("Bericht eines Nutzers lässt gesperrte Zähler und daraus gebildete virtuelle Zähler weg", () => {
    const meters = [
      { id: "m1", visibility_mode: "all" },
      { id: "m2", visibility_mode: "restricted" },
      { id: "v1", visibility_mode: "all" },
      { id: "v2", visibility_mode: "all" },
    ];
    const visible = dropRestrictedMeters(meters, [
      { virtual_meter_id: "v1", source_visibility_mode: "restricted" },
      { virtual_meter_id: "v2", source_visibility_mode: "all" },
    ]);
    expect(visible.map((m) => m.id)).toEqual(["m1", "v2"]);
  });

  it("Summen einer Berechnung gehen nur an Aufrufer, die alle Zähler sehen", () => {
    expect(mayReturnTenantTotals("all")).toBe(true);
    expect(mayReturnTenantTotals("tenant_admin")).toBe(true);
    expect(mayReturnTenantTotals("scoped")).toBe(false);
    expect(mayReturnTenantTotals("none")).toBe(false);
  });
});

describe("Zähler-Sichtbarkeit: Vollständigkeit der Server-Funktionen", () => {
  const names = readdirSync(FUNCTIONS).filter((n) => n !== "_shared" && existsSync(join(FUNCTIONS, n, "index.ts")));

  it("jede Funktion, die mit dem Server-Schlüssel Zählerdaten liest, steht in der Übersicht", () => {
    const missing = names.filter((n) => {
      const src = sources(n);
      return /SERVICE_ROLE|serviceClient\(/.test(src) && METER_READ.test(src) && !METER_ACCESS_INVENTORY[n];
    });
    expect(missing).toEqual([]);
  });

  it("jede Funktion der Übersicht enthält die Absicherung ihrer Art", () => {
    const wrong = Object.entries(METER_ACCESS_INVENTORY)
      .filter(([name, entry]) => !existsSync(join(FUNCTIONS, name, "index.ts")) || !sources(name).includes(entry.marker))
      .map(([name]) => name);
    expect(wrong).toEqual([]);
  });

  it("Gateway-Funktionen filtern jede Sensorliste für angemeldete Nutzer", () => {
    for (const name of ["loxone-api", "shelly-api", "gateway-ws"]) {
      expect(sources(name)).toMatch(/serve\(withSensorEgressFilter\(/);
    }
  });
});

describe("Zähler-Sichtbarkeit: Datenbank-Regeln (Migration 0131–0134)", () => {
  const dir = join(process.cwd(), "drizzle/migrations");
  const sql = ["0131_meter_visibility.sql", "0133_meter_visibility_fast_windows.sql", "0134_meter_visibility_sensor_snapshots.sql"]
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");

  it("die Zähler-Bedingung ist eine RESTRICTIVE-Regel für alle Befehle", () => {
    expect(sql).toMatch(/CREATE POLICY meter_visibility ON public\.%s AS RESTRICTIVE FOR ALL TO anon, authenticated USING \(%s\) WITH CHECK \(%s\)/);
    for (const cmd of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      expect(sql).toMatch(new RegExp(`ON public\\.meters AS RESTRICTIVE FOR ${cmd} TO anon, authenticated`));
    }
  });

  it("unbefristete Freigabe und offener Auszug: leeres Enddatum gilt", () => {
    expect(sql).toContain("(a.valid_to IS NULL OR v_today <= a.valid_to)");
    expect(sql).toContain("(tet.move_out_date IS NULL OR v_today <= tet.move_out_date)");
    expect(sql).not.toMatch(/BETWEEN\s+a?\.?valid_from\s+AND\s+a?\.?valid_to/i);
  });

  it("Tenant-Admin nur im eigenen Tenant, Freigaben nur über geprüfte Funktionen", () => {
    expect(sql).toContain("public.has_role(auth.uid(), 'admin'::public.app_role) AND public.get_user_tenant_id() = _tenant_id");
    expect(sql).toContain("public.can_portal_write(auth.uid(), 'technical')");
    expect(sql).toContain("REVOKE ALL ON public.user_meter_access FROM PUBLIC, anon, authenticated;");
    expect(sql).toContain("GRANT SELECT ON public.user_meter_access TO authenticated;");
  });

  it("jede Messwert- und Summentabelle hat ihren Zeitbezug in der Regel", () => {
    for (const t of [
      "meter_readings", "meter_power_readings", "meter_power_readings_5min", "meter_power_readings_hourly",
      "meter_period_totals", "meter_daily_totals_mv", "meter_weekly_totals", "meter_monthly_totals",
      "meter_cumulative_readings", "meter_loxone_daily_snapshots", "meter_cumulative_readings_bridge",
      "meter_power_readings_5min_bridge", "ppa_consumption_meters", "sensor_readings_5min", "pv_actual_hourly", "alert_rules",
    ]) {
      expect(sql).toContain(`('${t}','meter_id',`);
    }
    expect(sql).toContain("ON public.gateway_sensor_snapshots AS RESTRICTIVE FOR ALL TO authenticated");
  });

  it("die Migration endet mit der Vollständigkeitsprüfung und bricht bei Lücken ab", () => {
    expect(sql).toMatch(/FROM public\.meter_visibility_guard\(\) g;\s*IF v IS NOT NULL THEN RAISE EXCEPTION/);
  });
});
