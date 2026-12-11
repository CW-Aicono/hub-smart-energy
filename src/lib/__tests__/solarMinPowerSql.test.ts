import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { effectiveMinW, MIN_CHARGE_FLOOR_W } from "../../../supabase/functions/_shared/chargingMode";

// Prüft die echten Migrationen 0115 + 0116: gespeicherte PV-Mindestleistung, Regler und Eingabe haben dieselbe Untergrenze.
const m0115 = readFileSync("drizzle/migrations/0115_charging_modes_usage_type.sql", "utf8");
const sql = readFileSync("drizzle/migrations/0116_solar_min_charge_power_floor.sql", "utf8");
const trigger0115 = m0115.slice(m0115.indexOf("CREATE OR REPLACE FUNCTION public.enforce_solar_min_charge_power"), m0115.indexOf("END $$;", m0115.indexOf("enforce_solar_min_charge_power")) + 7);

const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const rows = () => db.query<{ id: string; w: number; b: number }>(`SELECT id, min_charge_power_w AS w, safety_buffer_w AS b FROM solar_charging_config ORDER BY id`).then((r) => r.rows);

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE solar_charging_config (id text PRIMARY KEY, tenant_id uuid NOT NULL, is_active boolean NOT NULL DEFAULT true,
      min_charge_power_w integer NOT NULL DEFAULT 1400, safety_buffer_w integer NOT NULL DEFAULT 200);
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, tenant_id uuid, action text NOT NULL, entity_type text NOT NULL, entity_id text,
      entity_label text, before jsonb, after jsonb, metadata jsonb);
    INSERT INTO solar_charging_config (id, tenant_id, min_charge_power_w, is_active) VALUES
      ('a-alt-aktiv', '${T}', 1400, true), ('b-alt-aus', '${T}', 1400, false), ('c-dc', '${T}', 40000, true), ('d-grenze', '${T}', 4140, true);
    ${trigger0115}
    CREATE TRIGGER trg_enforce_solar_min_charge_power BEFORE INSERT OR UPDATE OF min_charge_power_w ON solar_charging_config
      FOR EACH ROW EXECUTE FUNCTION enforce_solar_min_charge_power();`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Migration 0116: PV-Mindestleistung", () => {
  it("die Untergrenze in der Datenbank ist dieselbe wie im Regler und in der Eingabe", () => {
    expect(MIN_CHARGE_FLOOR_W).toBe(4140);
    expect(sql).toContain(`CHECK (min_charge_power_w >= ${MIN_CHARGE_FLOOR_W})`);
    expect(sql).toContain(`SET DEFAULT ${MIN_CHARGE_FLOOR_W}`);
  });

  it("hebt alte Werte auf 4.140 W an, auch bei ausgeschalteten Einstellungen, und lässt höhere Werte stehen", async () => {
    expect((await rows()).map((r) => r.w)).toEqual([4140, 4140, 40000, 4140]);
  });

  it("der gespeicherte Wert ist danach der Wert, mit dem der Regler rechnet", async () => {
    for (const r of await rows()) expect(effectiveMinW(r.w)).toBe(r.w);
  });

  it("hält den alten Wert je Zeile im Audit fest", async () => {
    const a = await db.query<{ entity_id: string; before: any; after: any }>(`SELECT entity_id, before, after FROM audit_logs ORDER BY entity_id`);
    expect(a.rows.map((r) => r.entity_id)).toEqual(["a-alt-aktiv", "b-alt-aus"]);
    expect(a.rows[0].before).toEqual({ min_charge_power_w: 1400 });
    expect(a.rows[0].after).toEqual({ min_charge_power_w: 4140 });
  });

  it("zweiter Lauf: fehlerfrei, keine Werte geändert, kein weiterer Audit-Eintrag", async () => {
    const before = await rows();
    await db.exec(sql);
    expect(await rows()).toEqual(before);
    const n = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM audit_logs`);
    expect(n.rows[0].n).toBe(2);
  });

  it("ohne Angabe wird 4.140 W gespeichert", async () => {
    await db.exec(`INSERT INTO solar_charging_config (id, tenant_id) VALUES ('e-neu', '${T}')`);
    expect((await rows()).find((r) => r.id === "e-neu")?.w).toBe(4140);
  });

  it("Werte unter 6 A werden beim Anlegen und Ändern abgelehnt, 4.140 W und mehr gehen", async () => {
    await expect(db.exec(`INSERT INTO solar_charging_config (id, tenant_id, min_charge_power_w) VALUES ('f', '${T}', 4139)`)).rejects.toThrow(/below_6a/);
    await expect(db.exec(`UPDATE solar_charging_config SET min_charge_power_w = 1400 WHERE id = 'c-dc'`)).rejects.toThrow(/below_6a/);
    await db.exec(`UPDATE solar_charging_config SET min_charge_power_w = 5000 WHERE id = 'a-alt-aktiv'`);
    await db.exec(`UPDATE solar_charging_config SET min_charge_power_w = 4140 WHERE id = 'a-alt-aktiv'`);
  });

  it("andere Felder einer früher zu niedrigen Einstellung lassen sich wieder speichern", async () => {
    await db.exec(`UPDATE solar_charging_config SET safety_buffer_w = 300, is_active = false WHERE id = 'b-alt-aus'`);
    expect((await rows()).find((r) => r.id === "b-alt-aus")).toMatchObject({ w: 4140, b: 300 });
  });

  it("auch ohne den Trigger lässt die Tabelle keinen kleineren Wert zu", async () => {
    await db.exec(`ALTER TABLE solar_charging_config DISABLE TRIGGER USER`);
    await expect(db.exec(`UPDATE solar_charging_config SET min_charge_power_w = 1400 WHERE id = 'c-dc'`)).rejects.toThrow(/min_charge_power_check/);
    await db.exec(`ALTER TABLE solar_charging_config ENABLE TRIGGER USER`);
  });
});
