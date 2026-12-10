# Plan v1.64.0: PV-Konto und „Nullregelung nur mit PV-Strom“ (ELMI)

## Ziel

Der Strom, den die Station bei PV-Überschuss in den Akku lädt, wird als Guthaben in kWh mitgezählt. Eine neue Betriebsart im Zeitplan entlädt nur so viel, wie auf diesem Konto liegt. Die bisherigen Betriebsarten „PV-Überschuss“, „Nullregelung“, „Batterie laden“ und „Ruhe“ arbeiten unverändert weiter.

## Deine Entscheidungen

- Ob die Fahrzeugladung aus dem Akku vom PV-Konto abgezogen wird, ist je Station einstellbar (Standard: nicht abziehen).
- Der Wirkungsgrad ist je Station einstellbar (Vorschlag 90 %).
- Jede eingezahlte Menge gilt wahlweise „bis sie verbraucht ist“ oder für eine einstellbare Zeit.
- Auch die normale „Nullregelung“ zieht beim Entladen vom PV-Konto ab, wird aber nicht davon begrenzt.
- Während ein Fahrzeug lädt, wird nichts gutgeschrieben.
- Laden in der normalen „Nullregelung“ und in der neuen Betriebsart zählt als Einzahlung, aber nur der echte PV-Anteil. Nur „Batterie laden“ zahlt nie ein.
- Umsetzung zuerst in Staging.

## Was du in der Oberfläche siehst

Einrichtung der Station, Schritt „Die Station hat einen Batteriespeicher“ (Punkt 6), sichtbar bei eingeschaltetem Schalter:

- Akkukapazität in kWh
- Wirkungsgrad in Prozent (50 bis 100, Vorschlag 90)
- Beide Werte werden mit „Alles speichern“ gesichert und gelten für die Station allgemein, nicht nur für das PV-Konto
- Ohne Kapazität (0 oder leer) lässt sich weiter speichern; beim PV-Konto erscheint dann der Hinweis „Akkukapazität eintragen“

Neuer Abschnitt „PV-Konto“ im Energiemanagement der Station, standardmäßig ausgeschaltet:

- Schalter „PV-Konto verwenden“
- Anzeige des Wirkungsgrads und der Kapazität aus Punkt 6 (dort änderbar)
- Gültigkeit des Guthabens: „bis verbraucht“ oder „läuft ab nach … Stunden“ (1 bis 168)
- Schalter „Fahrzeugladung aus dem Akku vom PV-Konto abziehen“ (Standard aus)
- Hinweis „Akkukapazität eintragen“, solange keine Kapazität hinterlegt ist, weil die Obergrenze des Guthabens dann nicht greift
- Anzeige: aktuelles Guthaben in kWh, heute eingezahlt, heute entnommen, bei Ablaufzeit zusätzlich „nächste Menge läuft ab um …“
- Knopf „Guthaben auf 0 setzen“ mit Rückfrage und Audit-Eintrag

Diagramm „PV-Konto“ im selben Abschnitt:

- Umschalter Tag, Woche, Monat, Jahr mit Blättern vor und zurück
- Säulen für eingezahlt (grün), entnommen und „verfallen“ (abgelaufen, durch die Obergrenze gestrichen und zurückgesetzt zusammen; im Tooltip einzeln); Linie für den Guthabenstand
- Tag in Stunden, Woche und Monat in Tagen, Jahr in Monaten; Zeiten in deutscher Ortszeit, Zahlen im deutschen Format
- Summen des gewählten Zeitraums darunter: eingezahlt, entnommen, verfallen
- Das Diagramm zeigt nur an und beeinflusst die Regelung nicht

Zeitplan:

- Neue Betriebsart „Nullregelung nur mit PV-Strom“, nur wählbar, wenn das PV-Konto eingeschaltet ist
- Eigene Farbe in Tagesplan und Wochenübersicht
- Das PV-Konto lässt sich nicht ausschalten, solange ein Zeitfenster diese Betriebsart nutzt (Hinweis statt stillem Entfernen)

Regelverlauf und CSV:

- Neue Spalte „PV-Guthaben (kWh)“ mit dem Stand nach dem Lauf und der Änderung im Lauf
- Neuer Grund „PV-Guthaben verbraucht“, wenn die Station deshalb in Ruhe geht

## Wie gerechnet wird

Einzahlen (nur echter PV-Strom):

- Gilt in Fenstern „PV-Überschuss“, beim Laden in der normalen „Nullregelung“ und beim Laden innerhalb der neuen Betriebsart, überall mit derselben Formel
- PV-Anteil = Ladeleistung der Station (Register 1070) − Netzbezug am Hausanschluss; der Netzbezug wird nur abgezogen, wenn er größer als 0 ist
- Einzahlung = max(0, PV-Anteil) × Zeit seit der letzten Buchung × Wirkungsgrad
- Beide Werte müssen aus derselben Lieferung stammen; fehlt der Hausanschlusswert oder die Ladeleistung, wird nichts gutgeschrieben
- Zeit je Einzahlung höchstens 3 Minuten; fällt ein Lauf aus, wird für die Lücke nichts gutgeschrieben
- Lädt gerade ein Fahrzeug, wird nichts gutgeschrieben
- Nur „Batterie laden“ zahlt nie ein

Entnehmen:

- Die neue Betriebsart regelt wie die heutige Nullregelung (gleiche Grenzen, Mindestleistung, Phasenmessung, Schutz bei Abweichung)
- Zusätzliche Grenze je Lauf: Entladung höchstens Guthaben ÷ Laufzeit (Zeit bis zum nächsten Lauf). Liegt das unter der Mindestleistung: 0 kW mit Grund „PV-Guthaben verbraucht“
- Abgezogen wird die gemessene Abgabe (Register 1072) × die ganze Zeit seit der letzten Buchung; die 3-Minuten-Grenze gilt hier nicht. Bei einem ausgefallenen Lauf wird so lange weitergerechnet, wie der Sollwert wirkt, also bis der Heartbeat abläuft
- Fehlt der Messwert, zählt der gesendete Sollwert
- Die ältesten Einzahlungen werden zuerst verbraucht
- Entladen in der normalen „Nullregelung“ zieht ebenfalls vom Konto ab; die normale Nullregelung selbst wird davon nicht begrenzt
- Fahrzeugladung aus dem Akku: Bei eingeschaltetem Schalter wird zusätzlich abgezogen, was der Akku an das Auto abgibt (Ladeleistung der Ladepunkte A und B − Netzbezug der Station, nur wenn größer als 0). Bei ausgeschaltetem Schalter wird dafür nichts abgezogen

Obergrenze des Guthabens:

- Guthaben ≤ (Ladestand aus Register 1004, abgerundet − Mindest-Ladestand) × Akkukapazität
- Als Mindest-Ladestand zählt der größere Wert aus der Einstellung in AICONO und dem internen Mindest-Ladestand der ELMI (10 %, von dir genannt, als benannte Konstante)
- Aktiv, sobald eine Akkukapazität eingetragen ist; bei jedem Lauf wird überschüssiges Guthaben gestrichen (älteste Einzahlungen zuerst) und im Regelverlauf vermerkt
- Unbekannter oder veralteter Ladestand: Guthaben bleibt stehen, die Entladung ist ohnehin durch den Akkuschutz gesperrt
- Grund: Ohne Abzug der Fahrzeugladung würde die Betriebsart sonst Netzstrom aus dem Akku als PV-Strom entladen

Ablauf:

- Bei „läuft ab nach … Stunden“ verfällt jede Einzahlung einzeln nach dieser Zeit
- Einzahlungen werden stundenweise zusammengefasst; die Ablaufzeit gilt ab dem Stundenbeginn

Buchung:

- Einzahlung, Verbrauch, Ablauf, Obergrenze und der Zeitpunkt der letzten Buchung laufen in einer einzigen Datenbankfunktion mit Zeilensperre auf der Station
- Zwei gleichzeitige Läufe (regulär und Sofort-Lauf) ergeben genau eine Buchung

Grundsätze:

- Im Zweifel wird weniger gutgeschrieben und mehr abgezogen, nie umgekehrt
- Kann das Konto nicht gelesen werden, geht die neue Betriebsart in Ruhe; alle anderen Betriebsarten laufen normal weiter
- Der Mindest-Ladestand der Station gilt weiter; ein Guthaben hebt ihn nicht auf

## Prüfung: Was löst eine eingetragene Kapazität aus?

Ergebnis: Eine Kapazität über 0 startet an der ELMI keinen anderen Regler. Sie würde aber zwei Empfehlungen ändern.

- Lastspitzenkappung: nutzt die Kapazität nicht für ihre Entscheidung. Sie läuft nur mit einer eigenen Konfiguration je Speicher (aktuell gibt es keine) und sendet nur an Speicher mit zugeordnetem Gateway-Gerät; deine ELMI hat keines. Eine ELMI lässt sich dort aber heute auswählen
- Stromhandel: Strategien hängen nicht an der Kapazität. Aktive Strategien werden als Parameter an einen eigenen Loxone-Baustein gesendet, nicht an den Sollwert der ELMI. Die vier vorhandenen Strategien gehören nicht zu einer ELMI. Eine ELMI lässt sich dort aber heute auswählen
- KI-Vorschläge im Stromhandel: listen jeden aktiven Speicher mit Kapazität und Wirkungsgrad auf, auch die ELMI. Eine eingetragene Kapazität würde die Vorschläge ändern
- Copilot: zählt die Kapazität aller Speicher des Standorts als „vorhandener Speicher“. Eine eingetragene Kapazität würde die Empfehlung ändern
- Wirkungsgrad: Der Stromhandel versteht `efficiency_pct` als Verlust für Hin und Rück zusammen; neue Speicher bekommen 90 %. Das PV-Konto wendet ihn genauso einmal beim Einzahlen an

Deshalb wird für ELMI-Stationen gesperrt:

- ELMI-Stationen sind in Stromhandel (Strategien und KI-Vorschläge) und Lastspitzenkappung nicht mehr wählbar; die Datenbank lehnt neue Zuordnungen ab, und beide Abläufe überspringen ELMI-Stationen
- Der Copilot rechnet die Kapazität von ELMI-Stationen nicht mit; seine Empfehlung bleibt wie heute
- Beschriftung des Wirkungsgrads überall „Wirkungsgrad Hin und Rück (%)“, im Handbuch erklärt

## Bestätigte Fakten

- Die ELMI liefert keine Energiezähler und den Ladestand nur in ganzen Prozent; AICONO muss deshalb selbst aus der Leistung mitzählen (Genauigkeit einige Prozent)
- Die Station liefert Ladeleistung und Abgabe getrennt (1070 / 1072); beide stehen dem Regler bei jedem Lauf zur Verfügung
- Der Zeitplan kennt heute für Stationen mit Akku die Betriebsarten Batterie laden, Nullregelung, PV-Überschuss und Ruhe
- Für Kapazität und Wirkungsgrad gibt es bereits Felder an der Station (`capacity_kwh`, `efficiency_pct`); die Einrichtung der ELMI zeigt sie bisher nicht an. Dieselben Felder nutzen auch Stromhandel, Lastspitzenkappung und der Copilot
- An deiner Station ist als Akkukapazität 0 kWh eingetragen; die Obergrenze greift erst, wenn du die Kapazität einträgst
- AICONO sendet je Lauf 18 Heartbeat-Takte im Abstand von 10 Sekunden, also 3 Minuten lang
- Noch nicht geprüft: nach welcher Zeit ohne Heartbeat die ELMI den Sollwert verwirft, und der genaue Laufabstand des Reglers. Beides lese ich als ersten Schritt nach und melde die gefundenen Werte mit Fundstelle im Code. Bis dahin und bei zwei möglichen Werten gilt jeweils der längere als benannte Konstante: Das zieht beim Entnehmen mehr ab und begrenzt die Entladung je Lauf stärker

## Technische Details

- `_shared/storageEms.ts`: `ScheduleMode` um `pv_zero_grid` erweitern, in `BATTERY_WINDOW_MODES` aufnehmen, nie als `default_mode`; `decideEms` bekommt `pvCreditKwh` (null = nicht lesbar) und behandelt `pv_zero_grid` über die bestehende `zeroGrid()`-Rechnung mit Sperre der Entladerichtung (`limiting: "pv_credit_empty"`); `validateEmsSettings` verlangt eingeschaltetes Konto
- Neu `_shared/pvCredit.ts` (reine Funktionen): `pvShareKw` (1070 − Netzbezug), `creditDeltaKwh`, `debitDeltaKwh`, `vehicleFromBatteryKw`, `dischargeCapKw` (Guthaben ÷ Laufzeit), `socCapKwh`; Konstanten für die Einzahlungslücke (180 s), die Wirkdauer des Sollwerts und die Laufzeit
- `_shared/zeroGrid.ts`: Konto vor der Entscheidung lesen, nach dem Senden über die Buchungsfunktion buchen; `storageEmsTrigger.ts` (Sofort-Lauf) nutzt dieselbe Entscheidung und dieselbe Buchungsfunktion
- Migration 0114, idempotent, in `supabase/migrations/` und `drizzle/migrations/`:
  - `energy_storages`: `pv_credit_enabled boolean default false`, `pv_credit_validity_hours integer null` (null = bis verbraucht), `pv_credit_deduct_vehicle boolean default false`, `pv_credit_last_booked_at timestamptz`; `capacity_kwh` und `efficiency_pct` werden wiederverwendet, keine neuen Spalten dafür
  - Funktion `book_storage_pv_credit` (SECURITY DEFINER, fester `search_path`, `SELECT … FOR UPDATE` auf die Station, EXECUTE nur für `service_role`): bucht nur, wenn der übergebene vorherige Buchungszeitpunkt noch gilt; erledigt Einzahlung, Verbrauch der ältesten Einzahlungen zuerst, Ablauf, Obergrenze und `pv_credit_last_booked_at`; gibt den neuen Stand zurück
  - Tabelle `storage_pv_credit_lots` (`tenant_id`, `storage_id`, `hour_start`, `credited_kwh`, `used_kwh`, eindeutig je Station und Stunde), GRANT und RLS: Lesen für Nutzer des Tenants, Schreiben nur service_role
  - Tabelle `storage_pv_credit_hourly` (`tenant_id`, `storage_id`, `hour_start`, `credited_kwh`, `withdrawn_kwh`, `expired_kwh`, `capped_kwh`, `reset_kwh`, `balance_kwh`, eindeutig je Station und Stunde), von der Buchungsfunktion und von `reset_storage_pv_credit` jeweils in derselben Transaktion fortgeschrieben; abgelaufen, durch die Obergrenze gestrichen und zurückgesetzt werden getrennt gespeichert; gleiche Zugriffsregeln wie die Einzahlungen; wird dauerhaft aufbewahrt, weil der Regelverlauf nach einiger Zeit bereinigt wird
  - `storage_control_log`: `pv_credit_kwh`, `pv_credit_delta_kwh`, `pv_credit_note` (z. B. Obergrenze, abgelaufen)
  - `save_station_energy_setup` um die Einstellungen (Konto, Gültigkeit, Fahrzeugabzug, Akkukapazität, Wirkungsgrad) mit Audit für Kapazität und Wirkungsgrad und die Prüfung „Fenster nutzt die Betriebsart, Konto aus“ erweitern; RPC `reset_storage_pv_credit` mit Tenant-Admin-Prüfung und Audit-Zeile
  - Der bestehende SQL-Umwandler `ems_schedule_from_legacy` bleibt unverändert, weil die neue Betriebsart nur in neu gespeicherten Plänen vorkommt
- `storage-control/stationSetup.ts` und `src/lib/stationEnergySetup.ts`: Schema und Formular erweitern
- Diagramm `PvCreditChart.tsx` (Recharts wie die übrigen Diagramme), Zusammenfassung je Tag und Monat in `src/lib/pvCreditSeries.ts` mit Berliner Tagesgrenzen
- Oberfläche: neuer Abschnitt `PvCreditSection.tsx` in `StationEnergySetup.tsx`, Farbe in `WeekOverview` und Tagesplan, Spalte und Grund in `StorageControlHistoryCard.tsx`, CSV
- Sperre für ELMI (`device_template = 'elmi_aio'`): Trigger auf `arbitrage_strategies` und `peak_shaving_configs` in Migration 0114; Filter in `arbitrage-ai-strategy`, `loxone-parameter-push`, `peak-shaving-scheduler`, `copilot-analysis` und in den Auswahllisten der beiden Seiten
- Texte in DE, EN, ES, NL; Handbuchschritt; Version 1.64.0, Help, CHANGELOG, RELEASE_NOTES; Regel in `_shared/AGENTS.md`; deine drei Entscheidungen als Memory
- Zuerst nur Staging: Migration 0114, dann Deploy von `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log`, `arbitrage-ai-strategy`, `loxone-parameter-push`, `peak-shaving-scheduler`, `copilot-analysis`. Live folgt erst mit deinem Live-Deploy, dort zuerst Migration 0114

## Tests

- Einzahlung: 10 kW Ladeleistung ohne Netzbezug über 60 s bei 90 % ergibt 0,15 kWh
- Nullregelung lädt bei Einspeisung: Gutschrift mit derselben Formel; „Batterie laden“ im selben Fall: keine Gutschrift
- Obergrenze nimmt den größeren Mindest-Ladestand (AICONO 5 %, ELMI 10 % ergibt 10 %) und rundet den Ladestand ab
- ELMI-Station wird für Stromhandel-Strategie und Lastspitzenkappung abgelehnt; KI-Vorschläge und Copilot lassen sie aus; andere Speicher unverändert
- Mindestleistung mit Netzbezug: Station lädt 5 kW, Hausanschluss bezieht 3 kW, gutgeschrieben wird nur der Anteil von 2 kW
- Nachlauf bei Wolke: Station lädt weiter, Hausanschluss bezieht mehr als die Ladeleistung, Einzahlung 0
- Keine Einzahlung bei fehlendem Hausanschlusswert, fehlender Ladeleistung, Werten aus verschiedenen Lieferungen, ladendem Fahrzeug, „Batterie laden“ und für Lücken über 3 Minuten
- Entnahme verbraucht die älteste Einzahlung zuerst; fehlender Messwert zieht den Sollwert ab
- 0,2 kWh Guthaben bei 30 kW Bedarf: Sollwert auf Guthaben ÷ Laufzeit begrenzt; liegt die Grenze unter der Mindestleistung, 0 kW mit „PV-Guthaben verbraucht“
- Ausgefallener Lauf beim Entladen: abgezogen wird die ganze Zeit bis zur Heartbeat-Ablaufzeit, nicht nur 3 Minuten
- Zwei gleichzeitige Buchungen für denselben Zeitraum ergeben genau eine (gegen die echte SQL-Funktion in PGlite)
- Buchungsfunktion ist für angemeldete Nutzer nicht ausführbar
- Obergrenze: mit Kapazität wird Guthaben über (Ladestand − Mindest-Ladestand) × Kapazität gestrichen; ohne Kapazität keine Kürzung, aber Hinweis
- Fahrzeugabzug ein: Akkuabgabe an das Auto wird abgezogen; aus: nicht
- Guthaben vorhanden und ausreichend: identischer Sollwert wie die normale Nullregelung
- Ablauf: Einzahlung verfällt nach der eingestellten Zeit, „bis verbraucht“ verfällt nie
- Konto nicht lesbar: neue Betriebsart in Ruhe, normale Nullregelung und PV-Überschuss unverändert
- Bestehende Tests zu PV-Überschuss und Nullregelung bleiben unverändert grün (Konto aus)
- Punkt 6: Kapazität und Wirkungsgrad werden gespeichert und wieder geladen; ohne Speicher bleiben beide Felder ausgeblendet und unverändert
- Speichern: Betriebsart ohne eingeschaltetes Konto wird abgelehnt; Wirkungsgrad und Stunden außerhalb der Grenzen werden abgelehnt
- Nach einem Zurücksetzen gilt im Diagramm weiter: eingezahlt − entnommen − verfallen = Änderung des Guthabens; dasselbe nach Ablauf und nach Kürzung durch die Obergrenze
- Diagramm: Stundenwerte werden richtig zu Tagen und Monaten zusammengefasst, auch über die Zeitumstellung; Summe der Säulen entspricht den Buchungen
- Prüfung im Browser an deiner Station, ohne zu speichern; danach ein echter Regellauf im Regelverlauf

## Optionale Ideen

- Während der Fahrzeugladung die Ladeleistung des Autos (Register 1300–1360) abziehen statt gar nichts gutzuschreiben

## Nach der Umsetzung zu melden

- Testergebnis
- Stand Staging (Migration 0114, Funktionen, Prüfung im Browser, echter Regellauf)
- Ob die ELMI in Stromhandel und Lastspitzenkappung nicht mehr wählbar ist
- Heartbeat-Ablauf und Laufabstand mit Fundstelle im Code
