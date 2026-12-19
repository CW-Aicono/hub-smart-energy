# Roadmap

## Rechte nur noch aus Paketen (Auftrag v2, 19.12., Hendrik)
- [x] v1.72.0 in Staging: Migrationen 0137–0141, Sichtbarkeit nur aus Basis, Paketen, Einheiten und Einzelfreischaltung; Bestandsschutz (31 Zeilen, 2 Tenants); Buchen/Kündigen ohne Modulschalter; Schalt-Funktionen stillgelegt; vier Server-Stellen und Umwandlung aus Angebot umgestellt; Karte „Rechte aus Paketen“.
- [x] Geprüft: Selbsttest 13/13, 1.397 Tests grün (inkl. `src/test/` und Freigabetest), Oberfläche als Portal- und Partner-Admin ohne Speichern, Code-Prüfung mit fünf behobenen Befunden.
- [ ] Wartet auf Hendrik: Live vor dem Deploy auf die geänderte Auswahl für Lade-Rechnungen prüfen (Tenants mit Schalter „Ladeinfrastruktur“ ein, aber ohne laufende Buchung und ohne Einzelfreischaltung – nach dem Bestandsschutz sollte es keine geben).
- [ ] Wartet auf Hendrik: Entscheidung, ob Partner und Vertriebspartner bei der Umwandlung eines Angebots weiter Einzelfreischaltungen auslösen dürfen.
- [ ] Offen (eigener Auftrag): Pakete direkt aus dem Angebot buchen, statt Einzelfreischaltungen zu setzen.
- [ ] Offen: echte Buchung, Kündigung und gespeicherte Einzelfreischaltung in Staging durchspielen; Ansicht als Tenant-Benutzer.
- [ ] Extern: Live-Deploy v1.72.0 (0137–0141, dann neun Funktionen, dann Oberfläche; danach `rights_from_packages_selftest()`). Nicht ohne Freigabe.

## Zähler-Sichtbarkeit je Benutzer (Konzept v3, Leon)
- [x] v1.70.0 in Staging (14.12.): Migrationen 0131–0134, zentrale Prüfung `can_read_meter`/`readable_meter_windows`, RESTRICTIVE-Regeln auf 30 Tabellen und `meters`, Wrapper für 13 Funktionen, Freigaben nur über RPC mit Audit, Zeitraum „gültig ab/bis“, Mieterstrom nur in der Vertragslaufzeit, virtuelle Zähler, Live-Werte, zwölf Server-Funktionen, Bereich „Sichtbarkeit & Zugriff“ im Zähler-Dialog, Handbuch in 4 Sprachen.
- [x] Geprüft: Selbsttest 26/26, 1.345 Tests grün, Messung vorher/nachher als Admin und Nutzer (siehe CHANGELOG), angemeldete Prüfung in Staging, ELMI-Regellauf nach dem Einspielen ohne Sendefehler.
- [x] v1.71.0 in Staging (14.12.): Zähler-Freigaben in der Benutzerverwaltung – Badge mit Anzahl, Dialog nach Standort mit Zugriffsweg je Zähler, Speichern in einem Schritt über `set_user_meter_access_bulk` (Migrationen 0135/0136), „Gültig bis einschließlich“. Selbsttest 15/15, angemeldete Prüfung in Staging.
- [ ] Offen: Prüfung in der Oberfläche, angemeldet als Benutzer ohne Admin-Recht. Seit 14.12. gibt es dafür in Staging „Leon Wigger Mieter Test“ (eine Freigabe); die Anmeldung als dieser Benutzer braucht Leons Zustimmung.
- [ ] Offen (Vorschlag, eigener Auftrag): gespeicherte PPA-/Community-Abrechnungen enthalten abgeleitete Summen und folgen nicht der Zählerregel.
- [ ] Extern: Live-Deploy v1.70.0/v1.71.0 (Migrationen 0131–0136 außerhalb der Spitzenzeiten, dann zwölf Funktionen, dann Oberfläche; danach `meter_visibility_guard()` leer und `meter_visibility_selftest()`).
- Hauptzähler bleibt außen vor (wird über Rollen/Zugriffsrechte gelöst).

## ELMI: Heartbeat-Senden und verzögerte Rückmeldung (10.12., Leon)
- [x] v1.62.1: getrennte Anzeige, fünf Minuten ohne passende Rückmeldung, keine Regelpause; 137 Tests grün, echte ELMI auf Desktop/Mobil geprüft (nichts gespeichert), drei Funktionen in Staging eingespielt.
- [ ] Extern: Live-Deploy der betroffenen Funktionen und Oberfläche.

## ELMI: Ruhe als Grundeinstellung, Wochenübersicht, Mindestleistung, Rückmeldung (10.12., Leon)
- [x] v1.62.0: Grundeinstellung fest „Ruhe“ mit Speicher (Lücken der bisherigen Grundeinstellung als Zeitfenster gefüllt, Migration 0112); Wochenübersicht und Tagesübersicht mit wählbarem Tag; Mindestleistung 2 kW bis min(1074, 1076) mit Bestätigung unter 5 kW; Rückmeldung 1078 dem gültigen Eintrag zugeordnet, „ersetzt vor Rückmeldung“; Reaktion der Station (1070/1072) je Eintrag; Schutz bei wiederholter Abweichung; Entladen mit gemessener Stationsleistung (1072 bestätigt).
- [ ] Wartet auf Leon („Auswertung“ am 11.12.): Anteil „keine eindeutige Rückmeldung“ nach einem Tag (vorher 45 von 404) und Hausanschluss in der ersten Nacht mit Nullregelung (Verlauf, kleinster Wert, Einspeisung, Hinweise „nicht reagiert“/„weicht ab“).
- [ ] Vorschlag, eigener Auftrag: Regellauf ohne `loxone-api`-Lieferung (WebSocket-Worker schreibt die Snapshot-Zeile oder Miniserver antwortet mit 503) sendet 0 kW – 6 von 416 Läufen in 24 h; prüfen, ob die Lieferung des WebSocket-Workers mitgenutzt werden kann (dort fehlen derzeit 1074/1076).
- [ ] Extern: Live-Deploy v1.62.0 (Migration 0112 zuerst, dann `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log`).

## Cloud database pressure re-check (11.12., Leon)
- [x] Second read-only check 11.12. 14:26 UTC after restart and cleanup: Tiny, memory 68%, disk 48%, connections 27/60, no new alert, no log errors since 13:21 UTC; statistics cover only 65 minutes (reset by restart); task list still 4.3 s per load; report `database-check-2026-12-11_v2.md`. Nothing changed, no resize requested (decision after the 24-hour measurement).
- [x] Read-only check: Tiny, memory 58%, disk 48%, connections 31/60; new Disk IO alert 10.12. 12:59 UTC (budget 46%); report `database-check-2026-12-11.md`. Nothing changed.
- [ ] Waiting for Leon: approve fixes (bridge log indexes 1.1 GB for 45 MB data, `tasks` table 43 MB for 2 rows with 5 s list load, daily partition check) and/or Mini (+0.0258 credits per active hour).

## Cloud database pressure review (10.12., Leon)
- [x] Read-only diagnosis: Tiny, memory 69%, data disk 48%, connections 24/60, no exhaustion alerts in the past 48 hours; current CPU/IO unmeasured.
- [x] Investigated cumulative query/read statistics, existing indexes, bridge error events and cleanup plan; cost trade-off and proposed follow-up documented in the database-check report. Application stays v1.61.0.
- [x] v1.61.1: `latest_meter_cumulative` reads only the latest row per authorized meter (migration 0111); 53.4 s → about 5.5 ms on the same three meters.
- [ ] Follow-up, each needs its own approval: bridge reconnect/error logging and oversized bridge-log indexes; restricting `latest_meter_cumulative` to signed-in callers; request the load report again a few days after rollout before deciding on instance size.
- [ ] Extern: Live-Deploy Migration 0111.
- [x] Mini cost comparison presented; resize declined. Instance remains Tiny; do not retry a resize unless requested.

## ELMI: gemeinsamer Wochenplan (09.12., Leon)
- [x] v1.61.0: Wochenplan mit Betriebsart je Zeitfenster (Batterie laden, Nullregelung, PV-Überschuss, Ruhe) und Grundeinstellung; PV-Mindest-Überschuss mit Duldung 2,5 Minuten; Fahrzeugregeln je Betriebsart; gemessene Stationsleistung 1070 für den Bezug; Übernahme der bisherigen Einstellungen (Migration 0110); Vergleichstest gegen den Regler bis v1.60.0.
- [x] Geprüft: Tests und Typprüfung grün; drei Funktionen in Staging; Regelläufe 14:51/14:54 UTC mit neuem Regler (Ziel-Ladestand 70 % erreicht, 0 kW, Stationsleistung „gemessen“); Wochenplan an der ELMI auf Desktop und Mobil (nichts gespeichert).
- [ ] Wartet auf Nutzer: eine Nacht Nullregelung mit Entladen, um Register 1072 zu bestätigen; danach Messung auch fürs Entladen einschalten (`EMS_MEASURED_EXPORT`).
- [ ] Wartet auf Nutzer: PV-Fenster im Wochenplan mit echter Einspeisung testen; Station ohne Speicher; Fahrzeugtest an A und B.
- [ ] Extern: Live-Deploy v1.61.0 (Migration 0110 zuerst, dann `storage-control`, `solar-charging-scheduler`, `loxone-api`).

## ELMI: Energiemanagement-Seite als Abfolge (09.12., Leon)
- [x] v1.58.0: Abfolge Datenquelle → Miniserver → Sensoren → Leistungsbegrenzung → Speicher ja/nein → PV → Vorrang → Regelung → Energiemanagement Speicher → Register → Regelverlauf; ein Speichern (Transaktion, Migration 0108), Akkuschutz-Sperre am Speicher-Schalter, Audit-Eintrag, Steuerungs-Eintrag wird automatisch angelegt.
- [x] v1.58.1: Mindest-Ladestand der Batterie nur von 10 % bis 100 % einstellbar (Oberfläche und Server).
- [x] v1.59.0: Nullregelung abschaltbar – Schalter Automatik/Manuell im Bereich „Energiemanagement Speicher“, Felder je nach Betriebsart.
- [x] v1.60.0: Eigener Ein/Aus-Schalter für die Nullregelung (wie beim Ladeplan); Ladeplan und PV laufen ausgeschaltet weiter.
- [x] v1.61.0: Ist-Leistung der Station (1070) statt letztem Sollwert für die Reserve am Hausanschluss (Bezug); Entladen (1072) folgt nach Bestätigung.
- [ ] Wartet auf Nutzer: schriftliche ELMI-Bestätigung zu Register 1200 bei Fahrzeugladung; Schutz je Phase im Miniserver; 1074 in der ELMI-Weboberfläche (derzeit 10 kW) begrenzt auch den Netzbezug fürs Fahrzeug.
- [ ] Extern: Live-Deploy v1.58.0 (Migration 0108 zuerst, dann `storage-control`, dann Oberfläche).

## ELMI: gemeinsames Energiemanagement (09.12., Leon)
- [x] v1.57.1: Modbus-Registertabelle je Obergruppe auf-/zuklappbar, alle Gruppen starten eingeklappt; Zuordnungen und Regelung unverändert.
- [x] v1.57.0: ein Regler für Register 1200 (Leistungsbegrenzung → Fahrzeugvorrang → Nullregelung → Ladeplan → PV-Überschuss), Karte „Energiemanagement Speicher und Station“ mit Pflichtangaben je Bereich und Tagesübersicht, Option „ohne Speicher“, Laufsperre, Sollwert-Wiederholversuch, Sofort-Regellauf, Regelverlauf mit Betriebsart/Fahrzeug/Grenze. Vier OCPP-Karten bei ELMI über Modbus ausgeblendet, OCPP-Dienste überspringen Modbus-Ladepunkte. Migration 0107.
- [x] Geprüft: 591 Tests grün; angemeldete Ansicht der ELMI auf Desktop und Mobil (Karte, Sperren, Pflichtangaben; nichts gespeichert). Station stand auf „Manuell“, daher kein automatischer Regellauf mit dem neuen Regler beobachtet.
- [ ] Wartet auf Nutzer: Sicherungen eintragen, Ladeplan und PV-Überschussladen ohne Fahrzeug testen; danach Vorrang mit echtem Fahrzeug an A und B.
- [ ] Wartet auf Nutzer: Station ohne Speicher für den ersten Test nennen (Verhalten von Register 1200 dort ungeprüft).
- [ ] Wartet auf Nutzer: § 14a-Vorgabe des Netzbetreibers und dynamischer Stromtarif (Voraussetzung für Günstig-Laden).
- [ ] Offen (Vorschlag): Günstig-Laden als Variante des Ladeplans; Schutz je Phase im Miniserver; OCPP-Variante erst nach Nachweis.
- [ ] Extern: Live-Deploy v1.57.0 (Migration 0107 zuerst, dann acht Funktionen); bisher nur Staging.

## ELMI: SOC-Korrektur, Akkuschutz und Regelverlauf (09.12., Leon)
- [x] v1.56.0 Teil B: SOC nur aus Register 1004, Höchstalter 15 Minuten, Zustand „Pausiert (SOC unbekannt)“; Datenannahme und Miniserver-Synchronisation überschreiben keine Zuordnung mehr; Ersatzsuche nur bei genau einem Speicher. Migrationen 0104/0105.
- [x] Ergänzungen: Ladesperre bei Netzbezug, Akkuschutz auch im Handbetrieb, Herkunft/Abrufzeit von 1024 im Verlauf (Migration 0106); zweiter Speicher „Speicher Zentrale ESB“ in Staging gelöscht.
- [x] Teil C: Regelverlauf mit Zeitraum-Filter, Details und CSV; Aufbewahrung 90 Tage.
- [ ] Wartet auf Nutzer: SOC-Zeitstempel eine Stunde beobachten (nie älter als 15 Minuten); Handtests mit Entladen erst danach.
- [x] Teil A in v1.57.0 gebaut (siehe oben); frühere Notiz: Bedeutung von Register 1200 bei Fahrzeugladung von ELMI bestätigen lassen; danach neuer Plan mit Prüfung je Phase, Pflicht-Ist-Leistung 1024, Live-Werten ≤ 60 s und Laufsperre. Vorgaben: Vorsicherungen pro Standort in Ampere (dreiphasig 400 V), PV-Überschuss ohne Netzstrom, sonst feste oder maximal verfügbare Ladeleistung, Fahrzeug hat Vorrang und Akku unterstützt.
- [ ] Extern: Live-Deploy v1.56.0 (Migrationen 0104–0106 zuerst, dann Funktionen); bisher nur Staging.

## Referenzzähler: aktuelle Datenbasis (09.12., Leon)
- [x] Lösung 1: frischen Loxone-Snapshot bevorzugen, Historienfenster auf 12 Minuten erweitern; keine Sollwert-Haltefunktion und kein neuer Abfragetakt.
- [x] 62 Regressionstests bestanden; solar-charging-scheduler, storage-control und beide DLM-Funktionen in Cloud ausgerollt. Angemeldete ELMI-Prüfung: automatischer Regellauf 08:18:01, „Aktiv (regelt)“, -30 kW, kein Sendefehler; Handbuch vier Sprachen und v1.54.1.
- [ ] Extern: separate Live-/Hetzner-Umgebung auf v1.54.1 aktualisieren; kein Serverzugriff vorhanden. Keine neue Migration erforderlich.

## Heartbeat und Live-Ladeleistung je Anschluss (09.12., Leon)
- [x] Sofort-Retry nach 500 ms, Fehlermeldung erst nach zwei fehlgeschlagenen Takten; keine Änderung der Online-Sicherheitsregel.
- [x] Echte Ladeleistung je Anschluss in Übersicht und Detail, OCPP und Loxone; Netzleistung bleibt getrennt.
- [x] Tests, angemeldete Kontrolle, Handbuch in vier Sprachen und v1.54.0.
- [x] Bestätigte Loxone-Ausgangseinheit kW (1306/1356) sichtbar separat speichern (Migration 0103); keine erneute Skalierung.

- [ ] Extern: Live-Deploy v1.54.0 einschließlich Migrationen 0102/0103 und Funktionen; Zugriff auf den Live-Server fehlt.
- Prüfumfang: 71 Tests, angemeldete ELMI-/OCPP-Ansichten Desktop/Mobil, Einheit kW aus Datenbank. Reale aktive Fahrzeugladung und echte Netzunterbrechung nicht ausgelöst. Aktuelle ELMI-Statusregister A/B liefern 0 (Unknown).

## Modbus-Ladepunkt von OCPP trennen (09.12., Leon)
- [x] v1.53.0: Ein Knopf „Ladepunkt hinzufügen“ mit Verbindungsart OCPP/Modbus; Modbus-Ladepunkte ohne OCPP-Reiter und -Felder; Statistik und Warnungen nach Heartbeat; Zählerstand Bezug (MrC) und Lieferung (MrD); Register 1002, 1048, 1050, 1054, 1056, 1064, 1080, 1082, 1202 samt Zuordnungen entfernt. Migration 0101.
- [ ] Extern: Live-Deploy (Migration 0101 zuerst, dann `loxone-api`).
- [ ] Offen (Vorschlag): Reiter „Ladevorgänge“ bei Modbus-Ladepunkten ausblenden, solange Ladevorgänge nur über OCPP erfasst werden.

## ELMI Automatik-Umschaltung (09.12., Leon)
- [x] v1.52.1: Veraltete Speicher-Schutzregel repariert (Migration 0100), gespeicherte Betriebsart geprüft; SQL- und Regler-Tests, angemeldete Ansicht und isolierter inaktiver Testspeicher verifiziert. Echte Station nicht umgeschaltet.

## Loxone-Station: Online per Heartbeat-Rückmeldung, „Lädt“ nur mit Fahrzeug (08.12., Leon)
- [x] v1.52.0: Registertabelle gilt automatisch für die Ladestation (1052, 1308/1358, 1306/1356); Online-Regel je Heartbeat-Signal (Zähler 0 → sofort offline, Impuls → nach 60 s). Test mit echter Station durch Leon offen.
- [x] v1.51.1: Heartbeat ausschalten setzt den Eingang sofort auf 0 (auch beim Zählerwert).
- [x] v1.51.0: ELMI-Speicher – Betriebsart Automatik/Manuell, Heartbeat-Impuls mit Rücksetzen, vollständige Registertabelle (Anleitung v1.4).
- [x] v1.50.0: Netzleistung statt Ladeleistung bei Stationen mit Speicher; „Lädt“ nur laut Fahrzeugstatus bzw. Leistung ins Fahrzeug; „Online“ nur mit passender Heartbeat-Rückmeldung (Zählerwert).
- [ ] Wartet auf Nutzer: in Loxone Fahrzeug-/Ladestatus und Ladeleistung je Ladepunkt aus der ELMI-Registerliste einpflegen und zuordnen; Heartbeat-Eingang analog anlegen, Signal „Zählerwert“ wählen, Rückmeldung zuordnen.

## ELMI: Sollwert-Umrechnung, Heartbeat-Takt, „all“-Fix (08.12., Leon)
- [x] v1.49.0: AICONO rechnet kW × Faktor (ELMI 10000); Heartbeat alle 10 s als Impuls/Zähler aus AICONO; keine „all“-Abfrage mehr an Texteingänge und Heartbeat-Eingang. Migration 0098.
- [ ] Wartet auf Nutzer: Heartbeat-Eingang im Miniserver als digitalen (Impuls) oder analogen (Zähler) virtuellen Eingang anlegen – aktuell ist er ein Texteingang; danach Test mit echter ELMI.
- [ ] Extern: Live-Deploy (Migration 0098 zuerst).

## Modbus-Wallbox über Loxone Miniserver (08.12., Leon)
- [x] v1.48.0: Anbindungsart „Loxone Miniserver“ im Assistenten (ohne Gateway/IP); Ladeleistung, Zählerstand und Zustand aus Miniserver-Sensoren in Liste und Detailansicht; Datenquelle im Energiemanagement umstellbar. Migration 0097, Handbuch vier Sprachen.
- [ ] Wartet auf Nutzer: ELMI neu über den Assistenten anlegen oder bei der bestehenden Station die Datenquelle umstellen und Sensoren zuordnen.
- [ ] Extern: Live-Deploy (Migration 0097 zuerst).
- [ ] Offen (Vorschlag): Werte je Anschluss, Ladevorgänge aus Miniserver-Daten, Karte/Lade-App/öffentlicher Statuslink.

## Modbus-Wallbox: System und Anschlüsse (08.12., Leon)
- [x] v1.47.0: AC/DC-Auswahl und 1, 2 oder mehr physische Anschlüsse beim Anlegen speichern und verknüpfen; Migration 0096, bestehende Stationen unverändert.
- [x] Host-IP eindeutig erklärt: direktes Gateway → Ladestation; Loxone → separate Miniserver-Anbindung.
- [x] 16 Tests bestanden, einschließlich SQL-Speicherung und Connector-Verknüpfung; Handbuch vier Sprachen und Versionshinweise aktualisiert. Angemeldete Anzeige mit DC und 3 Anschlüssen auf Desktop/Mobil geprüft.
- [ ] Extern: Live-Deploy (0096 vor der Backend-Funktion) und echter Speichervorgang mit Gateway; Testzugang nicht freigegeben, keine echte Station angelegt.

## ELMI AiO 360: Nullregelung über Miniserver (08.12., Leon)
- [x] v1.46.0: Bereich „Integrierter Speicher – Nullregelung“ im Ladepunkt (Energiemanagement): Referenzzähler, Leistungsgrenzen, Zeitfenster, Heartbeat-Schalter, Registertabelle mit Sollwert von Hand. Migration 0095, Regelung im 3-Minuten-Lauf, Handbuch vier Sprachen.
- [ ] Wartet auf Nutzer: im Miniserver virtuelle Eingänge „Sollwert kW“ und „Heartbeat-Freigabe“ anlegen und deren UUIDs eintragen; Test an der echten Station steht aus (Miniserver muss für AICONO erreichbar sein).
- [ ] Extern: Live-Deploy mit Migration 0095.

## Chat-Zusammenfassung als Datei (27.11., Hendrik)
- [x] Zusammenfassung des gesamten Verlaufs (Februar–November 2026) als Markdown in Files abgelegt; ältere Monate per Stichprobe, keine Softwareänderung/keine neue Version (weiter v1.45.4).

## Mieter-App: Messwerte je Mieter (27.11., Leon)
- [x] Fünf Entscheidungen abgestimmt: Mieter-App /te, 5-Minuten- und Monatswerte, Selbstregistrierung, alle Medien, Sicht erst ab Einzugsdatum.
- [ ] Wartet auf Nutzer: Freigabe zur Umsetzung; bisher nichts gebaut.

## Lovable Cloud: Ressourcenprüfung (24.11., Hendrik)
- [x] Diagnose abgeschlossen, keine neue Softwareversion (weiter v1.45.4): zwei Gesundheitsmessungen, Top-20-Abfragen nach Zeit/Reads, Tabellen-/Wartungs-/Slotprüfung, begrenzte Fehlerstichprobe und tatsächliche Cloud-Kosten geprüft; Bericht in Files.
- [x] Cloud erreichbar; RAM 66–68 %, Verbindungen 15–17/60, Datenplatte 88 %. Aktuell rund 4.276 Loxone-Verbindungsfehler mit HTTP 403 pro 15 Minuten; Bridge-Logs 2,93 GB inkl. Indizes, täglicher Partitionsjob mit Historien-Vollscan. Aktuelle CPU-/Disk-IO-Sättigung nicht messbar; separate Hetzner-Kundenumgebung nicht geprüft.
- [ ] Wartet auf Nutzer: identische Loxone-Fehler mit Wiederholungszähler bündeln; Messdaten und Steuerung unverändert, keine Optimierung vor Freigabe. Vergrößerung auf Mini wurde vom Nutzer abgelehnt (nicht erneut anbieten, außer auf Wunsch); Instanz bleibt Tiny. Separate Plattenreserve bei 88 % Belegung bleibt Angebot; keine Ressourcenänderung ohne Zustimmung.

## Fehlbuchung zurücknehmen: fehlende Datenbankfunktion (24.11., Dirk)
- [x] v1.45.4: Aktuelle Rücknahmefunktion als eigenständige wiederholbare Migration 0093 in Cloud installiert; Parameter, Rechte und Schutz ausgestellter Belege beim Deploy prüfen, Reparatur zuletzt wiederherstellen.
- [x] SQL-/Deploy-Regressionen erfolgreich; angemeldet getrenntes Prüfpaket gebucht und über Rücknahme beendet (204), nach erneutem Öffnen „Beendet“ bestätigt. Prüfdaten entfernt; kein Versand/keine Kundenbuchung verändert. Handbuch vier Sprachen, Version und Versionshinweise gepflegt; Preview-Build OK.
- [ ] Extern: separate Kundenumgebung aktualisieren und Hagemanns Rücknahme prüfen; hier kein Live-Serverzugriff.

## Loxone: Stellungnahme zur Remote-Connect-Ausnahme (24.11., Leon)
- [x] Softwarezweck und benötigte Loxone-Zugriffe anhand der Implementierung geprüft; Antwortvorlage für Loxone zusammengestellt, keine Funktionsänderung/keine neue Softwareversion.
- [x] Frühere Containerprüfung belegt 91.99.170.143 für Live- und Staging-WS-Worker; aktuell fünf unterschiedliche aktiv konfigurierte Miniserver in Staging gezählt, nicht als Live-Gesamtzahl ausgegeben.
- [ ] Wartet auf Nutzer/Serverprüfung: unterschiedliche Miniserver in der separaten Live-Datenbank zählen und aktuelle ausgehende Adressen aller zugreifenden Dienste bestätigen; kein Live-Zugriff verfügbar.

## Ladevorlagen beim Live-Deploy absichern (12.11., Hendrik)
- [x] v1.45.1: Tatsächliche Spalten, Vorlagenschutz, ELMI/Gemini-Varianten und aktuelle Vestel-Register prüfen; Drift trotz Tracking vor abhängigen Migrationen reparieren, 0082 zuletzt. Unreparierbare Katalogzustände stoppen den Deploy.
- [x] 35 Tests erfolgreich: echte SQL-Teilinstallation, manuelle/ELMI-Anlage, FC-0x04-Reparatur, Stationserhalt, wiederholter Deploy, sicherer Abbruch, Einrichtung und Übersetzungen. Preview-Build OK; Version und Handbuch vier Sprachen gepflegt. Kein Live-Deploy gestartet.
- [ ] Extern: nächster Hetzner-Deploy und Anlage bei Hagemann; separate Live-Datenbank hier nicht zugänglich.

## Hagemann: Paketabhängigkeiten und verhandelter Einmalpreis (12.11., Dirk)
- [x] v1.45.0: Aktive feste/Einrichtungs-Laufzeiten bei Voraussetzungen und Doppelbuchungsschutz berücksichtigt; Rücknahme nach Rechnungsstorno geprüft, historische Belege unverändert.
- [x] Direkter Gesamtpreis für Einmalbuchungen mit Laufzeit; 6.000,00 € für 60 Monate centgenau gespeichert und per SQL abgerechnet, Wiederholung erzeugt keinen zweiten Entwurf; EK unverändert.
- [x] Migration 0090 in Cloud installiert, Buchungsfunktion ausgerollt; Live-Readiness/Drift-Reparatur und Handbuch vier Sprachen enthalten. 24 Tests bestanden; angemeldete Vorschau 6.000,00 € und Laufzeitende sichtbar geprüft, keine reale Buchung/Versand ausgelöst.
- [ ] Extern: Hagemanns konkrete Live-Verträge und Stornofehler prüfen; in Cloud kein Hagemann-Tenant vorhanden.

## Bestätigte Deploy-Prüfbefunde beheben (11.11., Dirk)
- [x] v1.44.2: Übergabe von Einmalbuchungen und Kündigungsschutz korrigiert; echte SQL-Regressionen, keine Änderung ausgestellter Rechnungen.
- [x] Partner-Bankdaten erhalten, Eichrecht-Abschluss und lange Analysezeiträume korrigiert; gezielte Tests erfolgreich.
- [x] Migration 0089: Reparatur-Backup und Bridge-Daten geschützt, tatsächliche Installation auf Cloud geprüft; Live-Gate mit Drift-Reparatur enthalten.
- [x] Alte Testvoraussetzungen korrigiert; vollständige Abdeckung in getrennten Gruppen statt speicherintensivem Gesamtlauf. Handbuch vier Sprachen und Version gepflegt.
- [ ] Extern: separate Live-Datenbank und echter Live-Einladungsversand nach Deploy prüfen.

## Prüfung vor Live-Deploy (11.11., Dirk)
- [x] Prüfung durchgeführt: Preview-Build OK; Kernprüfungen 406 bestanden / 1 fehlgeschlagen; Migrationsrunner und Rückfallprüfung im begrenzten Testlauf bestanden. Datenbankfunktion für neue Rechnung auf Staging korrekt geschützt vorhanden.
- [x] Bestätigte Fehler und Sicherheitsbefunde in v1.44.2 korrigiert (siehe oben).
- [ ] Externe Prüfung bleibt: separate Live-Datenbank, Live-Einladungsmail und reales Gateway nach Deploy; hier kein Zugriff.

## Supportkontakt (11.11., Dirk)
- [x] v1.44.1: Supportadresse info@aicono.org, Telefon-Support entfernt; Handbuch vier Sprachen aktualisiert. Keine Datenbankänderung.

## Neue Rechnung: Buchungsoptionen (11.11., Dirk)
- [x] v1.44.0: Einzelentwurf mit Prozent-/Euro-Rabatten, Rabattzeitraum, Laufzeit und Abrechnungsintervall; keine Verträge/Freischaltungen. 69 Tests erfolgreich; angemeldet 12 × 49 € = 588 € gespeichert und in der Liste geprüft; Testentwurf entfernt, nichts versendet. Handbuch vier Sprachen und Versionshinweise gepflegt.
- [ ] Wartet auf externen Live-Deploy: Migration 0088 mit automatischer Reparatur bei fehlender Funktion und Pflichtprüfung vor Frontend-Aktivierung enthalten; Live-Datenbank hier nicht zugänglich.

## PV-Überschuss → Ladestation → Speicher (03.11., Hendrik)
- [x] v1.39.0: Live-Energiefluss, animierte Regelentscheidung, Analyse, Prüfliste (Ladegruppe + Dashboard-Widget); ohne Speicher nur mit Zähler; ELMI-Speicher beim Laden immer entladen; Takt 3 Minuten.
- [ ] Wartet auf Nutzer: ESB-Bezugszähler „Shelly Pro 3 Hauptzuleitung“ liefert keine aktuellen Werte – Zähler prüfen oder anderen Zähler wählen. Hetzner-Live-Deploy (Migration 0081) extern.

## Partner-Rechnungsbranding (03.11., Dirk)
- [x] v1.38.2: Logo und drei Partnerfarben in Vorschau/PDF übernehmen; beim Ausstellen einfrieren, Abrechnung unverändert. Migration 0080 im nächsten Live-Deploy enthalten.
- [x] 18 Tests erfolgreich; angemeldet vorhandenen Entwurf geöffnet, gespeichertes Logo und Blau/Rot/Orange sichtbar geprüft, weiterhin 99 € netto/Entwurf. Handbuch vier Sprachen gepflegt; nichts freigegeben oder versendet.
- [ ] Wartet auf externen Hetzner-Live-Deploy; echte Freigabe bewusst nicht ausgelöst, Einfrieren mit SQL-Regression geprüft.

## Live-Einrichtung dauerhaft absichern (03.11., Hendrik)
- [x] v1.38.1: Neue Tenants in beiden Portalen und useTenants explizit in Einrichtung; fehlendes Sitzungs-/Tenant-Schema verweigert Zugriff vor Nutzer-/Token-Erstellung.
- [x] Einrichtungsschema reparieren; heutige Paketfunktionen und Funktionsdateien vor Frontend-Aktivierung prüfen. App-Rollback mit vorherigem Image, ohne Datenbank-Dump-Restore.
- [x] Angemeldet Test-Tenant angelegt, Einrichtung geöffnet und beendet; Testzugang, Tenant und Prüfsitzungen entfernt. Handbuch vier Sprachen, Versionshinweise und Regressionstests gepflegt.
- [ ] Wartet auf externen Hetzner-Deploy/Serverzugriff sowie erste Übernahme des aktualisierten geschützten Main-Workflows. Bereits falsch übergebene Live-Tenants nicht automatisch zurückgesetzt; lokale Gateway-Updates bleiben separat.

## Paketkorrekturen und individuelle Abrechnung (03.11., Dirk)
- [x] v1.38.0: Bestehend: Einzel-Prozentrabatt/manueller VK, Laufzeitpflege und Partner-Antragsweg (zuvor eingeklappt). Ergänzt: Korrektur und Fehlbuchung zurücknehmen, Intervall je Position inkl. jährlich, Euro-Abzug und eigener Zeitraum/Ablaufwahl.
- [x] 57 Tests erfolgreich: Korrektur/ausgestellte Rechnungen, unveränderter EK, Jahresbeträge, Entitlements/Datenbehalt und bestehende Regeln. Handbuch vier Sprachen und Versionshinweise gepflegt.
- [x] Angemeldet: Jahresbuchung Monitoring mit 50-Euro-Abzug, Korrektur auf 50-Euro-VK und Rücknahme geprüft; 100-Euro-Endkundenentwurf und 148-Euro-EK geprüft. Probebuchung, Entwürfe und neue Testfreischaltungen entfernt; keine Rechnung versendet. Einzelintervall mit Ladepunkt sowie Antragsformular sichtbar geprüft.
- [ ] Wartet auf externen Deploy: Hetzner-Live und separates HA-Add-on für Ablaufprüfung lokal/offline. Bestehende ESB-Verträge nicht automatisch verändert. Gemeinsame neue Ladepunkt-Buchung nicht Ende-zu-Ende gespeichert; vorhandene Tests decken Mengen/Gruppierung ab.

## Vollständiger Live-Deploy vom 03.11.
- [x] v1.37.2: Pflichtprüfung im vorhandenen Migrationsrunner; unvollständige Setup-Installation trotz Tracking automatisch mit 0070/0071 vervollständigen. Übergabe, Gemini/ELMI, Vestel-Register und Funktionsdateien prüfen; API-Schema neu laden. Bestehende Tenants unverändert.
- [x] 18 Regressionstests erfolgreich, einschließlich echter SQL-Reparatur/Übergabe und simuliertem Deploy-Abbruch; Partner-Tenant-Liste angemeldet sichtbar. Handbuch vier Sprachen, Version und Versionshinweise gepflegt; Cloud-Release-Checks erfolgreich.
- [ ] Wartet auf Nutzer: LIVE-Deploy auf Hetzner ausführen und dort Einrichtung prüfen; Serverzugriff hier nicht verfügbar. Zusätzliche Workflow-SHA-Härtung separat auf geschütztes main übernehmen; Pflichtprüfung greift auch ohne diese Übernahme.

## Partner-Freigaben in Tenant-Paketauswahl (02.11.)
- [x] v1.35.1: Neue Partner-Freigaben beim Öffnen/Fokus und alle 15 Sekunden im offenen Buchungsfenster aktualisieren; Portal-Auswahl nach Partner des ausgewählten Tenants eingrenzen.
- [x] 13 Tests erfolgreich; angemeldet bei Bolan Test Monitoring + Analyse auswählbar, Vorschau 148 €, Auswahl nach Aktualisierung erhalten. Handbuch in vier Sprachen gepflegt; keine Buchung oder Rechnung ausgelöst.

## Befristeter Paketrabatt (02.11.)
- [x] v1.35.0: Prozent-Rabatt dauerhaft oder mit Zeitraum im Halbmonatsraster; Vorschau und Folgerechnungen konsistent, EK und Altverträge unverändert.
- [x] Ladeinfrastruktur-Hinweis mit Preisen, Stichpunkten und Bestandsdetails; vier Sprachen, Handbuch und Version gepflegt.
- [x] Angemeldete Probebuchung: Remote-Support 10 % vom 16.–30.11.; 141,55 € Endkunden-Entwurf und unverändert 112 € EK in Rechnungsliste geprüft. Probebuchung und zwei Prüfentwürfe entfernt, nichts versendet.

## Test-Tenant Bolan löschen (02.11.)
- [x] Bolan GmbH I Test auf Nutzerwunsch gelöscht; keine Rechnungen, Paketbuchungen oder Benutzerprofile mehr vorhanden.

## Buchbare Mengen für Tenant-Pakete (02.11.)
- [x] v1.34.0: Mengenwahl für Ladepunkte und weitere Liegenschaften, mit korrektem VK/EK, gemeinsamer Rechnung und Freischaltungen; feste Obergrenzen und Schutz vor Doppelabrechnung, Alt-Tenants unverändert.
- [x] 67 Tests erfolgreich; angemeldete Buchung von 4 Ladepunkten + 2 weiteren Liegenschaften mit 10 % Rabatt geprüft (99 € VK / 82 € EK), Prüfbuchungen/Entwürfe/Freischaltungen danach entfernt. Handbuch in vier Sprachen, Version und Hinweise aktualisiert; nichts versendet.

## Testdaten Bolan zurücksetzen (02.11.)
- [x] Einen Endkunden- und sieben Einkaufs-Rechnungsentwürfe sowie sechs Bolan-Paket-/Zusatzleistungsbuchungen mit Abrechnungsereignissen entfernt; Tenant und Freischaltungen erhalten, keine App-Verhaltensänderung.

## Gemeinsame Paket-Rechnung und EMS-Vorschau (02.11.)
- [x] v1.33.0: Gleichzeitig gebuchte Pakete je Tenant in einem Entwurf zusammenfassen, Wiederholungen ohne Duplikate; Migration 0066 angewandt und geprüft.
- [x] PDF-Rechnungsvorschau im EMS per Augen-Symbol vor Freigabe/Versand, angemeldet mit Bolan geprüft; sechs Positionen, 825,00 € netto, weiterhin Entwurf und unversendet. Partner-Absender noch unvollständig, Versandprüfung bleibt gesperrt wie bisher.
- [x] 44 Tests erfolgreich (echte SQL-Funktion lokal: Bündelung, EK/VK, Wiederholungen, ausgestellte Rechnungen, Folgeperioden); Handbuch in vier Sprachen und Versionshinweise aktualisiert. Keine zusätzliche reale Paketbuchung ausgelöst.

## Paketstart und prozentualer VK-Rabatt (02.11.)
- [x] v1.32.0: Startdatum auswählbar, Vorschau und Buchung verwenden dasselbe Datum.
- [x] Rabatt je Position editierbar und mit Endkunden-VK synchronisiert; globaler Rabatt aktualisiert auch bearbeitete Preise.
- [x] 40 Tests erfolgreich; angemeldet VK/Rabatt und Start 16.11. (44,55 €) sowie Datums-Vorprüfung geprüft, Handbuch in vier Sprachen und Versionshinweise aktualisiert. Keine Buchung/Rechnung erzeugt; vollständige Rechnungserstellung nicht geprüft.

## Abrechnung v1.30.0 (02.11.)
- [x] Kommune/Industrie entfernt, alle Tenants Industrie
- [x] Mehrere Pakete gleichzeitig buchbar
- [x] Partner-Endkundenrabatt (% auf VK)
- [x] VK/EK/Marge detailliert; Partner-VK-Vorbelegung korrigiert
- [x] Halbmonatsraster statt taggenau

## Individuelle Rechnungsposten (02.11.)
- [x] v1.29.0: Eigene Posten unter Paketauswahl; einmalige/monatliche/quartalsweise/halbjährliche Entwürfe im bestehenden täglichen Lauf. 39 Tests erfolgreich, angemeldete Erstellung mit zwei Posten (248,34 € anteilig; nächste Periode 01.12.) und Anzeige im Portal geprüft. Prüfdaten entfernt; keine Rechnung versendet. Künftiger Kalendertag und Partner-Erstellung nicht Ende-zu-Ende geprüft.

## Automatische Paketverkaufsrechnungen (31.10.)
- [x] v1.27.4: Automatische Entwürfe bei monatlichem AICONO-Verkauf und einmaligem Partnerverkauf angemeldet geprüft; täglicher Folgelauf aktiv und erfolgreich. Rechnungserstellung im Buchungsbutton und Handbuch verdeutlicht; Freigabe/Versand bleiben manuell.

## Ladestatus (30.10.)
- [x] v1.16.1: Alle OCPP-Zustände getrennt anzeigen; Stationsmeldungen nicht durch offene Sitzungen überschreiben. 23 Tests erfolgreich, angemeldete ELMI-Detailansicht und neun Zustände in öffentlicher Prüfansicht verifiziert; vier Sprachen gepflegt. Keine Stationskonfiguration oder Fernbefehle geändert.
- [x] v1.16.2: Fernstart auch bei „Vorbereitung“ (Fahrzeug angesteckt) zulässig; ELMI-Statuscode 0x0B0B0000 im Protokoll nicht mehr als Fehler markiert.

## Paketabrechnung v5 (Dirk, 30.10.)
- [x] Schritt 1 (v1.16.3): Ladepunkt-EK 6,00 €, Remote-Support-EK 112 € (partnerbuchbar), Preisversionierung mit Gültig-ab + Historie, Tooltip „Freischaltung Partner“, Bundles als „Altvertrag – nicht mehr buchbar“. 29 Tests, Build OK, DB-Werte verifiziert.
- [x] Schritt 2 (v1.17.0): Preis-Vorbelegung + Begründungspflicht, Einrichtung einmalig, Mengen automatisch, Voraussetzungen/Hinweis Paket 6, Modul-Abschaltung beim Kündigen, Schalter „Abrechnung nach Paketen“ mit Vorschlag.
- [x] Schritt 3 (v1.18.0): Monatsübersicht mit UVP/EK, tägliche Mengen-Snapshots, Support > 4 h „Prüfen“, Partnerrabatt auf EK, Änderung zum Vormonat/Gelbmarkierung, Nachberechnung, Partner-Hinweise, neue Kunden nach Paketen.
- [x] Offen aus Schritt 3: Endkunden-Entwurf des Partners mit Partnerpreisen (v1.19.0).
- [x] Schritt 4 (v1.19.0): Sammelrechnung Wiederverkauf, Provisionsgutschrift, Endkunden-Entwürfe mit eigenen Positionen, Warnung Direktrechnung, Eigenbedarf „An Partner“, Storno-Rechnung, ZUGFeRD in allen PDFs, Leitweg-ID, Lexware weiter als Entwurf.
- [ ] Wartet auf Nutzer: eine erzeugte Rechnung mit einem ZUGFeRD-Prüfwerkzeug validieren (PDF/A-3-Container nicht zertifiziert); Lexware-Einstellung E-Rechnung prüfen
- [x] Schritt 5 (v1.20.0): Paket-Preisliste mit EK/UVP/eigenem Preis/Marge je Segment, Rabattanfrage auf Pakete/Mengenpreise, Margen auf Paketbasis, Provision + Gutschriften, Kachel „Offene Abrechnung“.
- [x] Schritt 6 (v1.21.0): Kunden-Ebene „Paket & Rechnungen“, Abnahmetests als automatische Tests.
- [ ] Wartet auf Nutzer: Entscheidung, ob Einkaufspreise im Preiskatalog für Kunden-Logins gesperrt werden sollen
- [ ] Wartet auf Nutzer: Lexware-Übertragung und SEPA-Export einer echten Paketrechnung auf Staging prüfen

## Paketumstellung (30.10.)
- [x] v1.16.0: Neue Buchungen und Rechnungsauswahl nur Pakete/Zusatzleistungen; monatliche Nettopreise, 8 € je Ladepunkt; Bestandsverträge unverändert. 39 Tests, angemeldete Portal-/Partnerauswahl und Vertrag mit anteiligem Entwurf (6,39 €) geprüft; Prüfdaten entfernt. Vorhandener Ladepunkt-Partner-EK 5,25 € unverändert, da kein neuer genannt.

## Partnerabrechnung und Ratierlichkeit (30.10.)
- [x] v1.15.0: Intervalle je Lizenz, getrennte Endkunden-/EK-Entwürfe, zeitanteilige Ergänzungen, täglicher Nachlauf, Partnerabsender/Freigabe/PDF/E-Mail/SEPA. Angemeldete Testverkäufe, zwei Kunden, Retry und Sperre unvollständiger Absender geprüft; Testdaten entfernt.
- [ ] Wartet auf Nutzer: Partner-Rechnungsabsender vervollständigen, anschließend Freigabe/PDF-Ende-zu-Ende prüfen; Live-Deploy und Live-Prüfung offen. Versand und Bankabbuchung nicht ausgeführt.

- [x] Portal-Navigation: eigene Symbole, Module & Bundles gemeinsam mit zwei Reitern (v1.8.1; angemeldeter Menü- und Reiterwechsel geprüft)

- [x] Benutzerliste repariert; Portal-Admin, Partner-Admin, Kunden-Admin vereinheitlicht (v1.6.2; 16 Tests erfolgreich, angemeldete Browserprüfung mangels Sitzung offen)

- [x] Dashboard: Zeitraum pro Grafik
- [x] Energieanalyse (Vergleich, Heatmap, Dauerlinie, Kennzahlen, Export, Link teilen)
- [ ] Energieanalyse für ESB nutzbar: Modul „Analytics Studio“ für Mandant freischalten (Entscheidung Nutzer)

- [x] Super-Admin: Benutzer löschen (Mülleimer, Dialog, Selbst-/Letzter-SA-Schutz)

- [x] Abrechnung: Preis je aktivem Ladepunkt (kombinierbar mit Pauschale) + Kostenvorschau
- [x] Modul-Rabatte (%, €, dauerhaft/befristet), auch für Partner

## Offen (neu 06.10.)
- [x] Super-Admin zu „AICONO Portal“ umbauen: kaufmännisch (Buchhaltung/Abrechnung) und technisch (Gateways, Templates, Monitoring, Support), eigene Admins/Benutzer, aufgeräumte Struktur – Plan mit Nutzer abstimmen
- [x] Modulpreise: Spalte „AICONO e.V.“ entfernen, keine Trennung Kommunen/Industrie

## Offen – CRA / Sicherheit (Ideen, 06.10.)
- [ ] CRA: SBOM (CycloneDX/SPDX) im Build erzeugen
- [ ] CRA: automatische Abhängigkeits-Scans (CI)
- [ ] CRA: security.txt + Coordinated Vulnerability Disclosure
- [ ] CRA: 24-h-Meldeprozess für Sicherheitsvorfälle (CSIRT/ENISA)
- [ ] CRA: Security-by-Default-Review (Checkliste)

## Offen – wartet auf Nutzer (07.10.)
- [ ] Passwort Ladeserver (gemeinsames Secret Ladeserver ↔ Cloud) — 27.11. erneut im Sicherheits-Scan (4 kritische Funde); Secret in Cloud weiter nicht gesetzt
- [ ] Ladepunkte ohne Passwort: Passwortpflicht je Station entscheiden (27.11., 5 von 7 in Testumgebung ohne Passwort)
- [ ] Zählerstände nur mit gebuchtem Modul lesbar? Entscheidung nötig (27.11.), betrifft Basis-Dashboard
- [x] v1.45.5: Katalogtabellen nur noch für berechtigte Rollen lesbar (Migration 0094)
- [ ] Live-Deploy v1.6.1 freigeben
- [ ] AICONO Partner GmbH: neuen Admin einladen oder Partner löschen
- [x] Roadmap nur im Staging + Board-Pflege
- [x] v1.6.3: Widget-Hinweis fehlende Werte, Shelly-Sensorfehler sichtbar, Portal-Modulvergabe, Änderungsprotokoll-Migration
- [ ] Bolan Live-Diagnose ausführen (docs/LIVE_DIAGNOSE_BOLAN_WIDGET.sql) – wartet auf Nutzer
- [ ] Live-Deploy v1.6.3 freigeben

## Bolan / Shelly (07.10.)
- [x] Werte nach 15 min verschwunden: Rohwerte werden jetzt zu 5-Min-Werten verdichtet (v1.6.5)
- [x] Shelly HTTP 429 / wechselnder Sync-Fehler: doppelte Abholung entfernt, Browser liest Zwischenspeicher
- [x] Tacho zeigt aktuellen Leistungswert, W-Einheit im Verlauf korrekt
- [ ] Live-Deploy v1.6.5 (wartet auf Nutzer)

## Anmeldung & Sicherheit (07.10.)
- [x] Einladungslink erst nach Passwort-Speichern verbraucht, erneut senden, Profil in allen Bereichen (v1.6.9)
- [ ] 2FA (Authenticator-App), zunächst Pflicht für Portal-Admins und Partner-Admins

- [x] Portal-Rollen (Admin/Kaufmännisch/Technisch) durch Admins pflegbar (v1.7.0)
- [x] Partner-Rabatt-Anfragen mit Freigabe/Ablehnung im AICONO Portal (v1.7.0)
- [ ] Schutz „letzter Portal-Admin“ zusätzlich serverseitig in der Datenbank erzwingen
- [x] Automatische Einmal- und Monatsrechnungen als Entwurf, Partner zum EK (v1.9.0)
- [ ] Ende-zu-Ende-Test Paketbuchung + Monatslauf mit angemeldetem Portal-Admin (wartet auf Nutzer)
- [x] Ladepunkte als Zähler im Energiemonitoring (v1.10.0)
- [ ] 5 Ladepunkte (Stadt Steinfurt 4, ESB 1) ohne Liegenschaft – Zuordnung nötig (wartet auf Nutzer)

## ESB Übersicht 13.10.
- [x] Live-Werte schneller (10 s), Ladestationen-Kachel, mehr Spaltenbreiten, 15-Min-Energieanalyse + Jahres-CSV, Sensor-Meldung entprellt (v1.11.0)
- [ ] Idee: Inbetriebnahme- und Abnahme-Tool (Anlagen-, Abnahme-, Prüfprotokoll, Funktionsnachweis, Datenblätter)

## Einladungen (14.10.)
- [x] Einladungs-/Reset-Links scanner-sicher über Zwischenseite, echte 7 Tage (v1.11.1)
- [x] Startpasswort vergeben mit Zwangswechsel bei erster Anmeldung (v1.11.1)
- [ ] Live-Deploy v1.11.1 (wartet auf Nutzer); bis dahin Sofort-Befehl für Schmidt/Wigger
- [ ] Idee: 2FA (Authenticator) für Portal- und Partner-Admins

## Impulszähler (20.10.)
- [x] Live-Kachel Mittelwert + Hinweis im Zählerdialog (v1.11.2)
- [x] „Gaszähler Hausanschluss“ als Impulszähler markiert, Verlauf 22.09.–04.10. aus Zählerständen neu berechnet
- [ ] Gaszähler Hausanschluss: seit 13.10. kein Zählerstand übertragen – Zählerstand im Miniserver/Worker zuordnen, dann 13.10.–heute neu berechnen (wartet auf Nutzer)

## ELMI All-in-One (20.10.)
- [x] Vorlage, Speichersteuerung über Loxone, PV-Überschuss mit Priorität, Netzentladung gesperrt, Loxone-Anleitung (v1.12.0)
- [x] Rückfrage an ELMI zu Kapitel 6.1 – vom Hersteller bestätigt (Protokoll v1.5): negativ = Entladen, 0xFFFE7960, FC 0x10, Skalierung 0,1 W
- [ ] Inbetriebnahme vor Ort: Miniserver nach Anleitung einrichten, Sollwert-UUID eintragen (wartet auf Nutzer)
- [ ] Peak-Shaving mit Netzentladung freischalten, sobald Netzbetreiber zustimmt

## Offene Punkte Live (Übersicht 23.10.)
- [x] Rechte eigener Rollen („Endkunde“) in Menü, Seiten, Dashboard-Anpassen durchsetzen (v1.12.1)
- [x] Tacho-/Kennzahl-Kacheln alle 15 s (v1.12.1)
- [ ] Energieanalyse leer auf Live – Prüfbefehle ausführen, dann Fix (wartet auf Nutzer)
- [ ] E-Mail-Adresse ändern (Profil + Admin)
- [ ] Inbetriebnahme-/Abnahmeprotokoll – Musterprotokolle/Mail benötigt (wartet auf Nutzer)

- [x] Einrichtungsphase für neue Tenants (v1.36.0)
- [x] Ladestations-Vorlagen + Vestel Gemini (v1.37.0)
- [x] Vestel Gemini Lastmanagement-Register (v1.37.1)
- [ ] HA-Add-on (ha-addons-Repo): Bridge-Änderungen übernehmen (dlm_only, Failsafe, Alive)

## ELMI automatische Registereinstellungen (09.12.)
- [x] Register 1074/1076 als automatische Leistungsgrenzen; Einheit kW und Sollwertfaktor 10000 fest; optionale Quellen ausgeblendet, Registerautomatik erhalten; 91 Tests und Handbuch DE/EN/ES/NL, angemeldete ELMI und Regellauf geprüft (v1.55.0). Separate Live-Installation nicht ausgerollt.

## OCPP Verbindungsabbrüche MENNEKES (07.12.)
- [x] StopTransaction immer bestätigen, Session-Abfrage tolerant gegen Doppelzeilen (v1.45.6)
- [ ] Live: Ladeserver `ocpp-live` neu bauen + App-Deploy v1.45.6, danach Stationslog prüfen (wartet auf Nutzer)
- [ ] Live: doppelte/hängende Lade-Sessions prüfen (Prüfbefehl im Chat), Transaktion 1794990506 (wartet auf Nutzer)
- [ ] RFID `f348d4ce` am 30.11. als ungültig abgewiesen – Zuordnung/Lesemodus prüfen (wartet auf Nutzer)

## Lademodi je Anschluss, Teil A (11.12.)
- [x] Lademodus je Anschluss, Nutzung privat/öffentlich, Markierung „geregelt durch Station“, PV-Regelung je Anschluss mit gemessener Ladeleistung, Migration 0115, Handbuch (v1.65.0, Staging)
- [x] PV-Mindestleistung unter 4.140 W abgeglichen: gespeicherte Werte angehoben, Standard und feste Untergrenze, Migration 0116 (v1.65.1, Staging)
- [x] Teil A von Leon geprüft (11.12.)
- [ ] Simulator-Durchlauf mit angeschlossenem Fahrzeug im PV-Modus in Staging prüfen (Start, Pause, Wiederstart)
- [x] Teil B Schritt 1 (v1.66.0, Staging): Anbindung der Station (`ocpp_link`), Ladevorgänge aus Modbus, § 14a über Register 1200, Migration 0117
- [x] Teil B Schritt 2 (v1.66.1, Staging): Reiter „OCPP“ mit Verbindung, Passwort (nur „Neu erzeugen“, einmal sichtbar, gespeichert nur als Prüfwert, Migration 0118), OCPP-Daten und Verlauf; Liste der Ladevorgänge mit Anschluss und Spitzenleistung
- [x] Teil B: OCPP- und Modbus-Werte nebeneinander mit Abweichungsmarkierung (v1.69.0: Zustand und Ladeleistung je Anschluss)
- [ ] Vorschlag: Energie des laufenden Ladevorgangs je Anschluss im Vergleich OCPP/Modbus ergänzen (Register 1310/1360 gegen OCPP-Zählerstand)
- [ ] Extern: Live-Deploy v1.66.1 – zuerst `ocpp-persistent-api` und `ocpp-password-rotate`, dann Migration 0118, dann Oberfläche
- [x] Teil B Schritt 3a (v1.66.2, Staging): Vorschau der ELMI-Zusammenführung in der Anwendung und abgesicherte Transaktion, Migrationen 0119–0123, 8 SQL-Tests; reale Vorschau 11 Vorgänge / 351,163 kWh, keine Rechnungen/Profile/Konflikte; erste Ausführung nach 2 min vollständig zurückgerollt, keine Teilübernahme
- [x] Vorschau von Leon am 11.12. um 09:35 UTC freigegeben; nach erfolgreicher Browserprüfung `merge_charge_point_into_station` in Staging ausführen und Ergebnis nachlesen
- [x] Abschlussbericht der Zusammenführung (v1.66.3, Staging): Bestand vorher/nachher, übertragene Datensätze, 18 Prüfungen, Export PDF/CSV; fehlgeschlagene Prüfung rollt alles zurück
- [x] Messwert-Umzug in Teilschritten gebaut (v1.66.4, Migration 0125, 10 SQL-Tests) und am 11.12. in Staging gestartet (von Leon freigegeben, 628.659 Messwerte, minütlicher Anstoß, schaltet sich selbst ab)
- [ ] Stand 11.12. 12:20 UTC: Umzug bei 372.625 von 628.659; zwischen 12:10 und 12:16 UTC drei Anstöße am Zeitlimit abgebrochen und vollständig zurückgenommen, seitdem kleinere Teilschritte (625–1.250) und deutlich langsamer; Ursache nicht bestätigt (aktuelle Datenbank-Messwerte nicht abrufbar). Nichts geändert, Umzug läuft weiter.
- [x] Abgebrochene Anstöße des Umzugs in der Karte sichtbar (v1.69.1, Migration 0129: Anzahl, letzter Abbruch, Art); Schritt- und Anstoßfunktion des laufenden Umzugs unverändert
- [ ] Nach dem Umzug: Anhalten nach wiederholtem Abbruch am Zeitlimit prüfen (heute nur Anzeige)
- [x] Datenbankgröße bis zum Abschluss nicht geändert (Leon, 11.12.); Umzug beendet und Daten bereinigt
- [ ] Stand 11.12. 13:00 UTC: Umzug auf Wunsch von Leon angehalten (12:56 UTC, `paused`/`manual`) bei 415.125 von 628.659; 213.534 Messwerte liegen noch am alten Eintrag. Staging-Datenbank seit 12:38 UTC überlastet (Anwendung 504/522), 6 Minuten nach dem Anhalten nicht erholt; Ursache nicht bestätigt
- [x] Neustart des Staging-Backends 11.12. 13:08 UTC (von Leon freigegeben): ab 13:22 UTC fehlerfrei, ELMI-Regellauf 13:24 UTC ohne Sendefehler; Ursache der Störung (12:33–13:21 UTC) nicht bestätigt
- [x] (ersetzt durch die Messung nach 24 h, siehe unten) Staging-Datenbank im Normalbetrieb neu messen
- [x] Entscheidung Leon 11.12.: Umzug nicht fortsetzen. Zusammenführen zieht keine Rohmesswerte mehr um (v1.69.2, Migration 0130, 12 SQL-Tests), Karte/Bericht/Handbuch angepasst
- [x] (entfällt) ELMI-Zusammenführung in Staging – Entscheidung Leon 11.12.: alter OCPP-Eintrag wird nicht mehr gebraucht
- [x] Einmalige Bereinigung in Staging 11.12. 13:49–14:16 UTC (keine Migration): alter OCPP-Eintrag samt Zähler gelöscht, 628.659 Messwerte (213.534 am alten Eintrag, 415.125 an der ELMI über die Umzugsschritte bestimmt) und 46.357 Zählerstände in Paketen entfernt; vorher CSV-Sicherung (11 Ladevorgänge / 351,163 kWh), keine Rechnungsverweise; Umzugs-Job weg; Anzahlen im CHANGELOG
- [ ] Wartet auf Zeit/Leon: Staging-Datenbank nach 24 h Normalbetrieb neu messen (ab 12.12. 14:20 UTC; Ausgangswert 14:17 UTC: Speicher 68 %, Datenträger 48 %, 19/60 Verbindungen, 5,23 GB), erst dann über die Größe entscheiden; dabei klären, ob der frei gewordene Platz in `ocpp_meter_samples` (958 MB) zurückgegeben werden soll
- [ ] Vorschlag (Entscheidung Leon): Aufbewahrungsfrist für OCPP-Rohmesswerte, z. B. 90 Tage, entlastet die Datenbank dauerhaft, löscht aber Daten
- [x] Erklärt, warum Daten umziehen und welche anderen Wege es gibt (11.12.)
- [x] (überholt) Messwert-Umzug bis zum Abschluss beobachten – Umzug wird nicht fortgesetzt
- [ ] Abschlussbericht in der Anwendung mit echtem Eintrag prüfen (PDF/CSV-Download) – erst möglich, wenn es wieder einen Doppel-Eintrag gibt; in Staging gibt es keinen mehr
- [x] Teil B Schritt 3b (v1.69.0, Staging): „Nur OCPP“ mit einem gemeinsamen Profil (`singleProfileLimit.ts`, Migration 0128), Wechsel der Anbindung in fester Reihenfolge (`station-ocpp-control`), OCPP-/Modbus-Werte nebeneinander, `configurationProbe.ts` nur Abfragen (Code)
- [ ] Extern (wartet auf Leon): Test-Container des OCPP-Servers auf Hetzner neu ausrollen, damit die Konfigurationsabfrage an ELMI-Stationen nur noch abfragt; Live-Container unverändert lassen
- [ ] Wartet auf Nutzer: echten Wechsel der Anbindung und das eine OCPP-Profil an einer Station prüfen (in Staging gibt es keine ELMI mit OCPP an AICONO); Antwort der ELMI auf `ChargePointMaxProfile` in W melden
- [x] Modbus-Ladevorgang der ELMI mit 60.773,322 kWh / 942.000 kW: Fehler aus v1.66.0, in v1.69.1 korrigiert (Einheit, Plausibilitätsprüfung gegen Nennleistung, Lücken gekennzeichnet); Eintrag per Migration 0129 als ungültig markiert, mit Audit, nicht gelöscht
- [ ] Wartet auf Nutzer: Skalierung von 1306/1356 im Miniserver korrigieren (lieferte 942.000 „kW“ bei ca. 94 kW, Faktor 10.000) und 1310/1360 prüfen (lieferte während des Ladens durchgehend 0)
- [ ] Wartet auf Nutzer: Leon prüft den Server, bevor der Test-Container des OCPP-Servers neu gebaut wird (beide Container im selben Ordner, docker-compose.yml lokal angepasst, kein stop vor build); meine Befehle vom 11.12. nicht verwenden
- [ ] Für Live vormerken (nicht ausführen): 0116 hebt Kundenwerte der PV-Mindestleistung an (vorher Liste melden); Passwort-Reihenfolge ocpp-persistent-api → 0118 → Oberfläche; 0129 nach 0128, danach solar-charging-scheduler
- [ ] Ladevorgang aus Modbus an der echten ELMI prüfen, sobald ein Auto lädt (wartet auf Nutzer)
- [x] Teil C (v1.67.0, Staging): Vorlage „ELMI Power AiO 360“ beim Anlegen wählbar (Vorlage → Anbindung → Angaben), Tabelle `station_templates`, Migration 0127, Korrektur nur durch Portal-Admins; Rückfüllung ELMi AiO360 → ELMI, alter OCPP-Eintrag ohne Vorlage
- [ ] Teil C: neue ELMI einmal in Staging anlegen und prüfen (wartet auf Nutzer)
- [x] Teil C/B: „Modbus + OCPP an AICONO“ beim Anlegen und im Reiter „Details“ wählbar (v1.69.0)
- [x] Teil D (v1.68.0, Staging): statisches Lastmanagement ohne Messgerät (Auswahl Dynamisch/Statisch, kW oder L1/L2/L3, Migration 0126)
- [x] Teil D: statische Grenze im einen OCPP-Profil bei „Nur OCPP an AICONO“ (v1.69.0, Karte „Grenzen über OCPP“)
- [ ] Live: Migration 0128 nach 0127, danach die neun Funktionen aus v1.69.0 und die Oberfläche; `ocpp-persistent-api` lehnt danach Modbus-Stationen ohne OCPP an AICONO ab
- [ ] Live: Migration 0126 und 0127 vor den Funktionen `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log`, `wallbox-template-control` und der Oberfläche v1.68.0 einspielen; vorher Liste der ELMI-Einträge ohne Vorlage melden (wartet auf Nutzer)
- [ ] „PV-Überschuss“ beim Kunden erst mit Start-/Stopp-Verzögerung einschalten
- [ ] Live: Migration 0115 bis 0117, sieben Funktionen und Oberfläche v1.65.0 einspielen; vorher Liste doppelter Einträge melden (wartet auf Nutzer)

## ELMI PV-Konto (10.12.)
- [x] PV-Konto, Betriebsart „Nullregelung nur mit PV-Strom“, Kapazität/Wirkungsgrad in der Einrichtung, Diagramm Tag/Woche/Monat/Jahr, Sperre ELMI in Stromhandel/Lastspitzenkappung, Migration 0114, Handbuch (v1.64.0, Staging)
- [ ] Akkukapazität der ELMI eintragen, PV-Konto einschalten und ein Zeitfenster „Nullregelung nur mit PV-Strom“ anlegen; danach Einzahlung und Entnahme im Regelverlauf prüfen (wartet auf Nutzer)
- [ ] Live: Migration 0114, dann acht Funktionen und Oberfläche v1.64.0 einspielen (wartet auf Nutzer)

## ELMI Hausanschluss-Grenze je Phase (10.12.)
- [x] Einzelphasen-Messung L1/L2/L3 am Hausanschluss über Wirkleistung mit Vorzeichen, Rückfall auf Gesamtleistung, Anzeige, Regelverlauf, Sofort-Lauf, Migration 0113, Handbuch (v1.63.0)
- [ ] Loxone-Bausteine mit Wirkleistung L1/L2/L3 des Shelly Pro3EM anlegen (optional Strom/Spannung), danach in Staging auf „Einzelphasen“ stellen und einen geplanten sowie einen Sofort-Lauf prüfen (wartet auf Nutzer)
- [ ] Live: Migration 0113, dann Funktionen und Oberfläche v1.63.0 einspielen (wartet auf Nutzer)
