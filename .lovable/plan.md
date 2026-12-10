# Plan v1.63.0 – ELMI: Grenzen wahlweise über L1/L2/L3 in Ampere

## Was heute gilt (geprüft)

- Hausanschluss-Sicherung und Stationsgrenze sind in Ampere eingetragen (deine Station: 63 A), werden aber sofort in eine Gesamtleistung umgerechnet (63 A ≈ 43,6 kW). Geregelt wird nur gegen die Gesamtleistung des Hausanschlusszählers, abzüglich Reserve (bei dir 10 kW).
- Die Station liefert die Ströme L1/L2/L3 bereits (Register 1030/1032/1034, zuletzt 38,2 / 38,2 / 38,3 A). Sie sind zugeordnet, werden aber nur angezeigt.
- Der Hausanschlusszähler (Shelly Pro3EM über Loxone) liefert bisher nur die Gesamtleistung. Ströme je Phase des Hausanschlusses kommen vom Miniserver noch nicht an.
- Die Ströme 1030–1034 haben kein Vorzeichen: Sie sagen, wie stark eine Phase belastet ist, nicht ob Bezug oder Einspeisung.

## Lösung

### 1. Umschalter je Messstelle

Im Bereich Energiemanagement bekommen „Hausanschluss“ und „Station“ je einen Umschalter:

```text
Messung:  ( Gesamtleistung kW )  ( Einzelphasen L1/L2/L3 in A )
```

- Station auf „Einzelphasen“: nutzt 1030/1032/1034, nichts weiter einzustellen.
- Hausanschluss auf „Einzelphasen“: drei Auswahlfelder für L1, L2, L3 aus den Miniserver-Werten. Dafür müssen in Loxone drei Bausteine mit den Phasenströmen des Shelly Pro3EM angelegt werden.
- Getrennte Umschalter, damit die Station sofort umgestellt werden kann, auch wenn die Hausanschluss-Ströme noch fehlen.

### 2. Rechnung im Phasenbetrieb

Die am stärksten belastete Phase bestimmt die Grenze:

```text
frei je Phase (Haus)    = Sicherung − Reserve − (Strom Haus Lx − Strom Station Lx)
frei je Phase (Station) = Stationsgrenze − Reserve
frei                    = kleinster Wert aller Phasen
verfügbare Leistung     = frei × gemessene Spannung (1036–1040, sonst 230 V) × 3
```

- Die Reserve bleibt ein Wert in kW und wird in Ampere umgerechnet daneben angezeigt (10 kW ≈ 14,4 A je Phase).
- Die Phasengrenze kann die Leistung nur weiter begrenzen, nie mehr freigeben als die heutige Gesamtrechnung. Es gilt immer der kleinere der beiden Werte.
- Bei Einspeisung am Hausanschluss (Gesamtleistung negativ) gilt für das Laden die Gesamtrechnung, weil Laden die Phasen dann entlastet.

### 3. Verhalten bei fehlenden Werten

- Fehlt ein Phasenwert oder ist die Lieferung zu alt, rechnet der Regler wie heute mit der Gesamtleistung weiter und schreibt „Phasenwerte fehlen – Gesamtleistung verwendet“ in den Regelverlauf. Keine Regelpause.
- Fehlt auch die Gesamtleistung, bleibt es wie heute bei 0 kW.
- Speichern mit „Einzelphasen“ ist nur möglich, wenn alle drei Phasen zugeordnet sind.

### 4. Anzeige

- Im Energiemanagement: drei Balken L1/L2/L3 mit Strom, Grenze und Auslastung in Prozent, je Messstelle.
- Im Regelverlauf: Die Spalte der Begrenzung nennt die Phase („Hausanschluss L1“, „Station L3“), dazu die drei Ströme des Laufs. Auch im CSV-Export.

### 5. Sofort-Lauf bei Überschreitung

Der schnelle Zusatzlauf, der heute bei Überschreitung der Gesamtleistung startet, prüft im Phasenbetrieb zusätzlich jede Phase.

## Grenzen der Lösung

- Die Werte kommen etwa alle drei Minuten. Die Phasenmessung macht die Regelung genauer, ersetzt aber keine Sicherung; die Reserve bleibt nötig.
- Die ELMI lädt und entlädt auf allen drei Phasen gleich (38,2 / 38,2 / 38,3 A). AICONO kann nur die Gesamtleistung der Station senken, nicht eine einzelne Phase.

## Weitere Ideen (optional, nicht Teil der Umsetzung)

- Schieflast-Warnung, wenn zwei Phasen am Hausanschluss mehr als 20 A auseinanderliegen.
- Leistung je Phase mit Vorzeichen vom Shelly statt Strom: zeigt auch die Richtung je Phase und macht die Sonderregel bei Einspeisung überflüssig.
- Höchstwert je Phase der letzten 24 Stunden als Anzeige, um die Reserve passend zu wählen.

## Offen, nur du kannst es liefern

- Drei Loxone-Bausteine mit L1/L2/L3-Strom des Hausanschlusses. Bis dahin ist nur die Station umstellbar.

## Technische Details

- Migration (idempotent, über das Migrationswerkzeug): `energy_storages` bekommt `house_measure_mode`, `station_measure_mode` (`total` | `phase`, Standard `total`) und `house_phase_bindings` (L1–L3-Zuordnung); `storage_control_log` bekommt die Phasenströme des Laufs und die begrenzende Phase; `save_station_energy_setup` nimmt die neuen Felder an. Bestehende Stationen bleiben auf `total`, Verhalten unverändert.
- `_shared/storageEms.ts`: neue reine Funktion für die Phasengrenze neben `availableGridKw`; Ergebnis ist das Minimum aus beiden; `EmsCapSource` um die Phasen erweitert; `validateStationSetup` prüft die Zuordnung.
- `_shared/zeroGrid.ts` und `_shared/storageEmsTrigger.ts`: beide lesen die Phasenwerte aus derselben Lieferung und nutzen dieselbe Funktion (Regler und Sofort-Lauf dürfen nicht auseinanderlaufen).
- Oberfläche: `StationEnergySetup.tsx`, `src/lib/stationEnergySetup.ts`, `StorageControlHistoryCard.tsx`; Texte in 4 Sprachen; Zahlen im deutschen Format.
- Tests: Phasengrenze enger als Gesamtgrenze (58/6/6 A bei 63 A), Phasengrenze nie großzügiger, fehlende/alte Phasenwerte → Gesamtrechnung mit Hinweis, Einspeisung, Speichern ohne vollständige Zuordnung abgelehnt, Sofort-Lauf bei einer überlasteten Phase.
- Reihenfolge: Migration → Funktionen `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log` → Oberfläche. Handbuch, CHANGELOG, RELEASE_NOTES, Version 1.63.0, Roadmap-Board.
- Prüfung in Staging an deiner Station: Station auf „Einzelphasen“ stellen, ein geplanter und ein Sofort-Lauf, Regelverlauf zeigt die Phasenwerte.
