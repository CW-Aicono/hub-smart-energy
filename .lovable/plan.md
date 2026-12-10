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
- Bestand: Deine ELMI steht bereits auf „Ruhe“, dort ändert sich nichts. Die zweite ELMI in Staging steht auf „Nullregelung durchgehend“. Damit sie nicht stillschweigend aufhört zu regeln, wandelt die Datenübernahme eine andere Grundeinstellung in ein ganztägiges Zeitfenster mit derselben Betriebsart um. Das Verhalten bleibt dadurch gleich und ist im Wochenplan sichtbar.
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
- Erlaubter Bereich: 2 kW bis zur maximalen Ladeleistung der Station (Register 1074). Werte außerhalb sperren das Speichern, in der Oberfläche und auf dem Server.
- Hinweis direkt am Feld: „Die ELMI hat intern einen eigenen festen Mindestwert. Steht dort 5 kW, lädt und entlädt sie erst ab 5 kW – auch wenn hier weniger eingetragen ist. Bitte beide Werte gleich einstellen. 2 kW ist der kleinste Wert in AICONO und in der ELMI.“
- Der Wert gilt überall, wo bisher fest 5 kW stand:
  - Nullregelung: Laden und Entladen erst ab der Mindestleistung (das war schon je Station gespeichert, nur nicht einstellbar).
  - Batterie laden mit fester Leistung: Leistung mindestens die Mindestleistung.
  - PV-Überschuss: „Mindest-Überschuss für Start“ mindestens die Mindestleistung; Weiterladen, solange der Überschuss mindestens die Mindestleistung beträgt (statt fest 5 kW).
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

## Reihenfolge der Umsetzung

1. Ursache des Eintrags 06:12:01 klären und dir melden.
2. Regeln mit Tests: Mindestleistung (Grenzen 2 kW / Register 1074, Wirkung in Nullregelung, Batterie laden, PV), Grundeinstellung „Ruhe“, Zuordnung der Rückmeldung.
3. Datenbankänderung (wiederholbar): Speichern der Mindestleistung mit Audit, Umwandlung anderer Grundeinstellungen bei ELMI in ganztägige Zeitfenster, neuer Rückmelde-Status.
4. Oberfläche: Feld ausblenden, Mindestleistung mit Hinweis, Wochenübersicht mit wählbarem Tag.
5. Server-Funktionen in Staging bereitstellen, danach Prüfung an deiner ELMI.
6. Handbuch (4 Sprachen), Changelog, Versionshinweise, Version 1.62.0, Roadmap.

## Kontrolle

- Tests: Mindestleistung 1,9 kW wird abgelehnt, 2 kW angenommen, Wert über Register 1074 abgelehnt; Nullregelung mit 3 kW Bedarf sendet bei Mindestleistung 2 kW einen Wert und bei 5 kW 0; PV lädt weiter ab der Mindestleistung; andere Grundeinstellung als „Ruhe“ wird für ELMI mit Speicher abgelehnt; Umwandlung ergibt in jeder Minute der Woche dieselbe Betriebsart wie vorher; Rückmeldung wird dem richtigen Eintrag zugeordnet, auch bei Sofort-Regellauf direkt danach.
- Browser, Desktop und Handy: Feld „Grundeinstellung“ fehlt; Wochenübersicht zeigt deinen Plan mit Ruhe-Lücken; Klick auf einen Tag wechselt die Tagesübersicht; Mindestleistung unter 2 sperrt das Speichern.
- An deiner ELMI: einen Tag Regelverlauf beobachten, Anteil „keine eindeutige Rückmeldung“ vorher (45 von 404) und nachher melden.
- Gespeichert wird an deiner Station bei der Prüfung nichts ohne deine Zustimmung.

## Technische Details

- `supabase/functions/_shared/storageEms.ts`: `EMS_MIN_POWER_KW = 5` bleibt nur als Vorgabewert; neu `EMS_MIN_POWER_FLOOR_KW = 2`. `validateEmsSettings` prüft `minKw` (2 … `maxChargeKw`), Ladeleistung und PV-Mindest-Überschuss gegen `minKw`; PV-Duldung nutzt `i.minKw`. Für `hasBattery` ist nur `default_mode = "idle"` gültig (`BATTERY_DEFAULT_MODES` schrumpft für ELMI; `scheduleFromLegacy` und der Regler lesen andere Werte weiter, damit die ältere Karte anderer Hersteller unverändert läuft).
- `_shared/stationSetup.ts`, `storage-control/stationSetup.ts`, `src/lib/stationEnergySetup.ts`: Feld `min_setpoint_kw` im Formular und in der Anfrage.
- Migration 0112 (idempotent): `save_station_energy_setup` schreibt und auditiert `energy_storages.min_setpoint_kw`; ELMI-Zeilen mit `ems_schedule.default_mode <> 'idle'` und Speicher erhalten zwei aneinandergrenzende Zeitfenster (00:00–12:00, 12:00–00:00) dieser Betriebsart und `default_mode = 'idle'`; `storage_control_log.ack_state` erlaubt zusätzlich `superseded`. Der Trigger, der fehlende Werte auf 5 setzt, bleibt.
- `_shared/storageControlLog.ts`: `matchSetpointAck` bekommt die letzten Einträge statt nur des jüngsten und wählt den zum Lieferzeitpunkt gültigen; ältere offene Einträge davor werden `superseded`. Schreibt weiterhin erst nach dem Versand und wirft nie.
- `src/components/charging/EmsWeekSchedule.tsx`: neue `WeekOverview` (nutzt `scheduleDayRows` je Wochentag), `TimelineRow` unverändert; `StationEnergySetup.tsx` hält den ausgewählten Tag.
- Bekannte Stolperstellen: Die Datenbank-Umwandlung alter Einstellungen (`ems_schedule_from_legacy`) und ihr TypeScript-Gegenstück werden nicht geändert; der Vergleichstest gegen den Regler bis v1.60.0 bleibt grün. Zu deployen: `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log` – nach der Migration.
- Für Live: zuerst Migration 0112, dann die vier Funktionen.

## Optionale Ideen

- Warnhinweis beim Speichern, wenn ein Tag ganz ohne Zeitfenster ist.
- Mindestleistung getrennt für Laden und Entladen.
