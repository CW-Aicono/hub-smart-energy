import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Prüft die echte Migration 0117 (Anbindung der Station, Ladevorgänge aus Modbus).
const sql = readFileSync(process.env.M0117 ?? "drizzle/migrations/0117_station_ocpp_link_modbus_sessions.sql", "utf8");

const db = new PGlite();
const T = "00000000-0000-0000-0000-0000000000a1";
const STATION = "00000000-0000-0000-0000-0000000000c1";
const WALLBOX = "00000000-0000-0000-0000-0000000000c2";
const INVOICE = "00000000-0000-0000-0000-0000000000f1";
const one = async <R,>(q: string) => (await db.query<R>(q)).rows[0];
const link = async (id: string) => (await one<{ l: string }>(`SELECT ocpp_link AS l FROM charge_points WHERE id = '${id}'`)).l;

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE TABLE charge_points (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, name text, data_source text NOT NULL DEFAULT 'ocpp');
    CREATE TABLE charging_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, charge_point_id uuid, connector_id integer NOT NULL DEFAULT 1,
      transaction_id integer, id_tag text, start_time timestamptz NOT NULL DEFAULT now(), stop_time timestamptz, energy_kwh numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'active');
    CREATE TABLE charging_invoice_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), invoice_id uuid NOT NULL, session_id uuid NOT NULL);
    CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_user_id uuid, tenant_id uuid, action text NOT NULL, entity_type text NOT NULL, entity_id uuid,
      entity_label text, before jsonb, after jsonb, metadata jsonb);
    INSERT INTO charge_points (id, tenant_id, name, data_source) VALUES ('${STATION}', '${T}', 'ELMi AiO360', 'loxone'), ('${WALLBOX}', '${T}', 'Wallbox', 'ocpp');
    INSERT INTO charging_sessions (id, tenant_id, charge_point_id, transaction_id, id_tag, status) VALUES ('00000000-0000-0000-0000-0000000000d1', '${T}', '${WALLBOX}', 7, 'RFID1', 'completed');`);
  await db.exec(sql);
}, 30000);
afterAll(() => db.close());

describe("Migration 0117: Anbindung der Station", () => {
  it("füllt bestehende Zeilen: Modbus → kein OCPP, sonst OCPP an AICONO; zweiter Lauf ändert nichts", async () => {
    expect(await link(STATION)).toBe("none");
    expect(await link(WALLBOX)).toBe("aicono");
    await db.exec(`UPDATE charge_points SET ocpp_link = 'external' WHERE id = '${STATION}'`);
    await db.exec(sql);
    expect(await link(STATION)).toBe("external");
    await db.exec(`UPDATE charge_points SET ocpp_link = 'none' WHERE id = '${STATION}'`);
  });

  it("neue Ladepunkte bekommen die Anbindung ihrer Regelung", async () => {
    await db.exec(`INSERT INTO charge_points (id, tenant_id, data_source) VALUES ('00000000-0000-0000-0000-0000000000c3', '${T}', 'loxone'), ('00000000-0000-0000-0000-0000000000c4', '${T}', 'ocpp')`);
    expect(await link("00000000-0000-0000-0000-0000000000c3")).toBe("none");
    expect(await link("00000000-0000-0000-0000-0000000000c4")).toBe("aicono");
  });

  it("eine Station mit Modbus kann jede der drei Anbindungen haben, mit Audit", async () => {
    for (const l of ["aicono", "external", "none"]) {
      await db.exec(`UPDATE charge_points SET ocpp_link = '${l}' WHERE id = '${STATION}'`);
      expect(await link(STATION)).toBe(l);
    }
    const a = await one<{ n: number }>(`SELECT count(*)::int AS n FROM audit_logs WHERE action = 'charge_point.ocpp_link' AND entity_id = '${STATION}'`);
    expect(a.n).toBeGreaterThanOrEqual(3);
  });

  it("ohne Modbus-Regelung gibt es nur OCPP an AICONO", async () => {
    await expect(db.exec(`UPDATE charge_points SET ocpp_link = 'external' WHERE id = '${WALLBOX}'`)).rejects.toThrow(/ocpp_link_requires_modbus/);
    await expect(db.exec(`UPDATE charge_points SET ocpp_link = 'none' WHERE id = '${WALLBOX}'`)).rejects.toThrow(/ocpp_link_requires_modbus/);
    await expect(db.exec(`UPDATE charge_points SET ocpp_link = 'irgendwas' WHERE id = '${STATION}'`)).rejects.toThrow(/ocpp_link_invalid/);
  });

  it("Wechsel der Regelung ohne eigene Wahl setzt den Standard der neuen Regelung", async () => {
    await db.exec(`UPDATE charge_points SET data_source = 'loxone' WHERE id = '00000000-0000-0000-0000-0000000000c4'`);
    expect(await link("00000000-0000-0000-0000-0000000000c4")).toBe("none");
    await db.exec(`UPDATE charge_points SET data_source = 'ocpp' WHERE id = '00000000-0000-0000-0000-0000000000c4'`);
    expect(await link("00000000-0000-0000-0000-0000000000c4")).toBe("aicono");
  });
});

describe("Migration 0117: Ladevorgänge aus Modbus", () => {
  it("bestehende Ladevorgänge gelten als OCPP", async () => {
    expect((await one<{ s: string }>(`SELECT source AS s FROM charging_sessions WHERE transaction_id = 7`)).s).toBe("ocpp");
  });

  it("an einer Station ohne OCPP an AICONO entsteht ein Ladevorgang aus Modbus", async () => {
    await db.exec(`INSERT INTO charging_sessions (id, tenant_id, charge_point_id, connector_id, source) VALUES ('00000000-0000-0000-0000-0000000000d2', '${T}', '${STATION}', 1, 'modbus')`);
    await db.exec(`UPDATE charging_sessions SET energy_kwh = 4.2, peak_power_kw = 60, modbus_state = '{"integralKwh": 4}' WHERE id = '00000000-0000-0000-0000-0000000000d2'`);
  });

  it("höchstens ein offener Ladevorgang aus Modbus je Anschluss; der zweite Anschluss ist unabhängig", async () => {
    await expect(db.exec(`INSERT INTO charging_sessions (tenant_id, charge_point_id, connector_id, source) VALUES ('${T}', '${STATION}', 1, 'modbus')`)).rejects.toThrow(/duplicate|unique/i);
    await db.exec(`INSERT INTO charging_sessions (tenant_id, charge_point_id, connector_id, source) VALUES ('${T}', '${STATION}', 2, 'modbus')`);
  });

  it("kein doppelter Ladevorgang bei Modbus + OCPP an AICONO: dort zählt OCPP", async () => {
    await db.exec(`UPDATE charge_points SET ocpp_link = 'aicono' WHERE id = '${STATION}'`);
    await expect(db.exec(`INSERT INTO charging_sessions (tenant_id, charge_point_id, connector_id, source, status) VALUES ('${T}', '${STATION}', 1, 'modbus', 'completed')`)).rejects.toThrow(/modbus_session_ocpp_linked/);
    await db.exec(`INSERT INTO charging_sessions (tenant_id, charge_point_id, connector_id, transaction_id, id_tag) VALUES ('${T}', '${STATION}', 1, 9, 'RFID1')`);
    // Ein vorher begonnener Ladevorgang aus Modbus lässt sich noch schließen.
    await db.exec(`UPDATE charging_sessions SET status = 'completed', stop_time = now() WHERE id = '00000000-0000-0000-0000-0000000000d2'`);
    await db.exec(`UPDATE charge_points SET ocpp_link = 'external' WHERE id = '${STATION}'`);
  });

  it("ein Ladevorgang aus Modbus hat nie einen Ladenutzer oder eine OCPP-Transaktion", async () => {
    await expect(db.exec(`INSERT INTO charging_sessions (tenant_id, charge_point_id, connector_id, source, id_tag, status) VALUES ('${T}', '${STATION}', 1, 'modbus', 'RFID1', 'completed')`)).rejects.toThrow(/modbus_session_no_user/);
    await expect(db.exec(`UPDATE charging_sessions SET id_tag = 'RFID1' WHERE id = '00000000-0000-0000-0000-0000000000d2'`)).rejects.toThrow(/modbus_session_no_user/);
    await expect(db.exec(`UPDATE charging_sessions SET transaction_id = 5 WHERE id = '00000000-0000-0000-0000-0000000000d2'`)).rejects.toThrow(/modbus_session_no_user/);
  });

  it("die Herkunft eines Ladevorgangs lässt sich nicht ändern", async () => {
    await expect(db.exec(`UPDATE charging_sessions SET source = 'ocpp' WHERE id = '00000000-0000-0000-0000-0000000000d2'`)).rejects.toThrow(/session_source_immutable/);
    await expect(db.exec(`UPDATE charging_sessions SET source = 'modbus' WHERE transaction_id = 7`)).rejects.toThrow(/session_source_immutable/);
  });

  it("Abrechnung: ein Ladevorgang aus Modbus kann keiner Rechnung zugeordnet werden, einer aus OCPP schon", async () => {
    await expect(db.exec(`INSERT INTO charging_invoice_sessions (invoice_id, session_id) VALUES ('${INVOICE}', '00000000-0000-0000-0000-0000000000d2')`)).rejects.toThrow(/modbus_session_not_billable/);
    await db.exec(`INSERT INTO charging_invoice_sessions (invoice_id, session_id) VALUES ('${INVOICE}', '00000000-0000-0000-0000-0000000000d1')`);
    await expect(db.exec(`UPDATE charging_invoice_sessions SET session_id = '00000000-0000-0000-0000-0000000000d2'`)).rejects.toThrow(/modbus_session_not_billable/);
  });

  it("ohne Station entsteht kein Ladevorgang aus Modbus", async () => {
    await expect(db.exec(`INSERT INTO charging_sessions (tenant_id, connector_id, source, status) VALUES ('${T}', 1, 'modbus', 'completed')`)).rejects.toThrow(/modbus_session_needs_station/);
  });
});
