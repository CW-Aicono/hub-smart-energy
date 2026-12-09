# Plan v1.61.0 – Ein gemeinsamer Wochenplan für Netzladen, Nullregelung und PV-Überschuss (ELMI über Modbus)

## Ziel

Statt drei getrennter Einstellungen (Zeitfenster der Nullregelung, Ladeplan, PV-Schalter) gibt es einen Wochenplan. Jedes Zeitfenster hat genau eine Betriebsart; für die nicht belegte Zeit gilt eine Grundeinstellung. PV-Überschussladen bekommt einen Mindest-Überschuss für den Start mit Hysterese, und der Regler rechnet mit der gemessenen Stationsleistung.

## Ausgangslage (geprüft)

- Der Regler prüft die Nullregelung vor dem Ladeplan. Steht sie auf „immer", greift kein Ladefenster; die Oberfläche verhindert das heute nur über eine Überschneidungs-Sperre.
- Ladeplan und PV-Überschuss schließen sich aus (Oberfläche, Server und eine Datenbank-Regel).
- PV-Überschuss hat kein eigenes Mindest-Feld und teilt sich den Puffer mit der Nullregelung.
- Überschuss und Gebäudebezug werden als „Hausanschluss minus zuletzt gesendeter Sollwert" gerechnet. Die gemessene Stationsleistung (1070/1072) ist an deiner ELMI zugeordnet, wird aber nur im Regelverlauf mitgeschrieben.
- Deine ELMI heute: Nullregelung 22:00–06:00, Netzladen 06:00–22:00 an allen Tagen (maximal verfügbar, Ziel 70 %), PV aus, Fahrzeug hat Vorrang.

## 1. Der Wochenplan

| Betriebsart | Verhalten | Als Grundeinstellung wählbar |
|---|---|---|
| Netzladen | Akku lädt mit fester oder maximal verfügbarer Leistung bis zum Ziel-Ladestand des Fensters | nein |
| Nullregelung | Hausanschluss auf ±0 kW: lädt bei Einspeisung, entlädt bei Bezug (wie heute) | ja |
| PV-Überschuss | lädt nur mit Überschuss; nie aus dem Netz, nie Entladen | ja |
| Ruhe | 0 kW | ja |

- Ein Zeitfenster ist eine Zeile: von – bis, Wochentage und direkt dahinter die Auswahl der Betriebsart (PV-Überschuss, Nullregelung, Batterie laden, Ruhe). „Zeitfenster hinzufügen" legt eine neue Zeile an, in der die Betriebsart sofort gewählt wird.
- Bei „Batterie laden" (Netzladen) erscheint in derselben Zeile die Ladestrategie: feste Leistung (kW) oder maximal verfügbare Leistung, dazu der Ziel-Ladestand. Beides gilt je Zeitfenster.
- Zeitfenster dürfen sich am selben Wochentag nicht überschneiden (auch nicht über Mitternacht). Damit gibt es nie zwei Betriebsarten gleichzeitig und keine versteckte Rangfolge mehr.
- Das eigene Zeitfenster der Nullregelung und die Auswahl „immer / Zeitfenster" entfallen.
- Folge: Der eigene Ein/Aus-Schalter der Nullregelung (v1.60.0) entfällt ebenfalls. Nullregelung ist aus, wenn weder ein Zeitfenster noch die Grundeinstellung sie nutzt.
- Station ohne Speicher: Es gibt nur „PV-Überschuss" und „Maximal verfügbar" (Fahrzeug bekommt die verfügbare Netzleistung). Netzladen, Nullregelung und Ruhe sind ausgeblendet.

Rangfolge im Regler (neu):

| Rang | Stufe |
|---|---|
| 1 | Heartbeat fehlt → 0 kW |
| 2 | Fahrzeug lädt (beide Vorrang-Einstellungen, siehe Tabelle unten) |
| 3 | Betriebsart des aktuellen Zeitfensters |
| 4 | Grundeinstellung |

Ladendes Fahrzeug – was Register 1200 dann bewirkt (deine Angabe): Sobald ein Fahrzeug lädt, entlädt die Station den Akku mit voller Leistung ins Fahrzeug; die Netzleistung aus 1200 kommt unterstützend dazu und lädt nicht den Akku.

| Einstellung | Betriebsart des Fensters | Wert für 1200 bei ladendem Fahrzeug | Wirkung |
|---|---|---|---|
| Fahrzeug hat Vorrang | jede | maximal verfügbare Netzleistung | Akku + volle Netzleistung ins Fahrzeug |
| Speicher hat Vorrang | Batterie laden | Leistung des Fensters (z. B. 10 kW), unabhängig vom Ziel-Ladestand | Akku + 10 kW ins Fahrzeug; der Akku wird in dieser Zeit nicht geladen |
| beide | jede, Ladestand ≤ Mindest-Ladestand oder unbekannt | maximal verfügbare Netzleistung | der Akku kann das Fahrzeug nicht mehr versorgen, das Netz übernimmt |
| Speicher hat Vorrang | PV-Überschuss | Überschuss nach den PV-Regeln | Akku + Überschuss ins Fahrzeug, kein Netzstrom |
| Speicher hat Vorrang | Nullregelung | bei Einspeisung der Überschuss, sonst 0 kW | kein Entladen ins Haus, solange ein Fahrzeug lädt |
| Speicher hat Vorrang | Ruhe | 0 kW | Fahrzeug lädt nur aus dem Akku |

„Speicher hat Vorrang" heißt also: Die Betriebsart des Fensters bleibt, die Netzleistung bleibt gering. Neu gegenüber heute ist nur die Zeile Nullregelung: Negative Werte werden bei ladendem Fahrzeug nicht gesendet, weil der Akku dann das Fahrzeug versorgt. Die Zeile „Ladestand ≤ Mindest-Ladestand" hast du als „nur wenn gewünscht" markiert; ich habe sie aufgenommen und auf einen unbekannten Ladestand erweitert, weil das Fahrzeug sonst bei leerem Akku fast keine Leistung bekäme. Sag Bescheid, wenn sie entfallen soll. „Maximal verfügbar" bleibt immer durch Sicherungen und Register 1074 begrenzt. Jede Zeile bekommt einen Test, und der Regelverlauf zeigt „Fahrzeug lädt" je Lauf.

Immer vorrangig und unverändert: Leistungsbegrenzung (Hausanschluss, Stations-Sicherung, Register 1074), Akkuschutz, Sperre bei Netzbezug während des Ladens.

## 2. PV-Überschuss: Start und Hysterese

Überschuss = Einspeisung am Hausanschluss ohne die Station, minus PV-Puffer.

| Zustand | Bedingung | Gesendet |
|---|---|---|
| lädt nicht | Überschuss ≥ Mindest-Überschuss | Überschuss (begrenzt) |
| lädt nicht | Überschuss darunter | 0 kW |
| lädt | Überschuss ≥ 5 kW | Überschuss (begrenzt) |
| lädt | Überschuss unter 5 kW, seit weniger als 2,5 Minuten | 5 kW (Mindestleistung der Station) |
| lädt | Überschuss seit mindestens 2,5 Minuten durchgehend unter 5 kW | 0 kW |

Gezählt wird nach Zeit, nicht nach Läufen: Gespeichert wird der Zeitpunkt, seit dem der Überschuss unter 5 kW liegt. Sofort-Läufe (Fahrzeugwechsel, Grenze überschritten) im Sekundenabstand verbrauchen die Duldung damit nicht. Steigt der Überschuss wieder auf 5 kW, wird der Zeitpunkt gelöscht.

Einschränkung, die ich bewusst einbaue: In der Duldungszeit werden die 5 kW nur gesendet, wenn die Einspeisung ohne Puffer dafür reicht. Sonst geht der Wert sofort auf 0. Die Duldung verbraucht also nur den Puffer, nie Netzstrom. Die bestehende Sperre bei gemessenem Netzbezug bleibt davor.

## 3. Gemessene Stationsleistung statt Sollwert

- Gebäudebezug ohne Station = Hausanschluss − Stationsleistung aus 1070 (Bezug) / 1072 (Abgabe).
- Das gilt für alle drei Rechnungen: verfügbare Leistung unter den Sicherungen, Nullregelung und PV-Überschuss.
- Der letzte Sollwert ist nur Ersatz: wenn 1070/1072 nicht zugeordnet sind, der Wert fehlt oder nicht aus derselben aktuellen Miniserver-Lieferung wie der Hausanschluss stammt.
- Der Regelverlauf zeigt je Lauf, welche Quelle benutzt wurde.
Ergebnis der Vorprüfung (Regelverlauf deiner ELMI, 59 Läufe von heute 13:15 bis 15:24 Uhr):

| Punkt | Ergebnis |
|---|---|
| Vorzeichen bei Netzbezug (1070) | stimmt in allen 49 Läufen mit positivem Sollwert |
| Größe bei Netzbezug | mittlere Abweichung 0,6 kW bei rund 26 kW; im Leerlauf zeigt die Station etwa 0,3 kW Eigenbedarf |
| Verzögerung | Der Wert kommt mit der Miniserver-Lieferung (etwa alle 2 Minuten). 11 Läufe rechneten mit derselben Lieferung wie der Lauf davor |
| Fehler der heutigen Rechnung | In 2 dieser Läufe war der Sollwert schon 0, die Messung zeigte noch 27 kW. Der Regler hielt die 27 kW für Gebäudebezug und sperrte das Laden einen Lauf lang wegen „Hausanschluss". Mit der gemessenen Stationsleistung passiert das nicht |
| Abgabe / Entladen (1072) | keine Daten – im geprüften Zeitraum wurde nie entladen |

Folge für die Umsetzung:
- Bei Netzbezug der Station (Laden, Fahrzeug) wird sofort auf die gemessene Stationsleistung umgestellt.
- Für die Entladerichtung bleibt der letzte Sollwert die Quelle, bis eine Nacht mit Nullregelung dasselbe Bild für 1072 zeigt. Das prüfe ich nach der ersten Nacht und melde es dir; die Umstellung dieser Richtung ist dann ein einzelner Schalter im Code mit eigenem Test.

## 4. Übernahme der heutigen Einstellungen

Die Übernahme folgt der Rangfolge des alten Reglers (Nullregelung vor Ladeplan vor PV); es gilt die erste zutreffende Zeile:

| Heute | Grundeinstellung | Zeitfenster |
|---|---|---|
| Nullregelung „immer" (auch wenn PV oder Ladeplan zusätzlich an sind) | Nullregelung | keine – Ladefenster und PV greifen heute nie |
| Nullregelung mit Fenster, PV an | PV-Überschuss | Fenster Nullregelung, dazu Ladeplan-Fenster |
| Nullregelung mit Fenster, PV aus | Ruhe | Fenster Nullregelung, dazu Ladeplan-Fenster |
| Nullregelung aus, PV an | PV-Überschuss | Ladeplan-Fenster |
| Nullregelung aus, PV aus | Ruhe | Ladeplan-Fenster |
| ohne Speicher, PV an / aus | PV-Überschuss / Maximal verfügbar | keine |

Ladeplan-Fenster werden Fenster „Batterie laden" mit Leistung und Ziel-Ladestand des Plans, alle Nullregelungs-Fenster gelten für alle Tage. Ein Ladefenster, das heute von der Nullregelung überdeckt wird, wird auf den nicht überdeckten Teil gekürzt. Jede Zeile der Tabelle kommt im Vergleichstest ausdrücklich vor, auch „Nullregelung immer + PV an" und „Nullregelung mit Fenster + PV an".

- Deine ELMI wird: Nullregelung 22:00–06:00, Batterie laden 06:00–22:00 (maximal, Ziel 70 %), Grundeinstellung Ruhe. Das ist eine 1:1-Übernahme; sie lädt tagsüber aus dem Netz, auch bei Sonne. Ändern kannst du das danach selbst im Wochenplan.
- Die Übernahme läuft nur, wenn noch kein Wochenplan gespeichert ist, und kann beliebig oft wiederholt werden.
- Die alten Felder bleiben mit ihren Werten erhalten und werden als abgelöst markiert; der Regler liest sie nicht mehr.
- Mindest-Überschuss startet mit 5 kW; der PV-Puffer übernimmt den bisherigen gemeinsamen Wert.

## 5. Klarstellungen

- Puffer: PV-Überschuss bekommt einen eigenen Puffer. Der Puffer der Nullregelung gilt nur noch für die Nullregelung.
- Im PV-Fenster wird nie entladen und nie aus dem Netz geladen; geladen wird bis 100 %.
- Ohne Speicher gilt derselbe Mindest-Überschuss (mindestens 5 kW) und dieselbe Hysterese. Unter dem Wert bekommt das Fahrzeug im PV-Betrieb keine Netzleistung.
- Pflichtangaben je benutzter Betriebsart: Netzladen (Leistung ab 5 kW oder „maximal", Ziel 10–100 %), Nullregelung (Puffer, Mindest-Ladestand 10–100 %), PV (Puffer, Mindest-Überschuss ab 5 kW). Für jede ladende Betriebsart: Sicherungen und Zähler am Hausanschluss. Fehlt etwas, lässt sich nicht speichern.

## Seite

```text
9. Energiemanagement Speicher
 ├── Automatik / Manuell
 ├── Wochenplan
 │     Tagesübersicht (heute, eine Zeile je Betriebsart)
 │     Grundeinstellung [Nullregelung | PV-Überschuss | Ruhe]
 │     Zeitfenster (eine Zeile): von – bis | Wochentage | Betriebsart
 │        bei „Batterie laden": Ladestrategie [fest kW | maximal], Ziel-Ladestand
 │     [+ Zeitfenster hinzufügen]
 ├── Einstellungen Nullregelung: Puffer, Mindest-Ladestand
 └── Einstellungen PV-Überschuss: Puffer, Mindest-Überschuss für Start
```

Schritt 7 „PV-Überschussladen" entfällt bei Stationen mit Speicher. Ohne Speicher steht an seiner Stelle der verkürzte Wochenplan mit den PV-Einstellungen. Einstellungen einer Betriebsart erscheinen nur, wenn sie im Plan vorkommt.

## Kontrolle

| Stufe | Prüfung |
|---|---|
| 1. Vergleichstest | Für mehrere heutige Einstellungen (Nullregelung immer / Fenster / aus, mit und ohne Ladeplan, PV, mit und ohne Speicher) und mehrere Messwert-Fälle: alter und neuer Regler liefern in jeder Minute einer Woche denselben Wert, bei Stationsleistung = letzter Sollwert. Gewollte Abweichungen sind im Test einzeln als erwartet aufgeführt und geprüft: (a) Nullregelung bei ladendem Fahrzeug nie negativ, (b) PV-Mindest-Überschuss mit Hysterese, (c) Fahrzeugregeln bei „Speicher hat Vorrang" (Fensterleistung unabhängig vom Ziel-Ladestand, maximale Netzleistung bei Ladestand ≤ Minimum). Jeder andere Unterschied lässt den Test scheitern |
| 2. Zeit-Tests | Fenster über Mitternacht mit Wochentag des Starttags, einzelne Wochentage, Umstellung auf Sommerzeit (28.03.2027) und Winterzeit (31.10.2027), mit und ohne Speicher |
| 3. PV-Tests | Jede Zeile der Hysterese-Tabelle; zwei Sofort-Läufe im Sekundenabstand beenden das Laden nicht, 2,5 Minuten darunter schon; Duldung nur innerhalb des Puffers; Netzbezug → sofort 0; nie Entladen; nie über Sicherung und 1074 |
| 4. Fahrzeug | Jede Zeile der Fahrzeug-Tabelle, mit beiden Vorrang-Einstellungen |
| 4a. Stationsleistung | Gemessener Wert wird benutzt; Ersatz bei fehlendem, altem oder nicht zugeordnetem Wert; Quelle im Regelverlauf |
| 5. Speichern | Überschneidung, Pflichtangaben, Grenzen – dieselbe Regel in Oberfläche und Server; Audit-Eintrag |
| 6. Übernahme | Nach der Datenbankänderung: übernommener Plan jeder Station gegen die erwartete Umrechnung; nächste Regelläufe deiner ELMI unverändert |
| 7. Sichtprüfung | Angemeldet an deiner ELMI, Desktop und Mobil, ohne zu speichern |
| 8. Dein Praxistest | PV-Fenster mittags mit Start 8 kW: unter 8 kW bleibt 1200 auf 0; darüber folgt 1200 dem Überschuss; Wolke → 5 kW für einen Lauf, dann 0; Netzfenster lädt bis Ziel; Nullregelungs-Fenster entlädt wie bisher; Fahrzeug anschließen → Vorrang greift |

## Technische Details

- `_shared/storageEms.ts`: neuer Typ `EmsSchedule { default_mode, windows[{start,end,days,mode,power_mode,power_kw,target_soc_pct}] }`, `normalizeSchedule`, `scheduleFromLegacy`, `activeScheduleMode(schedule, minutes, weekday)`, Überschneidungsprüfung je Wochentag; `decideEms` wählt die Betriebsart nur noch daraus; PV-Zweig mit `pvMinKw`, `pvBufferKw`, `pvCharging`, `pvLowSince`; Eingang `stationPowerKw` mit Quelle. `validateEmsSettings` neu geschnitten; `plan_pv_exclusive` und `plan_overlaps_zero` entfallen.
- `_shared/elmiAio.ts`: Rechnung der Nullregelung bleibt; sie erhält die Stationsleistung an der Stelle des bisherigen Sollwerts, die Ladesperre prüft weiter den letzten Sollwert.
- `zeroGrid.ts`, `storageEmsTrigger.ts`, `storageControlLog.ts`: Wochenplan und Stationsleistung laden, Zeitpunkt „unter 5 kW seit" speichern, Quelle und PV-Grund (`pv_min_threshold`, `pv_hold`) protokollieren.
- Migration 0110 (idempotent): `energy_storages.ems_schedule` (jsonb), `ems_pv_min_kw` (Standard 5, ≥ 5), `ems_pv_buffer_kw` (aus `zero_buffer_kw`), `ems_pv_low_since` (Zeitpunkt); Log-Spalte für die Quelle; Übernahme nur wo `ems_schedule` leer ist; Regel `energy_storages_ems_plan_pv_exclusive` entfernen; alte Spalten bleiben, mit Kommentar `DEPRECATED`; `save_station_energy_setup` ersetzen (weiter nur `service_role`, Audit um Wochenplan-Werte). Der alte Vergleichs-Regler bleibt nur als Testreferenz im Testordner.
- `storage-control/stationSetup.ts`, `_shared/stationSetup.ts`: Schema und gemeinsame Prüfung.
- Oberfläche: `EmsChargePlanSection.tsx` wird der Wochenplan, `StationEnergySetup.tsx`, `stationEnergySetup.ts`, `chargePointConnection.ts`, `StorageControlHistoryCard.tsx`.
- Texte und Handbuch in 4 Sprachen, Help-Versionshistorie, `CHANGELOG.md`, `docs/RELEASE_NOTES.md`, Version 1.61.0, Roadmap-Board, Regeln in `_shared/AGENTS.md`.
- Projektregel im Hauptordner (`AGENTS.md`) anpassen: PV-Überschuss für OCPP-Ladepunkte bleibt in `pvSurplusDecision.ts` mit `solar_charging_log`; für Stationen mit Stations-Energiemanagement (ELMI über Modbus) entscheidet ausschließlich `storageEms.ts`, protokolliert in `storage_control_log`. Die Oberfläche liest jeweils nur das Protokoll ihres Reglers.
- Deploy nach Staging: `storage-control`, `solar-charging-scheduler`, `loxone-api`. Für Live muss zuerst die Datenbankänderung 0110 laufen.

## Nicht Teil dieses Plans

- Günstig-Laden nach Börsenpreis, OCPP-Stationen, andere Hersteller.
- Schutz je Phase im Miniserver. Er wird erst nötig, wenn Register 1074 über 10 kW angehoben wird.

## Stand der früheren offenen Punkte (nach deinen Angaben)

- Geklärt: Register 1200 ist die Netzleistung der Station.
- Geklärt: 1074 (10 kW) und 10 % Mindest-Ladestand sind in der ELMI fest eingestellt und wirken auch ohne Verbindung.
- Offen: nur der Schutz je Phase, siehe oben. Handbuch und Roadmap-Board werden entsprechend aktualisiert.
