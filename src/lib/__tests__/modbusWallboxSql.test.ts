import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const sql = (path: string) => readFileSync(path, "utf8");

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE public.charge_points (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      connector_count integer DEFAULT 1,
      connector_type text DEFAULT 'Type2',
      max_power_kw numeric DEFAULT 22
    );
    CREATE TABLE public.charge_point_connectors (
      charge_point_id uuid NOT NULL, connector_id integer NOT NULL,
      display_order integer, status text, connector_type text, max_power_kw numeric,
      UNIQUE (charge_point_id, connector_id)
    );
    INSERT INTO public.charge_points (id) VALUES ('00000000-0000-0000-0000-000000000001');
  `);
  const migration = sql("drizzle/migrations/0096_modbus_wallbox_charging_type.sql");
  await db.exec(migration);
  await db.exec(migration);
  await db.exec(sql("supabase/migrations/20260523132100_ee2673a3-303b-4f2b-8fad-7c5c62ff0abe.sql"));
}, 30000);
afterAll(async () => { await db.close(); });

describe("Stored Modbus system and connector links", () => {
  it("preserves unspecified AC/DC in legacy stations on repeated migration", async () => {
    const { rows } = await db.query("SELECT charging_type FROM public.charge_points WHERE id = '00000000-0000-0000-0000-000000000001'");
    expect(rows).toEqual([{ charging_type: null }]);
  });
  it("persists AC and DC and rejects invalid system values", async () => {
    for (const system of ["AC", "DC"]) {
      const { rows } = await db.query("INSERT INTO public.charge_points (charging_type) VALUES ($1) RETURNING charging_type", [system]);
      expect(rows).toEqual([{ charging_type: system }]);
    }
    await expect(db.query("INSERT INTO public.charge_points (charging_type) VALUES ('invalid')")).rejects.toThrow();
  });
  it("links exactly one, two and more connectors to each new station", async () => {
    for (const count of [1, 2, 3, 8]) {
      const { rows: stations } = await db.query<{ id: string }>("INSERT INTO public.charge_points (charging_type,connector_count) VALUES ('DC',$1) RETURNING id", [count]);
      const station = stations[0];
      if (!station) throw new Error("Station not inserted");
      const { rows: connectors } = await db.query<{ connector_id: number; display_order: number }>("SELECT connector_id,display_order FROM public.charge_point_connectors WHERE charge_point_id = $1 ORDER BY connector_id", [station.id]);
      expect(connectors).toEqual(Array.from({ length: count }, (_, index) => ({ connector_id: index + 1, display_order: index })));
    }
  });
});