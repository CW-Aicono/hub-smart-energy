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

## So arbeiten die Funktionen zusammen

### Die Bausteine
- **Nullregelung (bleibt wie heute):** Entlädt den Akku im eingestellten Zeitfenster gegen den Zähler am Hausanschluss.
- **Ladeplan (neu):** „Lade den Akku von Uhrzeit bis Uhrzeit“ mit fester Ladeleistung oder „maximal verfügbar“. Mehrere Zeitfenster und Wochentage möglich, dazu ein Ziel-Ladestand, bei dem das Laden endet.
- **PV-Überschussladen:** Der Akku lädt nur mit Überschuss, nie mit Netzstrom.
- **Ladeplan und PV-Überschussladen schließen sich aus:** Ist eines aktiv, ist der Schalter des anderen gesperrt und zeigt den Grund. Der Server lehnt die Kombination ebenfalls ab.
- **Vorrang (wählbar):** „Speicher“ oder „Fahrzeug“.
- **Leistungsbegrenzung (immer aktiv, nicht abschaltbar):** Hausanschluss-Sicherung und Stations-Vorsicherung begrenzen jede Betriebsart.

### Vorschläge von mir
- **Überschneidungen verhindern:** Ein Ladeplan-Fenster darf sich nicht mit dem Nullregelungs-Zeitfenster überschneiden; die Eingabe wird abgelehnt. Sonst würde der Akku gleichzeitig laden und entladen sollen.
- **Ziel-Ladestand im Ladeplan:** zum Beispiel bis 90 %, damit Platz für PV-Überschuss am nächsten Tag bleibt.
- **Akku-Reserve bei Fahrzeugvorrang:** Der Akku unterstützt das Auto nur bis zu einem einstellbaren Ladestand.
- **Tagesübersicht in der Karte:** ein Zeitstrahl über 24 Stunden mit Nullregelung, Ladeplan und der gerade aktiven Betriebsart samt Grund.
- **Probebetrieb vor dem Scharfschalten:** Der Regler rechnet zuerst nur mit und schreibt „hätte gesendet“ in den Regelverlauf.

### Reihenfolge im Regler
Es gilt immer die erste zutreffende Zeile.

| Rang | Situation | Verhalten |
|---|---|---|
| 1 | Harte Grenzen | Leistungsbegrenzung, Loxone-Schutz je Phase, Vorgabe des Netzbetreibers (§ 14a), Akkuschutz (Ladestand aus 1004), Heartbeat, Grenzen aus 1074/1076, keine Entladung ins Netz. |
| 2 | Fahrzeug lädt, Vorrang „Fahrzeug“ | Ladeplan, PV-Laden und Nullregelung pausieren. Der Akku wird nicht geladen. Der Akku lädt das Auto, die vom Netz zugeteilte Leistung kommt zusätzlich dazu. Die Netzleistung zur Station wird bis zur maximal verfügbaren Leistung erhöht. |
| 3 | Fahrzeug lädt, Vorrang „Speicher“ | Die aktive Betriebsart (Ladeplan, PV-Laden oder Nullregelung) läuft weiter. Die zusätzliche Netzleistung für das Auto bleibt gering. |
| 4 | Nullregelungs-Zeitfenster | Nullregelung wie heute. |
| 5 | Ladeplan-Zeitfenster | Akku lädt mit der eingestellten oder der maximal verfügbaren Leistung bis zum Ziel-Ladestand. |
| 6 | PV-Überschussladen ein | Akku lädt nur mit Überschuss. Ohne Überschuss 0 kW. |
| 7 | Sonst | 0 kW. |

Günstig-Laden bleibt zurückgestellt, bis ein dynamischer Stromtarif am Standort feststeht.

### Leistungsbegrenzung
Maximal verfügbare Leistung = kleinster Wert aus:
- Hausanschluss-Sicherung minus aktueller Bezug ohne Station minus Sicherheitsabstand
- Stations-Vorsicherung minus Sicherheitsabstand
- Register 1074 (nur beim Laden des Akkus)
- eingestellte Ladeleistung (falls „fest“)

Beide Sicherungen sind pro Standort in Ampere einstellbar und werden dreiphasig mit 400 V umgerechnet (63 A ≈ 43,6 kW). Das ist der Planungswert der Cloud. Die Prüfung je Phase im Sekundentakt bleibt in Loxone, weil ein 3-Minuten-Takt eine Sicherung nicht schützen kann.

### Was heute schon wirkt und was nicht
- Ladeplan, PV-Überschussladen des Akkus, gegenseitiger Ausschluss und Leistungsbegrenzung für das Laden des Akkus sind mit Register 1200 umsetzbar.
- Rang 2 und 3 setzen voraus, dass sich die Netzleistung zur Station bei Fahrzeugladung vorgeben lässt. Register 1200 ist nach heutigem Stand der Sollwert für den Akku. Bis ELMI das passende Register bestätigt, laufen Rang 2 und 3 nur im Probebetrieb.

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

Ohne Antwort auf 1–3 bleiben Rang 2 und 3 im Probebetrieb.

### Stufe 3 – jetzt baubar (v1.57.0, nur Staging)
1. **Menü bereinigen:** Die vier OCPP-Karten bei ELMI über Modbus ausblenden, in Detailseite und Detaildialog. OCPP-Stationen bleiben unverändert, auch eine ELMI mit OCPP.
2. **Dienste trennen:** Die vier OCPP-Dienste überspringen Modbus-Ladepunkte ausdrücklich. Mit Test.
3. **Ein Schreiber für 1200:** Sperre je Speicher; ein zweiter gleichzeitiger Lauf wird übersprungen und im Verlauf vermerkt.
4. **Sollwert zuverlässig senden:** Das Senden bekommt denselben Sofort-Wiederholversuch wie der Heartbeat.
5. **Ist-Leistung sichtbar machen:** Der Regelverlauf zeigt die Abweichung zwischen gesendetem Sollwert und Register 1024. Die Berechnung wird erst auf die Ist-Leistung umgestellt, wenn das Vorzeichen im Verlauf belegt ist.
6. **Neue Einstellungen** in einer gemeinsamen Karte „Energiemanagement Speicher und Station“:
   - pro Standort: Hausanschluss-Sicherung (A), Stations-Vorsicherung (A), Sicherheitsabstand
   - pro Speicher: Ladeplan (Zeitfenster, Wochentage, Leistung „fest“ oder „maximal verfügbar“, Ziel-Ladestand), PV-Überschussladen ein/aus, Vorrang „Speicher“ oder „Fahrzeug“, Akku-Reserve für die Fahrzeugunterstützung
   - Sperren: Ladeplan und PV-Überschussladen nie gleichzeitig; kein Ladeplan-Fenster im Nullregelungs-Zeitfenster; ohne eingetragene Sicherungen lässt sich kein Laden aktivieren
   - Tagesübersicht mit aktiver Betriebsart und Grund
7. **Gemeinsame Entscheidung im Probebetrieb:** Die Tabelle oben wird als eine getestete Berechnung umgesetzt. Sie rechnet bei jedem Lauf mit und schreibt „hätte gesendet“ in den Regelverlauf. Gesendet wird weiter nur die heutige Nullregelung.

### Stufe 4 – Schutz vor Ort in Loxone (bei dir, mit Elektrofachkraft)
- Phasenströme am Hausanschluss und an der Station überwachen, Sollwert für 1200 vor Ort begrenzen.
- Vorgabe des Netzbetreibers (§ 14a, Steuerbox) als Eingang.
- Verhalten ohne Internet festlegen.
- AICONO stellt die eingestellten Sicherungswerte auf Wunsch als Eingänge für den Miniserver bereit.

### Stufe 5 – Probebetrieb auswerten
Mindestens eine Woche mit echten Fahrzeugladungen. Vergleich im Regelverlauf: berechnet, gesendet, gemessen.

### Stufe 6 – Scharf schalten
Einzeln und nur nach deiner Freigabe: zuerst Ladeplan und PV-Überschussladen des Akkus (Rang 5 und 6), danach der Vorrang bei Fahrzeugladung (Rang 2 und 3), sobald ELMI das Register bestätigt hat.

## Prüfung
- Tests je Rang mit deinen Vorgaben, darunter: Ladeplan und PV-Laden lassen sich nicht gleichzeitig speichern; Ladeplan lädt nur im Zeitfenster und bis zum Ziel-Ladestand; PV ein ohne Überschuss ergibt 0 kW; Vorrang „Fahrzeug“ pausiert die Betriebsart, Vorrang „Speicher“ nicht; Akku wird bei Fahrzeugladung nicht geladen; Ergebnis nie über der kleinsten Grenze; Akkuschutz schlägt alles.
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
