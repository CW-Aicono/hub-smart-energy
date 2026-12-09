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
- **Ein Speichern-Knopf für die ganze Abfolge** statt bisher drei. Entweder wird alles gespeichert oder nichts; bei einem Fehler nennt die Meldung den betroffenen Schritt.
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

## Antworten auf die vier Einwände

**1. Speicherort bei einer Station ohne Speicher.** Geprüft: Die Werte liegen an einem Eintrag je Station, der heute erst über den Knopf „Speicher anlegen" entsteht. Deine ELMI hat ihn; eine zweite ELMI (OCPP) in Staging hat keinen. Der Einwand stimmt also. Lösung: Sobald bei einer ELMI „Modbus" gewählt und gespeichert wird, legt AICONO diesen Eintrag automatisch an. Er ist dann der Steuerungs-Eintrag der Station, mit oder ohne Akku; der Schalter „hat Batteriespeicher" liegt bereits dort. Der Knopf „Speicher anlegen" entfällt. Neue Felder sind nicht nötig.

**2. Speicher-Schalter und Akkuschutz.**
- Vor dem Ausschalten kommt eine Rückfrage.
- Meldet Register 1004 einen aktuellen Ladestand (jünger als 15 Minuten), erscheint „Station meldet einen Akku", und Speichern ist gesperrt.
- Die Sperre gilt auch auf dem Server, nicht nur in der Oberfläche.
- Dazu Tests.

**3. Ein Speichern-Knopf, alles oder nichts.** Eine einzige Server-Funktion prüft zuerst alle Pflichtangaben und speichert dann Datenquelle, Sensoren, Miniserver-Eingänge, Sicherungen und Speicher-Einstellungen in einer Transaktion. „Automatik / Manuell", der Heartbeat-Schalter und der Handsollwert bleiben eigene Sofort-Aktionen, weil sie direkt an die Station senden.

**4. Wer darf die Sicherungswerte ändern.** Geprüft: Heute dürfen das nur Tenant-Admins (sowie zuständige Partner- und Portal-Admins); der Server prüft das bei jedem Speichern, normale Nutzer sehen die Werte nur. Eine eigene Rolle „Installateur" gibt es nicht. Einen Eintrag im Audit-Protokoll schreibt dieses Speichern heute nicht. Neu: Jede Änderung an Hausanschluss-Sicherung, Stations-Obergrenze, Sicherheitsabstand, Hausanschluss-Zähler und Speicher-Schalter landet mit altem und neuem Wert im Audit-Protokoll.

## Der bereits gebaute Regler – Stand und offene Punkte

Nicht Teil dieser Umsortierung, aber vor einem Fahrzeugtest oder Live zu klären. Stand laut Code:

| Punkt | Stand | Bewertung |
|---|---|---|
| Bedeutung von Register 1200 | „Netzleistung der Station", nach deiner Beschreibung und der ELMI-Anleitung v1.4. Die Nullregelung nutzt dasselbe Register: ohne Fahrzeug ist die Netzleistung der Station gleich Laden/Entladen des Akkus. | Eine eigene schriftliche Bestätigung von ELMI liegt mir nicht vor. Vor dem Fahrzeugtest einholen. |
| Sicherung je Phase | nein, Summe über drei Phasen | offen; Schutz je Phase muss im Miniserver liegen |
| Ist-Leistung statt letztem Sollwert | nein; die Reserve wird mit dem zuletzt gesendeten Sollwert gerechnet, 1070/1072 werden nur im Verlauf gespeichert | sinnvoller Folgeschritt, eigene Freigabe |
| Netzbezug fürs Fahrzeug durch 1074 begrenzt | ja. Nach deiner Angabe ist 1074 die „maximale Leistung, die aus dem Netz bezogen werden darf" – also die Netzgrenze, nicht die Akku-Ladegrenze. | fachlich richtig, aber: solange in der ELMI-Weboberfläche 10 kW stehen, kommen auch fürs Fahrzeug höchstens 10 kW aus dem Netz |
| Schutz vor Ort (Loxone) | nein, nur Regellauf plus Sofort-Lauf | offen, bleibt nötig |
| Sperre gegen parallele Läufe | ja | erledigt |
| Ladesperre bei Netzbezug | ja, beim PV-Überschussladen | erledigt |

Der Punkt „Ist-Leistung aus 1070/1072" ändert die Regelung und kommt deshalb als eigener Plan, nicht in dieser Umsortierung.

## Unverändert

- Alle Regeln und Rechenwege der Regelung, alle gespeicherten Werte.
- Pflichtangaben je Bereich; ohne sie lässt sich nichts speichern.
- Sperre „Ladeplan und PV-Laden nie gleichzeitig".
- Registertabelle bleibt je Obergruppe eingeklappt.
- OCPP-Ladestationen und der Dialog in der Ladepunkt-Liste.

## Prüfung

- Test für die Anzeigeregel: welche Schritte bei OCPP, Modbus mit Speicher und Modbus ohne Speicher sichtbar sind.
- Tests für die Speicher-Schalter-Sperre (aktueller Ladestand aus 1004 sperrt, alter oder fehlender nicht) und für „alles oder nichts" beim Speichern.
- In der angemeldeten App an deiner ELMI (Desktop und Mobil): Reihenfolge, Schalter mit Rückfrage und Warnung, Pflichtangaben. Gespeichert wird dabei nichts an deiner Station.
- Die vorhandenen Regel-Tests laufen unverändert mit.

## Begleitend

Handbuch in DE/EN/ES/NL, Versionsverlauf in der Hilfe, Changelog, Release Notes, Roadmap. Version 1.58.0. Es gibt eine Datenbankänderung (0108, wiederholbar): die gemeinsame Speicher-Funktion. Neue Felder oder Tabellen kommen nicht dazu. Für Live muss 0108 vor der Oberfläche laufen.

## Technische Details

- `src/lib/chargePointConnection.ts`: neue reine Funktion `stationEnergySections({ dataSource, elmi, hasBattery })` liefert die sichtbaren Schritte in Reihenfolge; Test daneben.
- `LoxoneLiveSourceCard`: Live-Werte bleiben oben; Datenquelle, Miniserver, Leistungssensoren, Zählerstand werden zu nummerierten Abschnitten. Abschnitt „Miniserver" übernimmt `setpoint_integration_id`, `setpoint_control_uuid`, `heartbeat_control_uuid`, `heartbeat_mode` und den Heartbeat-Schalter aus `ElmiStorageControlCard`.
- `StorageEmsCard` wird in Abschnitte zerlegt: `EmsLimitSection` (inkl. `zero_ref_meter_id`), `EmsBatterySwitch`, `EmsPrioritySection`, `EmsPvSection`, `EmsBatteryPlanSection` (Tagesübersicht + Ladeplan). Gemeinsamer Formularzustand in einem Hook `useStorageEmsForm`, damit `hasBattery` alle Abschnitte sofort steuert.
- `ElmiStorageControlCard`: Nullregelungs-Einstellungen und Speicher-Live-Werte nur bei `hasBattery`; Automatik/Manuell und Handsollwert als eigener Abschnitt; Registergruppen `battery`/`inverter` ohne Speicher gefiltert.
- Migration 0108 (idempotent, `CREATE OR REPLACE`): `public.save_station_energy_setup(...)`, `SECURITY INVOKER`-frei gehalten als `SECURITY DEFINER` mit `search_path = public`, Ausführung nur für `service_role`; aktualisiert `charge_points` (Datenquelle, Bindungen), `locations.grid_fuse_a` und `energy_storages` in einer Transaktion, legt die `energy_storages`-Zeile (`device_template = 'elmi_aio'`, Faktor 10000, Heartbeat `counter`) bei Bedarf an und schreibt `audit_logs` mit Alt/Neu-Werten.
- `storage-control`: neue Aktion `station_setup` (Zod, `resolveCaller` + `canAdminTenant` über den Ladepunkt, `validateEmsSettings`, neue Regel `battery_reported` aus `effectiveSocPct`/`SOC_MAX_AGE_MS` in `storageSoc.ts`), ruft danach nur die RPC auf. `ems_settings` bleibt für bestehende Aufrufer erhalten. `mode`, Heartbeat-Schalter und Handsollwert unverändert.
- Keine Änderung an `storageEms.ts` (`decideEms`), `zeroGrid.ts`, `elmiAio.ts`.
- Direkte Client-Updates auf `charge_points`/`energy_storages` aus den beiden Karten entfallen für ELMI/Modbus; RLS bleibt unverändert.
- `ChargePointDetail.tsx`: Reiter „Energiemanagement" rendert für ELMI/Modbus die neue Abfolge; andere Stationen wie bisher.
