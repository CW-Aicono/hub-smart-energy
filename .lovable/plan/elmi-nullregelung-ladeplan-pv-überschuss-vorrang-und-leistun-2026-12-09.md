# ELMI: Nullregelung, Ladeplan, PV-Überschuss, Vorrang und Leistungsbegrenzung in einem Regler

## Ausgangslage (heute geprüft)
- Leistungsbegrenzung, Lastmanagement, PV-Überschussladen und Günstig-Laden senden nur OCPP-Befehle und erreichen die ELMI über Modbus nicht.
- Die Nullregelung schreibt Register 1200 und entlädt zuverlässig. Außerhalb des Zeitfensters sendet sie 0 kW; deshalb wird der Akku nie geladen.
- Es gibt keine Sperre gegen zwei gleichzeitige Regelläufe. Der Lauf um 11:30 Uhr scheiterte am Senden (Miniserver schloss die Verbindung).

## Was deine Antworten und die ELMI-Anleitung v1.4 klären
- **Register 1200 ist die Netzleistung der Station.** Ohne Auto lädt (+) oder entlädt (−) damit der Akku. Mit Auto kommt der Wert zusätzlich zur Akkuleistung ins Fahrzeug: 0 kW = Akku lädt das Auto allein, 50 kW = Akku plus 50 kW Netz.
- Mindestwert laut Anleitung: 5 kW je Richtung. Werte über 1074 oder unter 1076 kappt die Station selbst.
- 1074/1076 sind nur in der ELMI-Weboberfläche einstellbar und damit eine Grenze in der Station selbst, die auch ohne Internet gilt.
- Register 1070/1072 messen die Netzleistung der Station. Das ist der passende Ist-Wert zu 1200.
- Register 1024: Laden positiv, Entladen negativ.
- Fahrzeug lädt = Status 3 an Anschluss A (1308) oder B (1358).
- Kommt kein Heartbeat mehr, wechselt die Station nach 30 Minuten auf ihren eigenen EMS-Plan; das wird hier nicht behandelt.

Damit ist der Fahrzeugvorrang baubar. Offen bleibt nur der Nachweis mit einem echten Fahrzeug.

## So arbeiten die Funktionen zusammen

### Bereiche und Pflichtangaben
Jede Funktion hat einen eigenen Bereich. Ohne ihre Pflichtangaben lässt sie sich nicht einschalten; der Bereich zeigt, was fehlt.

| Bereich | Pflichtangaben | Ohne Speicher |
|---|---|---|
| Leistungsbegrenzung (immer aktiv) | Hausanschluss-Sicherung (A), Stations-Obergrenze (A, von Hand), Zähler am Hausanschluss | ja |
| Nullregelung | wie heute: Referenzzähler, Zeitfenster, Mindest-Ladestand | ausgeblendet |
| Ladeplan | mindestens ein Zeitfenster, Leistung „fest“ (mit Wert) oder „maximal verfügbar“ | ausgeblendet |
| PV-Überschussladen | Zähler am Hausanschluss | ja |
| Günstig-Laden (Entwurf unten) | dynamischer Tarif, Preisgrenze oder Stundenzahl | ausgeblendet |
| Vorrang | Auswahl „Speicher“ oder „Fahrzeug“ | entfällt |

- Ladeplan und PV-Überschussladen schließen sich aus. Der Schalter des anderen ist gesperrt und nennt den Grund; der Server lehnt die Kombination ebenfalls ab.
- Ein Ladeplan-Fenster im Nullregelungs-Zeitfenster wird abgelehnt.
- Der vorhandene Mindest-Ladestand gilt überall, auch wenn der Akku ein Fahrzeug unterstützt. Der Batterieschutz hat Vorrang vor allem anderen.
- Die Stations-Obergrenze ist ein eigenes Feld in AICONO und unabhängig von Register 1074.

### Reihenfolge im Regler
Es gilt die erste zutreffende Zeile.

| Rang | Situation | Wert für Register 1200 |
|---|---|---|
| 1 | Harte Grenzen | Jeder Wert wird auf die Leistungsbegrenzung, 1074/1076 und den Akkuschutz gekappt. Kein Heartbeat oder kein Zählerwert: 0 kW. |
| 2 | Fahrzeug lädt, Vorrang „Fahrzeug“ | Maximal verfügbare Netzleistung. Der Akku lädt das Auto, das Netz kommt dazu. Ladeplan, PV-Laden und Nullregelung pausieren. |
| 3 | Fahrzeug lädt, Vorrang „Speicher“ | Der Wert der gerade aktiven Betriebsart; die Netzleistung fürs Auto bleibt gering. |
| 4 | Nullregelungs-Zeitfenster | Nullregelung. |
| 5 | Ladeplan-Fenster | Eingestellte oder maximal verfügbare Leistung bis zum Ziel-Ladestand. |
| 6 | PV-Überschussladen ein | Überschuss am Hausanschluss; unter 5 kW Überschuss 0 kW. |
| 7 | Sonst | 0 kW. |

### Leistungsbegrenzung
Maximal verfügbare Leistung = kleinster Wert aus:
- Hausanschluss-Sicherung minus Bezug des Gebäudes ohne Station minus Sicherheitsabstand
- Stations-Obergrenze minus Sicherheitsabstand
- Register 1074
- eingestellte Ladeleistung (bei „fest“)

Beide Sicherungen sind pro Standort in Ampere einstellbar, Umrechnung dreiphasig mit 400 V (63 A ≈ 43,6 kW). Ohne eingetragene Sicherungen lässt sich kein Laden aktivieren.

### Schnelle Reaktion
Bei jeder Messwert-Lieferung des Miniservers (etwa alle 2 Minuten) prüft AICONO:
- Wechsel an Anschluss A oder B auf „lädt“ oder zurück: sofort neu rechnen.
- Hausanschluss über der Grenze: Wert für 1200 sofort senken.

Restrisiko: Die Cloud reagiert in Minuten, nicht in Sekunden, und prüft Leistung statt Strom je Phase. Ein Schutz je Phase im Miniserver bleibt die Empfehlung.

### Tagesübersicht
Zeitstrahl über 24 Stunden mit Nullregelung, Ladeplan und der aktiven Betriebsart samt Grund.

### Station ohne Speicher
- Beim Anlegen einer ELMI über Modbus ist wählbar: „mit Speicher“ oder „ohne Speicher“.
- Ohne Speicher zeigt die Karte nur Leistungsbegrenzung und PV-Überschussladen für das Fahrzeug.
- Register 1200 gibt dann die Netzleistung für das Fahrzeug vor. Das ist aus der Anleitung abgeleitet und an keiner Station ohne Speicher geprüft; der erste Test dort entscheidet.

### Entwurf Günstig-Laden (nicht Teil dieses Baus)
- Eine Variante des Ladeplans: statt fester Uhrzeiten „lade in den günstigsten Stunden“ innerhalb eines erlaubten Zeitraums, bis zum Ziel-Ladestand.
- Pflichtangaben: dynamischer Tarif am Standort, Preisgrenze oder Anzahl Stunden.
- Zusammenspiel: wie der Ladeplan auf Rang 5; schließt PV-Überschussladen aus; nie im Nullregelungs-Zeitfenster; Leistungsbegrenzung und Akkuschutz gelten; während des Ladens wird nicht entladen; ein ladendes Fahrzeug mit Vorrang „Fahrzeug“ unterbricht es.
- Bau erst, wenn der Tarif feststeht.

## Umsetzung (v1.57.0, nur Staging)
1. Die vier OCPP-Karten bei ELMI über Modbus durch eine Karte „Energiemanagement Speicher und Station“ ersetzen. OCPP-Stationen bleiben unverändert.
2. Die vier OCPP-Dienste überspringen Modbus-Ladepunkte ausdrücklich.
3. Einstellungen nach der Tabelle „Bereiche und Pflichtangaben“; alle Sperren und Pflichtangaben prüft auch der Server.
4. Eine gemeinsame, getestete Berechnung nach der Tabelle oben; die Nullregelung wird darin unverändert aufgerufen.
5. Sperre je Speicher: genau ein Schreiber für 1200. Sollwert-Senden mit Sofort-Wiederholversuch.
6. Fahrzeugerkennung aus Status A/B; Regelverlauf zusätzlich mit Betriebsart, Fahrzeugstatus, Netzleistung der Station (1070/1072) und der angewandten Grenze.
7. Sofort-Regellauf nach „Schnelle Reaktion“.
8. Auswahl „mit Speicher“ oder „ohne Speicher“ beim Anlegen.
9. Alle neuen Funktionen sind in Staging sofort scharf, sobald du sie einschaltest; nichts wird automatisch aktiviert.

Geltungsbereich: nur die ELMI-Vorlage über Modbus. OCPP-Stationen bleiben unverändert. Für AC/DC-Ladestationen anderer Hersteller wird die Oberfläche später je Vorlage angepasst (eigene Registeradressen und Pflichtangaben); die Karte wird deshalb an die Vorlage gebunden, nicht fest an die Seite. Eine OCPP-Variante kommt erst, wenn ein Test zeigt, dass die Station per OCPP dasselbe tut.

## Testreihenfolge für dich
1. Ladeplan und PV-Überschussladen ohne Fahrzeug.
2. Vorrang „Speicher“ und „Fahrzeug“ mit einem echten Fahrzeug an A und B; der Regelverlauf zeigt jeden Schritt.

## Prüfung
- Tests je Rang, darunter: Ladeplan und PV-Laden nicht gleichzeitig speicherbar; fehlende Pflichtangabe verhindert das Einschalten; ohne Speicher sind Nullregelung, Ladeplan und Günstig-Laden nicht aktivierbar; Ladeplan nur im Fenster und bis zum Ziel-Ladestand; PV ohne Überschuss 0 kW; Vorrang „Fahrzeug“ pausiert die Betriebsart, „Speicher“ nicht; Ergebnis nie über der kleinsten Grenze; Akkuschutz schlägt alles; Nullregelung rechnet wie bisher.
- Angemeldete Prüfung an der ELMI auf Desktop und Mobil, Gegenprüfung an einer OCPP-Station.

## Technische Details
- Neue reine Funktion in `supabase/functions/_shared/` neben `elmiAio.ts`, Aufruf in `zeroGrid.ts`; kein zweiter Regeldienst, kein zusätzlicher Cron.
- PV-Überschuss baut auf `pvSurplusDecision.ts` auf, Entscheidungen zusätzlich in `solar_charging_log`.
- Idempotente Migration: Spalten an `energy_storages` und der Standort-Lastkonfiguration, Prüfregel gegen Ladeplan plus PV, neue Felder in `storage_control_log`, Datenbanksperre je Speicher.
- Anzeigeregel in `chargePointConnection.ts`; Paketprüfung über die bestehende Modulauflösung.
- Handbuch in DE/EN/ES/NL, Hilfe-Versionshistorie, CHANGELOG, Release Notes, Roadmap.

## Nicht Bestandteil
- Kein Live-Deploy.
- Günstig-Laden (nur Entwurf).
- OCPP-Variante.
- Keine Änderung der ELMI-eigenen Einstellungen (Weboberfläche).

## Offen bei dir
- Test mit einem echten Fahrzeug an A und B.
- Vorgabe des Netzbetreibers nach § 14a: vorhanden und wie kommt das Signal an.
- Dynamischer Stromtarif: ja oder nein.
- Eine Station ohne Speicher für den ersten Test nennen.
