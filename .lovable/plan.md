# ELMI: Noch nicht wirksame Energiefunktionen vorläufig ausblenden

## Ziel
Bei der über Loxone/Modbus angebundenen ELMI werden diese vier Menüpunkte vorläufig ausgeblendet:
- Leistungsbegrenzung
- Dynamisches Lastmanagement
- PV-Überschussladen
- Günstig-Laden-Modus

OCPP-Ladestationen behalten ihre bisherigen Einstellungen vollständig.

## Umsetzung
1. In den Ladepunkt-Details die vier Einstellungen und ihre entsprechenden Gruppen-Zusammenfassungen für die ELMI über Loxone/Modbus nicht mehr anzeigen.
2. Dieselbe Abgrenzung im vorhandenen Ladepunkt-Detaildialog verwenden; dort keine weiterhin bedienbare Leistungsbegrenzung oder irreführende Gruppenbeschreibung stehen lassen. Keine leeren Einstellungsbereiche erzeugen.
3. Live-Werte, Speicher-Nullregelung, Automatik/Handbetrieb, SOC-Schutz, Heartbeat, Registertabelle und Regelverlauf unverändert erhalten.
4. Nur die Anzeige ändern: keine gespeicherten Einstellungen löschen oder umstellen, keine Befehle senden, keine Regelungsabläufe oder Berechtigungen ändern.

## Technische Abgrenzung
- Eine gemeinsame, getestete Anzeigeregel für beide Detailansichten verwenden. ELMI anhand Hersteller/Modell beziehungsweise verknüpfter Speichervorlage erkennen und mit der Loxone/Modbus-Verbindungsart kombinieren.
- Andere Hersteller und OCPP-Anbindungen unverändert behandeln, auch eine ELMI mit OCPP.
- Keine Datenbankmigration und kein Funktions-Deploy erforderlich.

## Prüfung und Dokumentation
- Tests für die Anzeigeregel: ELMI/Modbus ausgeblendet, ELMI/OCPP unverändert, anderer Hersteller unverändert.
- Angemeldete Browserprüfung an der ELMI auf Desktop und Mobil: vier Punkte fehlen; Speicherregelung, Register und Verlauf bleiben erreichbar. Gruppen- und Dialogansicht ebenfalls prüfen.
- OCPP-Anzeige gegenprüfen und aktuelle Fehlerprotokolle kontrollieren.
- Benutzerhandbuch in DE/EN/ES/NL, interne Änderungsliste, Release Notes, Hilfe-Versionshistorie und Roadmap aktualisieren; Patch-Version auf v1.56.1 erhöhen.

## Nicht Bestandteil
Teil A bleibt zurückgestellt: Netz-/PV-Laden außerhalb des Zeitfensters, Sicherungsschutz und Fahrzeugvorrang werden hier weder aktiviert noch erweitert. Zuerst nur Staging; kein Live-Deploy.
