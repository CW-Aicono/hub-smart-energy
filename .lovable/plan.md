# ELMI AiO 360 – SOC-Korrektur und Regel-Historie (Laden außerhalb des Zeitfensters zurückgestellt)

Dieser Plan wird in zwei Schritten umgesetzt:

- **Jetzt (ein Release):** Teil B – SOC-Korrektur, und Teil C – Regel-Historie. Das Regelverhalten bleibt bis auf die SOC-Korrektur unverändert.
- **Zurückgestellt:** Teil A – Laden außerhalb des Zeitfensters und Fahrzeugvorrang. Deine Entscheidungen dazu sind unten festgehalten; gebaut wird erst nach den genannten Klärungen und mit einem eigenen Plan.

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

## 2. Teil B – SOC-Korrektur

- SOC-Zuordnung des Speichers auf Register 1004 umstellen (idempotente Migration, nur wo heute 1006 eingetragen ist).
- Ein **fehlender** SOC und ein SOC älter als 5 Minuten gelten gleichermaßen als unbekannt: dann kein Laden und kein Entladen aus der Automatik. Heute erlaubt ein fehlender SOC beides; dafür gibt es einen eigenen Test.
- Handtests mit Entladen bleiben bis zur Prüfung dieser Korrektur ausgesetzt.

## 3. Teil C – Regel-Historie

### Protokollierung

Eine tenant-isolierte Historie speichert jeden Regellauf, Moduswechsel und Handbefehl, auch Pausen und Fehler. Der Eintrag entsteht erst nach dem Sollwertversand; ein Schreibfehler verändert weder Sollwert noch Heartbeat. Erfasst werden:

- Zeitpunkt, Speicher, Status und Betriebsart,
- Referenzwert, Quelle, Messzeitpunkt und Alter,
- vorheriger und berechneter Sollwert, gesendeter Rohwert für 1200,
- begrenzender Faktor (1074, 1076, SOC, Mindestleistung),
- Ist-Leistung 1024 als Diagnosewert, 1074/1076, SOC mit Zeitpunkt,
- Heartbeat-Schalter, 1052 und Sendefehler.

Ein späterer Snapshot ergänzt **1078** am eindeutig passenden Eintrag: „bestätigt“, „abweichend“ oder „keine eindeutige Rückmeldung“.

### Anzeige und Export

Im Reiter **Energiemanagement** entsteht **„Regelverlauf“** mit Datumsfilter, standardmäßig den letzten 50 Läufen, Details und CSV-Export. Zahlen im deutschen Format, Zeiten in Europe/Berlin.

## 4. Technische Details

- Migration (idempotent): SOC-Zuordnung korrigieren; Historientabelle mit Indizes, Rechten und Tenant-RLS; Schreiben nur serverseitig.
- Ein gemeinsamer Resolver liefert Referenzwert, Quelle und Messzeitpunkt für Regelung und Historie; die bisherige Funktion bleibt ein Wrapper.
- Lesen und CSV über eine autorisierte Funktion mit Tenant aus der Sitzung; `safeCell` gegen Formel-Einschleusung.
- Tägliche Löschung älter als 90 Tage als reine SQL-Aufgabe; keine häufiger laufenden Zeitpläne.
- Sollwertberechnung, Sendeweg, Heartbeat und Handbetrieb bleiben unverändert.

## 5. Tests und Prüfung

- SOC: fehlender SOC, alter SOC, voller Akku, Mindest-Ladestand; Migration ändert nur Speicher mit Zuordnung 1006.
- Historie: Lauf- und Modusprotokolle, nicht störende Schreibfehler, Resolver-Gleichheit, 1078-Zuordnung, Tenant-Trennung, Aufbewahrung, CSV-Schutz.
- Browserprüfung an deiner ELMI über mindestens einen Regelzyklus: echter SOC (ca. 60 %) wird verwendet, Verlauf füllt sich.
- Handtests mit Entladen erst nach bestandener SOC-Prüfung.

## 6. Dokumentation und Auslieferung

Handbuch und Versionshistorie in vier Sprachen, CHANGELOG, RELEASE_NOTES, nächste MINOR-Version, Roadmap-Datei und Roadmap-Board (Teil A als „Wartet auf Nutzer“). Der separate Live-Deploy bleibt ausstehend; dort muss die Datenbankänderung zuerst laufen.

## 7. Zurückgestellt: Teil A – Laden außerhalb des Zeitfensters

### Deine Vorgaben (festgehalten)

- Haus- und Stations-Vorsicherung pro Standort in Ampere einstellbar, beide dreiphasig 400 V; keine Sicherung darf überlastet werden.
- PV-Überschussladen aktiviert: nur Überschuss, nie Netzstrom.
- PV-Überschussladen deaktiviert: Netzladen mit fester Ladeleistung oder maximal verfügbarer Leistung des Hausanschlusses.
- Lädt ein Auto: maximal verfügbare Netzleistung zur Station, die Batterie unterstützt und wird nicht geladen; Vorrang auch im Nullregelungs-Zeitfenster.

### Warum noch nicht gebaut wird

1. **Bedeutung von Register 1200 bei Fahrzeugladung ist unbestätigt.** Im heutigen Code bedeutet 1200 „Speicher laden (+) / entladen (−)“. Ein positiver Wert während der Fahrzeugladung könnte den Akku zusätzlich zum Auto aus dem Netz laden – das Gegenteil des Ziels. Auch war die Formel widersprüchlich: 1074 begrenzt derzeit auf 10 kW, das Beispiel nennt 50 kW. Nötig ist die Protokollstelle oder eine schriftliche Auskunft von ELMI.
2. **Sicherungen lösen je Phase aus.** Die Prüfung muss je Phase in Ampere gegen die Sicherung laufen, nicht über die Summenleistung.
3. **Sicherungsschutz braucht echte Live-Werte:** Ist-Leistung 1024 statt letztem Sollwert als Pflicht, Messwerte höchstens etwa 60 s alt, sonst 0 kW.
4. **Keine parallelen Läufe:** pro Speicher immer nur ein Regellauf (Sperre mit Test); Netzladen nur, wenn die Anschlüsse A und B nachweislich frei sind oder der Sicherheitsabstand einen Ladebeginn abdeckt.
5. **Fahrzeugerkennung ungeprüft:** 1306/1308/1356/1358 melden heute 0; der Fahrzeugvorrang bleibt bis zum Test mit einem echten Fahrzeug abgeschaltet.
6. **Fachlich zu klären (kein Code):** Netzladen des Speichers mit Messkonzept und Netzbetreiber (ggf. § 14a EnWG); Zusammenspiel mit dem hinterlegten, derzeit inaktiven Lastmanagement (50 kW).

## Optionale Ideen

- Regelpause, wenn 1052 offline meldet.
- Sollwert bei kurzem Messwertausfall einen Zyklus halten.
