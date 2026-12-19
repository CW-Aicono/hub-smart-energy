import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, afterAll, describe, it, expect } from "vitest";

// Rechte nur noch aus Paketen (v1.72.0): die Migrationsdatei selbst läuft gegen eine leere Datenbank.
const MIGRATION = "drizzle/migrations/0137_rights_from_packages.sql";
// 0141 ergänzt Protokoll und Schutz bei der Umstellung auf Paket-Abrechnung; beide Dateien sind wiederholbar.
const sql = readFileSync(MIGRATION, "utf8") + "\n" + readFileSync("drizzle/migrations/0141_rights_from_packages_audit_followup.sql", "utf8");
const db = new PGlite();
const T = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;
const PKG = T(1), ENDED = T(2), SOON = T(3), NOPKG = T(4), GRANT = T(5), LEGACY = T(6), PARTNERT = T(7), PKGBILL = T(8);
const PORTAL = "90000000-0000-4000-8000-000000000001", CUSTOMER = "90000000-0000-4000-8000-000000000002",
  SUPPORT = "90000000-0000-4000-8000-000000000003", STRANGER = "90000000-0000-4000-8000-000000000004";
const PARTNER = "50000000-0000-4000-8000-000000000001";
const as = (uid: string | null, role = "authenticated") =>
  db.exec(`SELECT set_config('test.uid','${uid ?? ""}',false), set_config('test.role','${role}',false);`);
const visible = async (tenant: string) =>
  (await db.query<{ module_code: string; is_enabled: boolean; valid_until: string | null }>(
    `SELECT module_code,is_enabled,valid_until::text FROM effective_tenant_modules('${tenant}') ORDER BY 1`)).rows;
const on = async (tenant: string) => (await visible(tenant)).filter(r => r.is_enabled).map(r => r.module_code);
const BASE = ["dashboard", "documentation", "floor_plans", "locations"];

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('test.role',true),''),'authenticated') $$;
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('email','tester@example.org') $$;
  CREATE FUNCTION can_portal_write(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='${PORTAL}'::uuid AND $2='commercial' $$;
  CREATE FUNCTION can_portal_read(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='${PORTAL}'::uuid $$;
  CREATE FUNCTION can_manage_partner_billing(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
  CREATE TABLE tenants(id uuid PRIMARY KEY,name text,partner_id uuid,deleted_at timestamptz,package_billing boolean DEFAULT false,package_billing_from date,package_billing_set_by uuid,package_billing_set_at timestamptz);
  CREATE TABLE profiles(id uuid,user_id uuid,tenant_id uuid);
  CREATE TABLE support_sessions(super_admin_user_id uuid,tenant_id uuid,ended_at timestamptz);
  CREATE TABLE pricing_packages(code text PRIMARY KEY,name text,uvp numeric,ek numeric,active boolean DEFAULT true,always_active boolean DEFAULT false);
  CREATE TABLE pricing_unit_prices(code text PRIMARY KEY,name text,uvp numeric,ek numeric,new_sale_uvp numeric);
  CREATE TABLE pricing_package_modules(package_code text,module_code text);
  CREATE TABLE partner_modules(partner_id uuid,module_code text);
  CREATE TABLE tenant_package_bookings(tenant_id uuid,package_code text,cancelled_at timestamptz);
  CREATE TABLE tenant_modules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid,module_code text,is_enabled boolean NOT NULL DEFAULT true,individual_grant boolean NOT NULL DEFAULT false,enabled_at timestamptz DEFAULT now(),disabled_at timestamptz,UNIQUE(tenant_id,module_code));
  CREATE TABLE audit_logs(id uuid DEFAULT gen_random_uuid(),created_at timestamptz DEFAULT now(),actor_user_id uuid,actor_email text,tenant_id uuid,partner_id uuid,action text NOT NULL,entity_type text NOT NULL,entity_id uuid,entity_label text,before jsonb,after jsonb,metadata jsonb);
  CREATE TABLE license_sales(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid,partner_id uuid,product_kind text,product_code text,label text,quantity int,cadence text,payment_method text,sale_price numeric,purchase_price numeric,starts_on date,next_period date,ended_on date,request_id uuid,created_by uuid,customer_discount_pct numeric,list_sale_price numeric,discount_starts_on date,discount_ends_on date,discount_after text,price_individual boolean,price_reason text);
  CREATE FUNCTION preflight_license_sale(uuid,text,text,int,text,numeric,date,text,uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT null::uuid $$;
  CREATE FUNCTION bill_license_sale(uuid,date,boolean) RETURNS void LANGUAGE sql AS $$ SELECT $$;
  INSERT INTO pricing_packages(code,name,uvp,ek,always_active) VALUES('basis','Basis',0,0,true),('p1','Monitoring',99,74,false),('p2','Analyse',49,37,false);
  INSERT INTO pricing_unit_prices VALUES('charge_point','Ladepunkt',8,6,8),('extra_location','Liegenschaft',39,29,39),('remote_support','Remote',149,112,149);
  INSERT INTO pricing_package_modules VALUES('basis','dashboard'),('basis','locations'),('basis','floor_plans'),('basis','documentation'),('p1','energy_monitoring'),('p1','alerts'),('p2','analytics_studio'),('p2','energy_report');
  INSERT INTO tenants(id,name,partner_id,package_billing) VALUES('${PKG}','A',null,true),('${ENDED}','B',null,true),('${SOON}','C',null,true),('${NOPKG}','D',null,true),('${GRANT}','E',null,true),('${LEGACY}','F',null,false),('${PARTNERT}','G','${PARTNER}',true),('${PKGBILL}','H',null,false);
  INSERT INTO profiles(id,user_id,tenant_id) VALUES(gen_random_uuid(),'${CUSTOMER}','${PKG}');
  INSERT INTO support_sessions VALUES('${SUPPORT}','${PKG}',null);
  -- Bestand vor der Migration: Altvertrag mit ungedecktem, abgelaufen gedecktem, Basis- und ausgeschaltetem Modul
  INSERT INTO tenant_modules(tenant_id,module_code,is_enabled) VALUES('${LEGACY}','tenant_electricity',true),('${LEGACY}','energy_monitoring',true),('${LEGACY}','dashboard',true),('${LEGACY}','peak_shaving',false);
  INSERT INTO license_sales(tenant_id,product_kind,product_code,ended_on) VALUES('${LEGACY}','package','p1',current_date-30);`);
  await db.exec(sql);
}, 60000);
afterAll(async () => { await db.close(); });

describe("Bestandsschutz der Migration", () => {
  it("setzt nur für eingeschaltete, nie gedeckte Module eine Einzelfreischaltung und protokolliert je Zeile", async () => {
    const rows = (await db.query<any>(`SELECT module_code,individual_grant FROM tenant_modules WHERE tenant_id='${LEGACY}' ORDER BY 1`)).rows;
    expect(rows).toEqual([
      { module_code: "dashboard", individual_grant: false },
      { module_code: "energy_monitoring", individual_grant: false },
      { module_code: "peak_shaving", individual_grant: false },
      { module_code: "tenant_electricity", individual_grant: true },
    ]);
    const audit = (await db.query<any>(`SELECT entity_label,actor_email,tenant_id FROM audit_logs WHERE action='tenant_module.grant_bestandsschutz'`)).rows;
    expect(audit).toEqual([{ entity_label: "tenant_electricity", actor_email: "migration-0137", tenant_id: LEGACY }]);
  });
  it("ändert beim zweiten Lauf nichts und schreibt keine doppelten Einträge – auch nicht für später eingeschaltete Zeilen", async () => {
    await db.exec(`INSERT INTO tenant_modules(tenant_id,module_code,is_enabled) VALUES('${LEGACY}','gain_sharing',true); UPDATE tenant_modules SET individual_grant=false WHERE tenant_id='${LEGACY}' AND module_code='tenant_electricity';`);
    const before = (await db.query<any>(`SELECT module_code,is_enabled,individual_grant FROM tenant_modules ORDER BY tenant_id,module_code`)).rows;
    await db.exec(sql);
    expect((await db.query<any>(`SELECT module_code,is_enabled,individual_grant FROM tenant_modules ORDER BY tenant_id,module_code`)).rows).toEqual(before);
    expect((await db.query<any>(`SELECT count(*)::int n FROM audit_logs`)).rows[0].n).toBe(1);
    await db.exec(`DELETE FROM tenant_modules WHERE tenant_id='${LEGACY}' AND module_code='gain_sharing'; UPDATE tenant_modules SET individual_grant=true WHERE tenant_id='${LEGACY}' AND module_code='tenant_electricity';`);
  });
});

describe("Sichtbarkeit nur aus Paketen, Einheiten, Basis und Einzelfreischaltung", () => {
  it("zwei Pakete und Ladepunkt bei ausgeschalteten Schaltern: alle Paketmodule und Ladeinfrastruktur sichtbar", async () => {
    await db.exec(`INSERT INTO license_sales(tenant_id,product_kind,product_code) VALUES('${PKG}','package','p1'),('${PKG}','package','p2'),('${PKG}','unit','charge_point');
      INSERT INTO tenant_modules(tenant_id,module_code,is_enabled) VALUES('${PKG}','energy_monitoring',false),('${PKG}','alerts',false),('${PKG}','ev_charging',false);`);
    await as(CUSTOMER);
    // analytics_studio, energy_report und adhoc_payment haben keine Schalter-Zeile und dürfen nicht fehlen
    expect(await on(PKG)).toEqual([...BASE, "adhoc_payment", "alerts", "analytics_studio", "energy_monitoring", "energy_report", "ev_charging"].sort());
  });
  it("Supportsitzung sieht dasselbe wie der Kunde, ein fremder Benutzer wird abgelehnt", async () => {
    await as(CUSTOMER); const customer = await visible(PKG);
    await as(SUPPORT); expect(await visible(PKG)).toEqual(customer);
    await as(STRANGER);
    await expect(visible(PKG)).rejects.toThrow("Keine Berechtigung");
    await expect(db.query(`SELECT * FROM tenant_module_sources('${PKG}')`)).rejects.toThrow("Keine Berechtigung");
  });
  it("Paket mit Ende gestern: Module nicht sichtbar", async () => {
    await db.exec(`INSERT INTO license_sales(tenant_id,product_kind,product_code,ended_on) VALUES('${ENDED}','package','p1',(now() AT TIME ZONE 'Europe/Berlin')::date-1);
      INSERT INTO tenant_modules(tenant_id,module_code,is_enabled) VALUES('${ENDED}','energy_monitoring',true);`);
    await as(PORTAL);
    expect(await on(ENDED)).toEqual(BASE);
  });
  it("Paket mit Ende in 10 Tagen: sichtbar mit gültig bis; Ende heute zählt noch", async () => {
    await db.exec(`INSERT INTO license_sales(tenant_id,product_kind,product_code,ended_on) VALUES('${SOON}','package','p1',(now() AT TIME ZONE 'Europe/Berlin')::date+10),('${SOON}','package','p2',(now() AT TIME ZONE 'Europe/Berlin')::date);`);
    const rows = await visible(SOON);
    const until = (await db.query<any>(`SELECT ((now() AT TIME ZONE 'Europe/Berlin')::date+10)::text d`)).rows[0].d;
    expect(rows.find(r => r.module_code === "alerts")).toEqual({ module_code: "alerts", is_enabled: true, valid_until: until });
    expect(rows.find(r => r.module_code === "energy_report")?.is_enabled).toBe(true);
    expect(rows.find(r => r.module_code === "dashboard")?.valid_until).toBeNull();
  });
  it("ohne Paket, Schalter ein, keine Einzelfreischaltung: nur Basis", async () => {
    await db.exec(`INSERT INTO tenant_modules(tenant_id,module_code,is_enabled) VALUES('${NOPKG}','tenant_electricity',true);`);
    expect(await on(NOPKG)).toEqual(BASE);
  });
  it("Einzelfreischaltung ohne Paket: sichtbar, auch bei ausgeschaltetem Schalter", async () => {
    await db.exec(`INSERT INTO tenant_modules(tenant_id,module_code,is_enabled,individual_grant) VALUES('${GRANT}','tenant_electricity',false,true);`);
    expect(await on(GRANT)).toEqual([...BASE, "tenant_electricity"].sort());
    const src = (await db.query<any>(`SELECT kind FROM tenant_module_sources('${GRANT}') WHERE module_code='tenant_electricity'`)).rows;
    expect(src).toEqual([{ kind: "grant" }]);
  });
  it("Server-Auswahl nach Modul folgt derselben Regel", async () => {
    await as(null, "service_role");
    const ids = (await db.query<any>(`SELECT tenant_id FROM tenants_with_module('ev_charging')`)).rows.map(r => r.tenant_id);
    expect(ids).toEqual([PKG]);
    const te = (await db.query<any>(`SELECT tenant_id FROM tenants_with_module('tenant_electricity') ORDER BY 1`)).rows.map(r => r.tenant_id);
    expect(te).toEqual([GRANT, LEGACY]);
  });
});

describe("Einzelfreischaltung", () => {
  const grant = (tenant: string, mod: string, v: boolean, reason: string | null) =>
    db.query<any>(`SELECT set_tenant_module_grant('${tenant}','${mod}',${v},${reason === null ? "null" : `'${reason}'`}) r`);
  it("lehnt Kunden, Unangemeldete und fehlende Begründung ab und schreibt dann nichts", async () => {
    const n = (await db.query<any>(`SELECT count(*)::int n FROM audit_logs`)).rows[0].n;
    await as(CUSTOMER); await expect(grant(PKG, "tenant_electricity", true, "Pilotkunde")).rejects.toThrow("Keine Berechtigung");
    await as(null); await expect(grant(PKG, "tenant_electricity", true, "Pilotkunde")).rejects.toThrow("Keine Berechtigung");
    await as(PORTAL);
    await expect(grant(PKG, "tenant_electricity", true, "x")).rejects.toThrow("Begründung");
    await expect(grant(PKG, "tenant_electricity", true, null)).rejects.toThrow("Begründung");
    await expect(grant(PKG, "dashboard", true, "Basis testen")).rejects.toThrow("Basismodul");
    expect((await db.query<any>(`SELECT count(*)::int n FROM audit_logs`)).rows[0].n).toBe(n);
    expect((await db.query<any>(`SELECT count(*)::int n FROM tenant_modules WHERE tenant_id='${PKG}' AND module_code='tenant_electricity'`)).rows[0].n).toBe(0);
  });
  it("Paket-Tenant: Schalter bleibt unberührt, ein Protokolleintrag mit vorher/nachher", async () => {
    await as(PORTAL);
    await grant(PKG, "tenant_electricity", true, "Pilotkunde Beta");
    expect((await db.query<any>(`SELECT is_enabled,individual_grant FROM tenant_modules WHERE tenant_id='${PKG}' AND module_code='tenant_electricity'`)).rows[0]).toEqual({ is_enabled: false, individual_grant: true });
    const a = (await db.query<any>(`SELECT before,after,metadata,actor_user_id FROM audit_logs WHERE action='tenant_module.individual_grant' AND tenant_id='${PKG}'`)).rows;
    expect(a).toHaveLength(1);
    expect(a[0].before).toEqual({ individual_grant: false, is_enabled: false });
    expect(a[0].after).toEqual({ individual_grant: true, is_enabled: false });
    expect(a[0].metadata).toMatchObject({ reason: "Pilotkunde Beta", legacy_contract: false, billing_changed: false });
    expect(a[0].actor_user_id).toBe(PORTAL);
    expect(await on(PKG)).toContain("tenant_electricity");
  });
  it("Altvertrag: der alte Schalter läuft mit und die Änderung der Berechnung steht im Protokoll", async () => {
    await as(PORTAL);
    const r1 = (await grant(LEGACY, "peak_shaving", true, "Kunde bestellt Modul")).rows[0].r;
    expect(r1).toEqual({ individual_grant: true, is_enabled: true, legacy_contract: true });
    const r2 = (await grant(LEGACY, "tenant_electricity", false, "Kunde kündigt Modul")).rows[0].r;
    expect(r2).toEqual({ individual_grant: false, is_enabled: false, legacy_contract: true });
    const meta = (await db.query<any>(`SELECT entity_label,metadata->>'billing_changed' c FROM audit_logs WHERE action='tenant_module.individual_grant' AND tenant_id='${LEGACY}' ORDER BY created_at,entity_label`)).rows;
    expect(meta.map(m => m.c)).toEqual(["true", "true"]);
    expect(await on(LEGACY)).toEqual([...BASE, "peak_shaving"].sort());
  });
});

describe("Buchen und Umstellen", () => {
  const book = (tenant: string, req: string) => db.query<any>(
    `SELECT finalize_license_sale_options('${tenant}','package','p2',1,'monthly',49,current_date,'invoice','${req}') id`);
  it("Paket lässt sich bei ausgeschalteten Schaltern buchen und ist danach sichtbar", async () => {
    await as(PORTAL);
    await book(NOPKG, "bca3231c-fee5-47f0-83e8-000000000001");
    expect(await on(NOPKG)).toEqual([...BASE, "analytics_studio", "energy_report"].sort());
    await db.query(`SELECT create_license_sale('${NOPKG}','unit','charge_point',1,'monthly',8,current_date,'invoice','bca3231c-fee5-47f0-83e8-000000000002')`);
    expect(await on(NOPKG)).toContain("ev_charging");
  });
  it("Partner-Tenant ohne Portfolio wird weiter abgelehnt", async () => {
    await expect(book(PARTNERT, "bca3231c-fee5-47f0-83e8-000000000003")).rejects.toThrow("Nicht im Partnerportfolio");
    await db.exec(`INSERT INTO partner_modules VALUES('${PARTNER}','analytics_studio'),('${PARTNER}','energy_report');`);
    await book(PARTNERT, "bca3231c-fee5-47f0-83e8-000000000003");
  });
  it("Umstellung auf Paket-Abrechnung behält bestehende Einzelfreischaltungen", async () => {
    await db.exec(`INSERT INTO tenant_modules(tenant_id,module_code,is_enabled,individual_grant) VALUES('${PKGBILL}','gain_sharing',true,true),('${PKGBILL}','ppa_onsite',true,false),('${PKGBILL}','alerts',true,false);`);
    await db.query(`SELECT set_tenant_package_billing('${PKGBILL}',true,ARRAY['ppa_onsite'])`);
    const rows = (await db.query<any>(`SELECT module_code,individual_grant FROM tenant_modules WHERE tenant_id='${PKGBILL}' ORDER BY 1`)).rows;
    expect(rows).toEqual([{ module_code: "alerts", individual_grant: false }, { module_code: "gain_sharing", individual_grant: true }, { module_code: "ppa_onsite", individual_grant: true }]);
    const audit = (await db.query<any>(`SELECT entity_label,actor_user_id,before,after FROM audit_logs WHERE tenant_id='${PKGBILL}' AND action='tenant_module.individual_grant'`)).rows;
    expect(audit).toEqual([{ entity_label: "ppa_onsite", actor_user_id: PORTAL, before: { individual_grant: false, is_enabled: true }, after: { individual_grant: true, is_enabled: true } }]);
  });
  it("Umstellung macht aus einer befristeten Paketbuchung keine dauerhafte Einzelfreischaltung", async () => {
    await db.exec(`INSERT INTO license_sales(tenant_id,product_kind,product_code,ended_on) VALUES('${PKGBILL}','package','p1',current_date+30);`);
    await db.query(`SELECT set_tenant_package_billing('${PKGBILL}',true,ARRAY['alerts'])`);
    expect((await db.query<any>(`SELECT individual_grant FROM tenant_modules WHERE tenant_id='${PKGBILL}' AND module_code='alerts'`)).rows[0].individual_grant).toBe(false);
  });
  it("Portal-Übersicht nach Modul: nur kaufmännische Portal-Leser", async () => {
    await as(PORTAL);
    expect((await db.query<any>(`SELECT count(*)::int n FROM portal_tenants_with_module('ev_charging')`)).rows[0].n).toBeGreaterThan(0);
    await as(CUSTOMER);
    await expect(db.query(`SELECT * FROM portal_tenants_with_module('ev_charging')`)).rejects.toThrow("Keine Berechtigung");
    await as(PORTAL);
  });
});

describe("Lieferregeln", () => {
  it("Kopie für Lovable Cloud ist byte-identisch", () => {
    const copies = readdirSync("supabase/migrations").filter(f => f.endsWith("_rights_from_packages.sql"));
    expect(copies).toHaveLength(1);
    expect(readFileSync(join("supabase/migrations", copies[0])).equals(readFileSync(MIGRATION))).toBe(true);
    for (const [copy, original] of [["20261219011500_rights_from_packages_selftest.sql", "0138_rights_from_packages_selftest.sql"], ["20261219013000_rights_from_packages_selftest_fix.sql", "0139_rights_from_packages_selftest_fix.sql"], ["20261219014500_rights_from_packages_selftest_order.sql", "0140_rights_from_packages_selftest_order.sql"], ["20261219020000_rights_from_packages_audit_followup.sql", "0141_rights_from_packages_audit_followup.sql"]])
      expect(readFileSync(join("supabase/migrations", copy)).equals(readFileSync(join("drizzle/migrations", original)))).toBe(true);
  });
  it("jede SECURITY-DEFINER-Funktion der Migration ist für Unangemeldete gesperrt; Bestandsfunktionen behalten ihre Rechte", async () => {
    const rows = (await db.query<any>(`SELECT p.proname, has_function_privilege('anon',p.oid,'EXECUTE') anon, has_function_privilege('authenticated',p.oid,'EXECUTE') auth
      FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('_tenant_module_sources','effective_tenant_modules','tenant_module_sources','tenants_with_module','set_tenant_module_grant','portal_tenants_with_module') ORDER BY 1`)).rows;
    expect(rows).toEqual([
      { proname: "_tenant_module_sources", anon: false, auth: false },
      { proname: "effective_tenant_modules", anon: false, auth: true },
      { proname: "portal_tenants_with_module", anon: false, auth: true },
      { proname: "set_tenant_module_grant", anon: false, auth: true },
      { proname: "tenant_module_sources", anon: false, auth: true },
      { proname: "tenants_with_module", anon: false, auth: false },
    ]);
  });
  it("die vom Deploy geprüften Textstellen der Rechteberechnung bleiben erhalten", async () => {
    const def = (await db.query<any>(`SELECT pg_get_functiondef('public.effective_tenant_modules(uuid)'::regprocedure) d`)).rows[0].d as string;
    expect(def).toContain("super_admin_user_id=auth.uid()");
    expect(def).toContain("user_id=auth.uid() OR id=auth.uid()");
    expect(sql).not.toContain("Freigabeweg aktivieren");
  });
  it("Server-Stellen lesen die Rechteberechnung statt des Modulschalters; Tenant aus Angebot erhält protokollierte Einzelfreischaltungen", () => {
    for (const fn of ["adhoc-charge-orchestrator", "savings-share-calculate", "savings-share-baseline"]) {
      const code = readFileSync(`supabase/functions/${fn}/index.ts`, "utf8");
      expect(code).toContain("isTenantModuleActive(");
      expect(code).not.toMatch(/from\("tenant_modules"\)[\s\S]{0,80}is_enabled/);
    }
    const invoices = readFileSync("supabase/functions/send-charging-invoices/index.ts", "utf8");
    expect(invoices).toContain('rpc("tenants_with_module", { p_module: "ev_charging" })');
    expect(invoices).not.toContain('from("tenant_modules")');
    const sale = readFileSync("supabase/functions/license-sale/index.ts", "utf8");
    expect(sale).not.toContain('from("tenant_modules")');
    const offer = readFileSync("supabase/functions/sales-convert-to-tenant/index.ts", "utf8");
    expect(offer).toContain('action: "tenant_module.grant_from_offer"');
    expect(offer).toContain("individual_grant: granted && grantCodes.includes(m.module_code)");
    // Protokoll zuerst: ohne Eintrag keine Freischaltung
    expect(offer.indexOf("tenant_module.grant_from_offer")).toBeLessThan(offer.indexOf("individual_grant: granted"));
    const selftest = readFileSync("drizzle/migrations/0140_rights_from_packages_selftest_order.sql", "utf8");
    expect(selftest).toContain("REVOKE ALL ON FUNCTION public.rights_from_packages_selftest() FROM PUBLIC, anon, authenticated;");
    expect(selftest).toContain("GRANT EXECUTE ON FUNCTION public.rights_from_packages_selftest() TO service_role;");
  });
  it("keine Stelle im Code ruft die stillgelegten Schalt-Funktionen noch auf", () => {
    const hits: string[] = [];
    const walk = (dir: string) => { for (const f of readdirSync(dir)) {
      const p = join(dir, f); if (f === "node_modules" || f === "__tests__") continue;
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(f)) continue;
      if (/supabase\/functions\/(partner|portal)-set-tenant-module\//.test(p)) continue;
      if (/(partner|portal)-set-tenant-module/.test(readFileSync(p, "utf8"))) hits.push(p);
    } };
    walk("src"); walk("supabase/functions");
    expect(hits).toEqual([]);
    for (const fn of ["partner-set-tenant-module", "portal-set-tenant-module"]) {
      const code = readFileSync(`supabase/functions/${fn}/index.ts`, "utf8");
      expect(code).toContain("410");
      expect(code).not.toContain('from("tenant_modules")');
    }
  });
});
