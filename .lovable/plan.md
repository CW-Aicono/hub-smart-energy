# Nullregelung der ELMI AiO 360 – Funktions- und Prüfleitfaden

**Geplant ist nur eine nachvollziehbare Nullregelungs-Historie mit Anzeige und Export.** Die SOC-Zuordnung und das Regelverhalten bleiben unverändert. Korrekturen an SOC-Logik, Ist-Leistung, Zählerfrische oder Heartbeat-Rückmeldung warten auf eine separate Freigabe.

## 1. Ziel und Vorzeichen

Die Nullregelung soll den Netzanschluss möglichst bei **0 kW** halten: Bei Netzbezug entlädt der Speicher, bei Einspeisung lädt er. Positive Sollwerte bedeuten Laden, negative Entladen. Beim Referenzzähler bedeuten positive Werte Bezug und negative Einspeisung. Die Betriebsart läuft unabhängig von der Fahrzeug-PV-Überschussladung und ersetzt beim Aktivieren sofort einen Handsollwert.

## 2. Aktuelle ELMI-Einstellungen

Stand: 09.12.2026, etwa 10:00 Uhr deutscher Zeit.

| Einstellung | Wert |
|---|---:|
| Betriebsart / Zeitraum | Automatik / 24/7 |
| Referenzzähler | Leistung Gebäudeanschluss_Shelly Pro3EM |
| Sicherheitspuffer / Mindestleistung | 2 kW / 5 kW |
| Mindest-Ladestand | 10 % |
| Ladegrenze 1074 / Entladegrenze 1076 | 10 kW / 30 kW |
| Sollwertfaktor | fest 10.000 |
| Heartbeat | aktiv, Zähler alle 10 s; Rückmeldung 1052 |
| Netzentladung | rechnerisch begrenzt; Restrisiko siehe unten |

### Sicherheitswarnung SOC/SOH

Register 1004 (SOC) und 1006 (SOH) sind in der Registertabelle richtig zugeordnet. Das separate SOC-Feld der Regelung verweist jedoch auf **1006 (SOH)**. Aktuell betragen der echte SOC **60 %**, der SOH **100 %** und der intern verwendete SOC **100 %**.

Dadurch kann die Automatik bei Einspeisung nicht laden, und die 10-%-Grenze schützt derzeit nicht zuverlässig vor Tiefentladung. Es bleibt nur der eigene ELMI-Schutz. SOC-Tests sind nicht aussagekräftig; **Handtests mit Entladen werden bis zur Korrektur ausgesetzt.**

## 3. Regellauf und Referenzdaten

Der Regler läuft **alle 3 Minuten** und beim Einschalten der Automatik sofort. Er liest Referenzzähler und 1074/1076, berücksichtigt den letzten erfolgreichen Sollwert und sendet den neuen Wert über den Miniserver an **Register 1200**.

Referenzquellen in dieser Reihenfolge:

1. exakt zugeordneter Miniserver-Snapshot, höchstens **5 Minuten** alt,
2. Gateway-Rohwerte, höchstens **5 Minuten** alt; nach erfolgloser exakter Suche auch plausible benachbarte Loxone-UUIDs,
3. 5-Minuten- oder Rohhistorie, höchstens **12 Minuten** alt.

Ohne verwertbaren Wert werden sofort **0 kW** gesendet; es gibt keine Sollwert-Haltefunktion. Ein alter Mittelwert kann vor der letzten Sollwertänderung entstanden sein oder beide Zustände mischen. Betriebstests sind nur aussagekräftig, wenn die Historie einen frischen, exakt zugeordneten Snapshot ausweist.

## 4. Berechnung und Erwartungswerte

Die Regelung schätzt den Netzwert ohne Speicher aus dem letzten **Sollwert**, nicht aus der tatsächlichen Speicherleistung 1024:

\[
P_\text{ohne Speicher}=P_\text{Referenz}-P_\text{letzter Sollwert}
\]

Bei Einspeisung wird \( +\min(|P_\text{ohne Speicher}|-2\,\text{kW};10\,\text{kW}) \) geladen, bei Bezug \( -\min(P_\text{ohne Speicher}-2\,\text{kW};30\,\text{kW}) \) entladen. Ergibt die Rechnung weniger als **5 kW**, wird 0 gesendet. Mit Puffer und Mindestleistung liegt die praktische Ruhezone daher unter **7 kW**; genau 7 kW ergeben 5 kW.

Beispiele mit letztem Sollwert 0 kW:

| Netz ohne Speicher | Sollwert | Rohwert an 1200 |
|---:|---:|---:|
| 6 kW Bezug / Einspeisung | 0 kW | 0 |
| 12 kW Bezug | −10 kW | −100.000 |
| 40 kW Bezug | −30 kW durch 1076 | −300.000 |
| 12 kW Einspeisung | +10 kW | +100.000 |
| 20 kW Einspeisung | +10 kW durch 1074 | +100.000 |

**Restrisiko Netzentladung:** Liefert der Speicher abweichend vom Sollwert, kann die Schätzung falsch sein. Beispiel: Sollwert −8 kW, tatsächlich 0 kW, Referenz 10 kW Bezug. Die Regelung nimmt 18 kW Grundbezug an und setzt −16 kW; real wären etwa 6 kW Einspeisung möglich. Die Sperre ist deshalb kein garantierter physischer Schutz.

## 5. Schutz- und Sonderfälle

| Situation | Aktuelles Verhalten |
|---|---|
| Heartbeat in AICONO aus | 0 kW, „Pausiert (Heartbeat aus)“ |
| Außerhalb Zeitfenster | 0 kW, entsprechender Pausenstatus |
| Kein Referenzwert | 0 kW, „Kein aktueller Wert vom Referenzzähler“ |
| SOC mindestens 100 % / höchstens 10 % | kein Laden / kein Entladen |
| SOC alt | `soc_updated_at` wird nicht geprüft |
| 1052 meldet offline | Sollwerte werden trotzdem gesendet |
| 1074 oder 1076 fehlt/offline/über 5 min alt | betroffene Richtung wird auf 0 kW begrenzt |
| Miniserver/Sollwert-Eingang fehlt | kein Versand, Konfigurationsfehler |
| Sendefehler | Fehlerstatus; letzter erfolgreicher Sollwert bleibt gespeichert |

„Aktiv (regelt)“ kann auch mit 0 kW erscheinen, etwa in der Ruhezone oder bei fehlender Grenze. Zeitfenster verwenden Europe/Berlin; bei 22:00–08:00 ist 08:00 bereits pausiert, Start gleich Ende bedeutet ganztägig.

## 6. Heartbeat und Handbetrieb

AICONO sendet 18 Zählerwerte im 10-s-Abstand je 3-Minuten-Lauf. 1052 steuert derzeit nur die Online-Anzeige, nicht die Regelpause. Beim Ausschalten geht der Eingang sofort und nach 3 s erneut auf 0. Kurze Verbindungsfehler werden nach 500 ms wiederholt; eine Warnung erscheint erst nach zwei aufeinanderfolgenden Fehlern.

„Manuell“ stoppt die Automatik und sendet 0 kW. Handwerte schalten die Automatik ebenfalls aus. Laden wird durch 1074, Entladen durch 1076 und den geschätzten Netzbezug begrenzt; bei Einspeisung oder fehlendem Zählerwert ist manuelles Entladen gesperrt. **Mindestleistung und SOC-Grenzen gelten im Handbetrieb nicht.**

## 7. Empfohlene Prüfreihenfolge

1. **Grunddaten:** Referenzquelle/-alter, 1074/1076, SOC/SOH samt `soc_updated_at`, Heartbeat und letzten Sollwert prüfen.
2. **Automatik:** Der Moduswechsel „Manuell → Automatik“ muss den manuellen Neutralwert und danach den Sofortlauf mit Berechnung, Sendewert und Status protokollieren. Bis zur SOC-Korrektur nicht mit Entladen testen.
3. **Skalierung:** „Sollwert × 10.000 = Rohwert“ und spätere 1078-Rückmeldung vergleichen; Beispiel −26,8 kW → −268.000.
4. **Regelrichtung:** Entladen bis zur SOC-Korrektur nicht auslösen; Laden ist wegen intern 100 % derzeit kein gültiger Nachweis. Später bei über 7 kW Bezug/Einspeisung negatives/positives Vorzeichen und entsprechende Netzreaktion erwarten.
5. **Grenzen/Ruhezone:** Sollwert darf 1074/1076 nie überschreiten; unter 7 kW Abweichung ohne Speicher sind 0 kW zu erwarten.
6. **Sonderfälle:** Zeitfenster und Heartbeat nur im Wartungsbetrieb testen und danach zurücksetzen. 1052 über einen 3-Minuten-Übergang beobachten; die Heartbeat-Pause muss unter 30 s bleiben. Daten- oder Sendeausfall nur kontrolliert, niemals durch gefährdende produktive Eingriffe testen.

## 8. Umsetzung: Nullregelungs-Historie

### Protokollierung

Eine neue, tenant-isolierte Historie speichert jeden Regellauf sowie Moduswechsel und Handbefehle, einschließlich Neutral-, Pausen- und Fehlerfällen. Der Eintrag erfolgt erst nach dem Sollwertversand; ein Schreibfehler wird nur protokolliert und verändert weder Sollwert noch Heartbeat-Ablauf. Dafür gibt es einen eigenen Test. Erfasst werden:

- Zeitpunkt, Speicher und Status,
- Referenzwert, Quelle, Messzeitpunkt und Alter,
- vorheriger und berechneter Sollwert sowie gesendeter Rohwert für 1200,
- Ist-Wechselrichterleistung 1024 nur als Diagnosewert,
- Grenzen 1074/1076, verwendeter SOC und `soc_updated_at`,
- Heartbeat-Schalter, 1052-Wert und Messzeitpunkt,
- Sendefehler.

Ein späterer Loxone-Snapshot ergänzt **1078** am zeitlich und wertemäßig eindeutig passenden Eintrag. Die Anzeige unterscheidet „bestätigt“, „abweichend“ und „keine eindeutige Rückmeldung“; alte oder mehrdeutige Werte gelten nicht als Bestätigung.

### Anzeige und Export

Im Reiter **Energiemanagement** entsteht **„Nullregelung-Verlauf“** mit Datumsfilter, zunächst den letzten 50 Läufen, Details und CSV-Export für den gewählten Zeitraum. Zahlen erscheinen im deutschen Format, Zeiten in Europe/Berlin. Damit sind auch Langzeitprüfungen, Automatik-Umschaltung und Skalierung ohne Parallelnotizen möglich.

### Technik und Betrieb

- Idempotente Migration mit Indizes, Tabellenrechten und strikter Tenant-RLS; Schreiben ausschließlich serverseitig.
- Lesen und CSV-Export laufen über eine autorisierte Funktion, die den Tenant aus der Sitzung ableitet; `safeCell` verhindert CSV-Formel-Einschleusung.
- Tägliche Löschung von Einträgen älter als 90 Tage als reine SQL-Aufgabe in pg_cron.
- Eine gemeinsame Resolver-Funktion liefert Wert, Quelle und Messzeitpunkt; die bisherige Funktion bleibt ein Wrapper. Ein Test beweist, dass Regelung und Historie denselben kW-Wert verwenden.
- Keine Änderung der Regel-, PV-Überschuss- oder Handwertlogik.

### Absicherung und Dokumentation

- Tests für Lauf-/Modusprotokolle, nicht störende Historienfehler, Resolver-Gleichheit, Sendefehler, eindeutige 1078-Zuordnung, Tenant-Trennung, Aufbewahrung und CSV-Schutz.
- Angemeldete Browserprüfung an der ELMI über mindestens einen 3-Minuten-Übergang; keine gezielte Entladung oder produktive Störung.
- Handbuch und Versionshistorie in vier Sprachen, CHANGELOG, RELEASE_NOTES, nächste MINOR-Version sowie Roadmap-Datei und Roadmap-Board.
- Der separate Live-/Hetzner-Deploy bleibt ausstehend.

Technische Grundlage sind die aktuell gelesenen Regel-, Sende- und Anzeigedateien, vorhandene Tests sowie die geprüften Datenbank- und Loxone-Werte deiner ELMI.
