import { describe, expect, it } from "vitest";
import { configRows, isSecretConfigKey, isStale, latestSamples, ocppConnectionUrl, sampleIntervalSeconds, staleAfterSeconds } from "../ocppValues";
import { checkOcppPassword, generateOcppPassword, sha256Hex } from "../../../supabase/functions/_shared/ocppPassword";
import { CHARGE_POINT_TABS, showsOcppTabContent, visibleChargePointTabs } from "../chargePointConnection";

const NOW = new Date("2026-12-11T08:00:00Z").getTime();
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();

describe("OCPP-Daten: veraltet", () => {
  it("veraltet = älter als das doppelte Sendeintervall, mindestens 2 Minuten", () => {
    expect(staleAfterSeconds(30)).toBe(120);
    expect(staleAfterSeconds(null)).toBe(120);
    expect(staleAfterSeconds(0)).toBe(120);
    expect(staleAfterSeconds(300)).toBe(600);
  });
  it("markiert einen Wert erst nach der Frist", () => {
    expect(isStale(ago(110), NOW, 30)).toBe(false);
    expect(isStale(ago(130), NOW, 30)).toBe(true);
    expect(isStale(ago(500), NOW, 300)).toBe(false);
    expect(isStale(ago(610), NOW, 300)).toBe(true);
  });
  it("ohne Zeitpunkt gilt ein Wert nicht als veraltet", () => {
    expect(isStale(null, NOW, 30)).toBe(false);
    expect(isStale("kein Datum", NOW, 30)).toBe(false);
  });
  it("liest das Sendeintervall aus der Konfiguration der Wallbox", () => {
    expect(sampleIntervalSeconds({ configuration: { MeterValueSampleInterval: { value: "30" } } })).toBe(30);
    expect(sampleIntervalSeconds({ configuration: { MeterValueSampleInterval: { value: "0" } } })).toBeNull();
    expect(sampleIntervalSeconds(null)).toBeNull();
  });
});

describe("OCPP-Daten: letzter Wert je Anschluss, Messgröße und Phase", () => {
  it("nimmt je Kombination den jüngsten Wert und trennt Gesamt- von Phasenwerten", () => {
    const rows = latestSamples([
      { connector_id: 1, measurand: "Power.Active.Import", phase: null, unit: "W", value: 7000, sampled_at: ago(60) },
      { connector_id: 1, measurand: "Power.Active.Import", phase: null, unit: "W", value: 8000, sampled_at: ago(5) },
      { connector_id: 1, measurand: "Power.Active.Import", phase: "L1", unit: "W", value: 2700, sampled_at: ago(5) },
      { connector_id: 2, measurand: "Power.Active.Import", phase: null, unit: "kW", value: 11, sampled_at: ago(5) },
      { connector_id: 1, measurand: "Current.Import", phase: "L2", unit: "A", value: 12, sampled_at: ago(5) },
    ]);
    expect(rows.map((r) => `${r.connector_id}|${r.measurand}|${r.phase ?? "-"}|${r.value}`)).toEqual([
      "1|Current.Import|L2|12",
      "1|Power.Active.Import|-|8000",
      "1|Power.Active.Import|L1|2700",
      "2|Power.Active.Import|-|11",
    ]);
  });
});

describe("OCPP-Daten: Konfiguration der Wallbox", () => {
  it("sortiert die Werte und zeigt geheime Werte nie", () => {
    const rows = configRows({ configuration: {
      MeterValueSampleInterval: { value: "30", readonly: false },
      AuthorizationKey: { value: "abc123", readonly: false },
      VendorBindPIN: { value: "677564", readonly: true },
      ChargeProfileMaxStackLevel: { value: "0", readonly: true },
    } });
    expect(rows.map((r) => r.key)).toEqual(["AuthorizationKey", "ChargeProfileMaxStackLevel", "MeterValueSampleInterval", "VendorBindPIN"]);
    expect(rows.find((r) => r.key === "AuthorizationKey")!.value).toBe("••••");
    expect(rows.find((r) => r.key === "VendorBindPIN")!.value).toBe("••••");
    expect(rows.find((r) => r.key === "MeterValueSampleInterval")).toMatchObject({ value: "30", readonly: false, secret: false });
    expect(JSON.stringify(rows)).not.toContain("abc123");
  });
  it("öffentliche Schlüssel der Zähler bleiben sichtbar", () => {
    expect(isSecretConfigKey("Meter1PublicKey")).toBe(false);
    expect(isSecretConfigKey("OcppPassword")).toBe(true);
  });
  it("ohne Konfiguration gibt es keine Zeilen", () => {
    expect(configRows(null)).toEqual([]);
    expect(configRows({})).toEqual([]);
  });
});

describe("Adresse für die Wallbox", () => {
  it("setzt Protokoll und Ladepunkt-ID zusammen", () => {
    const base = { wssBase: "wss://ocpp.example", wsBase: "ws://ocpp.example" };
    expect(ocppConnectionUrl({ ...base, protocol: "wss", ocppId: "CP1" })).toBe("wss://ocpp.example/CP1");
    expect(ocppConnectionUrl({ ...base, protocol: "ws", ocppId: "CP1" })).toBe("ws://ocpp.example/CP1");
    expect(ocppConnectionUrl({ ...base, protocol: null, ocppId: "CP1" })).toBe("wss://ocpp.example/CP1");
  });
});

describe("OCPP-Passwort: Prüfung beim Verbindungsaufbau", () => {
  const basic = (pw: string) => `Basic ${btoa(`CP1:${pw}`)}`;

  it("nimmt das richtige Passwort an und lehnt ein falsches ab", async () => {
    const state = { authRequired: true, passwordSet: true, passwordHash: await sha256Hex("richtig"), legacyPassword: null };
    expect(await checkOcppPassword(state, basic("richtig"))).toBe("accepted");
    expect(await checkOcppPassword(state, basic("falsch"))).toBe("rejected");
    expect(await checkOcppPassword(state, null)).toBe("rejected");
    expect(await checkOcppPassword(state, "Bearer xyz")).toBe("rejected");
  });
  it("lehnt ab, wenn ein Passwort hinterlegt ist, der Prüfwert aber fehlt", async () => {
    expect(await checkOcppPassword({ authRequired: true, passwordSet: true, passwordHash: null, legacyPassword: null }, basic("egal"))).toBe("rejected");
  });
  it("der Platzhalter aus der Spalte ist kein Passwort", async () => {
    const state = { authRequired: true, passwordSet: true, passwordHash: await sha256Hex("richtig"), legacyPassword: null };
    expect(await checkOcppPassword(state, basic("stored:1234"))).toBe("rejected");
  });
  it("ohne Anmeldung oder ohne hinterlegtes Passwort wird wie bisher nicht geprüft", async () => {
    expect(await checkOcppPassword({ authRequired: false, passwordSet: true, passwordHash: "x", legacyPassword: null }, null)).toBe("skipped");
    expect(await checkOcppPassword({ authRequired: true, passwordSet: false, passwordHash: null, legacyPassword: null }, null)).toBe("skipped");
  });
  it("Datenbank vor der Umstellung: vergleicht das dort gespeicherte Passwort", async () => {
    const legacy = { authRequired: true, passwordSet: undefined, passwordHash: null, legacyPassword: "alt" };
    expect(await checkOcppPassword(legacy, basic("alt"))).toBe("accepted");
    expect(await checkOcppPassword(legacy, basic("neu"))).toBe("rejected");
    expect(await checkOcppPassword({ ...legacy, legacyPassword: null }, null)).toBe("skipped");
  });
  it("erzeugt 24 Zeichen ohne Sonderzeichen, jedes Mal ein anderes", () => {
    const a = generateOcppPassword();
    const b = generateOcppPassword();
    expect(a).toMatch(/^[A-Za-z0-9]{24}$/);
    expect(a).not.toBe(b);
  });
});

describe("Reiter „OCPP“ je Anbindung", () => {
  it("OCPP-Ladepunkt und Modbus-Station mit OCPP an AICONO: Reiter mit Inhalt", () => {
    expect(visibleChargePointTabs("ocpp")).toContain("ocpp-log");
    expect(showsOcppTabContent({ data_source: "ocpp" })).toBe(true);
    expect(visibleChargePointTabs("loxone", "aicono")).toEqual([...CHARGE_POINT_TABS]);
    expect(showsOcppTabContent({ data_source: "loxone", ocpp_link: "aicono" })).toBe(true);
  });
  it("fremdes Backend: Reiter sichtbar, aber nur mit Hinweis; Zugang, Wartung und Eichrecht bleiben ausgeblendet", () => {
    const tabs = visibleChargePointTabs("loxone", "external");
    expect(tabs).toContain("ocpp-log");
    for (const hidden of ["access", "maintenance", "eichrecht"]) expect(tabs).not.toContain(hidden);
    expect(showsOcppTabContent({ data_source: "loxone", ocpp_link: "external" })).toBe(false);
  });
  it("kein OCPP: kein Reiter", () => {
    expect(visibleChargePointTabs("loxone", "none")).not.toContain("ocpp-log");
    expect(visibleChargePointTabs("loxone")).not.toContain("ocpp-log");
  });
});

describe("OCPP und Modbus nebeneinander", () => {
  it("gleiche Werte: keine Markierung; Zwischenzustände von OCPP gelten als „angeschlossen“", async () => {
    const { compareOcppModbus } = await import("../ocppValues");
    const rows = compareOcppModbus([2, 1], { 1: { status: "charging", powerKw: 50 }, 2: { status: "suspended_ev", powerKw: 0 } }, { 1: { status: "charging", powerKw: 50.4 }, 2: { status: "occupied", powerKw: 0 } });
    expect(rows.map((r) => r.connectorId)).toEqual([1, 2]);
    expect(rows.some((r) => r.statusDiffers || r.powerDiffers)).toBe(false);
  });
  it("Abweichung bei Zustand und Leistung wird markiert", async () => {
    const { compareOcppModbus } = await import("../ocppValues");
    const [a, b] = compareOcppModbus([1, 2], { 1: { status: "available", powerKw: 0 }, 2: { status: "charging", powerKw: 80 } }, { 1: { status: "charging", powerKw: 30 }, 2: { status: "charging", powerKw: 60 } });
    expect(a).toMatchObject({ statusDiffers: true, powerDiffers: true });
    expect(b).toMatchObject({ statusDiffers: false, powerDiffers: true });
  });
  it("fehlende, unbekannte oder getrennte Quelle ist keine Abweichung; kleine Unterschiede auch nicht", async () => {
    const { compareOcppModbus } = await import("../ocppValues");
    const [a, b, c] = compareOcppModbus([1, 2, 3], { 1: { status: "offline", powerKw: null }, 2: { status: "charging", powerKw: 5 }, 3: { status: "charging", powerKw: 100 } }, { 1: { status: "charging", powerKw: 40 }, 2: { status: "unknown", powerKw: 5.8 }, 3: { status: "charging", powerKw: 95 } });
    expect(a).toMatchObject({ statusDiffers: false, powerDiffers: false });
    expect(b).toMatchObject({ statusDiffers: false, powerDiffers: false });
    expect(c).toMatchObject({ statusDiffers: false, powerDiffers: false });
  });
});
