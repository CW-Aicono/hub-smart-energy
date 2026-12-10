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
- Umwandlung einer anderen Grundeinstellung: Je Wochentag werden nur die **nicht belegten** Zeiten mit der bisherigen Grundeinstellung gefüllt. Bestehende Zeitfenster bleiben unverändert, es wird nichts darübergelegt. Danach steht die Grundeinstellung auf „Ruhe“. Das Verhalten ist in jeder Minute der Woche gleich wie vorher und im Wochenplan sichtbar.
- Ergibt das Füllen mehr Zeitfenster, als der Plan erlaubt, wandelt die Übernahme diese Station nicht um und meldet sie; sie regelt unverändert weiter, bis der Plan von Hand angepasst ist.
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

- Neues Feld „Mindestleistung der Station (kW)“ im Bereich „Energiemanagement Speicher“, Pflichtangabe.
- Erlaubter Bereich: 2 kW bis zur **eingetragenen Obergrenze der Station** (dein Feld bei der Leistungsbegrenzung, in kW umgerechnet). Werte außerhalb sperren das Speichern, in der Oberfläche und auf dem Server.
- Der Live-Wert aus Register 1074 spielt für diese Prüfung keine Rolle. Fehlt 1074 oder steht es auf 0, bleibt das Speichern möglich. Ist keine Obergrenze der Station eingetragen, gilt nur die Untergrenze 2 kW.
- Hinweis direkt am Feld: „Die ELMI hat intern einen eigenen festen Mindestwert. Steht dort 5 kW, lädt und entlädt sie erst ab 5 kW – auch wenn hier weniger eingetragen ist. Bitte beide Werte gleich einstellen. 2 kW ist der kleinste Wert in AICONO und in der ELMI.“
- Der Wert gilt überall, wo bisher fest 5 kW stand:
  - Nullregelung: Laden und Entladen erst ab der Mindestleistung (das war schon je Station gespeichert, nur nicht einstellbar).
  - Batterie laden mit fester Leistung: Leistung mindestens die Mindestleistung.
  - PV-Überschuss: „Mindest-Überschuss für Start“ mindestens die Mindestleistung; Weiterladen, solange der Überschuss mindestens die Mindestleistung beträgt (statt fest 5 kW).
- **Meldet die ELMI ihren internen Mindestwert? Nein.** Ich habe das Protokolldokument v1.4 und die Registerliste geprüft: Es gibt kein Register dafür. 1074/1076 melden nur die Obergrenzen.
- Wichtig aus demselben Dokument: Die ELMI ignoriert zu kleine Werte nicht, sie **hebt sie auf ihren Mindestwert an** („All values between 0 and 5 kW will be set to 5 kW“). Steht in der ELMI 5 kW und AICONO sendet −2 kW, würde sie mit 5 kW entladen, also mehr als das Gebäude braucht. Ob deine Station mit dem neuen Mindestwert genauso anhebt, ist nicht belegt.
- Deshalb der Hinweis im Regelverlauf, in beide Richtungen: Nach jedem gesendeten Sollwert vergleicht AICONO die gemessene Stationsleistung (1070 Bezug, 1072 Abgabe) aus der nächsten Lieferung mit dem Sollwert.
  - „Station hat nicht reagiert“: Sollwert gesendet, Messung bleibt bei 0.
  - „Station weicht ab“: Messung liegt deutlich über oder unter dem Sollwert (mehr als 1 kW und mehr als 20 %).
  - Liegt der Sollwert dabei unter 5 kW, nennt der Hinweis den internen Mindestwert der ELMI als wahrscheinliche Ursache.
  - Der Hinweis ändert die Regelung nicht. Für die Abgabe (1072) gilt er erst, wenn die Richtung dieses Registers bestätigt ist (Schritt 1).
- Unverändert: Im Handbetrieb gilt die Mindestleistung nicht. Akkuschutz, Leistungsbegrenzung und Sicherungen hängen nicht von diesem Wert ab.
- Bestand: Alle Stationen behalten 5 kW, bis du den Wert änderst. Die Änderung wird im Audit-Protokoll mit Alt/Neu festgehalten.
- Die Texte „mindestens 5“ in Feldern und Hinweisen nennen künftig den eingestellten Wert.

## 4. „Keine eindeutige Rückmeldung“ im Regelverlauf

Was ich in den Daten deiner ELMI gefunden habe:

- Die Spalte zeigt nicht den Heartbeat, sondern die **Rückmeldung des Sollwerts** (Register 1078). Der Heartbeat selbst ist davon nicht betroffen.
- In den letzten 24 Stunden blieben 45 von 404 Einträgen ohne Rückmeldung. Die Sollwerte wurden trotzdem gesendet und übernommen: Der jeweils nächste Eintrag startet vom gesendeten Wert.
- Ursache bei drei der vier Einträge im Screenshot (06:00:04, 06:06:02, 06:08:05): Die Rückmeldung kommt mit der Miniserver-Lieferung, etwa alle 2 Minuten, und wird nur dem jeweils **jüngsten** Eintrag zugeordnet. Folgt innerhalb einer Minute ein weiterer Lauf (Sofort-Regellauf), ist der ältere Eintrag nicht mehr der jüngste und bleibt für immer offen.
- Der vierte Eintrag (06:12:01, nächster Lauf erst 06:15:03) passt nicht in dieses Muster. Seine Ursache habe ich noch nicht bestätigt; das ist der erste Schritt der Umsetzung, bevor ich die Zuordnung ändere.

Geplante Korrektur:

- Jede Lieferung wird dem Eintrag zugeordnet, dessen Sollwert zum Zeitpunkt der Lieferung tatsächlich galt (zuletzt gesendet, mindestens 30 Sekunden vorher), nicht nur dem jüngsten.
- Wurde ein Sollwert durch einen neuen ersetzt, bevor eine Lieferung kommen konnte, heißt der Status „ersetzt vor Rückmeldung“ (neutral, grau). „Keine eindeutige Rückmeldung“ bleibt für echte Fälle: Es kam keine Lieferung oder der Sensor war nicht erreichbar.
- Die Spaltenüberschrift heißt „Rückmeldung Sollwert (1078)“, damit sie nicht mit dem Heartbeat verwechselt wird.
- Die Regelung selbst ändert sich nicht; der Regelverlauf darf sie weiterhin nicht beeinflussen.

## Vorab gemeldet: Register 1074/1076 am 09.12. und dein Netzladefenster

Aus dem Regelverlauf deiner ELMI (Werte, mit denen der jeweilige Lauf gerechnet hat):

| Zeit (09.12.) | 1074 Laden | 1076 Entladen | höchster Sollwert |
|---|---|---|---|
| 13:15–13:57 | 10 kW | 30 kW (13:34–13:42: 17,7–19,5 kW) | 10 kW |
| 14:03–15:24 und bis heute | 30 kW | 50 kW | 27,2 kW (heute bis 30 kW) |
| einzelne Läufe 13:51, 14:00, 14:18, 14:36 | kein Wert | kein Wert | 0 kW |

- Die Grenze in der ELMI stand also nur bis kurz vor 14 Uhr auf 10 kW. Seit 14:03 Uhr meldet die Station 30 kW Laden und 50 kW Entladen. Die rund 26 kW Netzbezug lagen in der Zeit mit 30 kW und haben die Grenze nicht überschritten. Bis 13:57 Uhr ging kein Sollwert über 10 kW.
- In den vier Läufen ohne Wert hat AICONO wie vorgesehen 0 kW gesendet.
- Der in der Datenbank gespeicherte Wert „10 kW / 30 kW“ ist ein alter Stand und wird für die ELMI nicht verwendet. Meine frühere Annahme „10-kW-Grenze“ stammte daher.
- Dein Netzladefenster steht **nicht** auf „fest 10 kW“. Aktuell gespeichert: Batterie laden 10:00–22:00 Uhr, Strategie „maximal verfügbar“, Ziel 90 %; Nullregelung 22:00–10:00 Uhr. Im Fenster ist zusätzlich „10 kW“ hinterlegt, das greift aber nur bei „feste Leistung“.

## Reihenfolge der Umsetzung

1. Ursache des Eintrags 06:12:01 klären; Richtung von Register 1072 an den Entlade-Läufen von heute früh prüfen. Beides melden.
2. Regeln mit Tests: Mindestleistung (Grenzen 2 kW / Register 1074, Wirkung in Nullregelung, Batterie laden, PV), Grundeinstellung „Ruhe“, Zuordnung der Rückmeldung.
3. Datenbankänderung (wiederholbar): Speichern der Mindestleistung mit Audit, Umwandlung anderer Grundeinstellungen bei ELMI in ganztägige Zeitfenster, neuer Rückmelde-Status.
4. Oberfläche: Feld ausblenden, Mindestleistung mit Hinweis, Wochenübersicht mit wählbarem Tag.
5. Server-Funktionen in Staging bereitstellen, danach Prüfung an deiner ELMI.
6. Handbuch (4 Sprachen), Changelog, Versionshinweise, Version 1.62.0, Roadmap.

## Kontrolle

- Tests: Mindestleistung 1,9 kW wird abgelehnt, 2 kW angenommen, Wert über der eingetragenen Stations-Obergrenze abgelehnt, fehlendes oder 0 gemeldetes Register 1074 sperrt nicht; Nullregelung mit 3 kW Bedarf sendet bei Mindestleistung 2 kW einen Wert und bei 5 kW 0; PV lädt weiter ab der Mindestleistung; andere Grundeinstellung als „Ruhe“ wird für ELMI mit Speicher abgelehnt; Umwandlung ergibt in jeder Minute der Woche dieselbe Betriebsart wie vorher – geprüft ohne Fenster, mit bestehenden Fenstern (auch über Mitternacht und nur an einzelnen Wochentagen) und in TypeScript wie in der Datenbank; bestehende Fenster bleiben unverändert; Hinweis „nicht reagiert“ und „weicht ab“ je Richtung; Rückmeldung wird dem richtigen Eintrag zugeordnet, auch bei Sofort-Regellauf direkt danach.
- Browser, Desktop und Handy: Feld „Grundeinstellung“ fehlt; Wochenübersicht zeigt deinen Plan mit Ruhe-Lücken; Klick auf einen Tag wechselt die Tagesübersicht; Mindestleistung unter 2 sperrt das Speichern.
- An deiner ELMI: einen Tag Regelverlauf beobachten, Anteil „keine eindeutige Rückmeldung“ vorher (45 von 404) und nachher melden.
- Gespeichert wird an deiner Station bei der Prüfung nichts ohne deine Zustimmung.

## Technische Details

- `supabase/functions/_shared/storageEms.ts`: `EMS_MIN_POWER_KW = 5` bleibt nur als Vorgabewert; neu `EMS_MIN_POWER_FLOOR_KW = 2`. `validateEmsSettings` prüft `minKw` (2 … `fuseKw(stationLimitA)`, ohne Obergrenze wenn nicht eingetragen; Live-Grenzen 1074/1076 fließen nicht in die Prüfung ein), Ladeleistung und PV-Mindest-Überschuss gegen `minKw`; PV-Duldung nutzt `i.minKw`. Für `hasBattery` ist nur `default_mode = "idle"` gültig (`BATTERY_DEFAULT_MODES` schrumpft für ELMI; `scheduleFromLegacy` und der Regler lesen andere Werte weiter, damit die ältere Karte anderer Hersteller unverändert läuft).
- `_shared/stationSetup.ts`, `storage-control/stationSetup.ts`, `src/lib/stationEnergySetup.ts`: Feld `min_setpoint_kw` im Formular und in der Anfrage.
- Migration 0112 (idempotent): `save_station_energy_setup` schreibt und auditiert `energy_storages.min_setpoint_kw`; ELMI-Zeilen mit Speicher und `ems_schedule.default_mode <> 'idle'`: je Wochentag die freien Minutenbereiche bestimmen (wie `windowDaySegments`, Folgetag-Anteile berücksichtigt), gleiche Bereiche über Wochentage zu Fenstern mit `days` zusammenfassen, hinten anhängen, `default_mode = 'idle'`; bei mehr als `EMS_MAX_WINDOWS` keine Umwandlung, Zeile per `RAISE NOTICE` gemeldet. Dieselbe Regel als TypeScript-Funktion `fillDefaultMode` für den Vergleichstest. `storage_control_log.ack_state` erlaubt zusätzlich `superseded`; neue Spalten `response_kw`, `response_at`, `response_state` (`ok | no_response | deviating`). Der Trigger, der fehlende Werte auf 5 setzt, bleibt.
- `_shared/storageControlLog.ts`: `matchSetpointAck` bekommt die letzten Einträge statt nur des jüngsten und wählt den zum Lieferzeitpunkt gültigen; ältere offene Einträge davor werden `superseded`. Mit derselben Lieferung wird die Reaktion der Station (1070/1072 gegen `setpoint_kw`) am selben Eintrag vermerkt; Abgabe erst nach Bestätigung von 1072. Schreibt weiterhin erst nach dem Versand und wirft nie.
- `src/components/charging/EmsWeekSchedule.tsx`: neue `WeekOverview` (nutzt `scheduleDayRows` je Wochentag), `TimelineRow` unverändert; `StationEnergySetup.tsx` hält den ausgewählten Tag.
- Bekannte Stolperstellen: Die Datenbank-Umwandlung alter Einstellungen (`ems_schedule_from_legacy`) und ihr TypeScript-Gegenstück werden nicht geändert; der Vergleichstest gegen den Regler bis v1.60.0 bleibt grün. Zu deployen: `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log` – nach der Migration.
- Für Live: zuerst Migration 0112, dann die vier Funktionen.

## Optionale Ideen

- Warnhinweis beim Speichern, wenn ein Tag ganz ohne Zeitfenster ist.
- Mindestleistung getrennt für Laden und Entladen.
