# ELMI: Lastmanagement, PV-Überschuss und Vorrang Fahrzeug/Speicher in einem Regler

## Ausgangslage (heute geprüft)
- Leistungsbegrenzung, Dynamisches Lastmanagement, PV-Überschussladen und Günstig-Laden senden ausschließlich OCPP-Befehle. Die über Modbus/Loxone angebundene ELMI erreichen sie nicht. Drei der vier Dienste unterscheiden auch nicht nach Verbindungsart.
- Die Speicherregelung schreibt nur Register 1200 (Akku laden/entladen). Sie rechnet mit Referenzzähler und letztem Sollwert, nicht mit der Ist-Leistung aus Register 1024.
- Es gibt keine Sperre gegen zwei gleichzeitige Regelläufe.
- Der Regelverlauf enthält bisher fast nur Läufe mit 0 kW (außerhalb des Zeitfensters). Das Vorzeichen von Register 1024 ist damit noch nicht belegt.
- Der Lauf um 11:30 Uhr scheiterte am Senden (Miniserver schloss die Verbindung), derselbe Effekt wie beim Heartbeat.
- Der Speicher steht aktuell auf Handbetrieb.

## Leitsatz
Die Cloud plant, Loxone schützt. AICONO berechnet Ziele und Grenzwerte im 3-Minuten-Takt. Der Schutz der Sicherungen je Phase läuft im Miniserver vor Ort im Sekundentakt, auch ohne Internet.

## Ein Regler, feste Reihenfolge
Es gilt immer die erste zutreffende Zeile.

| Rang | Situation | Verhalten |
|---|---|---|
| 1 | Harte Grenzen | Loxone-Schutz je Phase, Vorgabe des Netzbetreibers (§ 14a), Akkuschutz (Ladestand aus 1004), Heartbeat, Grenzen aus 1074/1076, keine Entladung ins Netz. Nichts darunter darf diese Grenzen überschreiten. |
| 2 | Fahrzeug lädt | Vorrang, auch im Nullregelungs-Zeitfenster. Der Akku wird nicht geladen, er unterstützt das Fahrzeug bis zur einstellbaren Reserve. Netzleistung zur Station bis zur maximal verfügbaren Leistung. |
| 3 | Im Zeitfenster, kein Fahrzeug | Nullregelung wie heute. |
| 4 | Außerhalb, PV-Überschussladen ein | Akku lädt nur mit Überschuss, nie mit Netzstrom. Ohne Überschuss 0 kW. |
| 5 | Außerhalb, PV-Überschussladen aus | Netzladen mit fester Ladeleistung oder mit der maximal verfügbaren Leistung. |
| 6 | Günstig-Laden | Nur bei dynamischem Stromtarif. Während des Ladens ist Entladen gesperrt. Bleibt zurückgestellt. |

Maximal verfügbare Leistung = kleinster Wert aus:
- Hausanschluss-Sicherung minus aktueller Bezug ohne Speicher minus Sicherheitsabstand
- Stations-Vorsicherung minus Fahrzeugleistung minus Sicherheitsabstand
- Register 1074
- eingestellte Ladeleistung (falls „fest“)

Umrechnung beider Sicherungen dreiphasig mit 400 V (63 A ≈ 43,6 kW). Das ist ein Planungswert; die Prüfung je Phase in Ampere bleibt in Loxone.

## Stufen

### Stufe 1 – erledigt (Staging, v1.56.0)
Ladestand aus Register 1004, Akkuschutz in Automatik und Handbetrieb, Regelverlauf mit CSV.

### Stufe 2 – Klärung mit ELMI (bei dir, keine Programmierung)
Schriftliche Antwort auf:
1. Was bewirkt Register 1200, während ein Fahrzeug lädt?
2. Gibt es Register für die Ladeleistung je Anschluss A/B oder für den Netzbezug der Station?
3. Hat die Station eine eigene einstellbare Netzgrenze?
4. Welches Vorzeichen hat Register 1024 beim Laden und beim Entladen?
5. Welche Statuswerte melden 1308/1358 bei angestecktem und bei ladendem Fahrzeug?

Ohne Antwort auf 1–3 bleibt Rang 2 im Probebetrieb.

### Stufe 3 – jetzt baubar (v1.57.0, nur Staging)
1. **Menü bereinigen:** Die vier OCPP-Karten bei ELMI über Modbus ausblenden, in Detailseite und Detaildialog. OCPP-Stationen bleiben unverändert, auch eine ELMI mit OCPP.
2. **Dienste trennen:** Die vier OCPP-Dienste überspringen Modbus-Ladepunkte ausdrücklich. Mit Test.
3. **Ein Schreiber für 1200:** Sperre je Speicher; ein zweiter gleichzeitiger Lauf wird übersprungen und im Verlauf vermerkt.
4. **Sollwert zuverlässig senden:** Das Senden bekommt denselben Sofort-Wiederholversuch wie der Heartbeat.
5. **Ist-Leistung sichtbar machen:** Der Regelverlauf zeigt die Abweichung zwischen gesendetem Sollwert und Register 1024. Die Berechnung wird erst auf die Ist-Leistung umgestellt, wenn das Vorzeichen im Verlauf belegt ist.
6. **Neue Einstellungen** in einer gemeinsamen Karte „Energiemanagement Speicher und Station“:
   - pro Standort: Hausanschluss-Sicherung (A), Stations-Vorsicherung (A), Sicherheitsabstand
   - pro Speicher: PV-Überschussladen ein/aus, Netzladen „fest“ oder „maximal verfügbar“, Ladeleistung, Vorrang des PV-Überschusses (Fahrzeug oder Akku), Akku-Reserve für die Fahrzeugunterstützung
7. **Gemeinsame Entscheidung im Probebetrieb:** Die Tabelle oben wird als eine getestete Berechnung umgesetzt. Sie rechnet bei jedem Lauf mit und schreibt „hätte gesendet“ in den Regelverlauf. Gesendet wird weiter nur die heutige Nullregelung.

### Stufe 4 – Schutz vor Ort in Loxone (bei dir, mit Elektrofachkraft)
- Phasenströme am Hausanschluss und an der Station überwachen, Sollwert für 1200 vor Ort begrenzen.
- Vorgabe des Netzbetreibers (§ 14a, Steuerbox) als Eingang.
- Verhalten ohne Internet festlegen.
- AICONO stellt die eingestellten Sicherungswerte auf Wunsch als Eingänge für den Miniserver bereit.

### Stufe 5 – Probebetrieb auswerten
Mindestens eine Woche mit echten Fahrzeugladungen. Vergleich im Regelverlauf: berechnet, gesendet, gemessen.

### Stufe 6 – Scharf schalten
Einzeln je Rang und nur nach deiner Freigabe: zuerst Rang 4 und 5 (Laden außerhalb des Zeitfensters), danach Rang 2 (Fahrzeugvorrang). Rang 6 erst, wenn ein dynamischer Tarif am Standort feststeht.

## Prüfung
- Tests je Rang mit deinen Vorgaben, darunter: PV ein ohne Überschuss ergibt 0 kW; Fahrzeug lädt im Zeitfenster hat Vorrang; Akku wird bei Fahrzeugladung nicht geladen; Ergebnis nie über der kleinsten Grenze; Akkuschutz schlägt alles.
- Angemeldete Prüfung an der ELMI auf Desktop und Mobil: Karten ausgeblendet, neue Karte speicherbar, Probebetrieb-Zeilen im Verlauf, laufende Nullregelung unverändert.
- Gegenprüfung an einer OCPP-Station.

## Technische Details
- Neue reine Funktion in `supabase/functions/_shared/` neben `elmiAio.ts`; Aufruf in `zeroGrid.ts`. Kein zweiter Regeldienst, kein zusätzlicher Cron.
- PV-Überschuss baut auf `pvSurplusDecision.ts` auf; Entscheidungen zusätzlich in `solar_charging_log`.
- Idempotente Migration über das Migrationstool: neue Spalten an `energy_storages` und an der Standort-Lastkonfiguration, neuer Ereignistyp „Probebetrieb“ und Abweichungswert in `storage_control_log`.
- Laufsperre über eine Datenbanksperre je Speicher.
- Anzeigeregel in `chargePointConnection.ts`, gemeinsam für Detailseite und Dialog.
- Paketprüfung über die bestehende Modulauflösung.
- Handbuch in DE/EN/ES/NL, Hilfe-Versionshistorie, CHANGELOG, Release Notes, Roadmap, Version 1.57.0.

## Nicht Bestandteil
- Kein Sicherungsschutz durch die Cloud.
- Keine Fahrzeugsteuerung, solange ELMI die Register nicht bestätigt hat.
- Kein Günstig-Laden ohne dynamischen Tarif.
- Kein Live-Deploy.

## Offen bei dir
- Antworten von ELMI (Stufe 2).
- Dynamischer Stromtarif am Standort: ja oder nein.
- Vorgabe des Netzbetreibers nach § 14a: vorhanden und wie kommt das Signal an.
- SOC-Zeitstempel eine Stunde beobachten (aus v1.56.0).
