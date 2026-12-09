# ELMI AiO 360 – Nullregelung, Laden außerhalb des Zeitfensters und Verlauf

Der Plan umfasst drei Teile: (A) Laden des Akkus außerhalb des Nullregelungs-Zeitfensters mit Sicherungsschutz, (B) die dafür zwingende SOC-Korrektur, (C) eine nachvollziehbare Regel-Historie. Innerhalb des Nullregelungs-Zeitfensters ändert sich nur eines: Eine laufende Fahrzeugladung hat Vorrang.

## 1. Ist-Stand (geprüft am 09.12.2026)

| Einstellung | Wert |
|---|---:|
| Betriebsart / Zeitraum | Automatik / 24/7 |
| Referenzzähler (Messstelle Hausanschluss) | Gebäudeanschluss Shelly Pro3EM |
| Sicherheitspuffer / Mindestleistung | 2 kW / 5 kW |
| Mindest-Ladestand | 10 % |
| Ladegrenze 1074 / Entladegrenze 1076 | 10 kW / 30 kW |
| Sollwert an Register 1200 | kW × 10.000, alle 3 Minuten |
| Fahrzeuganschlüsse A/B | Status 0, Leistung 0 |
| Lastmanagement am Standort | 50 kW hinterlegt, inaktiv |

- Außerhalb des Zeitfensters werden heute immer 0 kW gesendet; der Akku wird also nie gezielt geladen.
- Das SOC-Feld der Regelung zeigt auf **1006 (SOH = 100 %)** statt **1004 (SOC = 60 %)**. Die Automatik hält den Akku daher für voll und würde nie laden; die 10-%-Grenze schützt nicht.
- Die Berechnung nutzt den letzten Sollwert, nicht die Ist-Leistung 1024. Ohne Referenzwert werden sofort 0 kW gesendet.
- 1052 (Heartbeat-Rückmeldung) steuert nur die Online-Anzeige.

## 2. Teil A – Laden außerhalb des Nullregelungs-Zeitfensters

### Neue Einstellungen

Pro Standort (nichts fest vorgegeben):

- **Hausanschluss-Vorsicherung** in Ampere,
- **Stations-Vorsicherung** in Ampere,
- Umrechnung in kW für beide Sicherungen **dreiphasig mit 400 V** (\(P=\sqrt{3}\cdot 400\,\text{V}\cdot I\); 63 A entsprechen etwa 43,6 kW),
- **Sicherheitsabstand** zur Sicherung in kW.

Pro Speicher:

- **PV-Überschussladen des Akkus** ein/aus,
- **Netzladen außerhalb des Zeitfensters:** wahlweise feste Ladeleistung in kW oder „maximal verfügbare Leistung des Hausanschlusses“,
- Messstelle Hausanschluss = der bereits gewählte Referenzzähler.

### Betriebsarten außerhalb des Zeitfensters

| Situation | Sollwert an 1200 |
|---|---|
| PV-Überschuss aktiviert, Einspeisung vorhanden | nur Überschuss: Einspeisung minus Puffer |
| PV-Überschuss aktiviert, keine Einspeisung | 0 kW – kein Strom aus dem Netz |
| PV-Überschuss deaktiviert | Netzladen mit fester Ladeleistung oder maximal verfügbarer Leistung, je nach Auswahl |
| Fahrzeug angeschlossen und lädt | maximal verfügbare Netzleistung zur Station; Akku unterstützt, wird nicht geladen |
| Akku voll (echter SOC) | 0 kW |
| Kein frischer Wert der Messstelle oder der Grenze 1074 | 0 kW |

**Fahrzeug hat immer Vorrang:** Sobald ein Auto lädt, gilt die Fahrzeugregel auch innerhalb des Nullregelungs-Zeitfensters; die Nullregelung pausiert so lange und setzt danach wieder ein.

### Verfügbare Leistung und Sicherungsschutz

Jeder Ladesollwert wird auf das Minimum folgender Werte begrenzt:

1. **Hausanschluss:** Sicherungsleistung minus aktueller Bezug an der Messstelle ohne Speicheranteil minus Sicherheitsabstand,
2. **Stations-Vorsicherung:** Sicherungsleistung minus Sicherheitsabstand,
3. **Register 1074** (verfügbare Ladeleistung der ELMI),
4. im Netzlade-Modus mit fester Vorgabe zusätzlich die eingestellte Ladeleistung.

\[
P_\text{max}=\min\big(P_\text{Haus}-P_\text{Bezug ohne Speicher}-P_\text{Abstand};\;P_\text{Station}-P_\text{Abstand};\;P_{1074}\big)
\]

Ergibt die Rechnung 0 oder weniger, wird nicht geladen. Fehlt eine Sicherungsangabe, bleibt die neue Ladefunktion gesperrt und die Oberfläche zeigt den Grund. Steigt der Hausverbrauch, sinkt der Sollwert im nächsten Lauf. Das Entladeverbot ins Netz bleibt bestehen.

**Restrisiko:** Der Regler läuft alle 3 Minuten. Ein Lastsprung im Haus zwischen zwei Läufen wird erst im nächsten Lauf ausgeglichen; der Sicherheitsabstand muss das abdecken. Der Plan sieht deshalb bei erkannter Fahrzeugladung und bei Bezug oberhalb der Hausgrenze einen sofortigen Zusatzlauf über die vorhandenen Miniserver-Messwerte (2-Minuten-Takt) vor, keinen neuen Dauer-Zeitplan.

### Fahrzeug angeschlossen und lädt

- Erkennung über Status und Leistung der Anschlüsse A/B (1308/1358, 1306/1356). Beide melden derzeit 0; die Erkennung ist deshalb ein eigener Testpunkt mit einem echten Fahrzeug.
- Während der Ladung wird 1200 auf die oben berechnete maximal verfügbare **Netzleistung zur Station** gesetzt und in jedem Lauf nachgeführt (Beispiel: 50 kW aus dem Netz).
- Die Batterie wird in dieser Zeit **nicht geladen**, sondern unterstützt die Fahrzeugladung zusätzlich (Beispiel: 50 kW Netz + Batterie = 150 kW am Auto). PV-Überschuss- und Netzladen des Akkus pausieren so lange.
- Ob die ELMI die Netzleistung bei dieser Vorgabe vollständig ans Fahrzeug weitergibt und den Akku nicht mitlädt, wird im Vor-Ort-Test mit Register 1024 und dem SOC-Verlauf nachgewiesen.
- Endet die Ladung, gilt wieder PV-Überschuss oder Netzladen.

## 3. Teil B – SOC-Korrektur (Voraussetzung)

- SOC-Zuordnung des Speichers auf Register 1004 umstellen (idempotente Migration, nur wo heute 1006 eingetragen ist).
- SOC älter als 5 Minuten gilt als unbekannt: dann kein Laden und kein Entladen aus der Automatik.
- Handtests mit Entladen bleiben bis zur Prüfung dieser Korrektur ausgesetzt.

## 4. Teil C – Regel-Historie

### Protokollierung

Eine tenant-isolierte Historie speichert jeden Regellauf, Moduswechsel und Handbefehl, auch Pausen und Fehler. Der Eintrag entsteht erst nach dem Sollwertversand; ein Schreibfehler verändert weder Sollwert noch Heartbeat. Erfasst werden:

- Zeitpunkt, Speicher, Status und **Betriebsart** (Nullregelung, PV-Überschuss, Netzladen, Fahrzeugladung),
- Referenzwert, Quelle, Messzeitpunkt und Alter,
- vorheriger und berechneter Sollwert, gesendeter Rohwert für 1200,
- **begrenzender Faktor** (Hausanschluss, Stations-Vorsicherung, 1074, Ladeleistung) mit den Rechenwerten,
- Ist-Leistung 1024 als Diagnosewert, 1074/1076, SOC mit Zeitpunkt,
- Heartbeat-Schalter, 1052 und Sendefehler.

Ein späterer Snapshot ergänzt **1078** am eindeutig passenden Eintrag: „bestätigt“, „abweichend“ oder „keine eindeutige Rückmeldung“.

### Anzeige und Export

Im Reiter **Energiemanagement** entsteht **„Regelverlauf“** mit Datumsfilter, standardmäßig den letzten 50 Läufen, Details und CSV-Export. Zahlen im deutschen Format, Zeiten in Europe/Berlin.

## 5. Technische Details

- Migration (idempotent): Sicherungs- und Anschlussfelder am Standort, Ladeeinstellungen am Speicher, Historientabelle mit Indizes, Rechten und Tenant-RLS; Schreiben nur serverseitig.
- Die Sicherungsberechnung liegt als eine gemeinsame Funktion neben der bestehenden Sollwertberechnung und wird von Automatik und Handbetrieb genutzt; die vorhandene Ampere/kW-Umrechnung des Lastmanagements wird wiederverwendet.
- Sollwerte bleiben in kW und werden erst beim Senden umgerechnet; der Versand läuft weiter nur über den bestehenden Sollwertpfad.
- Ein gemeinsamer Resolver liefert Referenzwert, Quelle und Messzeitpunkt für Regelung und Historie.
- Lesen und CSV über eine autorisierte Funktion mit Tenant aus der Sitzung; `safeCell` gegen Formel-Einschleusung.
- Tägliche Löschung älter als 90 Tage als reine SQL-Aufgabe; keine häufiger laufenden Zeitpläne.

## 6. Tests und Prüfung

- Rechentests: beide Sicherungen einzeln begrenzend, steigender Hausverbrauch, fehlende Sicherungsangabe, fehlender Messwert, PV-Überschuss mit und ohne Einspeisung, Netzladen, Fahrzeugladung, voller Akku, alter SOC.
- Unverändertes Verhalten innerhalb des Zeitfensters ohne Fahrzeug sowie Fahrzeugvorrang im Zeitfenster als eigene Tests.
- Historie: Lauf- und Modusprotokolle, nicht störende Schreibfehler, 1078-Zuordnung, Tenant-Trennung, Aufbewahrung, CSV-Schutz.
- Browserprüfung an deiner ELMI über mindestens einen Regelzyklus; Netzladen zuerst mit kleiner Ladeleistung.
- Vor-Ort-Prüfung durch dich: Fahrzeug anstecken, Erkennung und Leistungsnachführung im Regelverlauf kontrollieren.

## 7. Dokumentation und Auslieferung

Handbuch und Versionshistorie in vier Sprachen, CHANGELOG, RELEASE_NOTES, nächste MINOR-Version, Roadmap-Datei und Roadmap-Board. Der separate Live-Deploy bleibt ausstehend; dort muss die Datenbankänderung zuerst laufen.

## Optionale Ideen

- Ist-Leistung 1024 statt letztem Sollwert in der Berechnung verwenden.
- Regelpause, wenn 1052 offline meldet.
- Sollwert bei kurzem Messwertausfall einen Zyklus halten.
