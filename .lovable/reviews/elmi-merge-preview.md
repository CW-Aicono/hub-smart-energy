# Vorschau: ELMI-OCPP-Eintrag mit der Modbus-Station zusammenführen

Stand der rein lesenden Prüfung: 11.12.2026, ca. 09:30 UTC. **Es wurde noch nichts zusammengeführt oder verändert.**

## Die beiden Einträge

- **Quelle (wird anschließend archiviert):** „ELMI (Nicht mehr hier Angebuden sondern anderes Backend)“, OCPP an AICONO, zwei Anschlüsse. Letzter Heartbeat: 04.12.2026 07:39:58 UTC; derzeit nicht verbunden.
- **Ziel (bleibt bestehen):** „ELMi AiO360“, Modbus-Regelung, OCPP derzeit an ein fremdes Backend, zwei Anschlüsse und ein Batteriespeicher.

## Ladevorgänge, die auf „ELMi AiO360“ umziehen würden

| Beginn (UTC) | Ende (UTC) | Anschluss | Energie | RFID |
|---|---|---:|---:|---|
| 30.10.2026 15:54:31 | 30.10.2026 15:55:56 | 1 | 1,104 kWh | 041830F2546C80 |
| 03.11.2026 07:03:07 | 03.11.2026 07:48:44 | 2 | 55,482 kWh | 1BE6B10F |
| 07.11.2026 10:58:46 | 07.11.2026 11:08:43 | 1 | 5,585 kWh | 041830F2546C80 |
| 09.11.2026 16:15:56 | 09.11.2026 17:17:29 | 2 | 82,696 kWh | 1BE6B10F |
| 13.11.2026 13:50:59 | 13.11.2026 14:22:45 | 1 | 22,731 kWh | 041830F2546C80 |
| 01.12.2026 16:30:47 | 01.12.2026 16:32:13 | 2 | 3,083 kWh | EB04B20F |
| 01.12.2026 16:33:29 | 01.12.2026 16:33:54 | 2 | 0,795 kWh | EB04B20F |
| 01.12.2026 16:35:53 | 01.12.2026 16:37:49 | 2 | 4,865 kWh | EB04B20F |
| 01.12.2026 16:40:16 | 01.12.2026 16:46:50 | 2 | 13,083 kWh | EB04B20F |
| 03.12.2026 15:10:22 | 03.12.2026 16:05:27 | 2 | 148,213 kWh | 041830F2546C80 |
| 03.12.2026 15:11:33 | 03.12.2026 15:33:09 | 1 | 13,526 kWh | 53A1A2E5 |

**Zusammen:** 11 abgeschlossene OCPP-Ladevorgänge, 351,163 kWh. Anschluss 1: 4 Vorgänge / 42,946 kWh; Anschluss 2: 7 Vorgänge / 308,217 kWh. Kein offener Ladevorgang.

## Weitere betroffene Daten

- 628.659 OCPP-Messwerte (30.10. bis 04.12.2026) und 1.425 OCPP-Protokolleinträge.
- 46.357 Zählerstände und 8.975 Fünf-Minuten-Leistungswerte ziehen auf den vorhandenen Zähler der Zielstation um. Dieser Zähler hat derzeit keine eigenen Messwerte; es gibt **keine Zeitpunkt-Konflikte**.
- OCPP-ID, gespeicherter Passwort-Prüfwert, Geräteeinstellungen und Anschlussstatus der Quelle gehen auf die Zielstation. Das Passwort bleibt dabei nicht lesbar.
- Zwei Anschlüsse bleiben erhalten; ihre Nummern 1 und 2 passen zusammen.
- Zehn bereits abgeschlossene OCPP-Befehle bleiben als Verlauf erhalten und werden **nicht erneut ausgeführt**.
- Keine Benutzergruppen-, Bezahlterminal-, Speicher- oder Roaming-Zuordnung an der Quelle.

## Was ausdrücklich unverändert bleibt

- **Keine Rechnungen betroffen:** Keiner der elf Ladevorgänge ist mit einer Rechnung verknüpft; es gibt auch keine direkte Rechnung zu einem dieser Vorgänge. Die Funktion ändert grundsätzlich keine Rechnungen oder deren Snapshots.
- Keine aktiven Ladeprofile; deshalb ist kein `ClearChargingProfile` an die Station zu senden.
- Der separate, bereits abgeschlossene **Modbus-Ladevorgang an der Zielstation bleibt unverändert**. Er weist derzeit unrealistische 60.773,322 kWh und 942.000 kW Spitzenleistung aus; das ist ein separater Datenqualitätsfehler und wird durch diese Zusammenführung nicht korrigiert.
- Die Gruppenzuordnung „DC Ladestation“ wird nicht übernommen: Die Zielstation hat bereits ihr eigenes Modbus-Energiemanagement; die Gruppe hat PV-Überschussladen für OCPP aktiviert. Die bestehende Gruppe selbst bleibt unverändert.
- Nach dem Zusammenführen bleibt die OCPP-Anbindung zunächst auf **„fremdes Backend“**. Erst ein separater, bestätigter Wechsel stellt auf „OCPP an AICONO“ um. So entstehen nicht unbeabsichtigt zwei konkurrierende Backends.

## Vorgesehener Ablauf nach deiner Freigabe

1. Eine Transaktion sperrt beide Einträge und prüft die Vorschauwerte erneut.
2. Ladevorgänge, Messwerte, Zählerstände, Protokolle und technische Zuordnungen ziehen um; Rechnungen bleiben unangetastet.
3. Der bisherige Zähler der Zielstation bleibt der eine Zähler; der bisherige Quell-Zähler wird archiviert.
4. Der alte OCPP-Eintrag wird archiviert statt gelöscht und gibt die OCPP-ID an die Zielstation ab.
5. Ein Audit-Eintrag hält Quelle, Ziel und Anzahlen fest. Bei jedem Fehler wird der gesamte Vorgang zurückgerollt.
