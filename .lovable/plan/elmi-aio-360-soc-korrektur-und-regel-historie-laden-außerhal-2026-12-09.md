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

Im Code und in den Daten bestätigt (09.12.2026):

- Der Speicher „Speicher ELMi AiO360“ hat in der Registertabelle SOC (1004) und SOH (1006) richtig zugeordnet, das SOC-Feld der Regelung zeigt aber auf den SOH-Sensor; gespeichert sind 100 %.
- **Zwei Stellen** schreiben dieses Feld selbstständig: die Datenannahme der Gateways (überschreibt die Zuordnung bei jedem als SOC gekennzeichneten Wert und sucht ersatzweise „irgendeinen Speicher ohne Zähler“ am Standort) und die Miniserver-Synchronisation (sucht SOC-Kandidaten per Namenserkennung und ersetzt Quellen). Eine reine Datenkorrektur würde deshalb wieder überschrieben.
- Am Standort gibt es zwei Speicher, die ELMI hat keinen Zähler – die Ersatzsuche kann sie also treffen.
- Die Datenannahme schreibt den SOC nur bei Änderung ab 0,5 % oder nach 5 Minuten.

Umsetzung:

1. **Ursache klären (erster Schritt):** anhand der Protokolle feststellen, welche der beiden Stellen 1006 als SOC eingetragen hat, und genau diese Kennzeichnung korrigieren.
2. **Eine Quelle für ELMI:** Bei ELMI-Speichern kommt der SOC ausschließlich aus der Registerzuordnung 1004. Weder Datenannahme noch Miniserver-Synchronisation dürfen eine eingetragene SOC-Zuordnung überschreiben; die Ersatzsuche nach einem Speicher ohne Zähler entfällt. Mit Tests für beide Stellen.
3. **Migration (idempotent):** nur für ELMI-Speicher, leitet die Zuordnung aus der Registertabelle ab (keine feste Sensor-ID) und leert gespeicherten SOC und Zeitstempel, damit die falschen 100 % nicht weitergelten.
4. **Höchstalter 15 Minuten:** Ein fehlender oder älterer SOC gilt als unbekannt – dann kein Laden und kein Entladen aus der Automatik. Heute erlaubt ein fehlender SOC beides. Tests: fehlender SOC, 6 Minuten alter SOC (gültig), 16 Minuten alter SOC (unbekannt).
5. **Andere Hersteller:** Die automatische SOC-Erkennung bleibt, solange keine Zuordnung eingetragen ist. Die Ersatzsuche „Speicher ohne Zähler“ greift nur noch, wenn am Standort **genau ein** Speicher steht; bei zwei oder mehr wird nichts zugeordnet. Mit Test.
6. **Ein Schreibweg für den ELMI-SOC:** Die Miniserver-Synchronisation schreibt den Wert aus Register 1004 in den gespeicherten SOC und erneuert den Zeitstempel spätestens alle 5 Minuten, auch bei unverändertem Wert. Die Datenannahme der Gateways schreibt bei ELMI-Speichern keinen SOC mehr. Mit Test.
7. Handtests mit Entladen bleiben bis zur Prüfung dieser Korrektur ausgesetzt.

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

- Migration (idempotent): SOC-Zuordnung wie in Teil B; Historientabelle mit Indizes, Rechten und Tenant-RLS; Schreiben nur serverseitig.
- Ein gemeinsamer Resolver liefert Referenzwert, Quelle und Messzeitpunkt für Regelung und Historie; die bisherige Funktion bleibt ein Wrapper.
- Lesen und CSV über eine autorisierte Funktion mit Tenant aus der Sitzung; `safeCell` gegen Formel-Einschleusung.
- Tägliche Löschung älter als 90 Tage als reine SQL-Aufgabe; keine häufiger laufenden Zeitpläne.
- Sollwertberechnung, Sendeweg, Heartbeat und Handbetrieb bleiben unverändert.

## 5. Tests und Prüfung

- SOC: Tests aus Teil B, dazu voller Akku und Mindest-Ladestand; nach zwei Synchronisationsläufen zeigt die Zuordnung weiter auf 1004.
- Historie: Lauf- und Modusprotokolle, nicht störende Schreibfehler, Resolver-Gleichheit, 1078-Zuordnung, Tenant-Trennung, Aufbewahrung, CSV-Schutz.
- Browserprüfung an deiner ELMI über mindestens einen Regelzyklus: echter SOC (ca. 60 %) wird verwendet, Verlauf füllt sich.
- SOC-Zeitstempel mindestens eine Stunde beobachten: Er darf nie älter als 15 Minuten werden, sonst pausiert die Automatik zeitweise.
- Handtests mit Entladen erst nach bestandener SOC-Prüfung.

## 6. Dokumentation und Auslieferung

Handbuch und Versionshistorie in vier Sprachen, CHANGELOG, RELEASE_NOTES, nächste MINOR-Version, Roadmap-Datei und Roadmap-Board (Teil A als „Wartet auf Nutzer“). Die geprüfte ELMI liegt in der Staging-Datenbank; dort wirkt die Korrektur sofort. Der separate Live-Deploy bleibt ausstehend; dort muss die Datenbankänderung zuerst laufen.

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
