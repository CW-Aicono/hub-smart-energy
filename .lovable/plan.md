# Plan v1.64.0: PV-Konto und „Nullregelung nur mit PV-Strom“ (ELMI)

## Ziel

Der Strom, den die Station bei PV-Überschuss in den Akku lädt, wird als Guthaben in kWh mitgezählt. Eine neue Betriebsart im Zeitplan entlädt nur so viel, wie auf diesem Konto liegt. Die bisherigen Betriebsarten „PV-Überschuss“, „Nullregelung“, „Batterie laden“ und „Ruhe“ arbeiten unverändert weiter.

## Deine Entscheidungen

- Was ein Fahrzeug aus dem Akku lädt, wird nicht vom PV-Konto abgezogen.
- Der Wirkungsgrad ist je Station einstellbar (Vorschlag 90 %).
- Jede eingezahlte Menge gilt wahlweise „bis sie verbraucht ist“ oder für eine einstellbare Zeit.

## Was du in der Oberfläche siehst

Neuer Abschnitt „PV-Konto“ im Energiemanagement der Station, standardmäßig ausgeschaltet:

- Schalter „PV-Konto verwenden“
- Wirkungsgrad in Prozent (50 bis 100, Vorschlag 90)
- Gültigkeit des Guthabens: „bis verbraucht“ oder „läuft ab nach … Stunden“ (1 bis 168)
- Anzeige: aktuelles Guthaben in kWh, heute eingezahlt, heute entnommen, bei Ablaufzeit zusätzlich „nächste Menge läuft ab um …“
- Knopf „Guthaben auf 0 setzen“ mit Rückfrage und Audit-Eintrag

Zeitplan:

- Neue Betriebsart „Nullregelung nur mit PV-Strom“, nur wählbar, wenn das PV-Konto eingeschaltet ist
- Eigene Farbe in Tagesplan und Wochenübersicht
- Das PV-Konto lässt sich nicht ausschalten, solange ein Zeitfenster diese Betriebsart nutzt (Hinweis statt stillem Entfernen)

Regelverlauf und CSV:

- Neue Spalte „PV-Guthaben (kWh)“ mit dem Stand nach dem Lauf und der Änderung im Lauf
- Neuer Grund „PV-Guthaben verbraucht“, wenn die Station deshalb in Ruhe geht

## Wie gerechnet wird

Einzahlen:

- In Fenstern „PV-Überschuss“ und beim Laden innerhalb der neuen Betriebsart (dort lädt die Station nur, wenn das Haus einspeist)
- Menge je Lauf = gemessene Ladeleistung der Station (Register 1070) × Zeit seit dem letzten Lauf × Wirkungsgrad
- Zeit seit dem letzten Lauf höchstens 3 Minuten; fällt ein Lauf aus, wird für die Lücke nichts gutgeschrieben
- Nur mit frischem Messwert; fehlt er, wird nichts gutgeschrieben
- Lädt gerade ein Fahrzeug, wird nichts gutgeschrieben, weil 1070 dann auch den Strom für das Auto enthält
- „Batterie laden“ aus dem Netz zahlt nie ein

Entnehmen:

- Die neue Betriebsart regelt genau wie die heutige Nullregelung (gleiche Grenzen, Mindestleistung, Phasenmessung, Schutz bei Abweichung)
- Je Lauf wird die gemessene Abgabe (Register 1072) × Zeit abgezogen; fehlt der Messwert, zählt der gesendete Sollwert
- Die ältesten Einzahlungen werden zuerst verbraucht
- Guthaben 0 oder kleiner als die Menge für einen Lauf mit Mindestleistung: Sollwert 0 kW, Grund „PV-Guthaben verbraucht“
- Entladen in der normalen „Nullregelung“ zieht ebenfalls vom Konto ab, damit das Guthaben nie größer ist als der PV-Strom im Akku; die normale Nullregelung selbst wird davon nicht begrenzt
- Fahrzeugladung aus dem Akku wird nicht abgezogen (deine Entscheidung)

Ablauf:

- Bei „läuft ab nach … Stunden“ verfällt jede Einzahlung einzeln nach dieser Zeit
- Einzahlungen werden stundenweise zusammengefasst; die Ablaufzeit gilt ab dem Stundenbeginn

Grundsätze:

- Im Zweifel wird weniger gutgeschrieben und mehr abgezogen, nie umgekehrt
- Kann das Konto nicht gelesen werden, geht die neue Betriebsart in Ruhe; alle anderen Betriebsarten laufen normal weiter
- Der Mindest-Ladestand der Station gilt weiter; ein Guthaben hebt ihn nicht auf

## Bestätigte Fakten

- Die ELMI liefert keine Energiezähler und den Ladestand nur in ganzen Prozent; AICONO muss deshalb selbst aus der Leistung mitzählen (Genauigkeit einige Prozent)
- Die Station liefert Ladeleistung und Abgabe getrennt (1070 / 1072); beide stehen dem Regler bei jedem Lauf zur Verfügung
- Der Zeitplan kennt heute für Stationen mit Akku die Betriebsarten Batterie laden, Nullregelung, PV-Überschuss und Ruhe
- An deiner Station ist als Akkukapazität 0 kWh eingetragen; der Plan kommt deshalb ohne Kapazität aus

## Technische Details

- `_shared/storageEms.ts`: `ScheduleMode` um `pv_zero_grid` erweitern, in `BATTERY_WINDOW_MODES` aufnehmen, nie als `default_mode`; `decideEms` bekommt `pvCreditKwh` (null = nicht lesbar) und behandelt `pv_zero_grid` über die bestehende `zeroGrid()`-Rechnung mit Sperre der Entladerichtung (`limiting: "pv_credit_empty"`); `validateEmsSettings` verlangt eingeschaltetes Konto
- Neu `_shared/pvCredit.ts` (reine Funktionen): `creditDeltaKwh`, `consumeFifo`, `expireLots`, `balanceKwh`; Konstanten für maximale Laufzeitlücke (180 s)
- `_shared/zeroGrid.ts`: Konto vor der Entscheidung lesen, nach dem Senden buchen; `storageEmsTrigger.ts` (Sofort-Lauf) nutzt dieselbe Entscheidung, bucht aber nicht doppelt (Buchung nur über die Zeit seit dem letzten gebuchten Lauf)
- Migration 0114, idempotent:
  - `energy_storages`: `pv_credit_enabled boolean default false`, `pv_credit_efficiency_pct numeric default 90`, `pv_credit_validity_hours integer null` (null = bis verbraucht), `pv_credit_last_booked_at timestamptz`
  - Tabelle `storage_pv_credit_lots` (`tenant_id`, `storage_id`, `hour_start`, `credited_kwh`, `used_kwh`, eindeutig je Station und Stunde), GRANT und RLS: Lesen für Nutzer des Tenants, Schreiben nur service_role
  - `storage_control_log`: `pv_credit_kwh`, `pv_credit_delta_kwh`
  - `save_station_energy_setup` um die drei Einstellungen und die Prüfung „Fenster nutzt die Betriebsart, Konto aus“ erweitern; RPC `reset_storage_pv_credit` mit Tenant-Admin-Prüfung und Audit-Zeile
  - Der bestehende SQL-Umwandler `ems_schedule_from_legacy` bleibt unverändert, weil die neue Betriebsart nur in neu gespeicherten Plänen vorkommt
- `storage-control/stationSetup.ts` und `src/lib/stationEnergySetup.ts`: Schema und Formular erweitern
- Oberfläche: neuer Abschnitt `PvCreditSection.tsx` in `StationEnergySetup.tsx`, Farbe in `WeekOverview` und Tagesplan, Spalte und Grund in `StorageControlHistoryCard.tsx`, CSV
- Texte in DE, EN, ES, NL; Handbuchschritt; Version 1.64.0, Help, CHANGELOG, RELEASE_NOTES; Regel in `_shared/AGENTS.md`; deine drei Entscheidungen als Memory
- Deploy der vier Funktionen `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log`; für Live zuerst Migration 0114

## Tests

- Einzahlung: 10 kW über 60 s bei 90 % ergibt 0,15 kWh
- Keine Einzahlung bei fehlendem Messwert, bei ladendem Fahrzeug, bei „Batterie laden“ und für Lücken über 3 Minuten
- Entnahme verbraucht die älteste Einzahlung zuerst; fehlender Messwert zieht den Sollwert ab
- Guthaben leer: Sollwert 0 kW mit Grund „PV-Guthaben verbraucht“; mit Guthaben identischer Sollwert wie die normale Nullregelung
- Ablauf: Einzahlung verfällt nach der eingestellten Zeit, „bis verbraucht“ verfällt nie
- Konto nicht lesbar: neue Betriebsart in Ruhe, normale Nullregelung und PV-Überschuss unverändert
- Bestehende Tests zu PV-Überschuss und Nullregelung bleiben unverändert grün (Konto aus)
- Speichern: Betriebsart ohne eingeschaltetes Konto wird abgelehnt; Wirkungsgrad und Stunden außerhalb der Grenzen werden abgelehnt
- Sofort-Lauf und regulärer Lauf kurz hintereinander buchen nicht doppelt
- Prüfung im Browser an deiner Station, ohne zu speichern; danach ein echter Regellauf im Regelverlauf

## Von mir festgelegt, bitte prüfen

1. Auch die normale „Nullregelung“ zieht beim Entladen vom PV-Konto ab (sie wird aber nicht davon begrenzt).
2. Während ein Fahrzeug lädt, wird nichts gutgeschrieben.
3. Laden innerhalb der neuen Betriebsart zählt als Einzahlung.

## Optionale Ideen

- Guthaben zusätzlich durch den Ladestand deckeln, sobald eine Akkukapazität eingetragen ist
- Während der Fahrzeugladung die Ladeleistung des Autos (Register 1300–1360) abziehen statt gar nichts gutzuschreiben
- Tagesdiagramm „eingezahlt / entnommen“
