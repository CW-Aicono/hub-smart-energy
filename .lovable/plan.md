# Modbus-/Loxone-Ladepunkt sauber von OCPP trennen (v1.53.0)

## Was ich geprüft habe

- **Statistik leer:** Für die „ELMi AiO360“ gibt es keinen einzigen Statistik-Eintrag. Die 5-Minuten-Erfassung schreibt nur für Stationen, die sich schon einmal per OCPP gemeldet haben, und bewertet „online“ ausschließlich über die OCPP-Verbindung. Deine Vermutung stimmt.
- **Warnung „Verbindung getrennt“:** Sie hängt am OCPP-Status der Station (steht bei der ELMI fest auf „offline“), nicht am Heartbeat.
- **Reiter:** Alle neun Reiter werden immer angezeigt, unabhängig von der Anbindungsart. OCPP-ID und Passwort sind im Bearbeiten-Dialog Pflichtfelder.
- **Anlegen:** Es gibt zwei getrennte Knöpfe („Modbus-Wallbox“ und „Ladepunkt hinzufügen“).
- **Zählerstand:** AICONO zeigt aktuell **26 kWh**. Das ist laut deiner Rückmeldung der Ausgang **MrD (gelieferte kWh)** des Loxone-Zählerbausteins „ELMi AiO 360_Netzleistung“. Richtig für die Bewertung wäre **MrC (aufgenommene kWh, ca. 800 kWh)**. AICONO wählt bei Zweirichtungszählern heute automatisch nur eine Richtung aus und speichert die andere nicht.

## Umsetzung

### 1. Ein Knopf, zwei Masken
- „Ladepunkt hinzufügen“ fragt als Erstes die **Verbindungsart**: **OCPP** oder **Modbus**.
- OCPP → bisherige Maske (Vorlage zuerst, OCPP-ID, Passwort usw.), unverändert.
- Modbus → bisherige Modbus-Maske (Vorlage, AC/DC, Anzahl Ladepunkte, Anbindung über Loxone Miniserver oder AICONO Gateway).
- Der separate Knopf „Modbus-Wallbox“ entfällt. „Duplizieren“ bleibt wie bisher.

### 2. Detailseite je nach Verbindungsart
Bei einem Modbus-/Loxone-Ladepunkt werden ausgeblendet:
- Reiter **OCPP-Log, Wartung, Eichrecht, Zugangssteuerung**
- im Reiter **Details → Bearbeiten**: OCPP-ID, OCPP-Passwort und die übrigen OCPP-Einstellungen (auch in der Leseansicht)
- OCPP-Fernbefehle (Neustart, Fernstart, Entriegeln …) und der OCPP-QR-Code, da sie ohne OCPP nichts bewirken

Bei OCPP-Ladepunkten bleibt alles exakt wie heute. Die interne OCPP-Kennung des Modbus-Ladepunkts bleibt unsichtbar gespeichert, damit bestehende Verknüpfungen (Zähler, Abrechnungstabellen) nicht brechen.

### 3. Statistik aus dem Heartbeat
- Der regelmäßige Miniserver-Abruf (ca. alle 2 Minuten) bewertet für jeden Loxone-Ladepunkt „online/offline“ mit **derselben Regel wie die Anzeige** (Heartbeat-Rückmeldung; ohne Rückmeldung: aktueller Miniserver-Stand) und speichert Ergebnis und Zeitpunkt am Ladepunkt.
- Die 5-Minuten-Statistik nimmt Loxone-Ladepunkte auf und nutzt diesen Wert; ist er älter als 10 Minuten, zählt der Abschnitt als offline.
- Stabilität (30 Tage) und Tagesverlauf füllen sich ab dem Deploy. Rückwirkend gibt es keine Werte.

### 4. Warnungen passend zur Verbindungsart
- Modbus/Loxone: statt „per OCPP getrennt“ erscheint nur dann eine Warnung, wenn die Station laut Heartbeat offline ist – Text: „Keine Heartbeat-Rückmeldung von der Ladestation“ bzw. „Miniserver-Stand veraltet“, mit Zeitpunkt.
- Die automatische Störungsaufgabe bei „offline“ richtet sich bei diesen Ladepunkten ebenfalls nach dem Heartbeat.
- OCPP-Ladepunkte: unverändert.

### 5. Zählerstand: Bezug und Lieferung
- Der Miniserver-Abruf speichert künftig **beide** Zählerstände des Bausteins: MrC (Bezug) und MrD (Lieferung).
- Beim Ladepunkt werden beide angezeigt: **„Zählerstand Bezug“** (MrC) als Hauptwert und **„Zählerstand Lieferung“** (MrD) daneben, jeweils mit Nachkommastellen. PF bleibt die aktuelle Leistung.
- Der mit dem Ladepunkt verknüpfte Zähler nutzt für die Auswertung den Bezug (MrC).
- Die automatische Richtungswahl für alle anderen Loxone-Zähler (z. B. PV) bleibt unverändert, damit dort keine Werte springen.
- Prüfung: Anzeige muss ca. 800 kWh Bezug und 26 kWh Lieferung zeigen.

### 6. ELMI-Registertabelle bereinigen
- Entfernt: **1002, 1048, 1050, 1054, 1056, 1064, 1080, 1082** (Lesen) und **1202** (Schreiben).
- Die dahinterliegenden gespeicherten Zuordnungen dieser Register werden bei allen ELMI-Speichern **mitgelöscht** – es bleiben keine unsichtbaren Verknüpfungen zurück. Alle anderen Zuordnungen bleiben erhalten.
- Vor dem Löschen prüfe ich, dass Regelung, Heartbeat und Ladestatus keines dieser Register verwenden.

### 7. Begleitend
- Handbuch und Versionshinweise in allen vier Sprachen, Version 1.53.0, Changelog, Roadmap-Karte.
- Tests: Statistik-Regel für Loxone-Ladepunkte, Sichtbarkeit der Reiter je Verbindungsart, Registerliste.
- Prüfung in der Vorschau: ELMI-Detailseite (Reiter, Warnung, Statistik-Eintrag nach dem nächsten Lauf) und ein OCPP-Ladepunkt als Gegenprobe.

## Technische Details

- Migration 0101 (wiederholbar): `charge_points.loxone_online boolean`, `loxone_online_checked_at timestamptz`; `snapshot_charge_point_uptime()` erweitert um `data_source = 'loxone'` (online = `loxone_online` und `loxone_online_checked_at` jünger als 10 min); OCPP-Zweig unverändert. `live-release-check.sql` prüft Spalten und Funktion. OCPP-Felder bleiben unberührt.
- Online-Regel: `resolveLoxoneChargePointLive`/`heartbeatAckOnline` bleiben die einzige Quelle; der serverseitige Aufruf erfolgt im `loxone-api`-Sensorabruf über eine nach `_shared/` verlegte, vom Frontend re-exportierte Fassung. Keine zusätzlichen Cron-Jobs, keine zusätzlichen Miniserver-Aufrufe.
- UI: `ChargePointDetail.tsx` (Reiter, Formular, Warnungen, Störungsaufgabe über `data_source`), `ChargingPoints.tsx` (ein Dialog mit Verbindungsart, `ModbusWallboxWizard` als eingebettete Maske statt eigenem Knopf; Gateway-Assistent `RemoteDeviceWizard` behält seinen Einstieg).
- Zählerstand: `loxone-api` ergänzt je Sensor additiv `totalConsumption`/`totalDelivery` im Snapshot (bestehende Felder `secondaryValue` und Richtungslogik unverändert); `src/lib/loxoneChargePoint.ts` liefert `energyKwh` (Bezug) und neu `deliveryKwh`; Anzeige in `LoxoneLiveSourceCard`/`LoxoneLiveValues`. Schreibweg des gespiegelten Zählers (`linked_meter_id`) wird für Loxone-Ladepunkte auf Bezug geprüft.
- Register: `src/lib/elmiRegisters.ts`, `ElmiStorageControlCard.tsx` (Zeile 1202), Übersetzungsschlüssel, `elmiRegisters.test.ts`. Migration 0101 entfernt zusätzlich die Schlüssel der gestrichenen Register aus `energy_storages.register_bindings` (wiederholbar, nur diese Schlüssel). `wallbox_modbus_templates.read_map` bleibt unverändert.
- Live: Migration 0101 muss vor dem Frontend laufen.

## Optionale Ideen
- Reiter „Ladevorgänge“ bei Modbus-Ladepunkten ausblenden, solange Ladevorgänge nur über OCPP erfasst werden.
