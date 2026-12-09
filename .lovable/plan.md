# Energiemanagement-Seite der ELMI (Modbus) neu anordnen – v1.58.0

## Ziel

Die Seite „Energiemanagement" wird von oben nach unten als Abfolge aufgebaut: erst die allgemeinen Angaben, dann die Frage „mit oder ohne Speicher", danach nur noch das, was zur gewählten Station passt. An der Regelung selbst (Nullregelung, Ladeplan, PV-Laden, Vorrang, Leistungsbegrenzung, Akkuschutz) ändert sich nichts – nur Anordnung und Sichtbarkeit.

Gilt nur für die ELMI-Vorlage mit Modbus-Anbindung. OCPP-Ladestationen und andere Vorlagen sehen die Seite wie bisher.

## Neue Reihenfolge

```text
0  Aktuelle Ladeleistung · Zählerstand            (bleibt wie heute)

1  Datenquelle                                     OCPP -> fertig, Rest wie bisher
                                                   Modbus -> Schritte 2 bis 5 erscheinen
2  Miniserver                                      Miniserver, Eingang Sollwert (1200),
                                                   Eingang Heartbeat, Heartbeat-Art und -Schalter
3  Leistungssensoren der Station
4  Sensor Zählerstand
5  Leistungsbegrenzung (immer aktiv)               Hausanschluss-Sicherung, Stations-Obergrenze,
                                                   Sicherheitsabstand, Zähler am Hausanschluss

6  Station hat einen Batteriespeicher              Schiebeschalter

7  PV-Überschussladen                              mit und ohne Speicher; Einstellwerte
                                                   erscheinen erst bei eingeschaltetem Schalter
8  Vorrang bei ladendem Fahrzeug                   nur mit Speicher (Speicher / Fahrzeug)
9  Regelung: Automatik / Manuell                   mit und ohne Speicher

10 Energiemanagement Speicher                      nur mit Speicher
     - Tagesübersicht
     - Ladeplan
     - Nullregelung (Zeitfenster, Puffer, Mindest-Ladestand)
     - Live-Werte des Speichers (Ladestand, Grenzen 1074/1076)

11 Registerwerte (aufklappbar)                     ohne Speicher ohne Batterie- und
                                                   Wechselrichter-Gruppe
12 Regelverlauf                                    wie heute, ganz unten
```

## Was sich für dich ändert

- **Schritte 2 bis 5 erscheinen erst bei „Modbus".** Bei „OCPP" endet die Abfrage nach Schritt 1.
- **Miniserver-Angaben stehen an einer Stelle.** Die Eingänge für Sollwert und Heartbeat wandern aus der Speicher-Karte nach oben zu Schritt 2, weil sie auch ohne Speicher gebraucht werden.
- **Der Zähler am Hausanschluss wandert zur Leistungsbegrenzung.** Er wird für Sicherungsschutz und PV-Laden gebraucht, nicht nur für die Nullregelung. Die Nullregelung nutzt weiterhin denselben Zähler.
- **Schalter „Station hat einen Batteriespeicher".** Steht er auf „aus", verschwinden: Vorrangwahl, der ganze Bereich „Energiemanagement Speicher" (Tagesübersicht, Ladeplan, Nullregelung, Ladestand, Mindest-Ladestand) und die Registergruppen Batterie und Wechselrichter. Das Ausblenden greift sofort beim Umschalten, wirksam wird es mit dem Speichern.
- **Beim Ausschalten des Speichers** werden ein aktiver Ladeplan und die Nullregelung mit abgeschaltet (heute schon Pflicht beim Speichern). Die eingetragenen Zeiten bleiben gespeichert und sind wieder da, wenn der Schalter zurückgestellt wird.
- **„Energiemanagement Speicher und Station" wird aufgeteilt.** Daraus wird „Energiemanagement Speicher" (Schritt 10).

## Meine Abweichungen von deiner Reihenfolge

Deine Reihenfolge ist übernommen. Drei Dinge schlage ich zusätzlich vor, weil die Station sonst nicht vollständig einzurichten ist:

1. **Sollwert- und Heartbeat-Eingang gehören zu „Miniserver" (Schritt 2).** Ohne sie kann AICONO nichts an die Station senden, auch nicht bei einer Station ohne Speicher.
2. **Der Zähler am Hausanschluss gehört zur Leistungsbegrenzung (Schritt 5).** Ohne ihn kann weder die Sicherung geschützt noch PV-Überschuss erkannt werden.
3. **„Automatik / Manuell" steht als eigener Schritt 9 direkt vor dem Speicher-Bereich.** Erst wenn oben alles eingetragen ist, wird scharf geschaltet. Der Schalter gilt mit und ohne Speicher.

## Verknüpfung der Funktionen

Alle Funktionen bleiben so miteinander verbunden wie heute: ein gemeinsamer Regler, dieselbe Rangfolge (Leistungsbegrenzung, Fahrzeugvorrang, Nullregelung, Ladeplan, PV-Laden), dieselben Sperren und derselbe Akkuschutz. Es wird nur umsortiert und ein- oder ausgeblendet; die Rechenwege und gespeicherten Werte werden nicht angefasst.

## Vorschlag zu „Energiemanagement Station"

Kein eigener Bereich. Begründung: Die Leistungsbegrenzung steht bereits oben in Schritt 5, und für die Station bleibt sonst nur das PV-Überschussladen übrig. Das bekommt deshalb einen eigenen, kleinen Schritt 7, der mit und ohne Speicher sichtbar ist. So gibt es keine fast leere Karte.

## Unverändert

- Alle Regeln und Rechenwege der Regelung, alle gespeicherten Werte.
- Pflichtangaben je Bereich; ohne sie lässt sich nichts speichern.
- Sperre „Ladeplan und PV-Laden nie gleichzeitig".
- Registertabelle bleibt je Obergruppe eingeklappt.
- OCPP-Ladestationen und der Dialog in der Ladepunkt-Liste.

## Prüfung

- Test für die Anzeigeregel: welche Schritte bei OCPP, Modbus mit Speicher und Modbus ohne Speicher sichtbar sind.
- In der angemeldeten App an deiner ELMI (Desktop und Mobil): Reihenfolge, Schalter aus/ein blendet die Speicher-Bereiche aus/ein, Pflichtangaben greifen weiter. Gespeichert wird dabei nichts an deiner Station.
- Die vorhandenen Regel-Tests laufen unverändert mit.

## Begleitend

Handbuch in DE/EN/ES/NL, Versionsverlauf in der Hilfe, Changelog, Release Notes, Roadmap. Version 1.58.0. Keine Datenbankänderung, kein neuer Live-Schritt.

## Technische Details

- `src/lib/chargePointConnection.ts`: neue reine Funktion `stationEnergySections({ dataSource, elmi, hasBattery })` liefert die sichtbaren Schritte in Reihenfolge; Test daneben.
- `LoxoneLiveSourceCard`: Live-Werte bleiben oben; Datenquelle, Miniserver, Leistungssensoren, Zählerstand werden zu nummerierten Abschnitten. Abschnitt „Miniserver" übernimmt `setpoint_integration_id`, `setpoint_control_uuid`, `heartbeat_control_uuid`, `heartbeat_mode` und den Heartbeat-Schalter aus `ElmiStorageControlCard`.
- `StorageEmsCard` wird in Abschnitte zerlegt: `EmsLimitSection` (inkl. `zero_ref_meter_id`), `EmsBatterySwitch`, `EmsPrioritySection`, `EmsPvSection`, `EmsBatteryPlanSection` (Tagesübersicht + Ladeplan). Gemeinsamer Formularzustand in einem Hook `useStorageEmsForm`, damit `hasBattery` alle Abschnitte sofort steuert.
- `ElmiStorageControlCard`: Nullregelungs-Einstellungen und Speicher-Live-Werte nur bei `hasBattery`; Automatik/Manuell und Handsollwert als eigener Abschnitt; Registergruppen `battery`/`inverter` ohne Speicher gefiltert.
- Speichern weiter über die bestehenden Wege (`charge_points`-Update, `storage-control` mit `ems_settings` und Speicher-Update); keine Änderung an Edge Functions, `storageEms.ts` oder `zeroGrid.ts`.
- `ChargePointDetail.tsx`: Reiter „Energiemanagement" rendert für ELMI/Modbus die neue Abfolge; andere Stationen wie bisher.
