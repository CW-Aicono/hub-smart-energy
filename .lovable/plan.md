# Plan v1.61.0 – PV-Überschussladen und Ladeplan verbinden (ELMI über Modbus)

## Ziel

PV-Überschussladen und Ladeplan schließen sich nicht mehr gegenseitig aus. Im Ladeplan legst du je Zeitfenster und Wochentag fest, ob der Akku aus dem Netz oder nur mit PV-Überschuss geladen wird. PV-Überschussladen bekommt wieder ein eigenes Feld „Mindest-Überschuss für Start" und zieht in den Bereich „9. Energiemanagement Speicher" unter den Ladeplan.

## Ausgangslage (geprüft)

- Heute gilt „entweder Ladeplan oder PV": Die Schalter sperren sich gegenseitig, der Server lehnt beides zusammen ab, und die Datenbank verbietet es zusätzlich.
- PV-Überschussladen hat kein eigenes Mindest-Feld. Es nutzt die feste Mindestleistung der Station (5 kW) und teilt sich den Sicherheitspuffer mit der Nullregelung – dasselbe Feld erscheint an zwei Stellen.
- PV-Überschussladen steht als Schritt 7 in der Einrichtung der Station, nicht beim Speicher.
- Rangfolge im Regler heute: Heartbeat → Fahrzeugvorrang → Nullregelung im Zeitfenster → Ladeplan → PV-Überschuss in der übrigen Zeit → 0 kW.

## Was sich auf der Seite ändert

```text
9. Energiemanagement Speicher
 ├── Automatik / Manuell
 ├── Tagesübersicht (Nullregelung, Netzladen, PV-Laden – je eine Zeile)
 ├── Ladeplan
 │     Zeitfenster: von – bis, Wochentage, Ladequelle [Netz | PV-Überschuss]
 │     Netzladen: feste Leistung oder maximal verfügbar
 │     Ziel-Ladestand
 ├── PV-Überschussladen  (neu an dieser Stelle)
 │     Schalter
 │     Sicherheitspuffer (kW) – eigener Wert
 │     Mindest-Überschuss für Start (kW) – Pflicht, ab 5 kW
 │     Aktiv: [in der gesamten übrigen Zeit | nur in den PV-Zeitfenstern]
 └── Nullregelung am Hausanschluss (±0 kW)
```

- Schritt 7 „PV-Überschussladen" entfällt oben bei Stationen mit Speicher. Die Schritte danach rücken auf.
- Station ohne Speicher: PV-Überschussladen bleibt oben in der Einrichtung, mit denselben Feldern (Puffer, Mindest-Überschuss). Einen Ladeplan gibt es dort weiterhin nicht.
- Die gegenseitige Sperre der beiden Schalter und ihr Hinweistext entfallen.
- Ein Zeitfenster mit Ladequelle „PV-Überschuss" lässt sich nur wählen, wenn PV-Überschussladen eingeschaltet ist.

## Regeln

1. Netz-Zeitfenster: wie heute – feste oder maximal verfügbare Leistung bis zum Ziel-Ladestand.
2. PV-Zeitfenster: Es wird nur mit Überschuss geladen, nie aus dem Netz. Überschuss = Einspeisung am Hausanschluss ohne den eigenen Ladeanteil, minus Sicherheitspuffer.
3. Mindest-Überschuss für Start: Der Akku beginnt erst zu laden, wenn der Überschuss den eingetragenen Wert erreicht. Läuft das PV-Laden bereits, läuft es weiter, solange der Überschuss mindestens 5 kW beträgt (Mindestleistung der Station). Das verhindert ständiges Ein- und Ausschalten bei Wolken.
4. „In der gesamten übrigen Zeit" entspricht dem heutigen Verhalten: PV-Laden außerhalb von Nullregelung und Ladeplan. „Nur in den PV-Zeitfenstern" beschränkt es auf den Ladeplan.
5. Zeitfenster verschiedener Ladequellen dürfen sich am selben Wochentag nicht überschneiden. Zeitfenster dürfen sich wie bisher nicht mit der Nullregelung überschneiden.
6. Der Ziel-Ladestand gilt für alle Zeitfenster des Ladeplans. PV-Laden in der übrigen Zeit lädt wie heute bis 100 %.
7. Unverändert und immer vorrangig: Leistungsbegrenzung (Hausanschluss, Stations-Sicherung, Register 1074), Akkuschutz, Sperre bei Netzbezug während des Ladens, Fahrzeugvorrang.

### Rangfolge im Regler (neu)

| Rang | Stufe | Änderung |
|---|---|---|
| 1 | Heartbeat fehlt → 0 kW | keine |
| 2 | Fahrzeug lädt und hat Vorrang | keine |
| 3 | Nullregelung im Zeitfenster (wenn eingeschaltet) | keine |
| 4 | Ladeplan-Zeitfenster: Netz oder PV-Überschuss | neu: Ladequelle je Fenster |
| 5 | PV-Überschuss in der übrigen Zeit (nur bei Auswahl „übrige Zeit") | neu: abschaltbar |
| 6 | sonst 0 kW | keine |

### Übernahme bestehender Einstellungen

- Vorhandene Zeitfenster werden Netz-Zeitfenster.
- Ein eingeschaltetes PV-Überschussladen behält „in der gesamten übrigen Zeit".
- Der neue PV-Puffer übernimmt den bisherigen gemeinsamen Pufferwert; der Mindest-Überschuss startet mit 5 kW.
- Damit verhält sich jede Station nach der Umstellung genau wie vorher, bis jemand etwas ändert.

## Strategie zur Kontrolle

| Stufe | Was wird geprüft | Wie |
|---|---|---|
| 1. Rechentests | Schwelle und Rangfolge | Automatische Tests: Überschuss 4,9 kW bei Start 5 kW → 0; 7,0 bei 8 → 0; 8,5 bei 8 → 8,5 kW; läuft bereits und Überschuss 6 bei Start 8 → 6 kW; unter 5 kW → 0; Netzbezug während PV-Laden → 0; PV-Fenster nie über Sicherung und 1074; Wechsel Netzfenster → PV-Fenster → Nullregelung; Wochentag und Fenster über Mitternacht; PV „nur in Fenstern" außerhalb → 0 |
| 2. Speichern | Pflichtangaben und Sperren | Tests für Oberfläche und Server mit derselben Regel: Start unter 5 kW, PV-Fenster ohne eingeschaltetes PV, Überschneidung Netz/PV, Überschneidung mit Nullregelung; Audit-Eintrag mit altem und neuem Wert |
| 3. Übernahme | Bestandsstationen unverändert | Vergleich vor und nach der Datenbankänderung: gleiche Entscheidung des Reglers bei gleichen Eingangswerten; Regelläufe deiner ELMI direkt danach im Regelverlauf |
| 4. Regelverlauf | Nachweis im Betrieb | Jeder Lauf zeigt Betriebsart (Netzladen / PV-Überschuss), gemessenen Überschuss, Startwert und Grund, z. B. „Überschuss 6 kW unter Startwert 8 kW → 0 kW" |
| 5. Sichtprüfung | Seite an deiner ELMI | Angemeldet auf Desktop und Mobil: neue Position, Felder, Tagesübersicht, Station ohne Speicher (ohne zu speichern) |
| 6. Dein Praxistest | Verhalten an der Anlage | Checkliste unten |

Checkliste für deinen Test an der Anlage:

1. PV-Fenster für die Mittagszeit anlegen, Start 8 kW. Bei wenig Sonne bleibt Register 1200 auf 0.
2. Bei Einspeisung über 8 kW plus Puffer steigt 1200 auf den Überschuss; am Hausanschluss bleibt etwa der Puffer als Einspeisung.
3. Wolke: Überschuss fällt unter 5 kW → 1200 geht auf 0; es wird kein Netzstrom geladen.
4. Netzfenster in der Nacht lädt mit der eingestellten Leistung bis zum Ziel-Ladestand.
5. Im Zeitfenster der Nullregelung entlädt der Akku wie bisher.
6. Fahrzeug anschließen: Der Fahrzeugvorrang greift wie bisher, unabhängig vom Fenster.

## Technische Details

- `supabase/functions/_shared/storageEms.ts`: `ChargeWindow.source: "grid" | "pv"` (fehlend = `grid`), `normalizeChargePlan` ergänzt; neue Funktion für das aktive Fenster samt Quelle; `EmsSettings`/`EmsInput` um `pvBufferKw`, `pvMinKw`, `pvScope: "rest" | "windows"`, `pvWasCharging`; `decideEms` Stufe 4/5 wie oben, PV-Zweig als eine gemeinsame Hilfsfunktion (auch für Stationen ohne Speicher); Grund `pv_min_threshold`. `validateEmsSettings`: `plan_pv_exclusive` entfällt, neu `pv_min_invalid`, `pv_buffer_invalid`, `plan_pv_window_needs_pv`, `plan_windows_overlap`.
- `zeroGrid.ts`: neue Spalten laden und an `decideEms` übergeben; „läuft bereits" aus der gespeicherten letzten Betriebsart und dem letzten Sollwert. Nullregelungs-Rechnung in `elmiAio.ts` bleibt unverändert.
- Migration 0110 (idempotent): Spalten `energy_storages.ems_pv_min_kw` (Standard 5, Check ≥ 5), `ems_pv_buffer_kw` (Rückfüllung aus `zero_buffer_kw`, Check ≥ 0), `ems_pv_scope` (`rest`/`windows`, Standard `rest`); Check `energy_storages_ems_plan_pv_exclusive` entfernen; `save_station_energy_setup` ersetzen, damit die neuen Werte in derselben Transaktion gespeichert und im Audit erfasst werden; Rechte weiter nur `service_role`. Das Entfernen des Checks ist rückwärtskompatibel für die alte App-Version.
- `storage-control/stationSetup.ts` und `_shared/stationSetup.ts`: Zod-Schema und gemeinsame Prüfung um die neuen Felder.
- Oberfläche: `EmsChargePlanSection.tsx` (Ladequelle je Fenster, Leistungsfelder nur bei Netzfenstern), neuer PV-Abschnitt als eigene Komponente für beide Positionen, `StationEnergySetup.tsx`, `stationEnergySetup.ts`, `chargePointConnection.ts` (`stationEnergySections`: `pv` oben nur ohne Speicher), Tagesübersicht mit eigener PV-Zeile, `StorageControlHistoryCard.tsx` (neuer Grund, Startwert im Detail).
- Texte in 4 Sprachen, Handbuch, Help-Versionshistorie 1.61.0, `CHANGELOG.md`, `docs/RELEASE_NOTES.md`, Roadmap-Board, Regel in `_shared/AGENTS.md`.
- Tests: `storageEms.test.ts`, `stationSetup.test.ts`, Abschnitts-Test in `chargePointConnection`. Danach Deploy von `storage-control`, `solar-charging-scheduler`, `loxone-api` nach Staging und Prüfung der nächsten Regelläufe.
- Für Live muss beim Deploy zuerst die Datenbankänderung 0110 laufen.

## Nicht Teil dieses Plans

- Günstig-Laden nach Börsenpreis.
- Ist-Leistung der Station aus Register 1070/1072.
- OCPP-Stationen und andere Hersteller.

## Optionale Ideen

- Eigener Ziel-Ladestand je Zeitfenster (z. B. nachts aus dem Netz nur bis 60 %, damit mittags Platz für PV bleibt).
- Eigene Ladeleistung je Netz-Zeitfenster.
