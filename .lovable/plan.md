# Nullregelung der ELMI AiO 360 – Funktions- und Prüfleitfaden

Diese Übersicht beschreibt den aktuell gebauten Stand und dient als Prüfprotokoll. **Geplant ist jetzt nur eine nachvollziehbare Nullregelungs-Historie mit Anzeige und Export.** Die abweichende SOC-Zuordnung wird entsprechend deiner Entscheidung nicht verändert. Änderungen an SOC-Logik, Ist-Leistung, Zählerfrische oder Heartbeat-Rückmeldung warten auf eine separate Freigabe.

## 1. Ziel der Funktion

Die Nullregelung soll den Netzanschluss möglichst bei **0 kW** halten:

- **Netzbezug:** Der Speicher entlädt und reduziert den Bezug.
- **Einspeisung/PV-Überschuss:** Der Speicher lädt und reduziert die Einspeisung.
- **Entladen ins öffentliche Netz:** Der Algorithmus begrenzt die Entladung rechnerisch auf den Eigenverbrauch; wegen der Annahmen an Ist-Leistung und Zählerfrische ist das keine physische Garantie (siehe Restrisiken).
- **Vorzeichen des Sollwerts:** positiv = laden, negativ = entladen.
- **Vorzeichen am Referenzzähler:** positiv = Netzbezug, negativ = Einspeisung.

Die Nullregelung ist eine eigene Betriebsart und läuft unabhängig von der PV-Überschussladung der Fahrzeuge. Beim Umschalten auf „Automatik“ ersetzt sie einen vorherigen Handwert sofort durch einen neu berechneten Sollwert.

## 2. Aktuelle Einstellungen deiner ELMI

Stand der Prüfung: 09.12.2026, etwa 10:00 Uhr deutscher Zeit.

| Einstellung | Aktueller Wert |
|---|---:|
| Betriebsart | Automatik / Nullregelung |
| Zeitraum | Ganztägig, 24/7 |
| Referenzzähler | Leistung Gebäudeanschluss_Shelly Pro3EM |
| Sicherheitspuffer | 2 kW |
| Mindestleistung der Station | 5 kW |
| Mindest-Ladestand | 10 % |
| Max. Ladeleistung, Register 1074 | 10 kW |
| Max. Entladeleistung, Register 1076 | 30 kW |
| Sollwert-Umrechnung | fest 10.000 |
| Heartbeat | aktiv, Zählerwert alle 10 s |
| Heartbeat-Rückmeldung | Register 1052 |
| Netzentladung | gesperrt |

### Wichtiger Befund vor den SOC-Tests

Die Registertabelle ordnet **SOC = Register 1004** und **SOH = Register 1006** richtig zu. Das separate, für die Regelung gespeicherte SOC-Feld verweist dagegen derzeit auf **Register 1006 (SOH)**.

Deshalb gilt aktuell:

- tatsächlicher SOC aus Register 1004: **60 %**,
- SOH aus Register 1006: **100 %**,
- intern für die Regelung gespeicherter Ladestand: **100 %**.

**Sicherheitswarnung:** Die Regelung sieht dauerhaft 100 %. Dadurch kann sie bei Einspeisung nicht laden, und die 10-%-Grenze verhindert derzeit nicht zuverlässig eine Tiefentladung. Es bleibt nur der eigene Schutz der ELMI. Bis zur Korrektur sind die Tests „voller Speicher“ und „Mindest-Ladestand“ nicht aussagekräftig; Handtests mit Entladen werden ganz ausgesetzt.

## 3. Ablauf eines Regellaufs

1. Der Regler läuft **alle 3 Minuten**; beim Einschalten der Automatik erfolgt zusätzlich ein Sofortlauf.
2. Er prüft Miniserver und Sollwert-Eingang.
3. Er liest den Referenzzähler.
4. Er liest die aktuellen Leistungsgrenzen aus Register 1074 und 1076.
5. Er berücksichtigt den zuletzt erfolgreich gesendeten Speicher-Sollwert.
6. Er berechnet den neuen Sollwert und sendet ihn an den Miniserver.
7. Der Miniserver schreibt den Wert in **Register 1200**.
8. Die Karte zeigt Status, letzten erfolgreichen Sollwert, Zeitpunkt und gegebenenfalls den Sendefehler.

### Datenquellen und Frische des Referenzzählers

In dieser Reihenfolge wird gelesen:

1. frischer, exakt zugeordneter Miniserver-Snapshot: höchstens **5 Minuten** alt,
2. aktuelle Gateway-Rohwerte: höchstens **5 Minuten** alt; dabei werden nach erfolgloser exakter Suche auch plausible benachbarte Loxone-UUIDs derselben Familie verwendet,
3. historische 5-Minuten- oder Rohmesswerte: höchstens **12 Minuten** alt.

Gibt es keinen verwertbaren Wert, wird sofort **0 kW** gesendet und der Status lautet **„Kein aktueller Wert vom Referenzzähler“**. Es gibt derzeit bewusst keine Sollwert-Haltefunktion.

**Restrisiko Zähleralter:** Ein 5-Minuten-Mittelwert kann vor der letzten Sollwertänderung entstanden sein oder beide Betriebszustände mischen. Betriebstests sind deshalb nur aussagekräftig, wenn die Historie als Quelle einen frischen, exakt zugeordneten Miniserver-Snapshot ausweist.

## 4. Berechnung des Sollwerts

Zuerst wird aus dem letzten **Sollwert** geschätzt, wie hoch Bezug oder Einspeisung **ohne den Speicher** wären. Die tatsächliche Speicherleistung aus Register 1024 wird dafür derzeit nicht verwendet:

\[
P_\text{ohne Speicher} = P_\text{Referenzzähler} - P_\text{letzter Sollwert}
\]

**Restrisiko Netzentladung:** Weicht die echte Speicherleistung vom letzten Sollwert ab, kann die Schätzung falsch sein. Beispiel: letzter Sollwert −8 kW, tatsächlich 0 kW, Referenzzähler 10 kW. Die Rechnung nimmt 18 kW Grundbezug an und setzt mit 2 kW Puffer −16 kW; real wären etwa 6 kW Einspeisung möglich. Deshalb ist „Netzentladung gesperrt“ nur als Regelungsziel, nicht als garantierte physische Schutzfunktion zu verstehen.

Mit deinen aktuellen Einstellungen gilt anschließend:

### Bei Einspeisung

\[
P_\text{Soll} = +\min\left(|P_\text{ohne Speicher}| - 2\,\text{kW};\ 10\,\text{kW}\right)
\]

Ist das Ergebnis vor der Begrenzung kleiner als **5 kW**, wird **0 kW** gesendet. Ab **100 % SOC** wird nicht geladen.

### Bei Netzbezug

\[
P_\text{Soll} = -\min\left(P_\text{ohne Speicher} - 2\,\text{kW};\ 30\,\text{kW}\right)
\]

Ist das Ergebnis vor der Begrenzung kleiner als **5 kW**, wird **0 kW** gesendet. Bei **10 % SOC oder weniger** wird nicht entladen.

Durch Puffer und Mindestleistung entsteht bei deiner Konfiguration praktisch eine Ruhezone: Bei weniger als **7 kW** Bezug oder Einspeisung ohne Speicher wird normalerweise 0 kW gesendet. Genau 7 kW ergeben rechnerisch 5 kW.

### Rechenbeispiele mit letztem Sollwert 0 kW

| Netz ohne Speicher | Erwarteter Sollwert | Wert an Register 1200 |
|---:|---:|---:|
| 6 kW Bezug | 0 kW | 0 |
| 12 kW Bezug | −10 kW | −100.000 |
| 40 kW Bezug | −30 kW, Begrenzung durch 1076 | −300.000 |
| 6 kW Einspeisung | 0 kW | 0 |
| 12 kW Einspeisung | +10 kW | +100.000 |
| 20 kW Einspeisung | +10 kW, Begrenzung durch 1074 | +100.000 |

Der tatsächliche Wert kann zwischen Zählerablesung und Anzeige bereits wieder abweichen. Deshalb immer denselben Regelzeitpunkt vergleichen.

## 5. Schutz- und Sonderfälle

| Situation | Erwartetes Verhalten |
|---|---|
| Heartbeat aus und Heartbeat-Eingang zugeordnet | 0 kW, Status „Pausiert (Heartbeat aus)“ |
| Außerhalb des Zeitfensters | 0 kW, Status „Pausiert (außerhalb Zeitfenster)“ |
| Kein aktueller Referenzwert | 0 kW, Status „Kein aktueller Wert vom Referenzzähler“ |
| SOC mindestens 100 % | kein automatisches Laden |
| SOC höchstens 10 % | kein automatisches Entladen |
| SOC alt | Das Alter (`soc_updated_at`) wird derzeit nicht geprüft; selbst ein beliebig alter Wert wird verwendet |
| Register 1052 meldet offline | Sollwerte werden trotzdem weiter gesendet; die Regelung pausiert nur beim AICONO-Heartbeat-Schalter |
| Register 1074 fehlt, ist offline oder älter als 5 Minuten | automatisches Laden wird auf 0 kW begrenzt |
| Register 1076 fehlt, ist offline oder älter als 5 Minuten | automatisches Entladen wird auf 0 kW begrenzt |
| Miniserver oder Sollwert-Eingang fehlt | kein Sollwertversand, Status „Miniserver-Eingang fehlt“ |
| Sendefehler | Status „Fehler bei der Übertragung“; der letzte erfolgreiche Sollwert bleibt als „Letzter Sollwert“ gespeichert |

Der Status **„Aktiv (regelt)“** bedeutet, dass der Regellauf erfolgreich war. Er kann auch zusammen mit **0 kW** auftreten, zum Beispiel innerhalb der Ruhezone, bei vollem Speicher oder bei einer fehlenden Leistungsgrenze.

### Zeitfenster

Die Auswertung erfolgt in deutscher Ortszeit. Bei **22:00–08:00 Uhr** ist 22:00 Uhr aktiv, 03:00 Uhr aktiv und 08:00 Uhr bereits pausiert. Start gleich Ende bedeutet ganztägig.

## 6. Heartbeat und Online-Prüfung

- AICONO sendet im Zählermodus **18 Werte im 10-Sekunden-Abstand**, damit der Zeitraum bis zum nächsten 3-Minuten-Lauf abgedeckt ist.
- Die ELMI erwartet eine Änderung mindestens alle **30 Sekunden**.
- Register 1052 muss für die Online-Anzeige einen Zählerwert zurückmelden, der innerhalb der letzten **60 Sekunden** gesendet wurde; 0 gilt als offline.
- **Diese Rückmeldung pausiert die Nullregelung derzeit nicht.** Der Regler berücksichtigt nur, ob der Heartbeat in AICONO eingeschaltet ist.
- Beim Ausschalten wird der Heartbeat-Eingang sofort und nach weiteren 3 Sekunden erneut auf 0 gesetzt.
- Ein kurzzeitiger Verbindungsfehler wird nach **500 ms** wiederholt.
- Eine sichtbare Heartbeat-Warnung entsteht erst nach **zwei aufeinanderfolgenden fehlgeschlagenen Takten**; ein erfolgreicher Takt setzt die Fehlerzählung zurück.

## 7. Handbetrieb

- Das Umschalten auf **„Manuell“** stoppt die Automatik und sendet zunächst **0 kW**.
- Ein selbst gesendeter Wert schaltet die Automatik ebenfalls aus und bleibt bis zum nächsten Handwert oder bis zur Rückkehr zur Automatik bestehen.
- Positives Laden wird durch Register 1074 begrenzt.
- Manuelles Entladen wird durch Register 1076 und den aktuellen Netzbezug ohne Speicher begrenzt; bei Einspeisung oder fehlendem Zählerwert ist Entladen nicht erlaubt.
- Im Handbetrieb werden weder die 5-kW-Mindestleistung noch die SOC-Grenzen der Automatik angewendet. Deshalb Handsollwerte nur kontrolliert und im sicheren Betriebsbereich testen.

## 8. Empfohlene Prüfreihenfolge

1. **Grunddaten:** Referenzzähler samt Quelle und Alter, 1074, 1076, SOC/SOH samt `soc_updated_at`, Heartbeat und letzten Sollwert notieren.
2. **Automatik nachweisen:** Nach der Umstellung auf „Manuell“ und zurück auf „Automatik“ müssen zwei aufeinanderfolgende Historieneinträge zuerst den manuellen Neutralwert und danach den Sofortlauf mit Berechnung, Sendewert und Status zeigen. Diesen Test bis zur SOC-Korrektur nicht mit Entladen durchführen.
3. **Skalierung nachweisen:** Im Historieneintrag „Sollwert × 10.000 = gesendeter Rohwert“ prüfen und die später ergänzte Rückmeldung 1078 samt Übereinstimmung kontrollieren. Beispiel: −26,8 kW → −268.000.
4. **Entladen:** Bis zur SOC-Korrektur nicht gezielt auslösen. Später bei mehr als 7 kW Bezug ohne Speicher prüfen, ob der Sollwert negativ ist und der Netzbezug im folgenden Messwert sinkt.
5. **Laden:** Wegen des internen SOC von 100 % derzeit nicht als Funktionsnachweis werten. Nach Korrektur bei mehr als 7 kW Einspeisung und SOC unter 100 % positiven Sollwert und sinkende Einspeisung erwarten.
6. **Leistungsgrenzen:** Prüfen, ob der Sollwert betragsmäßig nie über den frischen Werten aus 1074 beziehungsweise 1076 liegt.
7. **Ruhezone:** Unter 7 kW Abweichung ohne Speicher sollte 0 kW gesendet werden.
8. **Zeitfenster:** Nur im Wartungsbetrieb testen; außerhalb müssen 0 kW und der entsprechende Status erscheinen. Danach 24/7 wiederherstellen.
9. **Heartbeat:** Beim Ausschalten 0 kW beziehungsweise „Pausiert (Heartbeat aus)“ prüfen. Zusätzlich 1052 genau über den Übergang zwischen zwei 3-Minuten-Läufen beobachten; die Pause zwischen letztem und erstem Zählerwert muss unter 30 s bleiben.
10. **Datenausfall/Sendefehler:** Nur in einer Testumgebung oder kontrollierten Wartungssituation auslösen; keinen produktiven Referenzzähler gefährden.

## 9. Protokoll für jeden Test

Je Regellauf notieren:

- Datum und deutsche Uhrzeit,
- Referenzzähler in kW,
- letzter Sollwert vor dem Lauf in kW,
- SOC aus 1004, intern verwendeter Ladestand und Alter des SOC-Werts,
- Werte aus 1074 und 1076,
- berechneter und tatsächlich angezeigter neuer Sollwert,
- Rückmeldung 1078 nach der Loxone-Aktualisierung,
- Status und gegebenenfalls Fehlertext,
- Referenzzähler nach dem Eingriff.

**Wichtig für die Auswertung:** Die Nullregelung schreibt derzeit keine eigene Historie in das PV-Überschussprotokoll. Genau diese Lücke wird mit der folgenden Umsetzung geschlossen.

## 10. Umsetzung: Nullregelungs-Historie

### Protokollierung je Regellauf

Eine neue, tenant-isolierte Historie speichert auch Neutral-, Pausen- und Fehlerläufe:

- Zeitpunkt, Speicher und Status,
- Referenzwert, Datenquelle, Messzeitpunkt und Alter,
- vorheriger und berechneter Sollwert in kW,
- tatsächlich gesendeter Rohwert für Register 1200,
- tatsächliche Wechselrichterleistung aus 1024 als Diagnosewert, ohne sie vorerst in die Regelung einzuspeisen,
- Lade-/Entladegrenzen aus 1074/1076,
- verwendeter SOC und `soc_updated_at`,
- Heartbeat-Schalter, 1052-Rückmeldung und deren Messzeitpunkt,
- Sendefehler.

Bei einem späteren Loxone-Snapshot wird die Rückmeldung **1078** dem passenden offenen Historieneintrag ergänzt. Die Anzeige unterscheidet „bestätigt“, „abweichend“ und „noch keine Rückmeldung“; ein alter oder nicht eindeutig zuordenbarer Wert wird nicht als Bestätigung dargestellt.

### Anzeige und Export

Im Reiter **Energiemanagement** entsteht unter der Speicher-Karte der Bereich **„Nullregelung-Verlauf“** mit den letzten 50 Läufen, Detailansicht je Lauf und CSV-Export. Alle Zahlen und Zeitpunkte folgen dem deutschen Format beziehungsweise Europe/Berlin. Damit lassen sich insbesondere Automatik-Umschaltung und Sollwertskalierung ohne manuelle Parallelnotizen prüfen.

### Datenschutz und Betrieb

- Mandanten lesen nur eigene Historien über strikte Tenant-RLS; Schreibzugriffe bleiben ausschließlich serverseitig.
- Idempotente Migration inklusive Tabellenrechten, Indizes und täglicher Löschung von Einträgen älter als 90 Tage.
- Keine Änderung der bestehenden Regel-, PV-Überschuss- oder Handwertlogik in diesem Auftrag.

### Absicherung und Dokumentation

- Tests für Berechnungsprotokoll, Sendefehler, 1078-Zuordnung, Tenant-Trennung, Aufbewahrung und CSV-Werte.
- Angemeldete Browserprüfung an der ELMI über mindestens einen 3-Minuten-Übergang; keine gezielte Entladung oder produktive Störung.
- Benutzerhandbuch und Versionshistorie in vier Sprachen, CHANGELOG, RELEASE_NOTES, nächste MINOR-Version sowie Roadmap-Datei und Roadmap-Board.
- Der separate Live-/Hetzner-Deploy bleibt ein eigener, noch ausstehender Schritt.

## Technische Grundlage

Geprüft wurden die aktuelle Regelung in `_shared/zeroGrid.ts`, `_shared/elmiAio.ts`, `_shared/meterPower.ts`, `_shared/elmiRegisterSettings.ts`, `storage-control`, `storageHeartbeat.ts`, der 3-Minuten-Scheduler und die Speicher-Karte. Die vorhandenen Rechen- und Sicherheitstests bestätigen die oben genannten Grundregeln; die Datenbankwerte und aktuellen Loxone-Rückmeldungen deiner ELMI wurden zusätzlich gegengeprüft.
