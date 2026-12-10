# Plan v1.63.0 – ELMI: Hausanschluss-Grenze je Phase (L1/L2/L3)

## Was heute gilt (geprüft)

- Hausanschluss-Sicherung und Stationsgrenze sind in Ampere eingetragen (deine Station: 63 A), werden aber sofort in eine Gesamtleistung umgerechnet (63 A ≈ 43,6 kW). Geregelt wird nur gegen die Gesamtleistung des Hausanschlusszählers, abzüglich Reserve (bei dir 10 kW).
- Der Hausanschlusszähler (Shelly Pro3EM über Loxone) liefert bisher nur die Gesamtleistung. Leistung, Strom und Spannung je Phase des Hausanschlusses kommen vom Miniserver noch nicht an.
- Die Station liefert Ströme (1030/1032/1034, zuletzt 38,2 / 38,2 / 38,3 A) und Spannungen (1036/1038/1040) je Phase. Die Ströme haben kein Vorzeichen.
- Die Stationsleistung mit Vorzeichen kommt aus 1070 (Bezug) und 1072 (Abgabe).

## Lösung

### 1. Umschalter nur am Hausanschluss

```text
Hausanschluss-Messung:  ( Gesamtleistung kW )  ( Einzelphasen L1/L2/L3 )
```

Bei „Einzelphasen“ erscheinen Auswahlfelder aus den Miniserver-Werten:

- Pflicht: Wirkleistung L1, L2, L3 des Shelly (mit Vorzeichen: + Bezug, − Einspeisung).
- Optional: Strom L1, L2, L3 des Shelly.
- Optional: Spannung L1, L2, L3 des Shelly. Fehlt sie, gilt die Spannung der Station (1036–1040), sonst 230 V.

Die Station bekommt keinen Umschalter. Die Stationsgrenze wird wie heute gerechnet.

### 2. Rechnung je Phase

```text
Stationsleistung       = aus 1070/1072, mit Vorzeichen (+ Bezug, − Abgabe)
Gebäude Lx             = Hausanschluss Lx − Stationsleistung / 3
Erlaubt Lx             = (Sicherung − Reserve in A) × Spannung Lx − Gebäude Lx
Max. Sollwert          = 3 × kleinster Erlaubt-Wert
```

- Die Reserve bleibt ein Wert in kW und wird in Ampere umgerechnet daneben angezeigt (10 kW ≈ 14,4 A je Phase).
- Keine Sonderregel bei Einspeisung: Das Vorzeichen der Phasenleistung deckt Bezug und Einspeisung ab.
- Sind die Shelly-Ströme zugeordnet, zählt bei Bezug auf einer Phase (Leistung positiv) der größere Wert aus gemessenem Strom und Leistung ÷ Spannung (wegen Blindleistung). Speist eine Phase ein (Leistung negativ), zählt nur Leistung ÷ Spannung, damit nicht mehr Einspeisung gutgerechnet wird.
- Die Stationsleistung wird wie heute nur aus derselben Lieferung wie der Hausanschluss verwendet, sonst gilt der letzte Sollwert.
- Der Phasenwert kann nur weiter begrenzen. Es gilt immer der kleinere Wert aus Phasenrechnung, heutiger Gesamtrechnung und Stationsgrenze.

### 3. Prüfung der Phasenwerte gegen die Gesamtleistung

- Bei jedem Lauf wird L1 + L2 + L3 mit der Gesamtleistung des Hausanschlusses verglichen.
- Weicht die Summe um mehr als 2 kW und zugleich um mehr als 10 % der Gesamtleistung ab, verwendet der Regler die Gesamtrechnung und schreibt „Phasenwerte passen nicht zur Gesamtleistung“ in den Regelverlauf.
- Bei der Einrichtung erscheint dieselbe Prüfung mit den aktuellen Werten als Warnung neben der Zuordnung. Sie sperrt das Speichern nicht.

### 4. Ströme der Station (1030–1034): nur Anzeige und Hinweis

- Anzeige der drei Ströme neben den Hausanschluss-Phasen.
- Hinweis „Stationsströme passen nicht zur Stationsleistung“ erst, wenn der Mittelwert der drei Ströme um mehr als 5 A von Stationsleistung ÷ 3 ÷ Spannung abweicht, und das in drei Läufen hintereinander. Er erscheint einmal am Beginn einer solchen Folge, nicht bei jedem Lauf neu.
- Die Regelung ändert sich dadurch nicht. Der Regler speichert je Lauf nur die Abweichung; die Folge wird für die Anzeige aus dem Regelverlauf gebildet.

### 5. Verhalten bei fehlenden Werten

- Fehlt eine Phasenleistung oder ist die Lieferung zu alt, rechnet der Regler wie heute mit der Gesamtleistung und schreibt „Phasenwerte fehlen – Gesamtleistung verwendet“ in den Regelverlauf. Keine Regelpause.
- Fehlt auch die Gesamtleistung, bleibt es wie heute bei 0 kW.
- Speichern mit „Einzelphasen“ geht nur, wenn alle drei Phasenleistungen zugeordnet sind. Ströme und Spannungen nur vollständig (alle drei) oder gar nicht.

### 6. Anzeige

- Im Energiemanagement: drei Balken L1/L2/L3 mit Leistung, Strom, Grenze und Auslastung in Prozent.
- Im Regelverlauf: Die Begrenzung nennt die Phase („Hausanschluss L1“), dazu die Phasenwerte des Laufs. Auch im CSV-Export.

### 7. Sofort-Lauf bei Überschreitung

Der schnelle Zusatzlauf prüft im Phasenbetrieb zusätzlich jede Phase mit derselben Rechnung wie der Regler.

## Grenzen der Lösung

- Die Werte kommen etwa alle drei Minuten. Die Phasenmessung macht die Regelung genauer, ersetzt aber keine Sicherung; die Reserve bleibt nötig.
- Die Rechnung nimmt an, dass die Station ihre Leistung gleich auf die drei Phasen verteilt. AICONO kann nur die Gesamtleistung senken, nicht eine einzelne Phase.

## Weitere Ideen (optional, nicht Teil der Umsetzung)

- Schieflast-Warnung, wenn zwei Phasen am Hausanschluss mehr als 20 A auseinanderliegen.
- Höchstwert je Phase der letzten 24 Stunden als Anzeige, um die Reserve passend zu wählen.

## Offen, nur du kannst es liefern

- Loxone-Bausteine mit Wirkleistung L1/L2/L3 des Shelly Pro3EM (mit Vorzeichen); optional Strom und Spannung je Phase. Bis dahin lässt sich „Einzelphasen“ nicht speichern, und alles läuft wie heute.

## Technische Details

- Migration (idempotent, über das Migrationswerkzeug): `energy_storages` bekommt `house_measure_mode` (`total` | `phase`, Standard `total`) und `house_phase_bindings` (Leistung, Strom, Spannung je L1–L3); `storage_control_log` bekommt die Phasenwerte des Laufs, die begrenzende Phase, den Grund für einen Rückfall auf die Gesamtrechnung und die Abweichung der Stationsströme; `save_station_energy_setup` nimmt die neuen Felder an und auditiert sie. Bestehende Stationen bleiben auf `total`, Verhalten unverändert.
- `_shared/storageEms.ts`: neue reine Funktion für die Phasengrenze neben `availableGridKw`; Ergebnis ist das Minimum aus beiden; `EmsCapSource` um die Phasen erweitert; `validateStationSetup` prüft die Zuordnung. Stationsleistung aus `stationPower` (gleiche Lieferung, sonst letzter Sollwert).
- `_shared/zeroGrid.ts` und `_shared/storageEmsTrigger.ts`: beide lesen die Phasenwerte aus derselben Lieferung und nutzen dieselbe Funktion (Regler und Sofort-Lauf dürfen nicht auseinanderlaufen).
- Oberfläche: `StationEnergySetup.tsx`, `src/lib/stationEnergySetup.ts`, `StorageControlHistoryCard.tsx`; Texte in 4 Sprachen; Zahlen im deutschen Format.
- Tests:
  - Station entlädt (Gebäude Lx = Hausanschluss Lx + Abgabe/3).
  - PV speist nur auf einer Phase ein (die anderen Phasen begrenzen, die Einspeisung wird nicht gegengerechnet).
  - Schieflast 58/6/6 A bei 63 A.
  - Bezug: Strom größer als Leistung ÷ Spannung → Strom zählt; kleiner → Leistung zählt.
  - Einspeisende Phase mit hohem Strom → nur Leistung ÷ Spannung zählt, der Erlaubt-Wert steigt nicht durch den Strom.
  - Vertauschtes Vorzeichen auf einer Phase → Gesamtrechnung mit Hinweis.
  - Eine Phase in W statt kW → Gesamtrechnung mit Hinweis.
  - Abweichung unter der Schwelle (2 kW oder 10 %) → Phasenrechnung bleibt aktiv.
  - Stationsströme: Hinweis erst ab 5 A und drei Läufen in Folge, nur einmal je Folge.
  - Phasengrenze nie großzügiger als die Gesamtrechnung.
  - Fehlende oder alte Phasenwerte → Gesamtrechnung mit Hinweis.
  - Speichern ohne vollständige Zuordnung abgelehnt.
  - Sofort-Lauf bei einer überlasteten Phase.
  - Hinweis zu den Stationsströmen ändert den Sollwert nicht.
- Reihenfolge: Migration → Funktionen `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log` → Oberfläche. Handbuch, CHANGELOG, RELEASE_NOTES, Version 1.63.0, Roadmap-Board, Regel in `_shared/AGENTS.md`.
- Prüfung in Staging an deiner Station, sobald die Shelly-Bausteine da sind: auf „Einzelphasen“ stellen, ein geplanter und ein Sofort-Lauf, Regelverlauf zeigt die Phasenwerte.
