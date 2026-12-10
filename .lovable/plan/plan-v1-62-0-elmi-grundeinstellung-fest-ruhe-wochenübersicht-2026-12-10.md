# Plan v1.62.0 – ELMI: Grundeinstellung fest „Ruhe“, Wochenübersicht, einstellbare Mindestleistung, Sollwert-Rückmeldung

## Ziel

Vier Punkte am Reiter „Energiemanagement“ der ELMI (Modbus):

1. Das Feld „Grundeinstellung“ verschwindet. Außerhalb der Zeitfenster gilt immer „Ruhe“.
2. Neben der Tagesübersicht gibt es eine Wochenübersicht, in der Lücken sofort auffallen.
3. Die Mindestleistung (bisher fest 5 kW) wird je Station einstellbar, ab 2 kW.
4. Die Anzeige „keine eindeutige Rückmeldung“ im Regelverlauf wird behoben.

## 1. Grundeinstellung ausblenden, immer „Ruhe“

- Bei Stationen mit Speicher entfällt das Auswahlfeld. Alles, was nicht in einem Zeitfenster liegt, ist „Ruhe“ (0 kW, kein Laden, kein Entladen).
- Der Hinweistext über dem Wochenplan sagt das ausdrücklich: „Außerhalb der Zeitfenster ruht die Station.“
- Der Server lehnt für ELMI-Stationen mit Speicher jede andere Grundeinstellung ab. Oberfläche und Server haben damit dieselbe Regel.
- Bestand: Deine ELMI steht bereits auf „Ruhe“, dort ändert sich nichts. Die zweite ELMI in Staging steht auf „Nullregelung durchgehend“ ohne Zeitfenster.
- Umwandlung einer anderen Grundeinstellung: Je Wochentag werden nur die **nicht belegten** Zeiten mit der bisherigen Grundeinstellung gefüllt. Bestehende Zeitfenster bleiben unverändert, es wird nichts darübergelegt. Fenster über Mitternacht zählen dabei wie im Regler zu ihrem Starttag. Danach steht die Grundeinstellung auf „Ruhe“. Das Verhalten ist in jeder Minute der Woche gleich wie vorher und im Wochenplan sichtbar.
- Ergibt das Füllen mehr Zeitfenster, als der Plan erlaubt, wandelt die Übernahme diese Station nicht um; sie regelt unverändert weiter. Im Bereich „Energiemanagement Speicher“ steht dann ein sichtbarer Hinweis: „Außerhalb der Zeitfenster gilt bei dieser Station weiterhin: <Betriebsart>. Bitte die Lücken im Wochenplan mit Zeitfenstern füllen; mit dem nächsten Speichern gilt dort Ruhe.“ Die Wochenübersicht zeigt diese Zeiten in der Farbe der weiter geltenden Betriebsart, nicht als Ruhe.
- Stationen ohne Speicher: Dort gibt es „Ruhe“ nicht, weil die Station dann keinen Netzstrom bekäme und kein Fahrzeug laden könnte. Für sie bleibt die Auswahl (PV-Überschuss / maximal verfügbare Netzleistung) bestehen. Wenn du auch dort etwas anderes möchtest, sag es mir.
- Die älteren Speicher anderer Hersteller nutzen die bisherige Karte und bleiben unverändert.

## 2. Wochenübersicht und Tagesübersicht

Zwei Diagramme untereinander im Bereich „Energiemanagement Speicher“:

```text
Wochenübersicht
24 ┬────┬────┬────┬────┬────┬────┬────┐
   │ N  │ N  │ N  │ N  │ N  │░░░░│░░░░│   N = Nullregelung
18 │────│────│────│────│────│░░░░│░░░░│   L = Batterie laden
   │ L  │ L  │ L  │ L  │ L  │ PV │ PV │   PV = PV-Überschuss
12 │    │    │    │    │    │    │    │   ░ = Ruhe (nichts eingestellt)
   │────│────│────│────│────│────│────│
 6 │ N  │ N  │ N  │ N  │ N  │░░░░│░░░░│
 0 ┴────┴────┴────┴────┴────┴────┴────┘
     Mo  [Di]  Mi   Do   Fr   Sa   So      [ ] = ausgewählter Tag

Tagesübersicht – Dienstag
Nullregelung    ████░░░░░░░░░░░░░░░░████
Batterie laden  ░░░░████████████████░░░░
PV-Überschuss   ░░░░░░░░░░░░░░░░░░░░░░░░
                0     6     12    18    24
```

- **Wochenübersicht:** sieben Säulen (Mo–So), links die Uhrzeit 0–24 Uhr. Jede Betriebsart hat ihre Farbe wie in der Tagesübersicht. „Ruhe“ wird schraffiert grau gezeigt, damit uneingestellte Zeiten auffallen.
- **Tagesübersicht:** zeigt beim Öffnen den heutigen Tag. Ein Klick auf eine Säule (oder die Tasten Mo–So) wählt einen anderen Tag; die Überschrift nennt ihn. „Heute“ bleibt in der Wochenübersicht markiert, die Jetzt-Linie erscheint nur beim heutigen Tag.
- Beide Diagramme zeigen den Stand des Formulars, also auch noch nicht gespeicherte Änderungen. So siehst du Lücken, bevor du speicherst.
- Ein Zeitfenster über Mitternacht erscheint am Folgetag mit seinem zweiten Teil, wie es der Regler auch rechnet.
- Unter der Wochenübersicht steht je Tag die Summe der Ruhe-Stunden (z. B. „Sa: 8 h Ruhe“), wenn es welche gibt.
- Auf dem Handy bleiben die sieben Säulen nebeneinander, nur schmaler; die Legende rutscht darunter.
- Meine Empfehlung ist die Säulenform und nicht das Liniendiagramm: Betriebsarten sind Zustände ohne Zwischenwerte, und Lücken sind als Fläche leichter zu erkennen.

## 3. Mindestleistung je Station einstellbar (ab 2 kW)

- Neues Feld „Mindestleistung der Station (kW)“ im Bereich „Energiemanagement Speicher“, Pflichtangabe. Der Wert gilt fürs Laden und fürs Entladen.
- Erlaubter Bereich: 2 kW bis zum **kleineren der beiden Werte aus Register 1074 und 1076**. Diese Register spiegeln, was in der ELMI eingestellt ist. Läge die Mindestleistung über 1076, könnte die Nullregelung nie entladen.
- Fehlen 1074/1076, sind sie älter als 5 Minuten oder offline:
  - Das Speichern wird nicht gesperrt, die Obergrenze wird dann nicht geprüft.
  - Am Feld steht: „Grenzen der ELMI derzeit nicht verfügbar, Obergrenze nicht geprüft.“
  - Im Regler bleibt alles wie bisher: Fehlt eine Grenze, sendet er in dieser Richtung 0 kW.
- Werden die Grenzen in der ELMI später verkleinert, sodass die Mindestleistung über 1074 oder 1076 liegt:
  - Warnung im Bereich „Energiemanagement Speicher“ und im Regelverlauf.
  - Der Regler sendet in der betroffenen Richtung 0 kW und nie einen Wert über der Grenze.
- Hinweis direkt am Feld: „Die ELMI hat intern einen eigenen festen Mindestwert. Steht dort 5 kW, lädt und entlädt sie erst ab 5 kW – auch wenn hier weniger eingetragen ist. Bitte beide Werte gleich einstellen. 2 kW ist der kleinste Wert in AICONO und in der ELMI.“
- Der Wert gilt überall, wo bisher fest 5 kW stand:
  - Nullregelung: Laden und Entladen erst ab der Mindestleistung.
  - Batterie laden mit fester Leistung: Leistung mindestens die Mindestleistung.
  - PV-Überschuss: „Mindest-Überschuss für Start“ mindestens die Mindestleistung; Weiterladen, solange der Überschuss mindestens die Mindestleistung beträgt.
- **Meldet die ELMI ihren internen Mindestwert per Register? Nein.** Geprüft im Protokolldokument v1.4 und in der Registerliste: Es gibt kein Register dafür. Die Regel „keinen kleineren AICONO-Wert zulassen“ lässt sich deshalb nicht technisch erzwingen.
- Laut Protokolldokument verwirft die ELMI zu kleine Werte nicht, sie hebt sie auf ihren Mindestwert an („All values between 0 and 5 kW will be set to 5 kW“). Bei AICONO 2 kW und ELMI 5 kW würde sie bei −3 kW mit 5 kW entladen, also 2 kW ins Netz abgeben. Deshalb zwei Pflichtteile:
  - **Bestätigung beim Speichern:** Wird eine Mindestleistung unter 5 kW gespeichert, muss das Häkchen „In der ELMI ist derselbe Wert eingestellt“ gesetzt sein. Ohne Häkchen lehnen Oberfläche und Server das Speichern ab. Die Bestätigung steht mit Nutzer, Zeitpunkt und Wert im Audit-Protokoll. Sie wird bei jeder Änderung des Werts unter 5 kW neu verlangt.
  - **Hinweise im Regelverlauf:** Nach jedem gesendeten Sollwert vergleicht AICONO die gemessene Stationsleistung (1070 Bezug, 1072 Abgabe) aus der nächsten Miniserver-Lieferung mit dem Sollwert.
    - „Station hat nicht reagiert“: Sollwert ab der Mindestleistung gesendet, Messung unter 30 % davon.
    - „Station weicht ab“: Messung deutlich über dem Sollwert (mehr als 1 kW und mehr als 20 %). Liegt der Sollwert unter 5 kW, nennt der Hinweis den internen Mindestwert der ELMI als wahrscheinliche Ursache.
    - Beide Hinweise stehen als Markierung in der Zeile und im aufgeklappten Eintrag mit Sollwert und Messwert. Ein einzelner Hinweis ändert die Regelung nicht.
  - **Schutz bei wiederholter Abweichung beim Entladen:** Folgen zwei „Station weicht ab“ in Richtung Entladen direkt aufeinander, beide mit Sollwert unter 5 kW, rechnet der Regler für diese Station ab dann mit 5 kW Mindestleistung. Das gilt, bis die Mindestleistung neu gespeichert und bestätigt wird. Der eingetragene Wert bleibt sichtbar; daneben steht „Regler nutzt 5 kW, bis die Mindestleistung neu bestätigt ist“. Im Regelverlauf steht der Hinweis an dem Lauf, der den Schutz ausgelöst hat, und an jedem Lauf, in dem er gilt.
  - Dieser Schutz ist die **einzige Stelle**, an der der Regelverlauf die Regelung beeinflusst. Kann der Regelverlauf nicht gelesen werden, läuft der Regler normal weiter und der Schutz behält seinen bisherigen Zustand: Er wird dann weder ausgelöst noch aufgehoben.
- Unverändert: Im Handbetrieb gilt die Mindestleistung nicht. Akkuschutz, Leistungsbegrenzung und Sicherungen hängen nicht von diesem Wert ab.
- Bestand: Alle Stationen behalten 5 kW, bis du den Wert änderst. Die Änderung wird im Audit-Protokoll mit Alt/Neu festgehalten.
- Die Texte „mindestens 5“ in Feldern und Hinweisen nennen künftig den eingestellten Wert.

## 4. „Keine eindeutige Rückmeldung“ im Regelverlauf

Was ich in den Daten deiner ELMI gefunden habe:

- Die Spalte zeigt nicht den Heartbeat, sondern die **Rückmeldung des Sollwerts** (Register 1078). Der Heartbeat selbst ist davon nicht betroffen.
- In den letzten 24 Stunden blieben 45 von 404 Einträgen ohne Rückmeldung. Die Sollwerte wurden trotzdem gesendet und übernommen: Der jeweils nächste Eintrag startet vom gesendeten Wert.
- Ursache bei drei der vier Einträge im Screenshot (06:00:04, 06:06:02, 06:08:05): Die Rückmeldung kommt mit der Miniserver-Lieferung, etwa alle 2 Minuten, und wird nur dem jeweils **jüngsten** Eintrag zugeordnet. Folgt innerhalb einer Minute ein weiterer Lauf (Sofort-Regellauf), ist der ältere Eintrag nicht mehr der jüngste und bleibt für immer offen.
- Der vierte Eintrag (06:12:01) hat eine andere, jetzt bestätigte Ursache: siehe „Ergebnis der Vorprüfung“.

Geplante Korrektur:

- Jede Lieferung wird dem Eintrag zugeordnet, dessen Sollwert zum Zeitpunkt der Lieferung tatsächlich galt (zuletzt gesendet, mindestens 30 Sekunden vorher), nicht nur dem jüngsten.
- Wurde ein Sollwert durch einen neuen ersetzt, bevor eine verwertbare Lieferung kam, heißt der Status „ersetzt vor Rückmeldung“ (neutral, grau). Das gilt auch für den Fall 06:12:01. „Keine eindeutige Rückmeldung“ bleibt für echte Fälle: Es kam keine Lieferung oder der Sensor war nicht erreichbar.
- Die Spaltenüberschrift heißt „Rückmeldung Sollwert (1078)“, damit sie nicht mit dem Heartbeat verwechselt wird.
- Die Zuordnung der Rückmeldung ändert die Regelung nicht. Die einzige Ausnahme vom Grundsatz „der Regelverlauf beeinflusst die Regelung nicht“ ist der Schutz bei wiederholter Abweichung aus Punkt 3.

## Bestätigte Fakten zur ELMI

- Register 1074 (maximale Ladeleistung) und 1076 (maximale Entladeleistung) spiegeln die in der ELMI eingestellten Werte und können sich ändern, wenn sie dort umgestellt werden. Aktuell meldet deine Station 30 kW und 50 kW; die früheren 10 kW waren ein damaliger Wert.
- Dein Wochenplan steht aktuell auf: Batterie laden 10:00–22:00 Uhr mit „maximal verfügbar“ und Ziel 90 %, Nullregelung 22:00–10:00 Uhr.

## Ergebnis der Vorprüfung

**Eintrag 06:12:01 ohne Rückmeldung – Ursache bestätigt.** Zwischen diesem Lauf und dem nächsten (06:15:03) kam nur eine Miniserver-Lieferung, um 06:12:06, also 5 Sekunden nach dem Senden. Lieferungen in den ersten 30 Sekunden zählen nicht, weil die Station den neuen Wert dann noch nicht sicher zurückmeldet. Die Lieferung um 06:14 Uhr ist ausgefallen; die nächste kam erst um 06:16:04 und gehörte schon zum folgenden Sollwert. Es lag also kein Fehler der Station vor.

**Register 1072 (Abgabe) – bestätigt.** In 12 Entlade-Läufen heute zwischen 06:18 und 06:48 Uhr:

| | Wert |
|---|---|
| Gesendeter Sollwert | −5,6 bis −6,7 kW |
| Gemessene Abgabe (1072) | 5,4 bis 6,7 kW |
| Größte Abweichung vom zuvor gesendeten Sollwert | 0,3 kW |
| Wechselrichter-Leistung (1024) | −5,4 bis −6,7 kW, gleiche Richtung |
| Hausanschluss | sank von rund 8 kW auf rund 1 kW (Sicherheitsabstand 1 kW) |

Während des Entladens meldete 1070 keinen Bezug. Der Betrag von 1072 stimmt damit; AICONO wertet ihn immer als Abgabe, das Vorzeichen des Rohwerts wird nicht gebraucht. Der Hinweis „Station hat nicht reagiert / weicht ab“ kann deshalb von Anfang an auch für das Entladen gelten.

**Folge für die Nullregelung (von dir freigegeben):** Der Regler rechnet beim Entladen bisher mit dem letzten Sollwert. Mit dieser Bestätigung wird auch das Entladen auf die gemessene Stationsleistung umgestellt, mit Test.

## Reihenfolge der Umsetzung

1. Erledigt und gemeldet: Ursache des Eintrags 06:12:01 und Prüfung von Register 1072 (siehe „Ergebnis der Vorprüfung“).
2. Regeln mit Tests: Mindestleistung (2 kW bis min(1074, 1076), Bestätigung unter 5 kW, Wirkung in Nullregelung, Batterie laden, PV), Grundeinstellung „Ruhe“, Zuordnung der Rückmeldung.
3. Datenbankänderung (wiederholbar): Speichern der Mindestleistung mit Audit, bei ELMI mit anderer Grundeinstellung Lücken füllen statt Grundeinstellung, neuer Rückmelde-Status, Reaktion der Station je Eintrag.
4. Oberfläche: Feld ausblenden, Mindestleistung mit Hinweis, Wochenübersicht mit wählbarem Tag.
5. Server-Funktionen in Staging bereitstellen, danach Prüfung an deiner ELMI.
6. Handbuch (4 Sprachen), Changelog, Versionshinweise, Version 1.62.0, Roadmap.

## Kontrolle

- Tests: Mindestleistung 1,9 kW wird abgelehnt, 2 kW angenommen, Wert über dem kleineren aus 1074 und 1076 abgelehnt; fehlende, alte oder offline gemeldete Grenzen sperren nicht und zeigen den Hinweis; 1074 oder 1076 später kleiner als die Mindestleistung: die betroffene Richtung sendet 0 kW, mit Warnung; Nullregelung mit 3 kW Bedarf sendet bei Mindestleistung 2 kW einen Wert und bei 5 kW 0; PV lädt weiter ab der Mindestleistung; andere Grundeinstellung als „Ruhe“ wird für ELMI mit Speicher abgelehnt; Umwandlung ergibt in jeder Minute der Woche dieselbe Betriebsart wie vorher – geprüft ohne Fenster, mit bestehenden Fenstern, mit einem Fenster über Mitternacht und mit Fenstern nur an einzelnen Wochentagen, und in TypeScript wie in der Datenbank; bestehende Fenster bleiben unverändert; Hinweise „Station hat nicht reagiert“ und „Station weicht ab“ werden je Richtung erzeugt, ein einzelner ändert den gesendeten Sollwert nicht; zwei aufeinanderfolgende Abweichungen beim Entladen mit Sollwert unter 5 kW heben die wirksame Mindestleistung auf 5 kW, eine einzelne oder unterbrochene Folge nicht, eine neue Bestätigung hebt den Schutz auf; ist der Regelverlauf nicht lesbar, sendet der Regler denselben Sollwert wie sonst und der Zustand des Schutzes bleibt unverändert (einmal mit aktivem, einmal mit inaktivem Schutz geprüft); Mindestleistung unter 5 kW ohne Bestätigung wird in Oberfläche und Server abgelehnt, mit Bestätigung gespeichert und auditiert; nicht umgewandelte Station zeigt den Hinweis mit ihrer Grundeinstellung; Rückmeldung wird dem richtigen Eintrag zugeordnet, auch bei Sofort-Regellauf direkt danach.
- Browser, Desktop und Handy: Feld „Grundeinstellung“ fehlt; Wochenübersicht zeigt deinen Plan mit Ruhe-Lücken; Klick auf einen Tag wechselt die Tagesübersicht; Mindestleistung unter 2 sperrt das Speichern.
- An deiner ELMI: einen Tag Regelverlauf beobachten, Anteil „keine eindeutige Rückmeldung“ vorher (45 von 404) und nachher melden.
- Gespeichert wird an deiner Station bei der Prüfung nichts ohne deine Zustimmung.

## Nach dem Einspielen zu melden

- Anteil „keine eindeutige Rückmeldung“ nach einem Tag (vorher 45 von 404).
- Hausanschluss während der ersten Nacht mit Nullregelung: Verlauf, kleinster Wert, ob Einspeisung auftrat, Anzahl der Hinweise „nicht reagiert“ und „weicht ab“.

Ich kann nicht von selbst zu einem späteren Zeitpunkt nachsehen. Schreib mir morgen kurz, dann werte ich beide Punkte aus dem Regelverlauf aus.

## Technische Details

- `supabase/functions/_shared/storageEms.ts`: `EMS_MIN_POWER_KW = 5` bleibt nur als Vorgabewert; neu `EMS_MIN_POWER_FLOOR_KW = 2`. `validateEmsSettings` prüft `minKw` (2 … min(1074, 1076)); die Grenzen kommen in Oberfläche und Server aus `elmiPowerLimits`/`fetchStoragePowerLimits` mit Höchstalter 5 Minuten, `null` = nicht prüfen (für die Prüfung eine Variante, die fehlende Grenzen als `null` statt 0 liefert; der Regler bleibt bei 0), Ladeleistung und PV-Mindest-Überschuss gegen `minKw`; PV-Duldung nutzt `i.minKw`. Für `hasBattery` ist nur `default_mode = "idle"` gültig (`BATTERY_DEFAULT_MODES` schrumpft für ELMI; `scheduleFromLegacy` und der Regler lesen andere Werte weiter, damit die ältere Karte anderer Hersteller unverändert läuft).
- `_shared/stationSetup.ts`, `storage-control/stationSetup.ts`, `src/lib/stationEnergySetup.ts`: Feld `min_setpoint_kw` im Formular und in der Anfrage.
- Migration 0112 (idempotent): `save_station_energy_setup` schreibt und auditiert `energy_storages.min_setpoint_kw` samt Bestätigung (`min_setpoint_confirmed_at`, `min_setpoint_confirmed_by`; unter 5 kW ohne Bestätigung lehnt die Funktion ab) und setzt `min_setpoint_guard_since` zurück; `zeroGrid.ts` setzt `min_setpoint_guard_since` nach zwei aufeinanderfolgenden `deviating`-Einträgen beim Entladen mit Sollwert unter 5 kW und übergibt dem Regler dann `max(min_setpoint_kw, 5)`; `limiting` kennt dafür `min_guard`; das Lesen der letzten Einträge steht in einem eigenen `try`, ein Fehler lässt `min_setpoint_guard_since` unangetastet. Regel in `supabase/functions/_shared/AGENTS.md`: Der Regelverlauf beeinflusst die Regelung nur über diesen Schutz; ist er nicht lesbar, läuft der Regler normal und der Schutz behält seinen Zustand; ELMI-Zeilen mit Speicher und `ems_schedule.default_mode <> 'idle'`: je Wochentag die freien Minutenbereiche bestimmen (wie `windowDaySegments`, Folgetag-Anteile berücksichtigt), gleiche Bereiche über Wochentage zu Fenstern mit `days` zusammenfassen, hinten anhängen, `default_mode = 'idle'`; bei mehr als `EMS_MAX_WINDOWS` keine Umwandlung, Zeile per `RAISE NOTICE` gemeldet. Dieselbe Regel als TypeScript-Funktion `fillDefaultMode` für den Vergleichstest. `storage_control_log.ack_state` erlaubt zusätzlich `superseded`; neue Spalten `response_kw`, `response_at`, `response_state` (`ok | no_response | deviating`); `limiting` kennt zusätzlich `min_above_limit`. Der Trigger, der fehlende Werte auf 5 setzt, bleibt.
- `_shared/storageControlLog.ts`: `matchSetpointAck` bekommt die letzten Einträge statt nur des jüngsten und wählt den zum Lieferzeitpunkt gültigen; ältere offene Einträge davor werden `superseded`. Mit derselben Lieferung wird die Reaktion der Station (1070/1072 gegen `setpoint_kw`) am selben Eintrag vermerkt. `EMS_MEASURED_EXPORT = true` (Entladen nutzt die gemessene Stationsleistung aus derselben Lieferung, sonst weiter den letzten Sollwert). Schreibt weiterhin erst nach dem Versand und wirft nie.
- `src/components/charging/EmsWeekSchedule.tsx`: neue `WeekOverview` (nutzt `scheduleDayRows` je Wochentag), `TimelineRow` unverändert; `StationEnergySetup.tsx` hält den ausgewählten Tag.
- Bekannte Stolperstellen: Die Datenbank-Umwandlung alter Einstellungen (`ems_schedule_from_legacy`) und ihr TypeScript-Gegenstück werden nicht geändert; der Vergleichstest gegen den Regler bis v1.60.0 bleibt grün. Zu deployen: `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log` – nach der Migration.
- Für Live: zuerst Migration 0112, dann die vier Funktionen.

## Optionale Ideen

- Warnhinweis beim Speichern, wenn ein Tag ganz ohne Zeitfenster ist.
- Mindestleistung getrennt für Laden und Entladen.
- Denselben Schutz auch für das Laden (wiederholte Abweichung bei Sollwert unter 5 kW).
