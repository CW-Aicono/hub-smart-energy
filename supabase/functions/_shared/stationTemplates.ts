/**
 * Vorlagen für Stationen – eine Liste für Oberfläche, Server und Vitest.
 * Die sicherheitsrelevanten Fähigkeiten (Anbindungen, Modbus-Regelung, ein OCPP-Profil) stehen zusätzlich in der
 * Tabelle `station_templates`, weil Datenbank-Trigger diese Datei nicht lesen können; ein Test prüft die Übereinstimmung.
 * Die ELMI wird an der Vorlage erkannt, nie am Namen.
 */
export type StationConnection = "modbus_only" | "modbus_ocpp_aicono" | "modbus_ocpp_external" | "ocpp_only";
export const STATION_CONNECTIONS: StationConnection[] = ["modbus_only", "modbus_ocpp_aicono", "modbus_ocpp_external", "ocpp_only"];
export type StationTemplateKey = "elmi_aio_360" | "ocpp_generic" | "modbus_generic";
export const ELMI_TEMPLATE: StationTemplateKey = "elmi_aio_360";

/** Was der Reiter „Energie“ zeigt. */
export type EnergyView =
  /** Einrichtung der Station mit Energiemanagement über Modbus (Wochenplan, Akku, PV-Konto, Register, Regelverlauf). */
  | "station"
  /** Nur was über OCPP 1.6 an dieser Station regelbar ist: die Leistungsbegrenzung. */
  | "ocpp_limit"
  /** Die OCPP-Karten einer Wallbox (Lademodi, Leistungsbegrenzung, Lastmanagement, PV, Günstig-Laden). */
  | "ocpp_cards";

export interface StationTemplate {
  key: StationTemplateKey;
  name: string;
  /** Anbindungen, die die Vorlage kann – in der Reihenfolge der Auswahl. */
  connections: StationConnection[];
  /** Mit Modbus regelt das Energiemanagement der Station (Register 1200), nie OCPP. */
  modbusControl: boolean;
  /** Die Station nimmt über OCPP nur ein Ladeprofil an. */
  singleOcppProfile: boolean;
  ocppProfileUnit: "W" | "A" | null;
  ocppProfileStackLevel: number | null;
  /** Im Dialog „Ladepunkt hinzufügen“ direkt mit Anbindung und Angaben anlegbar. */
  guided: boolean;
  /** Vorgaben für einen neuen Ladepunkt; null = aus dem Gerätekatalog bzw. den Angaben im Formular. */
  defaults: { vendor: string; model: string; connectorCount: number; connectorType: string; chargingType: "AC" | "DC"; maxPowerKw: number; cableAttached: boolean } | null;
}

export const STATION_TEMPLATES: StationTemplate[] = [
  {
    key: "elmi_aio_360", name: "ELMI Power AiO 360",
    connections: ["modbus_only", "modbus_ocpp_aicono", "modbus_ocpp_external", "ocpp_only"],
    modbusControl: true, singleOcppProfile: true, ocppProfileUnit: "W", ocppProfileStackLevel: 0, guided: true,
    defaults: { vendor: "ELMI Power", model: "All-in-One 360", connectorCount: 2, connectorType: "CCS", chargingType: "DC", maxPowerKw: 360, cableAttached: true },
  },
  {
    key: "ocpp_generic", name: "Standard-Wallbox (OCPP)", connections: ["ocpp_only"],
    modbusControl: false, singleOcppProfile: false, ocppProfileUnit: null, ocppProfileStackLevel: null, guided: false, defaults: null,
  },
  {
    key: "modbus_generic", name: "Standard-Wallbox (Modbus)", connections: ["modbus_only", "modbus_ocpp_aicono", "modbus_ocpp_external"],
    modbusControl: true, singleOcppProfile: false, ocppProfileUnit: null, ocppProfileStackLevel: null, guided: false, defaults: null,
  },
];

type TemplateRef = { station_template?: string | null } | null | undefined;
type ConnectionRef = { data_source?: string | null; ocpp_link?: string | null } | null | undefined;

/** Vorlage des Ladepunkts; null = bewusst nicht eingestuft (z. B. markierter Doppel-Eintrag) oder unbekannt. */
export function stationTemplateOf(cp: TemplateRef): StationTemplate | null {
  return STATION_TEMPLATES.find((t) => t.key === cp?.station_template) ?? null;
}

/** ELMI-Station: erkannt an der Vorlage. Der Name spielt keine Rolle. */
export function isElmiTemplate(cp: TemplateRef): boolean {
  return cp?.station_template === ELMI_TEMPLATE;
}

/** Anbindung aus Regelquelle (`data_source`) und OCPP-Verbindung (`ocpp_link`); Zwilling der Datenbankfunktion station_connection. */
export function stationConnectionOf(cp: ConnectionRef): StationConnection {
  if (cp?.data_source !== "loxone") return "ocpp_only";
  return cp.ocpp_link === "aicono" ? "modbus_ocpp_aicono" : cp.ocpp_link === "external" ? "modbus_ocpp_external" : "modbus_only";
}

/** Felder am Ladepunkt für eine Anbindung. */
export function connectionFields(c: StationConnection): { data_source: "ocpp" | "loxone"; ocpp_link: "none" | "aicono" | "external" } {
  if (c === "ocpp_only") return { data_source: "ocpp", ocpp_link: "aicono" };
  return { data_source: "loxone", ocpp_link: c === "modbus_ocpp_aicono" ? "aicono" : c === "modbus_ocpp_external" ? "external" : "none" };
}

export function templateAllowsConnection(key: string | null | undefined, c: StationConnection): boolean {
  const t = STATION_TEMPLATES.find((x) => x.key === key);
  return !!t && t.connections.includes(c);
}

/**
 * Was der Reiter „Energie“ zeigt: ELMI mit Modbus → Energiemanagement der Station; ELMI nur mit OCPP → nur die
 * Leistungsbegrenzung; jede andere Vorlage und nicht eingestufte Einträge → die bisherigen OCPP-Karten.
 */
export function energyViewOf(cp: (TemplateRef & ConnectionRef)): EnergyView {
  if (!isElmiTemplate(cp)) return "ocpp_cards";
  return stationConnectionOf(cp) === "ocpp_only" ? "ocpp_limit" : "station";
}
