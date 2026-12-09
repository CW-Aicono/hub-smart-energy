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
- Ohne Heartbeat lädt die Station laut Anleitung nach 5 Minuten mit 50 kW bis 80 %, wenn der Ladestand unter 30 % fällt.

Damit ist der Fahrzeugvorrang baubar. Offen bleibt nur der Nachweis mit einem echten Fahrzeug.

## So arbeiten die Funktionen zusammen

### Bausteine
- **Nullregelung:** bleibt wie heute.
- **Ladeplan (neu):** „Lade von Uhrzeit bis Uhrzeit“, mehrere Fenster und Wochentage, Leistung „fest“ oder „maximal verfügbar“, Ziel-Ladestand.
- **PV-Überschussladen:** Der Akku lädt nur mit Überschuss am Hausanschluss, nie mit Netzstrom.
- **Ladeplan und PV-Überschussladen schließen sich aus.** Der Schalter des anderen ist gesperrt und nennt den Grund; der Server lehnt die Kombination ebenfalls ab.
- **Vorrang:** „Speicher“ oder „Fahrzeug“.
- **Leistungsbegrenzung:** immer aktiv, nicht abschaltbar.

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
- Stations-Vorsicherung minus Sicherheitsabstand
- Register 1074
- eingestellte Ladeleistung (bei „fest“)

Beide Sicherungen sind pro Standort in Ampere einstellbar, Umrechnung dreiphasig mit 400 V (63 A ≈ 43,6 kW). Ohne eingetragene Sicherungen lässt sich kein Laden aktivieren.

### Meine Vorschläge
1. **Schnelle Reaktion bei Fahrzeugstart:** Die Miniserver-Synchronisation löst sofort einen Regellauf aus, wenn A oder B auf „lädt“ wechselt oder der Hausanschluss die Grenze erreicht. Der Wert wird nur gesenkt, nie erhöht.
2. **1074 als zweite Sicherheitsebene:** Den Wert in der ELMI-Weboberfläche auf die Stations-Vorsicherung stellen. AICONO warnt, wenn 1074 über der eingetragenen Sicherung liegt.
3. **Verhalten ohne Internet prüfen:** Die 50 kW der Offline-Strategie müssen zur Sicherung passen; sonst in der ELMI-Weboberfläche anpassen. AICONO zeigt dazu einen Hinweis.
4. **Kein Überschneiden:** Ein Ladeplan-Fenster im Nullregelungs-Zeitfenster wird abgelehnt.
5. **Akku-Reserve bei Fahrzeugvorrang** und **Ziel-Ladestand im Ladeplan**, damit Platz für PV bleibt.
6. **Tagesübersicht:** Zeitstrahl über 24 Stunden mit Nullregelung, Ladeplan und der aktiven Betriebsart samt Grund.
7. **Probebetrieb:** Neue Betriebsarten rechnen zuerst nur mit und schreiben „hätte gesendet“ in den Regelverlauf.
8. **Günstig-Laden** wird später eine Variante des Ladeplans („lade in den günstigsten Stunden“), sobald ein dynamischer Tarif feststeht.

Restrisiko: Die Cloud reagiert in Minuten, nicht in Sekunden, und prüft Leistung statt Strom je Phase. Ein Schutz je Phase im Miniserver bleibt die Empfehlung.

## Umsetzung (v1.57.0, nur Staging)
1. Die vier OCPP-Karten bei ELMI über Modbus durch eine Karte „Energiemanagement Speicher und Station“ ersetzen. OCPP-Stationen bleiben unverändert.
2. Die vier OCPP-Dienste überspringen Modbus-Ladepunkte ausdrücklich.
3. Einstellungen: Sicherungen und Sicherheitsabstand pro Standort; Ladeplan, PV-Überschussladen, Vorrang, Akku-Reserve pro Speicher; alle Sperren auch im Server.
4. Eine gemeinsame, getestete Berechnung nach der Tabelle oben; die Nullregelung wird darin unverändert aufgerufen.
5. Sperre je Speicher: genau ein Schreiber für 1200. Sollwert-Senden mit Sofort-Wiederholversuch.
6. Fahrzeugerkennung aus Status A/B; Regelverlauf zusätzlich mit Betriebsart, Fahrzeugstatus, Netzleistung der Station (1070/1072) und der angewandten Grenze.
7. Sofort-Regellauf nach Vorschlag 1.
8. Probebetrieb als Schalter je Betriebsart; scharf erst nach deiner Freigabe.

## Reihenfolge beim Scharfschalten
1. Ladeplan und PV-Überschussladen des Akkus ohne Fahrzeug.
2. Vorrang „Speicher“ und „Fahrzeug“ nach einem Test mit echtem Fahrzeug und Auswertung des Regelverlaufs.

## Prüfung
- Tests je Rang, darunter: Ladeplan und PV-Laden nicht gleichzeitig speicherbar; Ladeplan nur im Fenster und bis zum Ziel-Ladestand; PV ohne Überschuss 0 kW; Vorrang „Fahrzeug“ pausiert die Betriebsart, „Speicher“ nicht; Ergebnis nie über der kleinsten Grenze; Akkuschutz schlägt alles; Nullregelung rechnet wie bisher.
- Angemeldete Prüfung an der ELMI auf Desktop und Mobil, Gegenprüfung an einer OCPP-Station.

## Technische Details
- Neue reine Funktion in `supabase/functions/_shared/` neben `elmiAio.ts`, Aufruf in `zeroGrid.ts`; kein zweiter Regeldienst, kein zusätzlicher Cron.
- PV-Überschuss baut auf `pvSurplusDecision.ts` auf, Entscheidungen zusätzlich in `solar_charging_log`.
- Idempotente Migration: Spalten an `energy_storages` und der Standort-Lastkonfiguration, Prüfregel gegen Ladeplan plus PV, neue Felder in `storage_control_log`, Datenbanksperre je Speicher.
- Anzeigeregel in `chargePointConnection.ts`; Paketprüfung über die bestehende Modulauflösung.
- Handbuch in DE/EN/ES/NL, Hilfe-Versionshistorie, CHANGELOG, Release Notes, Roadmap.

## Nicht Bestandteil
- Kein Live-Deploy.
- Kein Günstig-Laden ohne dynamischen Tarif.
- Keine Änderung der ELMI-eigenen Einstellungen (Weboberfläche).

## Offen bei dir
- Test mit einem echten Fahrzeug an A und B.
- 1074 und Offline-Strategie in der ELMI-Weboberfläche prüfen.
- Vorgabe des Netzbetreibers nach § 14a: vorhanden und wie kommt das Signal an.
- Dynamischer Stromtarif: ja oder nein.
