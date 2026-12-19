# Änderungsprotokoll (intern)

## v1.72.0 – 19.12.2026 (Rechte nur noch aus Paketen; nur Staging)
- Auftrag v2 vom 19.12.: Ob ein Tenant ein Modul sieht, ergibt sich nur noch aus Basis-Paket, gültiger Paketbuchung, gültigen Einheiten (Ladepunkt, weitere Liegenschaft, Remote-Support) und Einzelfreischaltung. `tenant_modules.is_enabled` zählt nicht mehr für die Sichtbarkeit und bleibt nur für die Altabrechnung.
- Migrationen 0137–0141 (byte-identische Kopien in `supabase/migrations/20261219…`), alle wiederholbar:
  - 0137 `rights_from_packages`: `_tenant_module_sources` (eine Stelle für alle Quellen, nur Server), `effective_tenant_modules` neu (jedes gespeicherte oder gedeckte Modul; sichtbar = gültige Quelle; `valid_until` wie bisher; Berechtigungsprüfung und Rechte unverändert), `tenant_module_sources` (Anzeige, gleiche Berechtigung), `tenants_with_module` (nur Server), `set_tenant_module_grant` (kaufmännische Portal-Admins, Begründung ≥ 5 Zeichen, Audit `tenant_module.individual_grant` mit vorher/nachher; Altvertrag: `is_enabled` läuft mit). „Freigabeweg“-Prüfung aus `create_license_sale`, `finalize_license_sale_options`, `finalize_license_sale_discount` entfernt; „Nicht im Partnerportfolio“ bleibt.
  - Bestandsschutz einmalig: eingeschaltete Zeilen ohne Paket-, Einheiten- oder Basisdeckung werden Einzelfreischaltung, je Zeile ein Audit-Eintrag (`tenant_module.grant_bestandsschutz`, `migration-0137`). Ein Vermerk an der Spalte verhindert, dass eine Wiederholung zurückgenommene Freischaltungen erneut setzt. Module mit abgelaufener Buchung gelten dabei als gedeckt (beendete Verträge leben nicht wieder auf). Staging: 31 Zeilen bei 2 Tenants, wie vorab gezählt.
  - 0138–0140 `rights_from_packages_selftest()` (13 Fälle, legt zwei Test-Tenants an und rollt alles zurück, nur `service_role`). 0139/0140 korrigieren die Paketauswahl und die Reihenfolge beim Beenden im Test; gültig ist die Fassung aus 0140.
  - 0141: `set_tenant_package_billing` behält bestehende Einzelfreischaltungen, protokolliert neue und setzt keine für Module mit Paket- oder Einheitenbuchung; `portal_tenants_with_module` für Übersichten im Portal (kaufmännische Leser).
- Server-Funktionen: `license-sale` und `package-book` schalten keine Module mehr (kein `setModule`, kein `rollback`, kein Abschalten beim Kündigen); `package-book` prüft die Partner-Zugehörigkeit jetzt selbst (stand vorher in der Schalt-Funktion). Buchung durch das Portal ergänzt weiter das Partner-Portfolio, jetzt mit Audit `partner_module.extend`. `partner-set-tenant-module` und `portal-set-tenant-module` antworten mit 410. `adhoc-charge-orchestrator` (Testlauf), `savings-share-calculate`, `savings-share-baseline` fragen `_shared/tenantModuleRights.ts`; `send-charging-invoices` wählt Tenants über `tenants_with_module('ev_charging')`. `sales-convert-to-tenant`: Angebots-Module außerhalb der Basis erhalten eine Einzelfreischaltung mit Audit `tenant_module.grant_from_offer` (ohne Protokolleintrag keine Freischaltung).
- Oberfläche: Karte „Rechte aus Paketen“ im Portal- und Partner-Kundendetail (Quelle je Modul, „Gültig bis“, „Beta / Pilot“); Einzelfreischaltung mit Pflicht-Begründung nur für kaufmännische Portal-Admins, Hinweis „Altvertrag: Modul wird ab sofort monatlich berechnet / nicht mehr berechnet“. Alle Modulschalter entfernt (Ladeinfrastruktur-Karte, „Sonderfälle“, Altvertrag-Tabelle, Partner-Modulliste, C-Level-Dashboard-Liste, unbenutzter Modul-Dialog). Modulliste der App kommt aus der Rechteberechnung; bei Fehler nur Basis. Altvertrag-Monatssumme rechnet mit dem gespeicherten Schalter. Gain-Sharing- und C-Level-Übersicht lesen die Rechteberechnung. Handbuch (4 Sprachen), Versionshistorie, Version 1.72.0.
- Geändert für Lade-Rechnungen (`send-charging-invoices`), vor dem Live-Deploy prüfen: bisher alle Tenants mit eingeschaltetem Schalter „Ladeinfrastruktur“; jetzt alle Tenants mit laufender Ladepunkt-Buchung, laufendem Paket, das Ladeinfrastruktur enthält, oder Einzelfreischaltung. Entfällt: Schalter ein, aber Buchung beendet und keine Einzelfreischaltung. Neu dabei: gebucht, aber Schalter aus. In Staging ist die Auswahl vorher/nachher gleich.
- Geprüft: Selbsttest 13/13 in Staging; 1.397 Tests in 171 Dateien grün, darin `src/test/` (4 Tests) und der Freigabetest `packageCorrectionSql.test.ts` gegen die neue Rechteberechnung; Datenbanktest gegen die Migrationsdateien (acht Fälle des Auftrags, Einzelfreischaltung, Buchen, Umstellung, zweimaliger Lauf); Oberfläche in Staging als Portal-Admin und Partner-Admin (Anzeige, Dialog geöffnet und abgebrochen, nichts gespeichert); unabhängige Code-Prüfung, fünf Befunde behoben.
- Nicht geprüft: echte Buchung, Kündigung, gespeicherte Einzelfreischaltung und Umwandlung eines Angebots in der Oberfläche; Ansicht als Tenant-Benutzer.
- Offen: Partner und Vertriebspartner lösen bei der Umwandlung eines Angebots Einzelfreischaltungen aus (so beauftragt, protokolliert); saubere Lösung „Pakete direkt aus dem Angebot buchen“ steht im Roadmap-Board.
- Live: nichts ausgerollt. Reihenfolge: Migrationen 0137–0141, dann die neun Funktionen, dann Oberfläche; danach `SELECT public.rights_from_packages_selftest();`.

## v1.71.0 – 14.12.2026 (Zähler-Freigaben in der Benutzerverwaltung; nur Staging)
- Auftrag Leon 14.12.: Variante A (Dialog in den Zeilenaktionen) plus Badge mit Anzahl in der Tabelle.
- Migrationen 0135/0136 (identisch in `supabase/migrations/20261214073000_…` und `…074500_…`), wiederholbar:
  - 0135: RPC `set_user_meter_access_bulk(p_user_id, p_changes jsonb)` – `p_changes` = Liste aus `{meter_id, action: grant|revoke, valid_from, valid_to}`. Erst wird alles geprüft (Benutzer gehört zu einem Tenant, den der Aufrufer verwalten darf; Benutzer ist kein Admin/Portal-Admin; je Zähler `can_manage_meter_access`, gleicher Tenant, Zeitraum, keine Dublette), dann geschrieben. Jede Ablehnung ist ein Fehler und macht den ganzen Aufruf rückgängig. Genau ein Audit-Eintrag `meter_access.bulk_updated` am Benutzer mit `before.grants`/`after.grants`; ohne Änderung kein Eintrag. Der Zeilen-Trigger `user_meter_access_audit` schweigt nur während des Sammelschritts (transaktionslokale Einstellung `app.meter_access_bulk`). Die Einzel-RPCs `set_user_meter_access`/`revoke_user_meter_access` bleiben unverändert und protokollieren weiter je Zeile. Die Migration bricht ab, wenn `meter_visibility_guard()` etwas meldet.
  - 0136: `meter_access_bulk_selftest()` (15 Fälle mit Bestandsdaten, rollt alles zurück, nur Server).
- Oberfläche:
  - Benutzerverwaltung: neue Spalte „Zähler“ mit Badge („3 Zähler“, Tooltip mit Namen; „Keine Freigabe“; bei Admins „Admin – sieht alle Zähler“). Gezählt werden nicht abgelaufene Freigaben auf eingeschränkten Zählern. Klick auf das Badge oder „Zähler-Freigaben verwalten“ im Zeilenmenü öffnet `EditUserMetersDialog`.
  - Dialog: Zähler nach Standort gruppiert, „Alle Zähler dieses Standorts“, je Zähler der Zugriffsweg: „Alle Benutzer“ (ausgegraut, nicht änderbar), „Freigabe“ (Haken + „Gültig ab“/„Gültig bis einschließlich“), „Mieterstrom-Vertrag“ (nur Anzeige mit Ein-/Auszug; eine zusätzliche Freigabe bleibt möglich). Abgelaufene Freigaben ausgegraut mit „Abgelaufen am …“. Ein neuer Haken gilt ab heute unbefristet. Gespeichert werden nur die Unterschiede, in einem Aufruf.
  - Beschriftung „Gültig bis“ heißt in beiden Dialogen „Gültig bis einschließlich“. Beide Dialoge lesen `user_meter_access` und erneuern sich gegenseitig (Abfrageschlüssel `meter-access…`).
  - Handbuch (4 Sprachen), Versionshistorie, Version 1.71.0.
- Geprüft: Selbsttest 15/15 (ein unbekannter Zähler in der Liste → nichts gespeichert; Zähler eines fremden Tenants, Admin eines fremden Tenants, Nicht-Admin, Admin als Ziel, ungültiger Zeitraum, ohne Anmeldung jeweils abgelehnt; ein Audit-Eintrag je Sammelschritt; Einzel-RPC mit eigenem Eintrag; Vollständigkeitsprüfung leer). 20 neue automatische Tests (Regeln, Migration, Dialog inkl. „beide Dialoge zeigen denselben Stand“). Angemeldet in Staging als Tenant-Admin: Badge „1 Zähler“ mit Tooltip, Dialog, Test-Freigabe „ESB Leistung Messschrank Wago“ 14.12.–31.12. gespeichert → Badge „2 Zähler“ → Zähler-Dialog zeigt „14.12.2026 – 31.12.2026“ → über das Zeilenmenü wieder entfernt → Badge „1 Zähler“. Davon bleiben zwei Audit-Einträge `meter_access.bulk_updated` (07:28 UTC) in Staging.
- Nicht geprüft: Zeile „Mieterstrom-Vertrag“ und „Alle Benutzer“ mit echten Daten in der Oberfläche (im Staging-Tenant stehen alle 24 aktiven Zähler auf „eingeschränkt“, der Testbenutzer hat keinen Vertrag) – nur im Komponententest. Speichern als Portal-Admin (technisch) nur über die gemeinsame Prüfung `can_manage_meter_access`, nicht eigens in der Oberfläche.
- Live: nach 0131–0134 die Migrationen 0135/0136, dann Oberfläche. Danach `SELECT public.meter_access_bulk_selftest();`.

## v1.70.0 – 14.12.2026 (Zähler-Sichtbarkeit je Benutzer, Konzept v3; nur Staging)
- Migrationen 0131–0134 (identisch in `supabase/migrations/2026121405…–2026121406…`), alle wiederholbar:
  - 0131: `meters.visibility_mode` (`all`/`restricted`, Standard `all`), Tabelle `user_meter_access` (Zähler, Benutzer, `valid_from`, `valid_to`, Tenant; Lesen nur eigene Zeilen oder Verwalter, kein direktes Schreiben), Trigger für Tenant-Prüfung und Audit (`meter_access.granted/updated/revoked`, `meter.visibility_mode`), RPCs `set_meter_visibility`, `set_user_meter_access`, `revoke_user_meter_access` (Tenant-Admin des eigenen Tenants oder `can_portal_write(…, 'technical')`).
  - Eine Stelle entscheidet: `_meter_windows` → `can_read_meter`, `readable_meter_windows`, `meter_read_scope_dates/ts`. Tenant-Admin nur im eigenen Tenant, Partner wie bisher über die Partner-Zuordnung, `portal_commercial` ohne Messwerte, Mieterstrom nur in der Vertragslaufzeit, virtueller Zähler nur bei lesbaren Quellen (auch Ladepunkt-Quellen).
  - RESTRICTIVE-Regel `meter_visibility` (SELECT/INSERT/UPDATE/DELETE) auf 30 Tabellen mit Zählerbezug und vier Regeln auf `meters`; Zeitbezug je Tabelle (Zeitpunkt, Tag, Woche, Monat, Periode). Partitionen von `meter_power_readings_5min` haben RLS ohne eigene Regel, also keinen Direktzugriff.
  - 13 SECURITY-DEFINER-Funktionen: bisheriger Inhalt heißt `…__unscoped` (nur Server), außen prüft ein Wrapper und schneidet Zeiträume zu; `get_meter_period_sums` und `get_meter_totals_auto` bilden Teil-Monate/-Wochen aus den Tageswerten im Zeitraum. Vier PV-Ist-Funktionen zählen nur lesbare Zähler. 12 Wartungsfunktionen (Aufräumen, Summen neu bilden, Dubletten) sind nur noch für Server und Zeitplaner ausführbar (vorher teils ohne Anmeldung).
  - `meter_visibility_guard()` meldet Tabellen, Ansichten und Funktionen mit Zählerbezug ohne Prüfung; jede der Migrationen bricht ab, wenn sie etwas meldet. Ausnahmen mit Begründung in `meter_visibility_guard_exemptions`.
  - 0132: `meter_visibility_selftest()` (26 Fälle mit Bestandsdaten, rollt alles zurück, nur Server). 0133: schnellere Zeitraum-Prüfung. 0134: `gateway_sensor_snapshots` nur noch für Admins/Partner direkt lesbar, sonst über `readable_sensor_snapshots` (gefiltert).
- Server-Funktionen: `_shared/meterAccess.ts` (+ `meterAccessRules.ts`, `meterAccessInventory.ts`). `board-kpis`, `copilot-analysis`, `copilot-analytics`, `automation-ai-recommendations` lesen Zählerdaten mit den Rechten des Aufrufers; `loxone-api`, `shelly-api`, `gateway-ws`, `schneider-api` filtern jede Sensorliste (und lehnen fremde Gateways mit 403 ab – `loxone-api` `getSensorsCached` prüfte den Tenant bisher nicht); `pv-forecast` gibt den Hinweistext mit Ist-Erträgen nur bei lesbarem PV-Zähler aus; `send-scheduled-report` richtet sich nach dem Ersteller des Berichts; `ppa-settlement-calculate` und `community-allocation-run` geben Summen nur an Aufrufer zurück, die alle Zähler sehen. Alle zwölf in Staging eingespielt.
- Oberfläche: Bereich „Sichtbarkeit & Zugriff“ im Zähler-Dialog (nur Admins), Live-Werte lesen die gefilterte Momentaufnahme, Handbuch (4 Sprachen), Versionshistorie.
- Nebenbefund behoben: Zählerübersicht stürzte beim ersten Laden ab (frühe Rückgabe vor einem Hook in `MetersOverview.tsx`).
- Abweichungen vom Wortlaut des Konzepts, gleiche Wirkung: `valid_from`/`valid_to` sind Tage in Europe/Berlin (beide eingeschlossen) statt Zeitpunkte; Teil-Monate werden aus den Tageswerten im Zeitraum gebildet (die selbst aus den 5-Minuten-Werten stammen), nicht direkt aus den 5-Minuten-Werten. Tabellen mit Wochen-/Monatssummen liefern einem Nutzer mit Zeitraum nur vollständig abgedeckte Wochen/Monate.
- Messung in Staging (zweiter Lauf, warmer Cache, Tenant mit 98 Zählern, 5 Zähler, 30 Tage, `EXPLAIN (ANALYZE, BUFFERS)`):
  - 5-Minuten-Werte (40.086 Zeilen): Admin 21,8 → 27,1 ms (Puffer 2.875 → 5.724), Nutzer 21,6 → 31,7 ms (5.753), Nutzer mit Zeitraum 35,5 ms (35.827 Zeilen; vor 0133 184 ms)
  - Tageswerte (144 Zeilen): Admin 2,2 → 3,2 ms, Nutzer 2,1 → 3,9 ms; Zählerliste (98): 1,4 → 2,0 / 2,2 ms; `meter_readings`: 0,6 → 2,1 / 2,9 ms; `get_power_series_auto`: 16,7 → 16,0 / 16,4 ms
- Geprüft: Selbsttest 26/26 (u. a. Admin von Tenant B mit Zähler-ID aus Tenant A sieht nichts, Monatssumme nur ab Einzug 1.890,649 = 1.890,649 kWh, unbefristete Freigabe, abgelaufene Freigabe, virtueller Zähler, ohne Anmeldung); 1.345 Tests grün; angemeldet in Staging: Zähler-Dialog zeigt den Bereich, `loxone-api`/`shelly-api`/`gateway-ws` liefern den eigenen Tenant und lehnen den fremden mit 403 ab, `board-kpis` 200; ELMI-Regellauf 05:30 UTC nach dem Einspielen ohne Sendefehler.
- Nicht geprüft: ein echter Benutzer mit Rolle „Benutzer“ in der Oberfläche (in Staging gibt es keinen mit Tenant; der Selbsttest stuft dafür einen Admin innerhalb der zurückgerollten Transaktion herab). Gefilterte Sensorlisten für einen solchen Nutzer nur als Regeltest.
- Offen: gespeicherte PPA-/Community-Abrechnungen (abgeleitete Summen) sind nicht Teil der Zählerregel; `charging_session_meter_records` hat keinen Zählerbezug.
- Live: Migrationen 0131–0134 zuerst und außerhalb der Spitzenzeiten, dann die zwölf Funktionen, dann Oberfläche. Danach `SELECT * FROM public.meter_visibility_guard();` (muss leer sein) und `SELECT public.meter_visibility_selftest();`. In Live verlieren angemeldete Benutzer den direkten Aufruf der Wartungsfunktionen; Zeitplaner und Server-Funktionen sind nicht betroffen.

## 11.12.2026 – Einmalige Bereinigung in Staging: alter OCPP-Eintrag der ELMI gelöscht (ohne Versionsänderung, keine Migration)
- Entscheidung Leon 11.12.: Der alte OCPP-Eintrag „ELMI (Nicht mehr hier Angebuden sondern anderes Backend)“ (`d760b327`, OCPP-ID `ELMIA131120000001260126003`) wird nicht mehr gebraucht; nur die Modbus-Station „ELMi AiO360“ bleibt. Nur Staging, direkt in den Daten, kein Code und keine Migration. Die Zusammenführung (v1.66.2–v1.69.2) entfällt damit für diesen Eintrag.
- Sicherung vorher (Dateien, `elmi-ocpp-sicherung-2026-12-11`): `ladevorgaenge.csv` 11 Ladevorgänge / 351,163 kWh, `zaehlerstaende.csv` 46.357 Zählerstände (30.10.–04.12.), dazu Ladepunkt, 2 Anschlüsse, Zähler, 34 Tageswerte. Rechnungsprüfung: 0 Verweise in `charging_invoices`, `charging_invoice_sessions`, `adhoc_payment_sessions`; OCMF aller 11 Vorgänge `unsigned`.
- Die 415.125 umgezogenen Messwerte an der ELMI wurden nur über `charge_point_sample_move_steps` bestimmt (97 Schritte, alle `ok`/`forward`): Zeilen im Zeitraum der Schritte 415.125 = Summe `rows_moved`, Wertsumme 47.091.644.157 = Summe `value_sum`, 0 Zeilen der Station außerhalb. Die Schritte speichern keine Zeilen-IDs; die Übereinstimmung von Anzahl und Wertsumme ist der Nachweis.
- Löschen in Paketen (je Paket eigene Transaktion, Pause 3–5 s, Abbruch bei Paketdauer über 10 s, Dauer je Paket in `audit_logs` `charge_point.cleanup_samples_batch`): 13:49–14:13 UTC, zuerst 5.000er, nach dem ersten Abbruch 3.000er Pakete. Üblich 1,3–5,7 s; zwei Abbrüche durch die Zeitgrenze (14:00 UTC 10,7 s, 14:12 UTC 11,9 s), jeweils Datenbank geprüft (Speicher 71 % / 66 %, 21 / 18 von 60 Verbindungen) und fortgesetzt. ELMI-Regelläufe 13:48–14:15 UTC alle ohne Sendefehler.
- Anzahlen vorher → nachher:
  - `ocpp_meter_samples` alter Eintrag 213.534 → 0; an „ELMi AiO360“ 415.125 → 0 (zusammen 628.659); Tabelle gesamt 2.676.518 → rund 2.048.000 (0MP2 Mennekes, Ost 1 unverändert)
  - `meter_cumulative_readings` (Zähler `f0c075ec`) 46.357 → 0; `meter_power_readings_5min` 8.975 → 0; `meter_power_readings_hourly` 679 → 0; Tageswerte 34 → 0; `meter_period_totals` 34 → 0; Wochen 6 → 0; Monate 3 → 0
  - `charging_sessions` 11 → 0; `charge_point_uptime_snapshots` 10.196 → 0; `ocpp_message_log` 1.425 → 0; `pending_ocpp_commands` 10 → 0; `location_dlm_devices` 1 → 0
  - `charge_points` 1 → 0 (mit 2 Anschlüssen, Fähigkeiten, Passwort-Hash); `meters` 1 → 0; `charge_point_sample_moves` 1 → 0, `charge_point_sample_move_steps` 97 → 0
- Geprüft danach: kein Umzugs-Job in `cron.job` (0 Treffer, er hatte sich beim Beenden schon abgemeldet); „ELMi AiO360“ unverändert (`loxone`, `external`, Vorlage `elmi_aio_360`, 1 Modbus-Ladevorgang); Abschluss-Eintrag `charge_point.deleted_cleanup` in `audit_logs` mit allen Anzahlen.
- Nicht verändert und offen: Die Dateigröße der Tabellen sinkt durch das Löschen nicht (`ocpp_meter_samples` weiter 958 MB, `meter_cumulative_readings` 527 MB, Datenbank 5,23 GB, Datenträger 48 %); der Platz wird nur intern wiederverwendet. Gruppe „DC Ladestation“ hat jetzt 0 Ladepunkte. Altbestand, nicht aus dieser Bereinigung: 24 Ladevorgänge ohne Ladepunkt, 18.501 5-Minuten-Werte ohne Zähler.
- Messung nach dem Löschen (14:17 UTC): Speicher 68 %, Datenträger 48 %, 19 von 60 Verbindungen. Erneute Messung nach 24 h Normalbetrieb (ab 12.12. 14:20 UTC), erst dann Entscheidung über die Datenbankgröße (Leon).

## v1.69.2 – 11.12.2026 (Zusammenführen ohne Umzug der Rohmesswerte; Störung der Staging-Datenbank)
- Entscheidung Leon: Messwert-Umzug nicht fortsetzen. Umzug am 11.12. 12:56 UTC angehalten bei 415.125 von 628.659; 213.534 Rohmesswerte bleiben am alten OCPP-Eintrag.
- Migration 0130 `merge_without_samples` (wiederholbar): `merge_charge_point_into_station` verschiebt `ocpp_meter_samples` nicht mehr. Prüfung `meter_samples_moved` ersetzt durch `meter_samples_kept` (Anzahl an der Quelle vorher = nachher), `source_empty` ohne Messwerte, weiterhin 18 Prüfungen; Bericht `version: 2`, `samples_kept_at_source`. Neuer Umzugsstatus `stopped` (`charge_point_sample_move_stop`, nur aus `paused`, Audit `charge_point.sample_move_stopped`), sperrt das Archivieren nicht; `charge_point_merge_reports` weist auch einen beendeten Umzug aus.
- Begründung: Alle Leser von `ocpp_meter_samples` (`useChargePointLivePower`, `LiveValues`, Dashboard-Kacheln, `useEnergyData`, `OcppTab` „letzte 400“) lesen nur aktuelle Werte ab einem Zeitpunkt; wochenalte Rohwerte erscheinen in keiner Auswertung. Ladevorgänge, Energie und Zählerstände sind davon unabhängig.
- Oberfläche: Karte zeigt Status „beendet“ und Hinweis; Abschlussbericht mit Prüfzeile „OCPP-Messwerte bleiben unverändert am alten Eintrag“; Handbuch `manual.ev.sampleMove` neu gefasst.
- Störung Staging 11.12.: letzter ELMI-Regellauf 12:30:05 UTC, Lauf 12:33 fehlt bereits (Migration 0129 trägt 12:33:56 UTC); ab 12:38 UTC Anwendung 504/522, Datenbank nahm zeitweise keine Verbindungen an. Anhalten des Umzugs (12:56) brachte keine Erholung. Neustart 13:08 UTC (von Leon freigegeben), ab 13:22 UTC fehlerfrei, ELMI-Regellauf 13:24:03 UTC ohne Sendefehler. Ursache nicht bestätigt. Regelung und Heartbeat der ELMI rund 54 Minuten ohne Protokolleintrag.
- Tests: `chargePointMergeSql.test.ts` 12 (Messwerte bleiben, beendeter Teil-Umzug, Beenden nur aus „angehalten“), `stationMergeReport.test.ts`, `chargePointSampleMoveSql.test.ts` grün.
- Nicht ausgeführt: die Zusammenführung selbst (wartet auf Leon).

## v1.69.1 – 11.12.2026 (Korrektur: Leistung der Modbus-Ladevorgänge, abgebrochene Anstöße des Umzugs)
- Fehler aus v1.66.0: `_shared/modbusSessionRunner.ts` übernahm die Leistung der Ladepunkte (1306/1356) ohne Prüfung. Befund Staging (Ladevorgang `f6885ce9`, 11.12. 08:14–08:26 UTC, Anschluss 2): Der Miniserver lieferte 942.000 mit Einheit „kW“; nach Akku (90 → 82 % von 189 kWh) und Netzbezug (≈ 21 kW) waren es ≈ 94 kW, also Rohwert in 0,1 W (Faktor 10.000, nicht 1.000). Der Rückfall „ohne Einheit = kW“ griff hier nicht, war aber derselbe Fehler und ist entfernt.
- Neu `connectorPowerKw`: Einheit des Miniservers (W/kW/MW), ohne Einheit W; nie Rohwert als kW. `connectorSampleFromSensors(…, maxPowerKw)`: Leistung über Nennleistung × 1,2 (ohne Nennleistung 1.000 kW × 1,2) wird verworfen (`powerImplausible`), der Ladevorgang entsteht weiter aus dem Status.
- `modbusSessions.ts`: `gapS` (Sekunden, die im Ersatzwert fehlen: Lieferabstand über 210 s oder Leistung nicht verwertbar), `implausible`, Ergebnis `incomplete`. Zähler 0 bei lückenhafter Leistung gilt nicht mehr als belegter Wert (`power_integral`, `incomplete`). Im Staging-Fall lagen Lieferungen ca. 4 Minuten auseinander: Das Integral deckte nur etwa 4 der 12 Minuten ab.
- 1310/1360: Register 1360 lieferte in allen Lieferungen des Ladevorgangs 0 (`lastEnergyKwh = 0`), auch jetzt 0 mit Einheit „kWh“. Ursache liegt vor AICONO (Station oder Zuordnung im Miniserver), von hier nicht prüfbar.
- Migration 0129 `modbus_session_invalid_move_aborts` (wiederholbar, ohne feste IDs): `charging_sessions.invalid_reason`/`invalidated_at` (Check: nur `source = 'modbus'`); beendete Modbus-Ladevorgänge mit Spitze über Nennleistung × 1,2 werden als `implausible_power` markiert (Energie 0, Spitze NULL, Ursprungswerte in `modbus_state.invalid_original`, Audit `charging_session.marked_invalid`). `charge_point_sample_move_aborts` + `charge_point_sample_move_status` liefert `aborts` (Anzahl, letzter Abbruch, Art) aus `cron.job_run_details`; Schritt- und Anstoßfunktion des Umzugs unverändert.
- Oberfläche: Ladevorgänge zeigen „ungültig“, „unvollständig (Mindestwert)“, „Leistung unplausibel“; Umzugskarte zeigt abgebrochene Anstöße. Handbuch `manual.ev.modbusPlausibility`.
- Nicht geändert: Der Regler (`vehiclePowerKwFromSensors` in `storageEms.ts`, Live-Anzeige in `loxoneChargePointLive.ts`) liest 1306/1356 weiter als kW. Entscheidung Leon: Skalierung wird im Miniserver korrigiert.
- Für Live vormerken (nicht ausgeführt): 0116 hebt Kundenwerte der PV-Mindestleistung auf 4.140 W an (vorher Liste melden); Passwort-Reihenfolge `ocpp-persistent-api` → 0118 → Oberfläche; 0129 nach 0128, danach `solar-charging-scheduler`.

## v1.69.0 – 11.12.2026 (Teil B Schritt 3b: ein gemeinsames OCPP-Profil, Wechsel der Anbindung, „Modbus + OCPP an AICONO“)
- Migration 0128 `single_ocpp_profile_connection_change` (wiederholbar): `charge_points.ocpp_static_limit` (`{enabled, fuse_a, reserve_kw}`, Check über `ocpp_static_limit_valid`); Trigger `reject_non_single_ocpp_profile` auf `pending_ocpp_commands` (Ein-Profil-Station ohne Modbus: nur Anschluss 0, Profil-ID 1, `ChargePointMaxProfile`, Stufe und Einheit der Vorlage; leistungsbezogenes `ChangeConfiguration` abgelehnt) – eigene Funktion neben der unveränderten Sperre aus 0115; `enforce_station_connection_change` (OCPP → Modbus nur ohne Merkeintrag in `charge_point_active_profile`; Modbus → OCPP an Ein-Profil-Vorlagen nur mit Heartbeat aus, `monitor_only` und Sollwert 0); `enforce_storage_station_not_ocpp_only` (an einer ELMI nur mit OCPP lassen sich Heartbeat/Automatik nicht einschalten).
- Neu `_shared/singleProfileLimit.ts` (kleinster Wert aus Leistungsgrenze, statischer Grenze, Lastmanagement, § 14a; ein Befehl) und `_shared/singleProfileRunner.ts` (`applySingleProfile`, Merkeintrag `source = 'single_limit'`, `current_limit_w`); `_shared/powerLimitSchedule.ts` aus `power-limit-scheduler` herausgelöst. `chargePointControl.ts`: `usesSingleOcppProfile`, `isProfileControlled`, `configProbeReadOnly`.
- Regler: `power-limit-scheduler` sendet an Ein-Profil-Stationen nur das gemeinsame Profil; `dlm-scheduler` und `dlm-realtime-controller` merken dort ihre Vorgabe (`intent_only`) und stoßen das gemeinsame Profil an; `grid-curtailment-apply` ebenso; `solar-charging-scheduler`, `cheap-charging-scheduler`, `charging-mode-run` überspringen sie. ELMI mit Modbus bleibt für alle OCPP-Regler gesperrt.
- Neu Funktion `station-ocpp-control`: `save_static_limit`, `apply_limit`, `change_connection` (Reihenfolge aus `_shared/stationConnectionChange.ts`; OCPP → Modbus: Profile löschen, bis 25 s auf Bestätigung warten, dann umstellen; Modbus → OCPP: Heartbeat/Automatik aus, Sollwert 0, Gegenprobe, dann umstellen; Abbruch vor dem Umstellen bei jedem Fehler; Audit `charge_point.connection_change`).
- `ocpp-persistent-api`: Station mit Modbus-Regelung ohne OCPP an AICONO wird nicht mehr angenommen (403); Antwort enthält `config_read_only`. `docs/ocpp-persistent-server`: `configurationProbe.ts` sendet bei `configReadOnly` nur `GetConfiguration` – wirkt erst nach dem Ausrollen des Test-Containers auf Hetzner.
- Oberfläche: `StationConnectionSetting` (ersetzt `OcppLinkSetting`), `OcppStaticLimitCard`, Vergleich OCPP/Modbus im Reiter „OCPP“ (`compareOcppModbus`, Zustand und Leistung; Energie je Anschluss noch nicht), Quelle des Zustands (`connectorStateSource`: OCPP solange verbunden, sonst Modbus), „Modbus + OCPP an AICONO“ beim Anlegen wählbar. Ein Schreiber je Wert geprüft: nur OCPP schreibt `charge_point_connectors.status`; der gespiegelte Zähler einer Modbus-Station hat keinen Loxone-Sensor und bekommt Stände nur aus OCPP.
- Folge der neuen Regel: Der Wechsel der Datenquelle OCPP → Loxone über die bisherige Karte wird für jede Wallbox abgelehnt, solange Ladeprofile von AICONO gemerkt sind (`ocpp_profiles_active`).
- Funktionen deployed: `station-ocpp-control`, `power-limit-scheduler`, `dlm-scheduler`, `dlm-realtime-controller`, `cheap-charging-scheduler`, `solar-charging-scheduler`, `charging-mode-run`, `grid-curtailment-apply`, `ocpp-persistent-api`.
- Tests: `singleProfileLimit.test.ts` 19, `stationConnectionChange.test.ts` 9, `singleOcppProfileSql.test.ts` 12 (PGlite, echte Migration mit der Sperre aus 0115), Ergänzungen in `stationTemplates`, `chargePointConnection`, `ocppValues`; gesamt 1.315 grün. Browser (Staging, nichts gespeichert): Anlegen mit „Modbus + OCPP an AICONO“, Wechsel-Dialog mit Reihenfolge; Karte „Grenzen über OCPP“ und Vergleich mit in der Anzeige überschriebener Anbindung der ELMI.
- Nicht geprüft: ein echter Wechsel der Anbindung und ein echtes Profil an einer Station (in Staging gibt es keine ELMI mit OCPP an AICONO).

## v1.68.0 – 11.12.2026 (Teil D: statisches Lastmanagement ohne Messgerät)
- Migration 0126 `static_load_management`: `energy_storages.load_management_mode` (`dynamic`/`static`, Standard `dynamic`), Regelverlauf-Spalten `load_mode`/`static_status`, `save_station_energy_setup` speichert und protokolliert den Modus (fehlt die Angabe, bleibt der gespeicherte Wert), Trigger `enforce_storage_static_load_mode` lehnt im statischen Betrieb auf jedem Schreibweg Nullregelung, PV-Überschuss und PV-Konto ab.
- Neu `_shared/staticLimit.ts` (`staticGridKw`): fester Höchstwert = min(Hausanschluss, Station) − Reserve; nach kW senkt der Mehrbezug der Station über dem Sollwert (1070/1072) die Grenze, nach L1/L2/L3 derselbe Vergleich je Phase mit den Stationsströmen (1030–1034, ohne Vorzeichen = Bezug) und -spannungen (1036–1040), nie großzügiger als die kW-Rechnung. Fehlende Stationswerte: fester Höchstwert bleibt (`station_missing` im Regelverlauf), kein 0 kW.
- `availableGridKw` verzweigt nur bei `loadMode === "static"`; die dynamische Rechnung und `phaseLimit.ts` sind unverändert. `decideEms`: statisch sperrt „kein Zählerwert“ nicht; Betriebsarten mit Zählerbedarf senden 0 kW (`static_needs_meter`). § 14a begrenzt weiter. Regler (`zeroGrid.ts`) und Sofort-Lauf (`storageEmsTrigger.ts`) rufen dieselbe Funktion; statisch wird ein noch gespeicherter Referenzzähler nicht gelesen.
- `validateEmsSettings`: statisch ohne Referenzzähler erlaubt, mit Nullregelung/PV-Überschuss/PV-Konto abgelehnt (`static_mode_needs_meter`). Oberfläche: Auswahl „Dynamisch/Statisch“ mit Rückfrage, „Regelung nach“ kW oder L1/L2/L3, fester Höchstwert live, gesperrte Betriebsarten ausgegraut; Umschalten entfernt die gesperrten Zeitfenster und schaltet das PV-Konto aus (`withLoadMode`).
- Funktionen deployed: `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log` (nach der Migration).
- Tests: `staticLoad.test.ts` 18, `staticLoadSql.test.ts` 7 (PGlite, echte Migration). ELMI-Vergleich Staging: 11:21–11:30 UTC `charge_plan` 0 kW (Ziel-Ladestand erreicht), nach dem Ausrollen 11:33/11:36/11:39 UTC identisch, `load_mode = dynamic`, kein Sendefehler.
- Offen: „Nur OCPP an AICONO“ – Absicherung − Reserve als Grenze in dem einen OCPP-Profil (`_shared/singleProfileLimit.ts`) gehört zu Teil B Schritt 3b und ist noch nicht gebaut.

## v1.67.0 – 11.12.2026 (Teil C: Vorlage und Anbindung beim Anlegen)
- Migration 0127 `station_templates`: Tabelle `station_templates` (erlaubte Anbindungen, Modbus-Regelung, ein OCPP-Profil, Einheit, Stufe; nur lesbar), `charge_points.station_template` und `wallbox_modbus_templates.station_template`, `station_connection()`, Trigger `enforce_station_template` (Vorlage nach dem Anlegen geschützt, Anbindung muss zur Vorlage passen, Standard-Vorlagen folgen der Regelquelle), `correct_station_template` (nur `can_portal_write(…, 'technical')`, Begründung, Audit; weg von ELMI nur ohne verknüpften Speicher; markierter Eintrag nie).
- Rückfüllung in der Migration: ELMI (bisherige Erkennung oder verknüpfter ELMI-Speicher) → `elmi_aio_360`, sonst `ocpp_generic`/`modbus_generic`. Ein OCPP-Eintrag derselben Station wie eine Modbus-ELMI (markiert oder Modbus-ELMI im selben Tenant) bleibt ohne Vorlage. Staging: „ELMi AiO360“ → ELMI, alter OCPP-Eintrag → keine, sechs Wallboxen → Standard (OCPP). Wiederholbar (Test).
- Neu `_shared/stationTemplates.ts` (Vorlagenliste, `isElmiTemplate`, `stationConnectionOf`, `energyViewOf`); `isElmiChargePoint`, `usesStationEnergyManagement`, `ElmiStorageControlCard` und `storage-control/stationSetup.ts` erkennen die ELMI an der Vorlage statt am Namen. Abweichung vom Plan: dritte Vorlage `modbus_generic`, damit die bestehende Modbus-Maske für andere Wallboxen weiter funktioniert.
- `AddStationDialog`: Vorlage → Anbindung → Angaben; ELMI wird direkt angelegt (`newStationRow`, Stecker/Anschlüsse/Leistung aus der Vorlage), Standard-Wallboxen öffnen die bisherigen Masken. „Modbus + OCPP an AICONO“ ist sichtbar, aber gesperrt (Teil B Schritt 3b). `StationTemplateSetting` im Reiter „Details“. ELMI „Nur OCPP“: Reiter „Energie“ zeigt nur die Leistungsbegrenzung.
- Reihenfolge: Teil C wurde auf Wunsch vor der ELMI-Zusammenführung gebaut (Messwert-Umzug läuft noch); der markierte Eintrag bleibt ohne Vorlage und für Leistungsbefehle gesperrt (Test mit der Sperre aus 0115).
- Funktionen deployed: `storage-control`, `wallbox-template-control`. Tests: `stationTemplates.test.ts` 13, `stationTemplateSql.test.ts` 14. Browser (Staging, ohne zu speichern): Dialog in drei Schritten, ELMI-Seite, Vorlage an ELMI und altem Eintrag.

## v1.66.4 – 11.12.2026 (Teil B, Schritt 3: Messwerte in Teilschritten umziehen)
- Migration 0125 `charge_point_sample_move`: Tabellen `charge_point_sample_moves` und `charge_point_sample_move_steps` (RLS an, kein direkter Zugriff), Funktionen `charge_point_sample_move_start/step/tick/control/status/cron`. Die Migration verschiebt nichts und legt keinen Zeitplan an.
- Ein Schritt = eine Transaktion: älteste Messwerte zuerst, Anzahl und Fingerabdruck (id, Wert, Zeit) vorher/nachher; Abweichung nimmt nur diesen Schritt zurück und hält an (`paused` mit Grund). Schrittgröße 500–5.000, passt sich an die gemessene Dauer an (Ziel unter 20 s, Limit 50 s). Exakte Gegenzählung am alten Eintrag beim ersten Schritt, alle 25 Schritte und am Ende; dazwischen nur die Prüfung des Schritts (eine Vollzählung dauert etwa 8 s).
- Schutz: Halt bei neuen Messwerten an der Quelle, geänderter Markierung, Datenbankwachstum über 1 GB. Start nur für markierte Quellen, nicht doppelt, nicht bei eigenen Messwerten des Ziels im selben Zeitraum (sonst wäre das Zurücknehmen nicht eindeutig). Zurücknehmen in Teilschritten über `control(…, 'revert')`.
- Anstoß: pg_cron-Job `charge-point-sample-move` jede Minute, wird erst beim Start angelegt und entfernt sich selbst, sobald kein Umzug mehr läuft. In Live entsteht ohne Start kein Job.
- Trigger `charge_points_block_archive_during_sample_move`: Quelle kann bei offenem Umzug nicht archiviert (zusammengeführt) werden. `charge_point_merge_reports` liefert `sample_move` für den Abschlussbericht (eigener Abschnitt in PDF/CSV).
- `StationMergeCard`: Fortschritt des Umzugs (Anzahl, Teilschritte, letzter Schritt, Halt mit Grund); „Vorschau prüfen“ bei offenem Umzug gesperrt.
- Tests: `chargePointSampleMoveSql.test.ts` 10 (vollständiger Umzug, Reihenfolge, Pause/Fortsetzen, fehlerhafter Schritt, neue Messwerte, Gegenzählung, Zurücknehmen, Startregeln, Archivsperre, Wiederholbarkeit/Rechte), `stationMergeReport.test.ts` +1.
- Start in Staging am 11.12. für die ELMI: Umzug `3a0959c4-…`, 628.659 Messwerte, Ziel vorher 0.

## v1.66.3 – 11.12.2026 (Teil B, Schritt 3: Abschlussbericht der Zusammenführung)
- Migration 0124 `charge_point_merge_report`: `merge_charge_point_into_station` erfasst in derselben Transaktion den Bestand von Quelle und Ziel vorher/nachher, die tatsächlich verschobenen Zeilen (`ROW_COUNT`) und 18 Prüfungen (`charge_point_merge_check`), darunter Rechnungs-Fingerabdruck (`charge_point_merge_invoice_fingerprint`), unveränderte Modbus-Ladevorgänge, leere und archivierte Quelle. Der Bericht steht in `audit_logs.metadata.report`; RFID-Kennungen werden nicht gespeichert.
- Strenger als bisher: Schlägt eine Prüfung fehl (`merge_verification_failed`), wird alles zurückgerollt. Das gilt auch, wenn die in der Vorschau gezählten OCPP-Messwerte nicht genau der verschobenen Anzahl entsprechen (bisher nur „≥ 0“ geprüft).
- Zeitlimits bleiben in der Funktionsdefinition erhalten (15 min, Sperr-Wartezeit 10 s); `CREATE OR REPLACE` hätte sie sonst entfernt. Test dazu.
- Neue Lesefunktion `charge_point_merge_reports(uuid)` (nur `can_admin_charge_point`), Hilfsfunktionen ohne Ausführungsrecht für Browser-Rollen.
- `StationMergeCard`: Abschnitt „Abgeschlossene Zusammenführungen“ mit Ergebnis-Kennzeichen und Export als PDF (`stationMergeReportPdf.ts`, jsPDF) und CSV (`stationMergeReport.ts`, Semikolon/BOM, `safeRows`). Die Karte bleibt nach der Zusammenführung sichtbar.
- Tests: `chargePointMergeSql.test.ts` jetzt 11 (Bericht vollständig, Abbruch bei abweichender Anzahl ohne Bericht, Leserecht und Zeitlimits), `stationMergeReport.test.ts` 3.
- ELMI-Zusammenführung in Staging: zweiter Ausführungsversuch am 11.12. 10:05–10:20 UTC mit der neuen Funktion. Nach 15 min vom Funktionslimit abgebrochen und vollständig zurückgerollt (nachgelesen: 11 OCPP-Ladevorgänge am alten Eintrag, Ziel ohne OCPP-Vorgänge, kein Audit-Eintrag, kein Bericht). ELMI-Regelläufe 10:06–10:21 UTC ohne Sendefehler. Datenträgerbelegung danach 54 % (vorher 48 %) durch die zwei zurückgerollten Läufe. Kein weiterer Versuch als Einzeltransaktion; der Bericht ist deshalb nur mit Tests und einem Probe-PDF geprüft, nicht mit einem echten Eintrag in der Anwendung.

## v1.66.2 – 11.12.2026 (Teil B, Schritt 3: Vorschau und sichere Zusammenführung vorbereitet)
- Migrationen 0119–0123 `charge_point_merge_preview`, `charge_point_merge_sample_count`, `charge_point_merge_meter_stats`, `charge_point_merge_timeouts`, `charge_point_merge_execution_timeout`: rein lesende Vorschau und transaktionales `merge_charge_point_into_station`. Nur derselbe Tenant, Tenant-Admins oder Portal-Admins mit technischem Schreibrecht; Quelle muss ausdrücklich über `controlled_by_charge_point_id` zur Modbus-Station gehören. Offene Vorgänge/Befehle, Zählerkonflikte, unterschiedliche Anschlüsse oder manuell zu prüfende Zuordnungen sperren. Ausführung nur mit unveränderter aktueller Vorschau; beide Ladepunkte werden gesperrt. Messwertzahl und Zählerstatistik sind separate Admin-Abfragen (30 s), die Transaktion ist auf 15 min und 10 s Sperr-Wartezeit begrenzt; das allgemeine 8-s-Limit von `authenticated` bleibt unverändert.
- Beim späteren Zusammenführen ziehen Ladevorgänge, OCPP-Messwerte/-Protokolle, Zählerstände und Leistungswerte auf die Station bzw. ihren vorhandenen Zähler um. RFID und Rechnungsverknüpfungen bleiben erhalten; Rechnungen und Snapshots werden nicht geändert. OCPP-ID, Passwort-Prüfwert und Konfiguration gehen auf die Station, der alte Eintrag und sein Zähler werden archiviert. Gruppen- und Regelungseinstellungen der Modbus-Station sowie `ocpp_link` bleiben unverändert. Bekannte AICONO-Profile erzeugen je einen `ClearChargingProfile`, Merkeinträge werden entfernt; alte abgeschlossene Befehle laufen nicht erneut.
- `StationMergeCard` im Reiter „OCPP“: Kandidatenliste, vollständige Vorschau mit Ladevorgängen und Anzahlen, Sperrhinweis, Bestätigung durch Eingabe des exakten Stationsnamens. Die eigentliche ELMI-Zusammenführung wurde in diesem Schritt **nicht ausgeführt**.
- Reale Staging-Vorschau (11.12., nur gelesen): 11 abgeschlossene OCPP-Ladevorgänge / 351,163 kWh (Anschluss 1: 4 / 42,946 kWh; Anschluss 2: 7 / 308,217 kWh), keine offenen Vorgänge oder Rechnungsverknüpfungen, keine aktiven Profile, 628.659 OCPP-Messwerte, 1.425 Protokolle, 46.357 Zählerstände und 8.975 Leistungswerte ohne Zeitpunkt-Konflikte. Zehn alte Befehle sind abgeschlossen. Die Gruppe „DC Ladestation“ wird nicht übernommen; Anbindung bleibt zunächst „fremdes Backend“.
- Separater Datenqualitätsbefund, nicht Teil der Zusammenführung: Der eine bestehende Modbus-Ladevorgang an der Zielstation enthält 60.773,322 kWh und 942.000 kW Spitzenleistung (Ersatzintegral), offensichtlich falsche Einheit/Skalierung. Er bleibt unverändert und wird nicht mit OCPP-Daten vermischt.
- Tests `chargePointMergeSql.test.ts` (8, PGlite): Vorschau, Sperren, vollständige Übernahme, Rechnung/Snapshot unverändert, stale Preview ohne Änderung, Clear-Befehle, doppelte Ausführung, Berechtigungen und begrenzte Funktions-Zeitlimits.
- Ausführungsnachweise: Die erste Vorschau scheiterte am 8-s-Rollenlimit; nach der Aufteilung wurden alle drei Vorschau-Aufrufe mit HTTP 200 und den erwarteten 11 / 628.659 / 46.357 Werten im Browser bestätigt. Der erste Ausführungsversuch erreichte das anfängliche 2-min-Funktionslimit und wurde vollständig zurückgerollt (Quelle unverändert, Ziel ohne OCPP-Vorgänge/Messwerte, kein Audit). Danach wurde nur diese manuelle Transaktion auf höchstens 15 min begrenzt.

## v1.66.1 – 11.12.2026 (Teil B, Schritt 2 von 3)
- Reiter „OCPP“ am Ladepunkt (Leon, freigegebener Plan Teil B): `OcppTab.tsx` ersetzt den bisherigen Reiter „OCPP-Log“ (Adresse `ocpp-log` bleibt). Aufbau: Verbindung (Adresse für die Wallbox, Ladepunkt-ID, ws/wss, Anmeldung, Status, letzter Heartbeat, Bearbeiten direkt dort), Passwort, OCPP-Daten in aufklappbaren Gruppen (Herstellerdaten, Status je Anschluss, Messgrößen je Anschluss/Phase aus `ocpp_meter_samples`, aktive Profile aus `charge_point_active_profile`, laufender Ladevorgang, `raw_config` mit „Neu abfragen“), darunter der Verlauf (`OcppLogViewer`). Reine Logik in `src/lib/ocppValues.ts` („veraltet“ = älter als 2 × `MeterValueSampleInterval`, mindestens 2 Minuten; geheime Konfigurationswerte werden maskiert).
- Bei „OCPP an fremdes Backend“ ist der Reiter sichtbar und zeigt nur den Hinweis (`showsOcppTabContent`); Zugang, Wartung und Eichrecht bleiben dort ausgeblendet.
- OCPP-Passwort nur noch als Prüfwert: Migration 0118 `ocpp_password_hash` legt `charge_point_ocpp_credentials` (SHA-256, keine Zugriffsregel für Browser-Rollen) und `charge_points.ocpp_password_set` an und stellt bestehende Passwörter um. `charge_points.ocpp_password` ist nur noch Eingang: der Trigger `store_charge_point_ocpp_password` bildet den Prüfwert und ersetzt den Wert durch einen zufälligen Platzhalter (`stored:<uuid>`), damit eine ältere Version von `ocpp-persistent-api` ablehnt statt ohne Passwort anzunehmen. `ocpp_password_set` ist gegen direktes Setzen geschützt. Direkte Passwortänderungen werden auditiert.
- `ocpp-persistent-api` prüft über `_shared/ocppPassword.ts` (`checkOcppPassword`, Vergleich in konstanter Zeit); auf einer Datenbank ohne `ocpp_password_set` vergleicht die Funktion wie bisher. Hinterlegtes Passwort ohne Prüfwert → abgelehnt.
- Neue Funktion `ocpp-password-rotate` (`resolveCaller`, `canAdminTenant`, Portal über `can_portal_write(…, 'technical')`): erzeugt 24 Zeichen, gibt das Passwort genau einmal zurück, Audit `charge_point.ocpp_password_rotated`. Stationen ohne OCPP an AICONO werden abgelehnt.
- Details → Bearbeiten: OCPP-ID und Passwort entfernt, Verweis auf den Reiter „OCPP“. `ChargePointDetailDialog.tsx` (ungenutzt, las das Passwort) gelöscht.
- Liste der Ladevorgänge: neue Spalte „Anschluss“, bei Ladevorgängen aus Modbus zusätzlich die Spitzenleistung. Klarstellung von Leon: Aus Modbus gibt es weder Ladenutzer noch RFID oder Transaktionsnummer; die Einträge sind Historie und nie Abrechnungsgrundlage; bei OCPP an AICONO zählen nur die OCPP-Ladevorgänge (seit v1.66.0 so umgesetzt, jetzt im Handbuch).
- Behoben (bestand schon vorher, bei der Prüfung gefunden): Beim direkten Öffnen oder Neuladen der Ladepunkt-Seite ging jedes Mal ein `GetConfiguration` an eine verbundene Wallbox, obwohl die Konfiguration schon bekannt war. Ursache: `useOcppCapabilities` meldete „fertig“, bevor die ID des Ladepunkts bekannt war. Der Hook meldet jetzt „lädt“, bis die Abfrage für genau diesen Ladepunkt beantwortet ist. Bei der Browserprüfung gingen dadurch 5 solche Abfragen an „0MP2 Mennekes“ (nur lesend).
- Tests: `ocppPasswordSql.test.ts` (10, PGlite gegen die echte Migration, inklusive Gegenprobe Datenbank-Prüfwert ↔ Server-Prüfung), `ocppValues.test.ts` (18), `chargePointConnection.test.ts` angepasst.
- Noch offen in Teil B: OCPP- und Modbus-Werte nebeneinander mit Abweichungsmarkierung (kommt mit „OCPP an AICONO“ an einer Modbus-Station in Schritt 3, die Auswahl bleibt bis dahin gesperrt); Schritt 3 wie in v1.66.0 beschrieben.
- Für Live: zuerst `ocpp-persistent-api` und `ocpp-password-rotate` ausrollen, dann Migration 0118, dann die Oberfläche. In umgekehrter Reihenfolge lehnt die alte Funktion Wallboxen mit Passwort ab, bis die neue läuft (bestehende Verbindungen bleiben).

## v1.66.0 – 11.12.2026 (Teil B, Schritt 1 von 3)
- Anbindung der Station (Leon, freigegebener Plan Teil B): `charge_points.ocpp_link` (`none`, `aicono`, `external`); `data_source` bleibt die Quelle der Regelung. Trigger `enforce_charge_point_ocpp_link` füllt den Wert beim Anlegen, lässt ohne Modbus nur `aicono` zu und auditiert Änderungen. Kein NOT NULL an der Spalte (CHECK verlangt den Wert), damit bestehende Anlege-Wege und Typen unverändert bleiben. `src/lib/chargePointConnection.ts`: `ocppLinkOf`, `stationConnection` (vier Anbindungen), `sessionsFromModbus`, Reiter aus `data_source` und `ocpp_link`. Auswahl `OcppLinkSetting` im Reiter „Details“ (kein OCPP / fremdes Backend; „OCPP an AICONO“ folgt mit dem Reiter „OCPP“).
- Ladevorgänge aus Modbus: `charging_sessions.source` (`ocpp`/`modbus`), `energy_source`, `peak_power_kw`, `ev_soc_start_pct`, `ev_soc_end_pct`, `modbus_state`. Reine Logik `_shared/modbusSessions.ts` (Beginn bei Status 3, offen bei 2/3/4, Energie = letzter Stand 1310/1360 des Ladevorgangs, Leistung über die Zeit als Gegenprobe und Ersatz, Lücken über 210 s zählen nicht, Verbindungsausfall nach 10 min), Lauf `_shared/modbusSessionRunner.ts` im `solar-charging-scheduler` nach der Nullregelung in eigenem try/catch, für alle Stationen mit Speicherzeile unabhängig von Betriebsart und Pause. Datenbank: höchstens ein offener Modbus-Ladevorgang je Anschluss, kein Ladenutzer, nie an Stationen mit `ocpp_link = 'aicono'`, Herkunft unveränderlich, Trigger auf `charging_invoice_sessions` lehnt Modbus-Ladevorgänge ab; `send-charging-invoices` und `send-charging-group-invoices` lesen nur `source = 'ocpp'`.
- § 14a an Stationen mit Modbus-Regelung: `_shared/gridCurtailment.ts` (`curtailmentCapKw` = Anteil der Nennleistung, nie unter 4,2 kW; `fetchStationCurtailmentKw` aus `steuve_devices` + aktiven `grid_curtailment_events`, wirft nie), neue Grenze `curtailmentKw` in `availableGridKw` (Quelle `curtailment`), Regler und Sofort-Lauf-Vorprüfung nutzen sie. Ohne eingetragene Sicherungen bleibt es bei „Grenzen fehlen“. `grid-curtailment-apply` meldet solche Geräte als `handled_by: station_energy_management`.
- Migration 0117 `station_ocpp_link_modbus_sessions` (wiederholbar, in `drizzle/migrations` und `supabase/migrations`). Tests: `stationLinkSql.test.ts` (13), `modbusSessions.test.ts` (15), `gridCurtailmentStation.test.ts` (13), `chargePointConnection.test.ts` ergänzt.
- Noch offen in Teil B: Schritt 2 Reiter „OCPP“ (Einstellungen, Passwort, Messwerte, Verlauf); Schritt 3 Zusammenführen des alten OCPP-Eintrags, `configurationProbe.ts`, „Nur OCPP“ mit einem Profil, Wechsel der Anbindung. Bei § 14a wirkt die Grenze nach spätestens 3 Minuten (nächster Regellauf); eine Warnung bei leerem Akku fehlt noch.
- Für Live: zuerst Migration 0117, dann `solar-charging-scheduler`, `storage-control`, `loxone-api`, `grid-curtailment-apply`, `send-charging-invoices`, `send-charging-group-invoices`, danach die Oberfläche.

## v1.65.1 – 11.12.2026
- PV-Mindestleistung abgeglichen (Leon): Prüfung in Staging ergab zwei Einstellungen mit 1.400 W („Ladepunkte vorne“ ausgeschaltet, „Ladepunkte Ost“ aktiv) und den Spalten-Standard 1.400 W; der Regler rechnete laut `solar_charging_log.decision.min_charge_power_w` bereits mit 4.140 W, die Oberfläche zeigte 1.400 W und sperrte „Speichern“ für alle Felder.
- Migration 0116 `solar_min_charge_power_floor` (wiederholbar, in `drizzle/migrations` und `supabase/migrations`): Werte unter 4.140 W auf 4.140 W, alter Wert je Zeile in `audit_logs` (`solar_charging_config.min_charge_power_raised`); Standard 4.140; CHECK `solar_charging_config_min_charge_power_check`; Trigger `enforce_solar_min_charge_power` lehnt jeden Wert unter 4.140 W ab. Regelverhalten unverändert, `effectiveMinW` bleibt als zweite Absicherung.
- Oberfläche: Eingabe rundet auf ganze W, Hinweistext ohne „bis dahin“. Test `solarMinPowerSql.test.ts` (9), prüft auch die Gleichheit von DB-Grenze und `MIN_CHARGE_FLOOR_W`. Für Live: Migration 0116 nach 0115; hebt dort alle Werte unter 4.140 W an (Liste über den Audit-Eintrag).

## v1.65.0 – 11.12.2026
- Laden (Leon, freigegebener Plan Teil A): Lademodus je Anschluss (`charge_point_connectors.charging_mode`: `immediate`, `pv_surplus_only`, `pv_priority`) wählbar im Reiter „Energie“ und in der Gruppe (`ChargingModePanel`, `GroupChargingModes`); Speichern über `set_connector_charging_mode`, danach Sofort-Lauf über die neue Funktion `charging-mode-run` (Tenant aus dem Ladepunkt, Portal über `can_portal_write(…,'technical')`).
- Nutzung privat/öffentlich (`charge_points.usage_type`, `UsageTypeSetting` im Reiter „Details“, Etikett in Kopf und Liste): öffentlich = immer Sofortladen, Günstig-Laden gesperrt; Gruppen-Einstellungen bleiben unverändert, `cheap-charging-scheduler` überspringt öffentliche Ladepunkte und entfernt deren Begrenzung.
- Markierung `charge_points.controlled_by_charge_point_id` (alter OCPP-Eintrag der ELMI in Staging): `isOcppControlled` und der Trigger auf `pending_ocpp_commands` lesen sie; `SetChargingProfile` und leistungsbezogenes `ChangeConfiguration` an Modbus-Stationen und markierte Einträge werden abgelehnt, `ClearChargingProfile` bleibt erlaubt. Änderung der Markierung nur mit `can_portal_write(…,'technical')` oder beim Zusammenführen (`aicono.merge_charge_point`).
- PV-Regler (`solar-charging-scheduler`, reine Logik in `_shared/chargingMode.ts`): Profile je Anschluss (ID 50 + Anschlussnummer) statt für die ganze Wallbox, das alte Profil auf Anschluss 0 wird einmal gelöscht; angeschlossen = Charging/SuspendedEVSE/SuspendedEV mit offenem Ladevorgang (`chargePointStatus`, jetzt in `_shared`); Pause = 0 A, Wiederstart von selbst; PV-Grenzwert durch aktive Leistungsgrenze gedeckelt; Fehler im PV-Teil brechen Nullregelung und Heartbeat nicht ab (laufen vorher), der Sofort-Lauf startet sie nicht.
- Überschuss = Einspeisung + gemessene Ladeleistung der PV-Anschlüsse (`computeSurplus.pvChargingW`); Messwert nur `Power.Active.Import` aus `ocpp_meter_samples` (Gesamtwert vor Phasensumme, W/kW, `sampled_at` und `created_at` höchstens 3 Minuten, Anschlussnummer); ohne frischen Wert halten und nur bei Netzbezug senken (`holdAllocation`).
- Mindestleistung nicht unter 6 A (4.140 W): Trigger `enforce_solar_min_charge_power` für neue/geänderte Werte, Regler rechnet alte Werte als 4.140 W, Eingabe zeigt A daneben.
- `charge_point_active_profile`: eindeutiger Schlüssel um `source` erweitert, Quellen `dlm_realtime` und `grid_curtailment` zugelassen (vorher von der CHECK-Regel abgelehnt); sechs Schreiber auf den neuen Schlüssel umgestellt. `grid-curtailment-apply` filtert jetzt mit `isOcppControlled`.
- Zugriffsregel `charge_point_connectors`: Tenant-Prüfung (`can_admin_charge_point`) statt nur Rolle.
- Migration 0115 `charging_modes_usage_type` (wiederholbar, in `drizzle/migrations` und `supabase/migrations`). Tests: `chargingModeSql.test.ts` (26), `chargingMode.test.ts` (36). Für Live: zuerst Migration 0115, dann `solar-charging-scheduler`, `charging-mode-run`, `cheap-charging-scheduler`, `power-limit-scheduler`, `dlm-scheduler`, `dlm-realtime-controller`, `grid-curtailment-apply`, danach Oberfläche; vorher Liste doppelter Einträge (OCPP + Modbus derselben Station) melden, nicht automatisch markieren.
- Offen: „PV-Überschuss“ beim Kunden erst mit Start-/Stopp-Verzögerung einschalten. Günstig-Laden je Ladepunkt: Oberfläche speichert in `energy_settings.cheap_charging`, der Regler liest `cheap_charging_schedule` (bestand schon vorher, nicht Teil von A).

## v1.64.0 – 10.12.2026
- ELMI (Leon, freigegebener Plan): PV-Konto je Station und neue Betriebsart `pv_zero_grid` („Nullregelung nur mit PV-Strom“). Reine Logik in `_shared/pvCredit.ts`: PV-Anteil = 1070 − Netzbezug Haus (nur > 0, gleiche Lieferung), Einzahlung × Wirkungsgrad, höchstens 180 s je Buchung, nie bei `charge_plan`, nie bei ladendem Fahrzeug; Entnahme = gemessene Abgabe (1072) über die ganze Zeit seit der letzten Buchung, höchstens 210 s (18 Heartbeat-Takte à 10 s + 30 s Duldung der ELMI), ohne Messwert der Sollwert.
- `decideEms`: `pv_zero_grid` nutzt die Rechnung der Nullregelung; Entladung höchstens Guthaben ÷ 210 s, darunter 0 kW (`pv_credit_empty`), Konto nicht lesbar → 0 kW (`pv_credit_unreadable`). Alle anderen Betriebsarten unverändert. Laufabstand 3 min (`ems-solar-charging-scheduler` = `*/3`).
- Buchung nur in `book_storage_pv_credit` (Zeilensperre auf der Station, erwarteter letzter Buchungszeitpunkt, EXECUTE nur `service_role`): Ablauf, Einzahlung, FIFO-Entnahme, Obergrenze (Ladestand abgerundet − max(Mindest-Ladestand, 10 %)) × Kapazität, Stundenwerte. `reset_storage_pv_credit` schreibt `reset_kwh` und Audit in derselben Transaktion (Aufruf über `storage-control`, Aktion `pv_credit_reset`).
- Migration 0114 `elmi_pv_credit` (wiederholbar, in `drizzle/migrations` und `supabase/migrations`): Spalten `pv_credit_*` an `energy_storages`, Tabellen `storage_pv_credit_lots` und `storage_pv_credit_hourly` (RLS: Tenant liest, service_role schreibt), `storage_control_log.pv_credit_*`, `save_station_energy_setup` mit PV-Konto, Kapazität und Wirkungsgrad.
- Sperre ELMI: Trigger `reject_elmi_storage_external_control` auf `arbitrage_strategies` und `peak_shaving_configs`; `arbitrage-ai-strategy`, `loxone-parameter-push`, `peak-shaving-scheduler` und `copilot-analysis` lassen ELMI-Stationen aus; Auswahllisten in Stromhandel und Lastspitzenkappung über `externalStorages`. Prüfung vorab: `capacity_kwh > 0` startet keinen anderen Regler, hätte aber KI-Vorschläge und Copilot verändert. `efficiency_pct` = Hin und Rück zusammen.
- Oberfläche: Kapazität und Wirkungsgrad im Schritt „Batteriespeicher“, `PvCreditSection` (Schalter, Gültigkeit, Fahrzeugabzug, Guthaben, Zurücksetzen), `PvCreditChart` (Tag/Woche/Monat/Jahr, `src/lib/pvCreditSeries.ts`), Betriebsart im Zeitplan nur mit eingeschaltetem Konto, Regelverlauf-Spalte und CSV.
- Abweichung vom Plan: gebucht wird vor der Entscheidung (die Zeit seit der letzten Buchung mit Betriebsart und Sollwert des letzten Laufs), damit der neue Stand schon für diesen Lauf gilt. Für Live: zuerst Migration 0114, dann die acht Funktionen, dann die Oberfläche.

## v1.63.0 – 10.12.2026
- ELMI (Leon, freigegebener Plan): Hausanschluss-Grenze wahlweise je Phase. Neue reine Logik `_shared/phaseLimit.ts` (`evaluatePhases`, `housePhasesFromSensors`): Gebäude Lx = Hausanschluss Lx − Stationsleistung/3 (1070/1072 mit Vorzeichen über `stationPower`), Erlaubt Lx = (Sicherung − Reserve in A) × Spannung Lx − Gebäude Lx, Max. Sollwert = 3 × kleinster Wert. Grundlage ist die Wirkleistung mit Vorzeichen; Shelly-Strom zählt nur bei Bezug als größerer Wert, bei einspeisender Phase nur Leistung ÷ Spannung. Keine Sonderregel bei Einspeisung.
- `availableGridKw` liefert das Minimum aus Gesamt- und Phasenrechnung (`by` = `house_l1..3`); nie großzügiger als die Gesamtrechnung. Rückfall auf die Gesamtleistung bei fehlenden/alten Phasenwerten (`missing`) oder wenn L1+L2+L3 um mehr als 2 kW und 10 % von der Gesamtleistung abweicht (`mismatch`); beides steht im Regelverlauf. Regler (`zeroGrid.ts`) und Sofort-Lauf (`storageEmsTrigger.ts`) nutzen dieselbe Funktion.
- Kein Umschalter für die Station: Ströme 1030–1034 nur Anzeige; `station_current_dev_a` je Lauf, Hinweis in der Oberfläche erst ab 5 A in drei Läufen hintereinander, einmal je Folge (`stationCurrentHintIds`). Ändert den Sollwert nie.
- Migration 0113 `elmi_house_phase_limit` (wiederholbar): `energy_storages.house_measure_mode` (Standard `total`), `house_phase_bindings`; `storage_control_log.phase_status`, `phase_values`, `station_current_dev_a`; `save_station_energy_setup` nimmt die Felder an, prüft die Pflicht-Zuordnung und auditiert sie. Bestehende Stationen unverändert.
- Oberfläche: `HousePhaseSection` in der Leistungsbegrenzung (Umschalter, Zuordnung Wirkleistung/Strom/Spannung je Phase, Balken je Phase, Warnung bei Abweichung von der Gesamtleistung); Regelverlauf mit Phase der Begrenzung, Phasenwerten und CSV-Spalten. Handbuch Schritt 36 (4 Sprachen).
- Tests: neu `phaseLimit.test.ts`; `storageEms.test.ts`, `stationSetup.test.ts`, `storageControlLog.test.ts` ergänzt. Für Live: zuerst Migration 0113, dann `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log`, danach die Oberfläche.
- Offen: Am Miniserver fehlen noch die Bausteine für die Wirkleistung L1–L3 des Shelly Pro3EM; bis dahin lässt sich „Einzelphasen“ nicht speichern.

## v1.62.1 – 10.12.2026
- ELMI: Sendeergebnis getrennt von 1052-Rückmeldung (Zeit seit letzter passender Lieferung). Gemeinsame Online-Schwelle exakt fünf Minuten; unpassende/neue Snapshots verlängern die Frist nicht, passende Rückmeldungen werden in heartbeat_ack_seen_at gespeichert. Keine Regelpause durch 1052; Sende- und Sollwertlogik unverändert. Erfolgreicher Sendestand je 10-s-Takt gespeichert, Oberfläche aktualisiert alle 10 s. Tests, Handbuch und vier Sprachen aktualisiert.

## v1.62.0 – 10.12.2026
- ELMI (Leon, freigegebener Plan): Grundeinstellung fest „Ruhe“ bei Stationen mit Speicher. `validateEmsSettings` lässt mit Speicher nur `default_mode = "idle"` zu, das Formular sendet immer „Ruhe“; das Auswahlfeld bleibt nur ohne Speicher. Migration 0112 `elmi_idle_default_min_power` (wiederholbar): `ems_schedule_fill_default` füllt je Wochentag nur die nicht belegten Zeiten mit der bisherigen Grundeinstellung (bestehende Fenster unverändert, Fenster über Mitternacht zählen zum Starttag, ganz freier Tag = zwei Fenster, bei mehr als 20 Fenstern keine Umwandlung); TypeScript-Gegenstück `fillDefaultMode`. Nicht umgewandelte Stationen zeigen einen Hinweis mit ihrer weiter geltenden Grundeinstellung. In Staging umgewandelt: zweite ELMI (Nullregelung durchgehend → zwei Fenster).
- Wochenübersicht `WeekOverview` (sieben Säulen, Ruhe schraffiert, Ruhe-Stunden je Tag) und Tagesübersicht mit wählbarem Tag; beide zeigen den Formularstand.
- Mindestleistung je Station einstellbar (`energy_storages.min_setpoint_kw`, Feld im Bereich „Energiemanagement Speicher“): 2 kW bis min(1074, 1076) über `fetchStoragePowerLimitsOrNull`/`minPowerLimitKw`; fehlende, alte oder offline gemeldete Grenzen sperren nicht (Hinweis). Unter 5 kW Bestätigung „In der ELMI ist derselbe Wert eingestellt“ (`minPowerConfirmed`, `min_setpoint_confirmed_at/_by`, Audit über `save_station_energy_setup`, das unter 2 kW und unbestätigt ablehnt). Feste Ladeleistung, PV-Mindest-Überschuss und PV-Duldung richten sich nach der Mindestleistung. Regler: Grenze der ELMI unter der Mindestleistung → 0 kW in dieser Richtung (`min_above_limit`). Kein Register meldet den internen Mindestwert der ELMI (Protokoll v1.4 geprüft).
- Regelverlauf: `matchDelivery` ordnet eine Miniserver-Lieferung dem Eintrag zu, dessen Sollwert zum Lieferzeitpunkt galt; ältere offene Einträge werden `superseded` („ersetzt vor Rückmeldung“). Ursache der bisherigen Lücken: Zuordnung nur zum jüngsten Eintrag (Sofort-Regellauf direkt danach) bzw. Lieferung in den ersten 30 s und ausgefallene Folgelieferung (06:12:01). Neu je Eintrag `response_state`/`response_kw`/`response_at` („Station hat nicht reagiert“ < 30 %, „Station weicht ab“ > 1 kW und > 20 % über dem Sollwert; nicht bei ladendem Fahrzeug) und `min_guard`. Spalte heißt „Rückmeldung Sollwert (1078)“.
- Schutz bei wiederholter Abweichung: zwei aufeinanderfolgende „weicht ab“ beim Entladen mit Sollwert unter 5 kW → Regler nutzt 5 kW Mindestleistung (`min_setpoint_guard_since`), bis die Mindestleistung neu bestätigt wird. Einzige Stelle, an der der Regelverlauf die Regelung beeinflusst; nicht lesbarer Verlauf lässt den Zustand unverändert (`readMinGuardTrigger`/`resolveMinGuard`).
- `EMS_MEASURED_EXPORT = true`: Nullregelung nutzt beim Entladen die gemessene Stationsleistung (1072), bestätigt in 12 Entlade-Läufen am 10.12. (Abweichung höchstens 0,3 kW).
- Beobachtet, nicht geändert: Schreibt der WebSocket-Worker (`gateway-ingest`, Quelle `loxone-ws-worker`) die Snapshot-Zeile zuletzt oder scheitert der Miniserver-Abruf (07:12 Uhr: HTTP 503), findet der Regler keine `loxone-api`-Lieferung und sendet für diesen Lauf 0 kW (6 von 416 Läufen in 24 h).
- Tests: `storageEms.test.ts`, `storageControlLog.test.ts`, `stationSetup.test.ts`, neu `emsScheduleFillSql.test.ts` (Datenbank gegen Regler, jede Minute der Woche). Handbuch (4 Sprachen, Schritte 19, 22, 30–35). Für Live: zuerst Migration 0112, dann `storage-control`, `solar-charging-scheduler`, `loxone-api`, `storage-control-log`.

## v1.61.1 – 10.12.2026
- Leistung: `latest_meter_cumulative` (Live-Werte, `useLatestMeterValues`) liest je Zähler nur noch den neuesten Zählerstand (Leon, freigegeben). Migration 0111 `latest_meter_cumulative_lateral`, wiederholbar: erst die Zähler des eigenen Tenants, dann je Zähler `ORDER BY reading_at DESC LIMIT 1` über den vorhandenen Index `meter_cumulative_readings_meter_reading_idx`; vorher `DISTINCT ON` über alle Zählerstände (Statement-Timeouts am 10.12.). Rückgabefelder, `SECURITY DEFINER`, `search_path`, Tenant-Prüfung und Rechte unverändert; kein Timeout erhöht, kein Index neu aufgebaut, keine Instanz- oder Aufbewahrungsänderung.
- Messung in Staging mit denselben drei Zählern (je rund 156.000 Zählerstände): vorher 53,4 s (19.541 Blöcke von der Platte, Auslagerung beim Sortieren), nachher rund 5,5 ms (17 Pufferseiten, keine Plattenzugriffe, keine Auslagerung).
- Test `latestMeterCumulativeSql.test.ts`: gleiches Ergebnis wie die bisherige Fassung (auch doppelte IDs, Zähler ohne Zählerstand), fremder Tenant und fehlende Anmeldung liefern nichts. Handbuch unverändert (keine Bedienänderung). Für Live: Migration 0111 mit dem nächsten Deploy.

## Database pressure review — 10.12.2026 (no application release)
- Read-only Cloud diagnostics and cost comparison: no current memory/disk/connection exhaustion; CPU and disk IO not directly measured. Cumulative ingestion/bridge-log cleanup work and large bridge-log indexes warrant follow-up; recent bridge connection errors and statement timeouts also observed. No regulator, retention, schema, instance or customer-visible behavior changed. Evidence delivered separately in Files; application remains v1.61.0.

## v1.61.0 – 09.12.2026
- ELMI: gemeinsamer Wochenplan statt getrennter Zeitfenster (Leon). Migration 0110 `ems_week_schedule`: `energy_storages.ems_schedule` (Grundeinstellung + Zeitfenster mit Betriebsart `grid_charge | zero_grid | pv_surplus | idle`, ohne Speicher `pv_surplus | grid_max`), `ems_pv_min_kw`, `ems_pv_buffer_kw`, `ems_pv_low_since`; idempotente Übernahme der bisherigen Einstellungen, alte Felder bleiben (DEPRECATED) und werden per Trigger weiter in den Wochenplan übernommen; `save_station_energy_setup` speichert den Wochenplan; `storage_control_log` um `station_source`, `pv_surplus_kw`, `pv_min_kw` erweitert.
- Regler `_shared/storageEms.ts` neu: Betriebsart aus dem Wochenplan, PV-Laden mit Mindest-Überschuss für den Start und Duldung von 2,5 Minuten unter 5 kW, im PV-Fenster nie Entladen. Fahrzeug lädt: maximale Netzleistung bei Fahrzeugvorrang und bei Ladestand ≤ Mindest-Ladestand oder unbekannt; im Fenster „Batterie laden“ gilt die Leistung des Fensters unabhängig vom Ziel-Ladestand; Nullregelung entlädt bei Fahrzeugladung nicht.
- Stationsleistung für Überschuss und Reserve am Hausanschluss aus Messung 1070 (Bezug), wenn sie aus derselben Lieferung wie der Zählerwert stammt; sonst und für das Entladen (1072 unbestätigt, `EMS_MEASURED_EXPORT = false`) der letzte Sollwert.
- Aktion `ems_settings` in `storage-control` und die Karten `StorageEmsCard`/`EmsChargePlanSection` entfernt; neu `EmsWeekSchedule.tsx`. Vergleichstest `emsScheduleParity.test.ts` gegen den eingefrorenen Regler bis v1.60.0 (jede Minute einer Woche, gewollte Abweichungen ausdrücklich benannt). Handbuch (4 Sprachen). Für Live zuerst Migration 0110, dann `storage-control`, `solar-charging-scheduler`, `loxone-api`.

## v1.60.0 – 09.12.2026
- ELMI: Nullregelung getrennt ein-/ausschaltbar (Leon). Migration 0109 `zero_grid_enabled_switch`: `energy_storages.zero_grid_enabled` (Default true, Bestand unverändert) und `save_station_energy_setup` speichert/auditiert den Schalter (fehlender Schlüssel lässt den Wert stehen). `decideEms` überspringt bei `zeroEnabled: false` nur die Stufe Nullregelung; Fahrzeugvorrang, Ladeplan, PV, Akkuschutz und Leistungsbegrenzung unverändert. `validateEmsSettings`/`validateStationSetup` prüfen Zeitfenster und Ladeplan-Überschneidung nur bei eingeschalteter Nullregelung. Überschrift des Betriebsart-Schalters heißt jetzt „Betriebsart: Automatik / Manuell“. Tests, Handbuch (4 Sprachen). Für Live zuerst Migration 0109.

## v1.59.0 – 09.12.2026
- ELMI-Energiemanagement: „Automatik/Manuell“ sitzt bei Stationen mit Speicher im Bereich „Energiemanagement Speicher“ (Nullregelung ein/aus); `stationEnergySections` liefert `mode` nur noch ohne Speicher. Automatik zeigt Tagesübersicht, Ladeplan, Nullregelung; Manuell zeigt Sollwert von Hand und Mindest-Ladestand. Reine Anzeige – `storage-control` (`action: "mode"`) und Regler unverändert. Test, Handbuch (4 Sprachen).

## v1.58.1 – 09.12.2026
- Mindest-Ladestand der Batterie nur noch 10–100 % (Leon): `MIN_SOC_FLOOR_PCT`/`MIN_SOC_CEIL_PCT` in `_shared/stationSetup.ts`, Regel `min_soc_invalid` in `validateStationSetup` (Oberfläche und Server, nur mit Speicher), Eingabefeld begrenzt und korrigiert beim Verlassen (neue Abfolge und bisherige Speicher-Karte). Keine Datenbankänderung; bereits gespeicherte kleinere Werte bleiben bis zur nächsten Änderung bestehen. Test, Handbuch (4 Sprachen).

## v1.58.0 – 09.12.2026
- ELMI über Modbus: Reiter „Energiemanagement“ als Abfolge (Leon, freigegebener Plan). Neue Komponente `StationEnergySetup` mit einem Formularzustand: Datenquelle → Miniserver (inkl. Sollwert-/Heartbeat-Eingang) → Leistungssensoren → Sensor Zählerstand → Leistungsbegrenzung (inkl. Zähler am Hausanschluss) → Schalter „Station hat einen Batteriespeicher“ → PV-Überschussladen → Vorrang → Regelung Automatik/Manuell → Energiemanagement Speicher (Tagesübersicht, Ladeplan, Nullregelung) → Register → Regelverlauf. Sichtbarkeit aus `stationEnergySections`/`hiddenRegisterGroups` (`chargePointConnection.ts`); OCPP endet nach Schritt 1, ohne Speicher entfallen Vorrang, Speicher-Bereich und die Registergruppen Batterie/Wechselrichter.
- Ein Speichern für alles: `storage-control` Aktion `station_setup` (`storage-control/stationSetup.ts`) prüft Berechtigung, Tenant-Zugehörigkeit von Miniserver und Zähler sowie `validateStationSetup` (`_shared/stationSetup.ts`, gleiche Regel in der Oberfläche) und ruft danach nur `save_station_energy_setup` (Migration 0108, wiederholbar, nur `service_role`): Ladepunkt, Standort-Sicherung und Stations-Einstellungen in einer Transaktion; legt den Steuerungs-Eintrag (`energy_storages`, `elmi_aio`) bei Bedarf an. Der Knopf „Speicher anlegen“ entfällt.
- Akkuschutz am Speicher-Schalter: Rückfrage vor dem Ausschalten; solange Register 1004 einen aktuellen Ladestand über 0 % meldet (höchstens 15 Minuten alt), sperren Oberfläche und Server das Speichern (`battery_reported`).
- Audit: Änderungen an Datenquelle, Hausanschluss-Sicherung, Stations-Obergrenze, Sicherheitsabstand, Zähler am Hausanschluss, Speicher-Schalter und Mindest-Ladestand landen mit Alt/Neu in `audit_logs` (`station_energy_setup.update`).
- Gemeinsame Bausteine herausgelöst: `ElmiRegisterTable`, `EmsChargePlanSection`; `LoxoneSourceFields` mit `only`. Regelung unverändert (`storageEms.ts`, `zeroGrid.ts`, `elmiAio.ts` nicht angefasst); `ems_settings` bleibt für andere Aufrufer. Betriebsart, Heartbeat-Schalter und Handsollwert bleiben Sofort-Aktionen; die Betriebsart ist bei ungespeicherten Änderungen gesperrt.
- Offen (nicht Teil dieser Version, vor Fahrzeugtest/Live klären): schriftliche ELMI-Bestätigung zu Register 1200, Schutz je Phase im Miniserver, Ist-Leistung 1070/1072 statt letztem Sollwert (eigener Plan), 1074 begrenzt auch den Netzbezug fürs Fahrzeug.
- Tests `stationSetup.test.ts`; Handbuch (4 Sprachen), Hilfe-Versionsverlauf. Live: Migration 0108 vor Funktion `storage-control` und Oberfläche.

## v1.57.1 – 09.12.2026
- ELMI-Registertabelle: die vorhandenen Obergruppen Batterie, Wechselrichter, Zustand, Netzanschluss, Ladepunkt A/B und Schreibregister sind über ihre Überschrift einzeln auf- und zuklappbar; beim Öffnen sind alle Gruppen eingeklappt. Zuordnungen, Werte und Regelung bleiben unverändert. Handbuch DE/EN/ES/NL.

## v1.57.0 – 09.12.2026
- Gemeinsames Energiemanagement für ELMI über Modbus (Leon, freigegebener Plan): neue reine Entscheidung `_shared/storageEms.ts` (`decideEms`) mit fester Reihenfolge Leistungsbegrenzung → Fahrzeugvorrang → Nullregelung → Ladeplan → PV-Überschuss → 0 kW; `zeroGrid.ts` ruft sie in jedem Regellauf auf, die Nullregelung selbst (`computeZeroGridSetpoint`) bleibt unverändert und wird nur beim Laden auf die Sicherungen begrenzt.
- Grundlage Register 1200 (Leon + Anleitung v1.4): Netzleistung der Station. Ohne Auto lädt/entlädt der Akku; mit Auto kommt der Wert zusätzlich zur Akkuleistung ins Fahrzeug. Fahrzeug lädt = Status 3 an 1308/1358, ersatzweise Ladeleistung ≥ 1 kW bei Status 0.
- Leistungsbegrenzung: `locations.grid_fuse_a` (Hausanschluss), `energy_storages.station_limit_a` (eigenes Feld, unabhängig von 1074), `ems_margin_kw`; dreiphasig 400 V; kleinster Wert aus Hausanschluss-Reserve, Stations-Obergrenze und 1074. Ohne Sicherungen kein Laden über Ladeplan/PV/Fahrzeugvorrang.
- Einstellungen nur über `storage-control` (`action: "ems_settings"`), gleiche Prüfung `validateEmsSettings` in Oberfläche und Server; DB-Check sperrt Ladeplan + PV-Überschuss gleichzeitig. Migration 0107 (wiederholbar).
- Laufsperre `ems_lock_until` (ein Schreiber für 1200, übersprungene Läufe als „locked“ im Verlauf); Sollwertversand mit Sofort-Wiederholversuch; Sofort-Regellauf aus `loxone-api` nach jeder Messwert-Lieferung bei Fahrzeugwechsel oder Grenzüberschreitung (`storageEmsTrigger.ts`).
- OCPP-Dienste (dlm-scheduler, dlm-realtime-controller, power-limit-scheduler, cheap-charging-scheduler, solar-charging-scheduler) überspringen Modbus-Ladepunkte über `isOcppControlled`; Oberfläche blendet die vier OCPP-Karten bei ELMI über Modbus aus (`usesStationEnergyManagement`).
- Regelverlauf zusätzlich mit Betriebsart, Fahrzeugstatus, Netzleistung der Station (1070/1072) und maximal verfügbarer Leistung; neue Karte `StorageEmsCard` mit Tagesübersicht und Option „ohne Speicher“.
- Nicht enthalten: Günstig-Laden (nur Entwurf), OCPP-Variante, Schutz je Phase (bleibt Empfehlung für den Miniserver). Fahrzeugvorrang und Station ohne Speicher sind an keiner echten Station geprüft.

## v1.56.0 – 09.12.2026
- SOC-Korrektur (Leon, Plan Teil B): Ursache war ein von `loxone-api` automatisch angelegter Zweitspeicher, der sich Register 1004 als SOC nahm; die ELMI bekam ersatzweise 1006 (SOH). Neu `_shared/storageSoc.ts`: ELMI-SOC ausschließlich aus `register_bindings.soc_pct` (Schreibweg Miniserver-Synchronisation, Zeitstempel je Lauf), `gateway-ingest` schreibt bei ELMI keinen SOC, überschreibt keine eingetragene Zuordnung, Ersatzsuche „Speicher ohne Zähler“ nur bei genau einem Speicher am Standort; neben einer ELMI keine automatische Suche für andere Speicher. Höchstalter 15 Minuten (`effectiveSocPct`), neuer Zustand `soc_unknown`.
- Akkuschutz (Ergänzungen 1/3): Ladesperre bei Netzbezug mit positivem letzten Sollwert (senkt nur); `clampManualSetpointKw` sperrt Entladen bei SOC ≤ Mindest-Ladestand oder unbekanntem SOC und Laden ab 100 %; Mindestleistung im Handbetrieb weiter ausgenommen.
- Regelverlauf (Teil C): Tabelle `storage_control_log` (RLS je Tenant, Schreiben nur Service), `_shared/storageControlLog.ts` schreibt nach dem Sollwertversand und wirft nie; `resolveMeterPower` liefert Wert, Quelle, Messzeitpunkt (`fetchLatestMeterPowerKw` bleibt Wrapper); 1078-Rückmeldung wird nur eindeutig nachgetragen; 1024 mit Herkunft und Abrufzeitpunkt. Edge Function `storage-control-log` (Tenant aus Speicher, Zugriff per Sitzung), Karte „Regelverlauf“ mit Zeitraum und CSV (`safeCell`). Tägliche Löschung > 90 Tage per pg_cron (1 Lauf/Tag).
- Migrationen 0104 (SOC-Quelle, Regelverlauf, Aufbewahrung), 0105 (falsche Auto-Zuordnung neben ELMI), 0106 (Herkunft 1024); alle wiederholbar. In Staging zusätzlich der unbenutzte Speicher „Speicher Zentrale ESB“ nach Rückfrage gelöscht (Einzeldaten, keine Migration).
- Zurückgestellt: Teil A (Laden außerhalb des Zeitfensters, Fahrzeugvorrang) bis zur Klärung von Register 1200 bei Fahrzeugladung, Phasenprüfung, Live-Werten ≤ 60 s und Laufsperre.
- Verifikation: 558 Tests grün; Funktionen in Staging ausgerollt; ELMI-SOC 49 % aus 1004, Regelläufe mit Quelle/Alter/1024/1078 im Verlauf.

## v1.55.0 – 09.12.2026
- ELMI-Lade-/Entladegrenzen aus den frischen, tenant-/integrationsgebundenen Registerquellen 1074/1076 statt manueller Einstellungen. Gemeinsamer Resolver für Nullregelung, Handbefehle und PV-Speichersteuerung; fehlende/ungültige Grenzen sperren die jeweilige Richtung, gültige Null bleibt erhalten.
- ELMI-Sollwertfaktor fest 10000 in allen Sendepfaden und beim Speichern; Ausgangseinheit A/B fest kW. Eingabefelder für Grenzen, Faktor, A/B-Einheit und optionale Fahrzeug-/Heartbeat-Zuordnungen ausgeblendet; Registerautomatik bleibt aktiv. Andere Speicher und OCPP unverändert. Handbuch in DE/EN/ES/NL aktualisiert.
- Verifikation: 91 Tests grün; angemeldete ELMI in Desktop-/Mobilansicht mit 10/30 kW aus den Registerquellen und ohne ausgeblendete Felder. Drei Edge Functions deployed; automatischer Regellauf 08:51:02 mit -30 kW, active und ohne Sendefehler. Preview-Build OK. Kein manueller Testbefehl an die echte Station gesendet, separate Hetzner-Live-Installation nicht ausgerollt.

## v1.54.1 – 09.12.2026
- Lösung 1 (Leon): `meterPower.ts` bevorzugt frische Loxone-Snapshots (5 Minuten, exakte Sensor-ID, Tenant/Integration, online, bekannte Leistungseinheit, ungerundeter Rohwert). Vorzeichen und echte Null bleiben erhalten; keine zusätzlichen Miniserver-Anfragen.
- Separate Historientoleranz 12 Minuten für 5-Minuten-Buckets/Rohhistorie; Gateway- und OCPP-Frische bleiben bei 5 Minuten. Gemeinsame Verbraucher: Nullregelung, manueller Export-Clamp, PV-Überschuss und DLM. Keine Sollwert-Haltefunktion, kein geänderter Regelalgorithmus/Abfragetakt. Handbuch DE/EN/ES/NL und Help-Version aktualisiert.
- Verifikation: 62 Tests grün, darunter Source-to-command-Test für den 08:06-Bucket-Aussetzer und Sicherheits-Null ohne Daten. Vier betroffene Edge Functions in Cloud deployed; angemeldete ELMI-Ansicht und automatischer Regellauf 08:18:01 mit -30 kW, Zustand active und ohne Sendefehler bestätigt. Preview-Build OK. Separate Hetzner-Live-Umgebung nicht ausgerollt; keine Datenmigration.

## v1.54.0 – 09.12.2026
- Heartbeat: idempotente Übertragungen bei transienten Verbindungsfehlern nach 500 ms einmal wiederholen; zwei fehlgeschlagene Takte vor sichtbarer Warnung, Erfolg löscht Warnung. Auch Impuls-Rücksetzen wird geprüft. Online-/Watchdog-Logik und Nullregelung bleiben unverändert.
- Anschlussanzeige: neue `chargePointLivePower`-Aggregation und begrenzter tenant-isolierter `useChargePointLivePower`-Abruf, je connector_id und Phase. Kein Verteilen von Stationssummen auf Anschlüsse, keine Doppelzählung Gesamt/Phasen. Strom/Spannung nur als gekennzeichnete Schätzung mit bekannten Phasen; Daten älter 5 min verfallen.
- Loxone: A/B aus bestehenden Speicherregister-Zuordnungen, keine Verschiebung bei fehlendem A, keine Netzleistung als Fahrzeugleistung. Einheitenlose positive Leistungswerte bleiben unbekannt.
- Migrationen 0102/0103: bestätigte kW-Ausgangseinheit separat in energy_storages.cp_power_unit (statt Register-JSON, damit paralleles Speichern von Zuordnungen die Einheit nicht entfernt); Datenbackfill nur Leons ELMI. Sichtbare Einheitenwahl über Registertabelle (nicht erneute Rohwertskalierung). Deploy: solar-charging-scheduler und storage-control (Heartbeat), loxone-api (gemeinsamer Resolver). 71 Tests grün; angemeldete ELMI-Ansicht und OCPP-Gegenprobe Desktop/Mobil ohne Laufzeitfehler. Aktive Fahrzeugladung und echte Unterbrechung nicht ausgelöst. Handbuch DE/EN/ES/NL.

## v1.53.0 – 09.12.2026
- Modbus-/Loxone-Ladepunkt von OCPP getrennt (Leon). „Ladepunkt hinzufügen“ fragt zuerst die Verbindungsart ab (OCPP-Maske oder `ModbusWallboxWizard`, jetzt von außen gesteuert); der separate Knopf „Modbus-Wallbox“ auf der Ladepunkt-Seite entfällt, der Gateway-Assistent behält seinen Einstieg.
- Detailseite: `src/lib/chargePointConnection.ts` (`visibleChargePointTabs`) blendet bei `data_source = 'loxone'` OCPP-Log, Zugangssteuerung, Wartung und Eichrecht aus; außerdem OCPP-ID, Passwort, RFID-Lesemodus, OCPP-Live-Daten, QR-Code und Fernbefehle. `ocpp_id` bleibt intern gespeichert. OCPP-Ladepunkte unverändert.
- Statistik: `saveLoxoneChargePointOnline` (`_shared/loxoneChargePointOnline.ts`) bewertet beim Speichern des Miniserver-Stands in `loxone-api` jede Loxone-Station mit `resolveLoxoneChargePointLive` (jetzt in `_shared/loxoneChargePointLive.ts`, `src/lib/loxoneChargePoint.ts` re-exportiert) und speichert `charge_points.loxone_online`/`loxone_online_checked_at` (nur bei Änderung oder nach 4 min). `snapshot_charge_point_uptime()` erfasst Loxone-Stationen damit (Stand älter 10 min = offline); OCPP-Zweig unverändert. Kein neuer Cron, kein zusätzlicher Miniserver-Aufruf. Keine rückwirkenden Werte.
- Warnungen und automatische Störungsaufgabe richten sich bei Loxone-Stationen nach Heartbeat/Miniserver-Stand (`offlineReason`).
- Zählerstand: `loxone-api` speichert je Sensor zusätzlich `totalConsumption` (MrC) und `totalDelivery` (MrD) als Zahl; die Station zeigt Bezug als Hauptwert und Lieferung darunter. Bisher wurde bei Zweirichtungszählern nur eine automatisch gewählte Richtung als gerundeter Text gespeichert (bei der ELMI die Lieferung). Richtungswahl und `secondaryValue` der übrigen Loxone-Zähler unverändert. Der gespiegelte Ladepunkt-Zähler hat keine Loxone-Quelle und bleibt unverändert.
- ELMI-Registertabelle: 1002, 1048, 1050, 1054, 1056, 1064, 1080, 1082 und Schreibregister 1202 entfernt; Migration 0101 löscht die zugehörigen Schlüssel aus `energy_storages.register_bindings`.
- Migration 0101 (wiederholbar) vor Backend-Funktion und Frontend auf Live anwenden; `live-release-check.sql` prüft Spalten und Statistikfunktion. Edge Function `loxone-api` neu deployen. Tests: `chargePointConnection.test.ts`, `loxoneChargePoint.test.ts`, `loxoneUptimeSql.test.ts`, `elmiRegisters.test.ts`; Handbuch DE/EN/ES/NL.

## v1.52.1 – 09.12.2026
- Fix ELMI Automatik: `energy_storages_lock_grid_discharge` erlaubte nur `monitor_only`/`pv_surplus` und setzte `zero_grid` still auf Manuell zurück. Migration 0100 erlaubt die Nullregelung, sperrt Netzexport weiterhin und schaltet keine vorhandenen Speicher um.
- `storage-control` prüft die tatsächlich gespeicherte Betriebsart vor dem Regellauf. Live-Readiness prüft die aktuelle Schutzfunktion und ihren aktiven Trigger. Für Live Migration 0100 und `storage-control` deployen; keine Datenlöschung. Regressionstests der echten SQL-Triggerfunktion; Handbuch vier Sprachen.

## v1.52.0 – 08.12.2026
- Ladestation über Loxone / ELMI AiO 360 (Leon): Online-Regel je Heartbeat-Signal in `heartbeatAckOnline` (`_shared/elmiAio.ts`). Zählerwert: Rückmeldung 0 oder kein in den letzten 60 s gesendeter Zähler → sofort offline. Impuls (1/0): offline erst, wenn die Rückmeldung 60 s (+20 s Speichertakt) keine 1 gezeigt hat. Freigabe: online solange ≠ 0. Ohne verknüpften Speicher unverändert (Zählerprüfung).
- Für den Impuls liest der Heartbeat-Takt (`_shared/storageHeartbeat.ts`) die Rückmeldung (zugeordnetes Register 1052) je Schlag, solange die 1 anliegt, über die neue interne `loxone-api`-Aktion `readState` (nur Service-Role, `/state`, nie an Schreib-Eingänge) und speichert höchstens alle 20 s `energy_storages.heartbeat_ack_seen_at`. Ein zusätzlicher Miniserver-Aufruf je 10 s nur bei Signal „Impuls“ mit zugeordneter Rückmeldung.
- Komfort: `resolveLoxoneSources` (`src/lib/loxoneChargePoint.ts`) übernimmt fehlende Zuordnungen des Ladepunkts aus `energy_storages.register_bindings` des verknüpften Speichers (gleicher Miniserver): `heartbeat_ack`, `cp_a_status`/`cp_b_status`, `cp_a_power_w`/`cp_b_power_w` (lädt, sobald ein Ladepunkt lädt; Leistung = Summe). Auswahl am Ladepunkt hat Vorrang.
- Migration 0099 (wiederholbar, eine zusätzliche Spalte `heartbeat_ack_seen_at`). Vor Backend-Funktionen und Frontend auf Live anwenden; `live-release-check.sql` prüft sie. Edge Functions `loxone-api`, `storage-control`, `solar-charging-scheduler` neu deployen. Tests in `loxoneChargePoint.test.ts`; Handbuch und Texte DE/EN/ES/NL.

## v1.51.1 – 08.12.2026
- Fix Heartbeat ausschalten (Leon): `storage-control` sendet beim Ausschalten in jeder Signalart 0 an den Heartbeat-Eingang (`heartbeatOffValue`). Bisher nur bei „Impuls“ und „Freigabe“; bei „Zählerwert“ blieb der letzte Zähler stehen. Reihenfolge: erst `heartbeat_enabled = false` speichern, dann 0 senden und nach 3 s wiederholen (`HEARTBEAT_OFF_REPEAT_MS`), weil ein bereits laufender Schlag die 0 überschreiben kann.
- Kein Schema-Change. Edge Function `storage-control` neu deployen. Test in `elmiZeroGrid.test.ts`; Handbuch DE/EN/ES/NL.

## v1.51.0 – 08.12.2026
- ELMI AiO 360 / Speicher über Loxone (Leon): Betriebsart „Automatik/Manuell“. `storage-control` neu mit `action: "mode"`; `auto` setzt `control_mode = 'zero_grid'` und führt sofort einen Regellauf für diesen Speicher aus (`runZeroGridStorages(…, { storageId })`), `manual` setzt `monitor_only` und sendet 0 kW. Ein von Hand gesendeter Sollwert schaltet jede Automatik (Nullregelung, PV-Überschuss) auf `monitor_only`, damit der Regler ihn nicht überschreibt. Die Karte speichert `control_mode` nicht mehr direkt.
- `zeroGrid.ts` von `solar-charging-scheduler/` nach `_shared/` verschoben (wird jetzt auch von `storage-control` genutzt).
- Heartbeat: Im Modus „Impuls“ sendet AICONO jetzt `1` und nach 2 s `0` (`heartbeatResetValue`, `HEARTBEAT_PULSE_MS`) statt des Loxone-Befehls `pulse`, der an einem analogen virtuellen Eingang dauerhaft 1 hinterließ. Beim Ausschalten wird 0 gesendet. Neue ELMI-Verknüpfungen starten mit „Zählerwert“ (Register 1204 muss sich laut Anleitung alle 30 s ändern); bestehende Speicher behalten ihre Einstellung.
- Fix Heartbeat-Lücke: Der Regler-Cron läuft alle 3 Minuten, der Takt sendete aber nur 12 × 10 s = 120 s; dadurch 60 s ohne Heartbeat je Lauf (ELMI duldet 30 s). `HEARTBEAT_BEATS_PER_RUN` = 18.
- Registertabelle: vollständige Liste aus „Modbus TCP Protocol All in One v1.4“ in `src/lib/elmiRegisters.ts` (nur Anzeige/Zuordnung, `wallbox_modbus_templates.read_map` für Gateways unverändert). Bisherige Zuordnungsschlüssel bleiben gültig. Nicht enthalten: Batterie-Energiezähler (Anleitung nennt keine eindeutige Adresse, dort erneut 1080). Kacheln zeigen zugeordneten Ladestand und verfügbare Lade-/Entladeleistung der Station.
- Kein Schema-Change, keine Migration. Edge Functions `storage-control` und `solar-charging-scheduler` neu deployen. Tests: `elmiZeroGrid.test.ts`, `elmiRegisters.test.ts`; Handbuch und Texte DE/EN/ES/NL.

## v1.50.0 – 08.12.2026
- Ladestation über Loxone (Leon): Zustandslogik in `src/lib/loxoneChargePoint.ts` neu. Neue Schlüssel in `charge_points.loxone_bindings` (kein Schema-Change): `power_kind` (charging/grid), `vehicle_power_sensor_id`, `vehicle_status_sensor_id`, `charging_values`, `connected_values`, `heartbeat_ack_sensor_id`; `validateLoxoneBindings` erlaubt sie.
- „Lädt“ nur noch laut Fahrzeug-/Ladestatus (Standard: 3 = lädt, 2/4 = angeschlossen → „Vorbereitung“), sonst laut Leistung ins Fahrzeug. Bei `power_kind = grid` (Station mit Speicher, z. B. ELMI AiO 360) wird aus der Netzleistung nie „Lädt“ abgeleitet; der Wert erscheint als Netzleistung (`gridKw`), nicht als Ladeleistung.
- „Online“ mit zugeordneter Heartbeat-Rückmeldung nur, wenn sie einen Zählerwert zeigt, den AICONO in den 60 s vor dem Ablesezeitpunkt gesendet hat (`isHeartbeatAckFresh`/`heartbeatCounter` in `_shared/elmiAio.ts`; Leon bestätigt: Station gibt den geschriebenen Wert zurück). Voraussetzung: Heartbeat-Signal „Zählerwert“ und eingeschalteter Heartbeat. Geprüft wird je Miniserver-Stand (derzeit etwa alle 2 min), nicht je 10-s-Takt.
- Bestehende Loxone-Stationen ohne die neuen Zuordnungen verhalten sich unverändert. `wallbox-template-control` neu deployed. Tests in `loxoneChargePoint.test.ts`; Handbuch und Texte DE/EN/ES/NL.

## v1.49.0 – 08.12.2026
- ELMI AiO 360 / Speicher über Loxone (Leon): Sollwert-Umrechnung in AICONO (`energy_storages.setpoint_send_factor`, `toMiniserverSetpoint` in `_shared/elmiAio.ts`). Eingabe und Regelung bleiben in kW, an den Miniserver geht kW × Faktor (ELMI Register 1200 in 0,1 W: 10000, also 10 kW → 100000). Gilt für Handsollwert (`storage-control`), Nullregelung (`zeroGrid.ts`) und PV-Überschuss-Speicher (`solar-charging-scheduler`). Standard 1 = bisheriges Verhalten; Migration setzt 10000 nur bei Speichern mit Heartbeat-Eingang oder Nullregelung.
- Heartbeat: neue Spalte `heartbeat_mode` (pulse/counter/enable). Bei pulse/counter sendet AICONO alle 10 s selbst (`_shared/storageHeartbeat.ts`): gestartet vom `solar-charging-scheduler` (alle 2 min, 12 Sendungen im Hintergrund, nur wenn ein Speicher den Heartbeat eingeschaltet hat) und sofort beim Einschalten durch `storage-control`. Kein neuer Cron-Job. Statusfelder werden nur beim ersten/letzten Takt und bei geändertem Fehler geschrieben. Bei „enable“ bleibt es bei Freigabe 1/0 je Reglerlauf.
- Fix „all“ am Miniserver: `loxone-api` hat beim Lesen `/jdev/sps/io/<uuid>/all` auch an virtuelle Texteingänge geschickt; der Miniserver schrieb „all“ als Wert hinein (belegt: Heartbeat-Eingang war Typ `TextInput`, Snapshot-Wert „all“). `_shared/loxoneReadGuard.ts`: Texteingänge und hinterlegte Heartbeat-Eingänge werden nie abgefragt (Sensorliste, SOC-Suche, SOC-Abgleich).
- Migration 0098 (wiederholbar, nur zusätzliche Spalten + CHECKs). Vor den Backend-Funktionen auf Live anwenden; `live-release-check.sql` prüft die Spalten.
- Tests in `elmiZeroGrid.test.ts` (Umrechnung, Heartbeat-Signal, Leseschutz); Handbuch und Texte DE/EN/ES/NL.

## v1.48.0 – 08.12.2026
- Modbus-Wallbox über Loxone Miniserver (Leon): Assistent „Modbus-Wallbox“ mit Anbindungsart „AICONO Gateway“ oder „Loxone Miniserver“. Im Loxone-Weg entfallen Gateway, Host-IP, Port und Unit-ID; `wallbox-template-control` legt nur die Ladestation an (kein `wallbox_modbus_instances`-Eintrag, kein Gateway-Befehl) und prüft, dass der Miniserver zum Tenant gehört.
- Migration 0097 (wiederholbar, nur zusätzliche Spalten an `charge_points`): `data_source` ('ocpp' Standard / 'loxone'), `loxone_integration_id`, `loxone_bindings`. Bestehende Stationen bleiben OCPP. Vor Backend-Funktion und Frontend auf Live anwenden; `live-release-check.sql` prüft die Spalten.
- Live-Werte: `src/lib/loxoneChargePoint.ts` leitet Ladeleistung, Zählerstand und Zustand (lädt ab 0,1 kW, offline bei Stand älter 10 min) aus `gateway_sensor_snapshots` ab – kein direkter Miniserver-Zugriff aus dem Browser. Angezeigt in Ladepunkt-Tabelle, Übersichtskennzahlen und Detailansicht; Datenquelle im Reiter Energiemanagement umstellbar (`LoxoneLiveSourceCard`).
- Grenzen: Werte gelten je Station, nicht je Anschluss; Ladevorgänge/Abrechnung entstehen weiterhin nur über OCPP. Karte, Lade-App und öffentlicher Statuslink zeigen weiter den OCPP-Zustand.
- Fix: `useChargePoints` nutzt je Verwendung einen eigenen Realtime-Kanalnamen. Der feste Name führte bei zwei gleichzeitigen Verwendungen (Seite + Gruppenverwaltung) mit neuerer Realtime-Bibliothek zu „cannot add postgres_changes callbacks after subscribe()“ und einer leeren Ladepunkte-Seite (in der Vorschau-Prüfung aufgetreten).
- Tests `loxoneChargePoint.test.ts`; Handbuch und Texte DE/EN/ES/NL. Geprüft in der Vorschau mit Leons Konto: Assistent im Loxone-Weg (Miniserver- und Sensorauswahl), Tabellenzeile mit kW aus dem Miniserver (Datenquelle nur in der Prüfung simuliert), Backend-Schutz 400/403/404. Keine echte Station angelegt.

## v1.47.0 – 08.12.2026
- Modbus-Wallbox-Erstellung: AC/DC-System und positive ganze Anzahl physischer Anschlüsse; Backend validiert beide Werte, speichert sie an der neuen Station und nutzt den bestehenden Connector-Seeding-Trigger. Bestehende verknüpfte Stationen werden nicht umkonfiguriert.
- Migration 0096: nullable `charge_points.charging_type` mit AC/DC-Constraint, keine Bestandsänderung und unveränderte Rechte. Vor Backend-Aktualisierung auf Live anwenden.
- Host-IP eindeutig als Station im Gateway-LAN erklärt; Loxone-Miniserver-Anbindung bleibt getrennt im ELMI-Energiemanagement. Mehrfachanschlüsse allein erweitern keine Gateway-Registerauswertung (Referenz-Bridge wertet aktuell Anschluss 1 aus).
- Handbuch und Dialog in DE/EN/ES/NL, gezielte Konfigurations-Tests.

## v1.46.0 – 08.12.2026
- ELMI AiO 360 (Leon): Nullregelung des integrierten Speichers im Ladepunkt, Reiter „Energiemanagement“ (`ElmiStorageControlCard`). Speicher wird über `energy_storages.charge_point_id` mit der Station verknüpft (anlegen oder vorhandenen wählen).
- Migration 0095 (wiederholbar, nur zusätzliche Spalten an `energy_storages`): Referenzzähler, Zeitmodus/Zeitfenster, Puffer, Mindest-Ladestand, Heartbeat-Schalter/-Eingang/-Status, Registerzuordnung, letzter Regelzustand. Neue Betriebsart `control_mode = 'zero_grid'`; bestehende Speicher unverändert.
- Regelung: `_shared/elmiAio.ts` (`computeZeroGridSetpoint`, Zeitfenster in Europe/Berlin, `clampManualSetpointKw`), Ausführung im bestehenden 3-Minuten-Lauf `solar-charging-scheduler` (`zeroGrid.ts`), Übertragung an virtuelle Eingänge des Miniservers (`_shared/loxoneCommand.ts`). Außerhalb des Fensters, bei ausgeschaltetem Heartbeat und ohne Zählerwert 0 kW. Netzentladung bleibt gesperrt.
- Neue Backend-Funktion `storage-control` (nur Tenant-Admin/Partner/Portal über `_shared/authz.ts`): Heartbeat-Freigabe schalten, Sollwert von Hand senden (auf Leistungsgrenzen und Netzbezug begrenzt).
- Registertabelle aus der ELMI-Vorlage (`wallbox_modbus_templates`), Live-Werte aus den Miniserver-Sensoren je zugeordnetem Register.
- Heartbeat: AICONO schaltet nur die Freigabe (1/0) am Miniserver; den 10-s-Puls für Register 1204 erzeugt der Miniserver vor Ort.
- Tests `elmiZeroGrid.test.ts`. Nicht an einer echten ELMI/einem echten Miniserver geprüft (Testumgebung: Miniserver per Remote Connect nicht erreichbar, hinterlegter Sollwert-Eingang „1200“ ist keine Miniserver-UUID).

## v1.45.6 – 07.12.2026
- Live-Meldung Leon (MENNEKES Amedio `140632422MA.00427`, Stationslogs 02.–03.12.): 522× CALLERROR `InternalError – JSON object requested, multiple (or no) rows returned` auf immer dieselbe `StopTransaction` (Transaktion 1794990506 vom 18.11.), jeweils ~60 s später „unqueued message timeout“ und Trennung, danach Neuverbindung und erneuter Versuch – Dauerschleife.
- OCPP-Server (`docs/ocpp-persistent-server/src/stopTransaction.ts`, `ocppHandler.ts`): `StopTransaction` wird immer mit `Accepted` bestätigt; scheitert das Speichern, Wiederholung im Hintergrund (2 s/10 s/30 s/120 s), unbekannte Session wird geloggt.
- `ocpp-persistent-api` `get-charging-session`: kein `maybeSingle` mehr; bei mehreren Zeilen zur selben Transaktion wird die offene, sonst die neueste Session genommen (`sessionLookup.ts`).
- Tests `ocppStopTransaction.test.ts`. Keine DB-Änderung. Testumgebung hat aktuell keine doppelten Transaktionszeilen; die Live-Datenbank und der Live-Ladeserver waren nicht einsehbar – genaue Ursache der Fehlermeldung auf Live (Doppelzeilen) daher nicht direkt bestätigt.
- Wirksam auf Live erst nach Neubau des Ladeservers `ocpp-live` und App-Deploy (Backend-Funktion). Offen: RFID `f348d4ce` am 30.11. als ungültig abgewiesen (Zuordnung/Lesemodus prüfen).

## v1.45.5 – 27.11.2026
- Sicherheit, Migration 0094 (wiederholbar): Lese-Regeln mit `USING (true)` ersetzt. `pricing_package_modules`/`module_catalog_flags` nur `can_read_price_catalog`; `cp_firmware_artifacts`/`wallbox_modbus_templates` nur Tenant-Admin/-Benutzer, Partner-Mitglieder, Portal technisch; `gateway_release_channels` nur Portal (App liest über Backend-Funktion). Schreibrechte und Daten unverändert.
- Geprüft: Regeln in der Datenbank gelesen; alle 9 Tenant-Profile der Testumgebung haben Rolle Admin/Benutzer. Nicht mit echten Konten im Browser durchgeklickt.
- Weiter offen (Entscheidung/Server-Schritt nötig): OCPP-Backend-Secret ist in der Cloud nicht gesetzt, Schnittstelle Ladeserver ↔ Backend daher weiter ohne Prüfung; 5 von 7 Ladepunkten der Testumgebung ohne Passwort; Zählerstände ohne Modulprüfung auf Datenbankebene (betrifft auch Basis-Dashboard, Liegenschaften, Grundrisse, Zähler-App).

## Cloud-Ressourcenprüfung – 24.11.2026 (keine Funktionsänderung)
- Lovable Cloud zweimal erreichbar geprüft: RAM 66–68 %, Verbindungen 15–17/60, Datenplatte 88 %, Datenbank 6,56 GB; DiskIO-Alarm von 18:19 UTC mit Budgetwert 20 ist historisch, aktuelle CPU-/Disk-IO-Sättigung nicht direkt messbar.
- Top-20-Statements nach Zeit und Reads, Tabellenstatistik, Autovacuum, bestehende Indizes und Replikationsslot geprüft: 4.276 aktuelle ws_connect_failed-Meldungen mit HTTP 403 je 15 Minuten, Bridge-Log 2,93 GB inkl. Indizes mit erfolgreicher 7-Tage-Bereinigung; täglicher Partitionsjob scannt Messhistorie. Keine Daten gelöscht, keine Messdaten/Steuerung reduziert.
- Bericht in Files mit tatsächlichen Cloud-Raten, Optimierungsvorschlägen, Mini- und separatem Disk-Kostenvergleich; Vergrößerung auf Mini vom Nutzer abgelehnt, Instanz bleibt Tiny; Freigabe der Optimierung ausstehend. Keine neue Version, Schema-/App-Änderung oder Veröffentlichung; separate Hetzner-Kundenumgebung nicht geprüft.

## v1.45.4 – 24.11.2026
- Screenshot: Rücknahme-RPC fehlt im API-Schema der separaten Kundenumgebung; Funktion und korrekte Parameter sind in Cloud vorhanden, Hagemann dort nicht hinterlegt. Keine reale Kundenbuchung automatisch geändert.
- Migration 0093 stellt die vollständige aktuelle Rücknahme inklusive Rechte, Partner-Sammelrechnungen, Kapazitätsschutz und unveränderter ausgestellter/stornierter Belege wieder her; API-Schema wird neu geladen. Installation verändert keine Buchungsdaten.
- Live-Prüfung kontrolliert zusätzlich benannte RPC-Parameter, Ausführungsrechte und aktuellen Rechnungsschutz; Reparatur spielt die aktuelle vollständige Rücknahme zuletzt ein. Bei verbleibenden Fehlern keine Aktivierung.
- Handbuch vier Sprachen, Versionshinweise und SQL-/Deploy-Regressionen gepflegt. Angemeldet Prüfpaket gebucht, Rücknahme mit 204 abgeschlossen und nach erneutem Öffnen „Beendet“ bestätigt, keine Browserfehler. Prüftenant/-buchung entfernt; keine Rechnungen erstellt/versandt. Separate Live-Datenbank benötigt den externen Deploy; kein Live-Serverzugriff verfügbar.

## Recherche Loxone Remote Connect – 24.11.2026 (keine Funktionsänderung)
- Stellungnahme für Loxone: AICONO-Softwarezweck, Struktur-/Status-/Statistikzugriffe und Steuerbefehle anhand des Codes geprüft. Laut von Leon übermittelter offizieller Antwort sperrt Loxone seit Miniserver 17.3.11.10 Webinterface/Web-Befehle über Remote Connect; keine bloß vermutete Rechenzentrums-IP-Sperre als Ursache dargestellt.
- Frühere Benutzer-Containerprüfung belegt 91.99.170.143 für beide WS-Worker; fünf unterschiedliche aktiv konfigurierte Miniserver in Staging gezählt. Separate Live-Gesamtzahl, aktuelle vollständige IPv4-/IPv6-Ausgangsadressen und direkte Cloud-Zugriffe bleiben extern zu bestätigen. Keine Datenbank-/Softwareänderung oder Veröffentlichung.

## v1.45.3 – 16.11.2026
- Sicherheits-Härtung: neues `_shared/authz.ts` (Aufrufer-/Tenant-Prüfung serverseitig), über 30 Edge Functions prüfen Tenant/Rolle statt Client-Angaben (u. a. Support-Sitzung, Netzbetreiber-Abregelung, Lade-/Peak-Berichte, Sales, Wallbox-Vorlagen, Sentron/Schneider, Lexware, Ad-hoc-Zahlungen nur Admins, Gateway-Befehle/Loxone-Schreibaufträge/Ausführungslogs tenant-gebunden, ausstehende Gateways nur Admins, RFID-Wildcards, Fern-Stopp nur eigener Tenant).
- E-Mails/Rechnungen/Berichte: HTML-Escaping und Farbprüfung; Einladungs-Weiterleitungen nur erlaubte AICONO-Adressen; Einladungen nur für eigenen Tenant.
- Frontend: KI-/Berichtstexte via DOMPurify, Druckansichten (QR, Laderechnung, Energiedaten) escaped; CSV/XLSX neutralisieren Formeln.
- DB 0091 (Community-Tabellen nur Tenant/Admin, Workspaces, Rechte-Tabellen, Firmware-/Loxone-Speicher) und 0092 (Modulpreise nur Preiskatalog-Berechtigte). Offen: OCPP-Backend-Secret und Ladepunkt-Passwörter (benötigen Server-Rollout).

## v1.45.2 – 16.11.2026
- Loxone: optionales Feld `local_host` (Direkte Adresse/DynDNS) im Integrationsdialog; loxone-api/template-sync nutzten es bereits. WS-Worker nutzt `local_host` vorrangig (http/ohne Schema → WS, https → WSS), Reconnect bei Adressänderung, Resolver auf connect.loxonecloud.com, 403/418 explizit geloggt. Klarere Fehlermeldung bei gesperrtem Remote Connect. Worker muss auf Hetzner neu gebaut werden; keine DB-Änderung.

## v1.45.1 – 12.11.2026
- Ladevorlagen-Readiness prüft acht Spalten, aktiven Vorlagenschutz, aktive ELMI/Gemini-Modelle sowie Vestel FC 0x04 und Schreibregister. Teilinstallationen liefern false statt Spaltenfehler.
- Migrationsrunner repariert 0072/0073/0082 vor abhängigen Migrationen trotz Tracking; 0082 läuft zuletzt, danach erneute Prüfung. Keine automatische Änderung/Löschung von Stationen oder Tenant-Daten. Unreparierbare Katalogzustände stoppen den Deploy.
- Pflichtdateien und Readiness im Live-Gate/Release-Pfad enthalten; Regressionen für echte SQL-Drift und Runner; Handbuch vier Sprachen. Separate Live-Datenbank und Hagemann-Anlage erst nach externem Deploy prüfbar; kein Deploy gestartet.

## v1.45.0 – 12.11.2026
- Paketvoraussetzungen und Doppelbuchungsschutz berücksichtigen laufende feste/Einrichtungs-Laufzeiten; Tenant-Zeilensperre serialisiert parallele Buchungen. Kein automatischer Eingriff in bestehende Hagemann-Verträge (nur Live, hier nicht vorhanden).
- Direkter verhandelter Gesamtpreis für gemeinsame Einmalbuchungen, centgenaue Positionsaufteilung und atomare Speicherung von Betrag/Laufzeit; EK bleibt unverändert. Fehlbuchungsrücknahme blockiert nicht mehr an bereits stornierten Belegen und verändert keine ausgestellten Dokumente.
- Migration 0090, tatsächliche Live-Readiness und Drift-Reparatur; Handbuch vier Sprachen. Live-Datenbank muss vor Frontend-Aktivierung aktualisiert werden.

## v1.44.2 – 12.11.2026
- Übergabe berücksichtigt unbezahlte feste Einmal-Laufzeiten und setzt deren Enddatum relativ zur Übergabe neu; zurückgenommene Fehlbuchungen bleiben ausgeschlossen. Laufzeitpflege hebt bestehende Kündigungen nicht auf; Autorisierung fail-closed.
- Partner-Stammdaten erhalten separat gepflegte Rechnungs-Bankdaten bei leeren Eingaben; Lesefehler verhindern das Überschreiben. Eichrecht-Abschluss nutzt vorhandene Spalten, bricht bei fehlenden Messdaten ab und prüft Benutzerzugriff per RLS. Unsigned bleibt unsigned.
- Tagesanalysen teilen Abfragen zusätzlich bei 400 Tagen; Halbmonatsraster und Preise unverändert. Alte Hook-/Komponententests erhalten fehlende isolierte Abhängigkeiten.
- Migration 0089 sperrt Reparatur-Backup für App-Zugriffe und entfernt breite Bridge-Lesepolicy; gateway-worker-status verlangt technischen Portalzugriff. Live-Gate prüft tatsächliche Installation und repariert Drift vor Aktivierung. Separate Live-Datenbank/Live-Einladungsversand weiterhin extern zu prüfen.

## Deploy-Prüfung – 11.11.2026 (v1.44.1, keine Funktionsänderung)
- Keine pauschale Freigabe: Kernlauf mit einem Worker 406/407 Tests erfolgreich, einschließlich Migrationsrunner, SQL-Rechnungsberechnung, Korrekturen, Branding und Rollback. Setup-Pfadtest erwartet direkten Insert statt Delegation an useTenants. Gesamtlauf scheitert zusätzlich an Speicher und bestehenden UI-Testproblemen.
- Bestätigte Risiken: 0085 überspringt Einmalverträge mit ended_on bei Übergabe; 0087 kann mit Laufzeitpflege zukünftige Kündigung entfernen; PartnerSettings ersetzt nicht eingegebene Rechnungsabsenderdaten durch leere Werte; ocmf-finalize fragt nicht existente serial_number-Spalte ab; powerSeries überschreitet für Tagesauflösung den SQL-Grenzwert 400 Tage.
- Sicherheitsprüfung: 7 Fehler-/4 Warnmeldungen, nicht alle sind tatsächliche Datenlecks (globale Kataloge/Downloads gesondert bewerten). Bestätigt: meter_daily_totals_mv_repair_backup_20260617 ohne RLS mit anon SELECT/INSERT/UPDATE/DELETE; bridge_workers SELECT für alle authenticated. Kein Zugriff auf separate Live-Datenbank, keine Live-Mail verschickt, kein Deploy gestartet.

## v1.44.1 – 11.11.2026
- Hilfe & Support: E-Mail-Adresse und mailto auf info@aicono.org geändert; Platzhalter-Telefonnummer samt Telefon-Support entfernt. Handbuch vier Sprachen und Versionshistorie aktualisiert. Nur Anzeigeänderung, keine Datenbank-/Mailversand-Konfiguration.

## v1.44.0 – 11.11.2026
- Neue Rechnung: Laufzeit, Abrechnungsintervall, Zahlungsart, Prozent-/Euro-Rabatt allgemein und je Position sowie befristeter Rabatt mit regulärem Preis danach oder Ende des Rechnungszeitraums. Monatspreise und einmalige Posten getrennt; Vorschau verwendet Halbmonatsraster. Nur ein Entwurf, keine Verträge/Freischaltungen/Folgerechnungen.
- Migration 0088: neue autorisierte RPC `create_quoted_manual_invoice`, unabhängige serverseitige Berechnung, Optionen in line_items; 0 € als subscription_notice. Bestehende Rechnungen und alte RPC unverändert. Live-Runner repariert fehlende RPC auch bei bestehendem Tracking; Gate prüft echte Existenz und Grants vor Frontend-Aktivierung.

## v1.43.1 – 10.11.2026
- Einladungslinks: `appOrigin.ts` erlaubt ems.aicono.org, partner.aicono.org, aicono.org; Fallback abhängig von SUPABASE_URL (Lovable Cloud → staging, eigener Server → ems.aicono.org) statt fest ems-pro (Staging). `handoverInvite.ts`/`UserManagement.tsx` nutzen `window.location.origin`; `activate-invited-user` Fallback ebenso. Test `appOriginLive.test.ts`.

## v1.43.0 – 07.11.2026
- Migration 0087: `bill_catalog_license_sale` rechnet Einmalzahlung (außer `setup`) als Laufzeit × Monatspreis (Halbmonatsraster) mit Zeitraum bis Laufzeitende; ohne Laufzeit keine Rechnung. `set_license_sale_term` erzwingt Laufzeit für Einmalzahlung und löst die Rechnung aus. `license-sale` verlangt Laufzeit und setzt sie (ohne Verlängerung). Quartalsweise geprüft: Rechnung zu Quartalsbeginn im Voraus (unverändert). Test `onceTermBilling.test.ts`.

## v1.42.0 – 07.11.2026
- `useModuleGuard`: Tenants ohne Nicht-Basis-Modul sehen im Menü nur `/` und `/settings`; Routen zusätzlich `/profile`. Logik in `routeModules.ts` (`hasOnlyBaseModules`, `isAllowedWithoutPackages`) + Test.

## v1.41.0 – 06.11.2026
- Migration 0086: `tenants.handover_admin_email/_name`. Tenant-Anlage (Portal/Partner) speichert den Kunden-Admin statt sofort einzuladen; „Übergeben“ ruft nach `complete_tenant_setup` `sendHandoverInvite`. `invite-tenant-admin` verweigert Einladungen für Tenants in Einrichtung.

## v1.40.0 – 06.11.2026
- Migration 0085: `bill_license_sale` erzeugt für Tenants in Einrichtung keine Rechnung (next_period NULL); `_finish_tenant_setup` setzt starts_on/next_period nicht abgerechneter Buchungen auf das Übergabedatum und löst die Erstabrechnung aus; Einrichtungsgebühr (`create_setup_invoice`) erst beim Wechsel setup→active. Buchungsdialog/Liste zeigen „Startet bei Übergabe“.

## v1.39.4 – 06.11.2026
- Deploy: `apply-migrations.sh` prüft per `package-corrections-ready.sql` die echte Existenz von Fehlbuchung/Paketkorrektur und spielt 0074–0078/0083 neu ein, auch wenn `_deploy_migrations` sie als erledigt führt (Bootstrap-Drift). Prüfdatei in verify-live-release und Workflow-RELEASE_PATHS; Runner-Tests ergänzt.

## v1.39.3 – 04.11.2026
- Migration 0084: Aufgabenverwaltung in Paket Monitoring, Gebäudeautomation (einzeln) in Paket Gebäudeautomation; Zusatzleistung Remote-Support schaltet Modul remote_support frei. Vorbereitung Umstellung Becker/Jüke.

## v1.39.2 – 04.11.2026
- Routen/Menü: eine Zuordnung `src/lib/routeModules.ts` für ModuleGuard und Sidebar, Unterpfade erben, unbekannte Pfade fail-closed; Test prüft alle `<M>`-Routen und Sidebar-Links. `/charging/*` jetzt durchgehend ev_charging.
- useTenantModules: Fehler von effective_tenant_modules → nur Basismodule statt endloser Ladezustand (weiße Seite).
- Migration 0083: effective_tenant_modules prüft profiles.user_id und support_sessions.super_admin_user_id (Live-Fehler). verify-live-release.sh bricht ab, wenn Paket-Tabellen/-Funktionen oder der Fix fehlen.

## v1.39.1
- Zähler löschen: Fehler werden angezeigt (auch 0 gelöschte Zeilen), Liste aktualisiert sofort.
- Vestel-Modbus-Vorlage auf Spezifikation v1.15 (Input-Register 0x04, Zusatzregister) – Migration 0082.

## v1.39.0 – 03.11.2026
- PV-Überschuss transparent: PvSurplusMonitor (Live-Fluss SVG, animierte Regelentscheidung, Tagesanalyse mit KPIs/Entscheidungsmarkern, Prüfliste) in GroupSolarChargingConfig und als Dashboard-Widget pv_flow_live.
- solar-charging-scheduler: gemeinsame Rechenlogik _shared/pvSurplusDecision.ts, Entscheidung als solar_charging_log.decision (+config_id, charge_point_id); ELMI-Kopplung (storage_coupled, NULL = automatisch bei elmi_aio): beim Laden Entladen immer erlaubt (minSocPct 0), Entladeleistung nicht als Überschuss. Ohne Speicher unverändert nur Bezugszähler.
- Migration 0081: Spalten, Indizes, Cron auf */3, tägliche Log-Bereinigung > 30 Tage. 8 neue Tests.

## v1.38.4 – 03.11.2026
- ocpp-persistent-api verdichtet OCPP-Leistungswerte nach jedem Insert live in meter_power_readings_5min (source ocpp_live, Neuberechnung betroffener Buckets aus Rohdaten); nächtliche Verdichtung unverändert. 2 Tests.

## v1.38.3 – 03.11.2026
- Partnerliste im AICONO Portal zeigt Abrechnungsmodell als „Wiederverkauf“/„Provision“ statt technischem Wert; gespeicherte Werte unverändert.

## v1.38.2 – 03.11.2026
- Partner-Rechnungsvorschau liest Logo und drei Farben aus Partner-Einstellungen; PDF verwendet Primärfarbe für Titel, Sekundärfarbe für Tabellenkopf und Akzentfarbe für Linien, mit lesbarem Kontrast und begrenzten Logomaßen.
- Beim Ausstellen wird das Design im bestehenden sender_snapshot eingefroren; Altbelege, Preise, Rechte und ZUGFeRD-Daten bleiben unverändert. Idempotente Migration für den nächsten Live-Deploy; Handbuch vier Sprachen gepflegt.
- 18 Tests erfolgreich; angemeldete Vorschau eines vorhandenen Partner-Entwurfs zeigt gespeichertes Logo und alle drei Farben, 99 € netto und Status Entwurf unverändert. Nichts ausgestellt/versendet; Live-Deploy extern offen.

## v1.38.1 – 03.11.2026
- Beide Portal-Anlegewege und useTenants schreiben setup_status explizit; Support-Einstieg prüft Sitzungsprotokoll vor User-/Token-Erstellung, kein Fallback ohne Protokollierung.
- Migration 0079 sichert Standards/Constraints ab, ohne bestehende Tenant-Zustände oder Sitzungen umzuschreiben. Fehlende/ungültige Werte führen zum sicheren Abbruch.
- Pflichtdateien, Einrichtung und heutige Paketfunktionen werden vor Aktivierung geprüft; Funktionen zuerst neu starten und sämtliche ausgelieferten Dateien mit Zielversion vergleichen.
- Automatischer Deploy-Rollback stellt Code und vorheriges Image wieder her; kein pg_dumpall-Restore in laufende Datenbank (Erhalt paralleler Schreibvorgänge). Handbuch vier Sprachen gepflegt. Hetzner und separat installierte Gateways weiterhin extern zu prüfen.
- Angemeldet Test-Tenant ohne Einladung angelegt, Einrichtung geöffnet und beendet; Prüfzugang, Tenant und Sitzungen entfernt. Geschützter Main-Workflow braucht für den ersten Lauf die aktualisierte Workflow-Datei; danach nimmt er seine Release-Version mit.

## v1.38.0 – 03.11.2026
- Paketkorrektur mit Begründung und Audit: Entwürfe positionsweise neu berechnen, ausgestellte Dokumente sperren; EK unverändert.
- Je Position Intervall inkl. jährlich, Euro-Abzug, Zeitraum und Ablaufwahl. Partner-Rabattanfragen eigener sichtbarer Reiter.
- Effektive Freischaltungen berücksichtigen Paketende, Daten bleiben; Automationslogik unverändert, nur Berechtigungsprüfung ergänzt. Lokales HA-Add-on benötigt getrennten Deploy.
- 57 Tests erfolgreich. Angemeldet Jahresbuchung (49 €/Monat), Korrektur auf 50 € und Fehlbuchungsrücknahme geprüft; Endkundenentwurf 100 €, EK 148 € unverändert. Testdaten entfernt, nichts versendet. Antragsformular sichtbar geprüft. Hetzner-Live/HA-Add-on offen; ESB-Verträge unverändert.


## v1.37.2 – 2026-11-03
- Live-Deploy startet deploy.sh des Zielcommits; Image und Server-Code müssen denselben Commit haben. Release-gekoppelte Deploy-Skripte und Prüfungen gemeinsam aus Staging übernehmen.
- Vor Frontend-Wechsel: Setup-Default, Übergabe-Trigger/RPC/Rechte, Audit-Funktion, Gemini/ELMI-Vorlagen und Vestel-Register prüfen; PostgREST-Schema neu laden.
- Bei unvollständiger Einrichtung trotz Bootstrap/Server-Sofortreparatur idempotente Migrationen 0070/0071 erneut ausführen, ohne bestehende Tenants zurückzusetzen.
- Partner-Tenant-Liste toleriert additive Spaltenänderungen und zeigt Ladefehler mit Wiederholung. Handbuch und Version in vier Sprachen gepflegt.
- Pflichtprüfung im schon aus Staging übernommenen Migrationsrunner, Checks im ungeschützten `supabase/deploy/`: auch bestehender Main-Workflow greift. Zusätzliche SHA-/Script-Härtung im geschützten Workflow braucht separate Übernahme. Hetzner-Ausführung und echte Stationen hier nicht prüfbar; HA-Add-on bleibt separater Deploy.
- Verifiziert: 18 Tests (SQL-Teilreparatur, erster Admin-Login, Audit/Übergabe, Rückkehrsperre, Runner trotz Tracking-Drift, fail-closed Release, Partner-Scope/Fehler, Ladestationsregeln); Cloud-Release-Checks erfolgreich und Partner-Liste angemeldet sichtbar. Kein Live-Deploy ausgeführt.

## v1.37.1 – 2026-11-03
- Vestel EVC10/Gemini Modbus-Vorlage mit Registern aus EVC04 Modbus TCP Spec v1.8 aktiviert (Status 1000, Kabel 1004, Fehler 1006, Ströme 1008–1012, Leistung 1020, Zähler 1036, Grenzen 1100–1106; Schreiben 2000/2002/5004/6000) – Migration 0073.
- Neue Spalte `wallbox_modbus_templates.bridge_mode` (`dlm_only` = keine OCPP-Emulation); Referenz-Bridge `docs/ha-addon/modbus-wallbox-bridge.ts` schreibt Failsafe/Ladestrom beim Verbindungsaufbau und Alive periodisch.

## v1.37.0 – 2026-11-03
- Ladestations-Vorlagen: `charger_models.variants/dlm_notes/modbus_template_id`, `charge_points.charger_model_id/charger_variant/cable_attached/supports_connector_lock`; Trigger `enforce_charger_template` erzwingt Stecker, Anzahl, Max-Leistung, Kabel/Verriegelung (Migration 0072).
- Vorlagen Vestel AC Gemini Dual (6 Varianten aus Datenblatt 05/2024) und ELMI All-in-One 180/360 (DC, CCS, Kabel fest); Modbus-Vorlage Vestel EVC10 (Port 502, Unit 255) inaktiv bis Registerliste vorliegt.
- `ocpp-central` lehnt UnlockConnector bei fest angeschlagenem Kabel ab; UI blendet „Kabel entriegeln“ aus. Handbuch in vier Sprachen.

## v1.36.0 – 2026-11-03
- Einrichtungsphase für neue Tenants: `tenants.setup_status` (Bestand `active`, neue Tenants `setup`), Rückkehr per Trigger gesperrt (Migrationen 0070/0071).
- `support-session-impersonate` erlaubt ohne Kundenfreigabe nur Sitzungen der Art `setup` während der Einrichtungsphase; gleiche Rollenprüfung, `support_sessions.session_kind` gespeichert.
- Übergabe via RPC `complete_tenant_setup` (Portal-Admin/zuständiger Partner-Admin) oder automatisch bei erster Anmeldung eines echten Tenant-Admins; offene Setup-Sitzungen werden beendet, Audit-Log.
- Abrechnung/Nutzungslauf zählen nur `session_kind = 'support'`. Handbuch in vier Sprachen.

## v1.35.1 – 2026-11-02
- Partner-Paketauswahl umgeht den fünfminütigen Dashboard-Cache: Aktualisierung beim Öffnen/Fokus und alle 15 Sekunden im offenen Dialog; Freigaben invalidieren abhängige Ansichten.
- Portal-Buchungsfenster berücksichtigt das Partnerportfolio des ausgewählten Tenants; entzogene Pakete nicht mehr als ausgewählt übermitteln. Serverseitige Rechte, Voraussetzungen und Preise unverändert.
- Handbuch und Versionshistorie in vier Sprachen aktualisiert.

## v1.35.0 – 2026-11-02
- Befristeter Prozent-Rabatt bei Paketbuchung: Beginn/Ende im Halbmonatsraster, automatische Rückkehr zum gespeicherten VK; EK und Altverträge unverändert.
- Rabattmetadaten vor erster Entwurfserstellung atomar gespeichert; Vorschau und Folgeabrechnung rechnen identisch, Gruppierung/Entwurfsstatus bleiben erhalten.
- Ladeinfrastruktur-Hinweis mit Preisübersicht, kurzen Stichpunkten und aufklappbaren Bestandsregeln; Handbuch in vier Sprachen aktualisiert.

## Test-Tenant gelöscht – 2026-11-02
- Auf ausdrücklichen Nutzerwunsch Bolan GmbH I Test gelöscht; zuvor keine Rechnungen, Paketbuchungen oder Benutzerprofile vorhanden. Keine Änderung am App-Verhalten.

## v1.34.0 – 2026-11-02
- Buchbare Ladepunkt-/Liegenschaftsmengen, Preisvorschau mit Menge und Partner-Rabatt, Freischaltung über bestehende sichere Modulwege.
- Migration 0067: explizite Kapazitätsbuchungen aktivieren feste Obergrenzen; Basis-Liegenschaft und Enterprise berücksichtigt, Alt-Tenants unverändert.
- Nutzungslauf und Nachberechnung vermeiden doppelte Abrechnung expliziter Mengenverträge; Handbuch in vier Sprachen aktualisiert.

## Testdatenbereinigung – 2026-11-02
- Auf Nutzerwunsch im betroffenen Partner-Portal einen Endkunden- und sieben Einkaufs-Rechnungsentwürfe entfernt; sechs Paket-/Zusatzleistungsbuchungen von Bolan GmbH I Test samt sechs Abrechnungsereignissen gelöscht. Tenant und Freischaltungen unverändert; keine Verhaltensänderung oder neue Version.

## v1.33.0 – 2026-11-02
- Migration 0066 bündelt Katalogpositionen gleicher Tenant-Buchung und Abrechnungsstart; EK und VK getrennt, Event-Idempotenz und unveränderliche ausgestellte Belege erhalten.
- Partner-Rechnungen: PDF-Vorschau per Augen-Symbol, ohne Festschreiben/Versand; PDF.js rendert vollständiges PDF innerhalb des EMS, aktuelle Stammdaten bei Entwürfen, Snapshots bei ausgestellten Belegen. Leistungszeitraum je Position im PDF.
- Sechs verifizierte Entwürfe der Bolan-Test-Buchung in einen Entwurf zusammengefasst; keine Preise oder Paketaktivierungen verändert.
- Handbuch/Versionshistorie in DE/EN/ES/NL aktualisiert.

## v1.32.0 – 2026-11-02
- Paketbuchung: Startdatum per Shadcn-Kalender; Vorschau, Laufzeit und starts_on synchronisiert. Migration 0065 erlaubt gewählte endliche Startdaten, unveränderte Berechtigungen und Portfolio-Prüfungen.
- Prozent-Rabatt je Position editierbar, manuell geänderter Endkunden-VK aktualisiert Rabatt; allgemeiner Rabatt entfernt Preisüberschreibungen. EK bleibt unverändert.
- Handbuch/Versionshistorie in DE/EN/ES/NL aktualisiert.

## v1.31.0 – 2026-11-02
- Tenant löschen: `user_invitations.tenant_id` FK jetzt ON DELETE CASCADE (Migration 0064) – offene Einladungen blockieren das Löschen nicht mehr.
- Paket buchen: Hinweisbox mit nutzungsabhängigen Preisen (Ladepunkt je Monat, weitere Liegenschaft, Ladevorgang; VK + EK bei Partner-Tenants).
- Partner-Abrechnung: Reiter „Verträge“ heißt jetzt „Pakete“.
- Stammdaten-Speichern übernimmt die Daten in `partner_billing_settings.settings` (Absender der Partner-Rechnungen an Tenants, PDF-Fußzeile + ZUGFeRD); Präfix/Zahlungsziel/USt bleiben, festgeschriebene Rechnungen unverändert (sender_snapshot).
- Partner-Portal: neuer Menüpunkt „Partner-Einstellungen“ (/partner/settings) mit Tabs Stammdaten und Branding; /partner/branding leitet um. Neue Spalten in `partners` (Migration 0063): legal_name, tax_number, vat_id, trade_register, managing_director, website, bank_name, iban, bic; Anschrift in billing_address.

## v1.30.0 – 2026-11-02
- Paket buchen: Mehrfachauswahl (P1 zuerst gebucht, Voraussetzungen berücksichtigen Mitauswahl), Tabelle VK/Rabatt/Endkundenpreis/EK/Marge, Vertragsliste mit EK und Marge.
- Preisfehler behoben: Partnerverkäufe wurden mit EK als Endkundenpreis vorbelegt; jetzt VK (UVP), EK bleibt `purchase_price`.
- Partner-Endkundenrabatt in % auf VK (`license_sales.customer_discount_pct`, `list_sale_price`); EK unverändert.
- Halbmonatsraster statt taggenauer Anteile (`license_period_amount`, `licenseAmount`), Migration 0062.
- Kommune/Industrie entfernt: alle Tenants `is_kommune=false`, Default false, Auswahl beim Anlegen und Partner-Preisliste-Umschalter entfernt.

## v1.29.0 – 2026-11-02
- Eigene Abrechnung unter der Paketauswahl: freie Posten, einmalige/monatliche/quartalsweise/halbjährliche Entwürfe über den bestehenden täglichen Rechnungslauf; keine Paketfreischaltungen oder EK-Rechnung für eigene Partnerleistungen. Migrationen 0060/0061 erweitern bestehende Verträge, bewahren Katalogabrechnung und berücksichtigen den partiellen Rechnungsindex.
- QA: 39 Tests erfolgreich; angemeldete Direkt-Tenant-Erstellung mit zwei Posten und 248,34 € Entwurf geprüft, nächste Periode 01.12.; Prüfdaten entfernt, nichts versendet. Partner-Erstellung und zukünftiger Kalendertag nicht Ende-zu-Ende geprüft.
- Freie Rechnung: optionale Paketauswahl, darunter eigene Posten; Handbuch und Hilfe-Version in DE/EN/ES/NL aktualisiert.

## [1.28.1] - 2026-10-31
- Portal: Beim Anlegen eines Tenants ist die Art (Kommune, Gewerbe/Industrie, Privat, Sonstige) wählbar; Hinweis zur Direkt-AICONO-Zuordnung.

## v1.28.0
- Einheitliche Bezeichnung „Tenant/Tenants“ statt „Mandant“/„Kunde“ in AICONO Portal, Partnerportal, Abrechnung und Handbuch; Rolle „Kunden-Admin“ heißt „Tenant-Admin“. Nur Anzeigetexte – Rollenwerte, Pfade und Rechte unverändert. Ladekunden, Vertriebsprojekte und Eichrecht-Links behalten „Kunde“.

## v1.27.4
- Automatische Paketverkaufsrechnungen mit angemeldetem Portal-/Partnernutzer geprüft: monatlicher Direktverkauf und einmaliger Partnerverkauf erstellen sofort getrennte Entwürfe; täglicher Folgelauf aktiv und erfolgreich. Verkaufsbutton benennt Rechnungserstellung; Handbuch und Hilfe-Version in vier Sprachen ergänzt. Keine Änderungen an Freigabe, Versand oder Preisen.

## v1.27.3
- Abrechnungskacheln Offen/Bezahlt/Überfällig rechnen nur noch aus AICONO-Rechnungen, nicht mehr aus der Lexware-Belegsumme. Staging: AICONO-Rechnungszähler 2026 auf 0 gesetzt.

## v1.27.2
- AICONO Portal Mandantenliste: Spalte „Partner“ (sortier- und durchsuchbar, sonst „Direktkunde“).

## v1.27.1
- Abrechnungsfilter: ausgewählte Filterknöpfe mit gut lesbarer heller Schrift und Rahmen.

## v1.27.0
- AICONO-Abrechnung in Reiter Rechnungen / Verträge & Pakete / Rabattanfragen; Lexware/SEPA/Absender in Werkzeugleiste im Reiter Rechnungen; Filter AICONO → Partner / → Direktkunde.
- Partnerportal Abrechnung: Reiter „Verkäufe & Rechnungen“ in „Rechnungen“ und „Verträge“ getrennt.

## v1.26.2
- Partnerportal Abrechnung in Reiter gegliedert: Übersicht, Verkäufe & Rechnungen, Preise & Margen (bzw. Provision).

## v1.26.1
- Partner-Branding: Farbfelder außerhalb der Seite definiert (wurden bei jeder Eingabe neu aufgebaut → Farbwähler schloss, Tippen brach ab), #RRGGBB-Prüfung, Vorschau.

## v1.26.0
- Vertragslaufzeiten: `license_sales.term_months`/`auto_renew`, RPC `set_license_sale_term`, `end_license_sale` respektiert Mindestlaufzeit, `generate_due_license_invoices` rechnet befristete Verträge bis Enddatum ab (Migration 0059). UI in LicenseSales (Verkauf + Kalender-Symbol), `src/lib/licenseTerm.ts` + Tests.

## v1.25.1
- Partnerportal Abrechnung: „Rabatt bei AICONO anfragen“ eingeklappt.

## v1.25.0
- AICONO-Portal Kunde → Pakete: Karte „Verkauf & Nutzung im Überblick“ (Partner, Verträge mit Kundenpreis/EK, Ladepunkte, „+X neu in diesem Monat“).
- AICONO-Portal Partnerliste: Spalte „Verkauf“ (Kunden, aktive Verträge, Ladepunkte).
- Partnerportal: Paketverkauf nur noch im Tenant-Reiter „Pakete & Verkauf“; Abrechnung zeigt Verkäufe nur lesend.

## v1.24.0
- Partnerportal Abrechnung: Karte „Freigegeben zum Verkauf“ zeigt die von AICONO freigeschalteten Pakete + Button „Endkunden anlegen“.

## v1.23.0 – 31.10.2026
- Portal → Partner: Button „Pakete“ öffnet Paket-Portfolio (Paket-Schalter setzen alle Paketmodule in partner_modules, Entzug behält Module anderer freigeschalteter Pakete, Warnung bei bestehenden Buchungen; Einzelmodule eingeklappt). Partner-Paketbuchung sperrt Pakete außerhalb des Portfolios. src/lib/partnerPortfolio.ts + Tests.

## v1.22.0 – 31.10.2026
- Portal → Kunde: Reiter „Module“ → „Pakete“ (Paketabrechnung-Schalter, Paketbuchung, Ladeinfrastruktur-Karte, eingeklappte Funktionsschalter, Modulpreise nur bei Altvertrag eingeklappt). Reiter „Lizenz“ entfernt (tenant_licenses-Formular), Zahlungsart/SEPA in „Abrechnung“ verschoben. Handbuch 4 Sprachen.

## v1.21.5 – 30.10.2026
- Portal: Menüpunkt „Module & Bundles“ heißt jetzt „Modulpreise (Altverträge)“ (4 Sprachen).

## v1.21.4 – 30.10.2026
- Portal: Menüpunkt „Lizenzen“ entfernt (tenant_licenses leer, Verträge laufen über Pakete/license_sales); alte URL leitet auf Abrechnung um.

## v1.21.3 – 30.10.2026
- Partnerportal → Tenant: eigene Karte „Ladeinfrastruktur“ (Freischaltung ev_charging + Ladepunktzahl), da sie je Ladepunkt abgerechnet wird und nicht im Paket-Dropdown steht.

## v1.21.2 – 30.10.2026
- Partnerportal → Tenant → Module & Lizenzen: oben Pakete und Paketbuchung; alte Einzelmodule und Lizenzen nur noch als eingeklappter Bereich „Altvertrag“ bei Tenants ohne Paketabrechnung.

## v1.21.1 – 30.10.2026
- Sicherheit: Paket- und Mengenpreisliste (inkl. Einkaufspreise) nur noch für AICONO-Portal und Partner lesbar; Kunden sehen ihre Pakete weiterhin über „Paket & Rechnungen“ ohne Preise. Migration 0058 can_read_price_catalog().

## v1.21.0 – 30.10.2026
- Einstellungen → „Paket & Rechnungen“ für Kunden-Admins: gebuchte Pakete mit enthaltenen Funktionen (ohne Preise), nicht freigeschaltete Funktionen mit Hinweis „Im Paket X enthalten – Anfrage an Partner/AICONO“ und alle ausgestellten Rechnungen an den Kunden (von AICONO oder vom Partner) als PDF mit E-Rechnung. Normale Benutzer sehen den Bereich nicht.
- Abnahmetests der Paketabrechnung (Fälle A, B, C, Flatrate, Neukunde, anteilig, Mengenänderung, Support-Prüfung, Paket 6) als automatische Tests hinterlegt.
- Technisch: Migration 0057 RPC tenant_package_summary() (SECURITY DEFINER, nur Rolle admin des eigenen Mandanten; Pakete ohne Preise, gesperrte Module mit Paket, AICONO-Absender für PDFs). src/lib/tenantBillingView.ts, TenantPackageInvoices.tsx, packageAcceptance.test.ts. Befund: pricing_packages/pricing_unit_prices sind für alle Angemeldeten lesbar (inkl. EK) – nicht geändert.

## v1.20.0 – 30.10.2026
- Partner-Portal → Abrechnung: Die Preisliste zeigt jetzt Pakete und Mengenpreise mit Einkauf (EK), empfohlenem Verkaufspreis (UVP), eigenem Verkaufspreis und Marge, getrennt für Kommunen und Industrie. Die alte Modulpreisliste erscheint nur noch für Kunden mit Altvertrag.
- „Rabatt bei AICONO anfragen“: Auswahl von Paketen, Mengenpreisen und Remote-Support-Flatrate statt Einzelmodulen. Freigegebene Rabatte mindern den EK der gewählten Positionen.
- Margen je Tenant werden für Paketkunden aus der Monatsübersicht berechnet (inkl. Rabatte, eigene Verkaufspreise je Segment).
- Provisions-Partner sehen die erwartete Provision je Tenant und ihre Provisionsgutschriften.
- Übersicht: Die Kachel „Offene Abrechnung“ zeigt die Summe der offenen AICONO-Einkaufsrechnungen.
- Technisch: src/lib/partnerPriceList.ts (Preisliste, Margen, Provision, offene Summe) + Tests; _shared/packageUsage.ts discountApplies (Paket-/Mengencodes, Altanfragen mit Modulcodes weiter gültig, Vertragspositionen ausgenommen); portal-decide-discount-request legt tenant_module_discounts nur noch für Modulcodes an; generate-monthly-invoices nutzt für Industrie-Kunden sale_price_industry_monthly. Keine Schemaänderung.

## v1.19.0 – 30.10.2026
- Rechnungsflüsse nach Partnermodell: Direktkunden zur UVP; Wiederverkaufs-Partner erhalten eine Sammelrechnung je Monat zum EK, gegliedert nach Kunde (inkl. Einrichtung im Aktivierungsmonat); Provisions-Partner erhalten eine monatliche Provisionsgutschrift, der Kunde wird zur UVP abgerechnet.
- Partner erhalten je Kunde automatisch einen Endkunden-Entwurf mit eigenen Preisen und können eigene Positionen ergänzen; AICONO sieht diese Rechnungen nicht.
- Warnung beim Generieren, wenn ein offener Direktentwurf an einen Kunden eines Wiederverkaufs-Partners besteht; Eigenbedarf des Partners wird „An Partner“ gekennzeichnet.
- Korrektur freigegebener Rechnungen nur noch per Storno-Rechnung mit Bezug auf das Original (AICONO und Partner).
- Alle Rechnungs-PDFs enthalten eine E-Rechnung (ZUGFeRD, EN 16931); Leitweg-ID je Kunde für Behörden.
- Lexware: Rechnungen werden weiter als Entwurf übertragen und dort abgeschlossen; die Liste zeigt ehrlich „In Lexware (Entwurf)“.
- Technisch: Migration 0056 (document_type credit_note/cancellation, cancels_invoice_id, tenants.partner_self_customer + leitweg_id mit Guard, RPCs cancel_aicono_invoice, cancel_partner_customer_invoice, partner_set_custom_lines, set_tenant_invoice_options; issue_aicono_invoice erlaubt Gutschriften; set_partner_invoice_status lehnt direktes Stornieren freigegebener Rechnungen ab). _shared/partnerInvoiceFlows.ts, src/lib/zugferd.ts + eInvoicePdf.ts (pdf-lib). lexware-api setzt keinen Status „sent“ mehr und überträgt keine Gutschriften/Stornos; Sammelrechnung ersetzt offene Einzel-EK-Entwürfe (source_ref monthly:partner-sum:{partner}:{monat}). PDF/A-3-Konformität des Containers nicht validiert.

## v1.18.0 – 30.10.2026
- Monatsübersicht nach Paketen berechnet für umgestellte Kunden UVP und EK je Position und ist dort Grundlage der Monatsrechnung („Positionen“ aufklappbar).
- Mengen werden automatisch gezählt (täglicher Zähllauf): Ladepunkte mit mindestens einem aktiven Tag, Liegenschaften, abgerechnete Ladevorgänge, Pakete taggenau anteilig, Remote-Support, Support je 15 Min., Einrichtung im Aktivierungsmonat.
- Support-Sitzungen über 4 Stunden oder ohne Ende werden nicht automatisch berechnet, sondern als „Prüfen“ markiert.
- Freigegebene Partnerrabatte mindern den EK; Summen je Partner und für Direktkunden.
- Neue Spalte „Änderung zum Vormonat“; Mengenänderungen über 50 % markieren den Entwurf gelb. Nachträgliche Mengen werden im nächsten Lauf nachberechnet.
- Partner sehen Mengenänderungen ihrer Kunden einmal täglich gesammelt unter Abrechnung.
- Neue Kunden werden ab Anlage nach Paketen abgerechnet; Bestandskunden bleiben unverändert.
- Technisch: Migration 0055 (tenant_usage_daily + snapshot_tenant_usage, Cron 00:20, partner_usage_notices, tenant_invoices.usage_review/usage_delta, Trigger: neue Mandanten package_billing=true), _shared/packageUsage.ts + Loader, package-billing-overview und generate-monthly-invoices nutzen dieselbe Rechnung. Snapshots auf Staging für 30 Tage nachgefüllt.

## v1.17.0 – 30.10.2026
- „Paket buchen“ belegt den Preis automatisch aus der Preisliste vor (Direktkunde UVP, Partnerkunde EK); abweichende Preise nur mit Begründung, gekennzeichnet als „individueller Preis“.
- Neu buchbar: „Einrichtung (einmalig)“. Ladepunkte und weitere Liegenschaften werden nicht mehr manuell gebucht, sondern automatisch gezählt.
- Voraussetzungen werden geprüft (Pakete 2/3/5 nur mit Paket 1, Paket 6 nur mit weiterem Paket oder Ladepunkten); ab 7 Liegenschaften Hinweis auf Paket 6.
- Kündigen eines Pakets schaltet nur Module ab, die kein anderes Paket abdeckt und die nicht einzeln freigeschaltet sind.
- Neuer Schalter „Abrechnung nach Paketen“ je Kunde mit Paketvorschlag; gilt ab dem Folgemonat, Modulpreise werden danach nur angezeigt.
- Technisch: Migrationen 0053/0054 (tenants.package_billing*, tenant_modules.individual_grant, license_sales.price_individual/price_reason, set_tenant_package_billing, Schutz-Trigger), license-sale (Begründungspflicht, action=end), generate-monthly-invoices (Modulpreise für umgestellte Kunden aussetzen).

## v1.16.3 – 30.10.2026
- Paketabrechnung Schritt 1 (Preisstammdaten): Ladepunkt-EK 6,00 € (bisher 5,25 €), Remote-Support-EK 112,00 € und für Partner buchbar (bisher kein Partnerpreis). UVP unverändert.
- Preisversionierung: valid_from auf pricing_packages/pricing_unit_prices, Historientabelle pricing_price_history mit Trigger (jede UVP/EK-Änderung protokolliert), „Gültig ab“-Datum in der Katalogpflege; erzeugte Rechnungen bleiben unverändert.
- Tooltip erklärt „Freischaltung Partner“ (einmalige Gebühr je Partner und Paket).
- module_bundles.bookable (Standard false): alte Bundles als „Altvertrag – nicht mehr buchbar“ gekennzeichnet, Neubuchung im Mandanten-Dialog gesperrt, Bestandsbuchungen laufen unverändert weiter.

## v1.16.2 – 30.10.2026
- Fernstart (RemoteStartTransaction) jetzt auch bei Status „Vorbereitung“ (Fahrzeug angesteckt) zulässig, nicht nur bei „Verfügbar“/„Nicht verfügbar“ (ocpp-central).
- OCPP-Protokoll: ELMI-Statuscode 0x0B0B0000 gilt als reine Information und wird nicht mehr rot als Fehler markiert (OcppLogViewer).

## v1.16.1 – 30.10.2026
- Alle OCPP-Ladestatus getrennt dargestellt, insbesondere Vorbereitung, Fahrzeug-/Stationspause, Beendet und Reserviert. Offene Sitzungen überschreiben gemeldete Zustände nicht; Statusanzeige in Listen, Details, Karten, Widgets und Lade-App vereinheitlicht.

Format: neueste Einträge oben. Jede Änderung wird hier und – falls kundenrelevant – in `docs/RELEASE_NOTES.md` festgehalten.

## Unreleased
- v1.16.0: Package-only new contract/invoice choices, per-point charging and additional locations/support; legacy module contracts remain unchanged. Additive current-unit UVP and partner availability, database insert/preflight safeguards, localized manual and version history. Current charging recommendation 8 EUR; existing partner EK 5.25 EUR retained pending specified replacement.
- v1.15.0 validation: authenticated sales for two temporary partner customers, monthly and quarterly proration read back in both invoice paths; identical retry reused sale, changed payload rejected, direct bill RPC denied, partner issuance blocked without legal sender details. Test tenants/drafts removed. Partner PDF issuance awaits real sender data; email/bank debit not performed. Existing sales remain explicit opt-in rather than technical module toggles; new contract entry available in portal/partner customer details. Daily catch-up bounded; initial/follow-up calendar periods non-overlapping.
- v1.15.0: Explicit license sales with once/monthly/quarterly/halfyearly cadence, catalog purchase snapshots, daily due draft generation and transactional billing-event idempotency. Separate partner customer invoices/settings/counters, partner-scoped issuance with immutable snapshots, PDF/email and approved-only SEPA export. Legacy monthly billing excludes explicitly sold positions; issued partner wholesale invoices are no longer overwritten. Existing bookings remain unchanged.
- Rechnungs-PDF: Logo mittig, Leistungszeitraum überlappt nicht mehr.

## [Unreleased]
- Fix: Rechnungs-PDF-Download aus „Abrechnung" robust gegen blockierte Downloads (zusätzlicher Button „Herunterladen" im Hinweis).

## v1.14.0 – 29.10.2026
- Freie Rechnung: Auswahlfeld „Modul/Paket“ je Position füllt Bezeichnung und Preis vor (Kunde: UVP/Standardpreis, Partner: EK/Partnerpreis); Werte bleiben editierbar, keine Schema-/Logikänderung.
- Migration drizzle 0043: aicono_billing_settings (Singleton, Seed AICONO GmbH), aicono_invoice_counter, tenant_invoices.issued_at/due_date/vat_rate/issued_by/emailed_at/emailed_to; Trigger sperren Inhalt/Löschen festgeschriebener Rechnungen; RPCs issue_aicono_invoice (fortlaufend PREFIX-JJJJ-NNNNN) und create_manual_aicono_invoice (nur can_portal_write commercial).
- src/lib/aiconoInvoicePdf.ts (+3 Tests), components/billing/AiconoInvoices.tsx (PDF, E-Mail, freie Rechnung, Absender); Edge Function send-aicono-invoice.
- generate-monthly-invoices überspringt Kunden mit festgeschriebener Monatsrechnung; Lexware-Sammelversand lässt festgeschriebene Rechnungen aus (Einzelversand weiter möglich).

## v1.13.2 – 29.10.2026
- Migration drizzle 0042: Komplex-Etagen idempotent in Platzhalter-Gebäude „Gebäude 1 (bitte umbenennen)“ verschoben (inkl. meters.location_id); Trigger legt Platzhalter bei neuen Komplexen an; RPCs move_floor_to_building, convert_floor_to_building, convert_building_to_floor (SECURITY DEFINER, Admin + gleicher Mandant + gleicher Komplex, atomar).
- ComplexBuildingsCard: Gebäude aufklappbar mit FloorList/AddFloorDialog und Umbau-Bereich; LocationDetail blendet Etagenkarte beim Komplex aus, solange dort keine Etagen hängen.

## v1.13.1 – 28.10.2026
- Migration drizzle 0041: Staging-only Stammdaten idempotent nachgezogen (OCPP-Anleitung Mennekes AMTRON 4Business, neue ELMI-All-in-One-Anleitungen, ELMI-Modelle), Ladepunkt-Zähler-Nachlauf wiederholt.
- deploy-prod.yml: Node 24, checkout/setup-node v5, build-push v6, runs-on ubuntu-24.04. deploy.sh: lesende Stammdaten-Prüfung im Log.
- AGENTS.md: Stammdaten niemals direkt in DB schreiben.

## v1.13.0 – 28.10.2026
- Migration drizzle 0040: floor_rooms.area_m2, floor_rooms.cost_center, locations.allocation_key (area|equal|none, Default area).
- src/lib/roomCostAllocation.ts (+5 Tests): direkt je Raum, Rest = Hauptzähler − Raumzähler, Fehlbetrag nie verteilt.
- RoomCostAllocationCard (Standortseite, bei Komplex inkl. Untergebäude; nutzt get_meter_period_sums_with_fallback + energy_prices), ComplexBuildingsCard (Gebäude hinzufügen/zuordnen/lösen), AddLocationDialog triggerLabel. Raum-Labels „Räume / Abteilungen“.

## v1.12.2 – 28.10.2026
- Migration drizzle 0039: get_power_series_step idempotent neu angelegt (Live-Drift: Funktion fehlte), mit to_regclass-Fallback falls meter_power_readings_5min_bridge/_hourly fehlen.
- fetchPowerSeriesStep: bei RPC-Fehler Fallback auf get_power_series_auto → Energieanalyse nie leer.
- scripts/deploy.sh: `up -d --force-recreate frontend functions`, damit geänderte Edge Functions (u. a. Einladungs-/Reset-Fix v1.11.1) nach jedem Deploy sicher geladen werden.

## v1.12.1 – 26.10.2026
- Fix Rechte eigener Rollen (Live-Befund Bolan/„Endkunde“): Rechte wurden nur gespeichert, nie geprüft. Migration drizzle 0038: get_my_permission_codes() (NULL = uneingeschränkt: Admin oder ohne custom_role_id) und has_custom_permission(); dashboard_widgets UPDATE/DELETE erfordern dashboard.customize. Neu useMyPermissions (ROUTE_PERMISSION_MAP), eingebunden in useModuleGuard (Menü + ModuleGuard); Menügruppen sichtbar, wenn ein Unterpunkt erlaubt ist; DashboardCustomizer nur mit dashboard.customize. 6 Vitest-Tests.
- CustomWidget: Tacho/KPI im Tagesmodus nutzt jüngsten Rohwert aus meter_power_readings (≤15 Min alt), Abfrage alle 15 s, nicht im Hintergrund-Tab.
- Offen: Energieanalyse leer auf Live (Ursache unbestätigt, Prüfbefehle an Nutzer), E-Mail-Adresse ändern, Inbetriebnahme-/Abnahmeprotokoll.

- ELMI bestätigt Kapitel 6.1 (korrigiertes Protokoll v1.5): Entladen = negativer Sollwert, -10 kW = 0xFFFE7960, Schreiben mit FC 0x10, Skalierung 0,1 W. Implementierung in _shared/elmiAio.ts entsprach bereits dieser Fassung; keine Codeänderung, bestehende Tests decken die Werte ab.

## v1.12.0 – 20.10.2026
- ELMI All-in-One: Migration drizzle 0037 – energy_storages (device_template, charge_point_id, control_mode, allow_self_discharge, allow_grid_discharge [per Trigger fest false, vorbereitet für Peak-Shaving], min_setpoint_kw, setpoint_integration_id, setpoint_control_uuid, last_setpoint_*), solar_charging_config (storage_id, storage_priority), Seeds charger_models „ELMI Power All-in-One 180/360“ und wallbox_modbus_templates „ELMI Power / All-in-One“ (Protokoll v1.4).
- _shared/elmiAio.ts: Register-Codierung (32 Bit Big-Endian, 0,1) und Sollwertregel (Netz → 0, < Mindestleistung = 0, Begrenzung, nie Netzentladung) + 10 Vitest-Tests.
- solar-charging-scheduler: setzt Speicher-Sollwert minütlich über loxone-api executeCommand auf virtuellen Eingang; storage_first reduziert EV-Überschuss.
- UI: StorageControlDialog (Energiehandel → Speicher), Speicherauswahl + Priorität in GroupSolarChargingConfig; Handbuch-Abschnitt mit Loxone-Anleitung (4 Sprachen).
- Daten (Staging): Stadt Steinfurt „Gaszähler Hausanschluss“ is_pulse_meter=true; 5-Min-/Stundenwerte 22.09.–04.10. aus meter_cumulative_readings linear neu berechnet (Tagessummen = Loxone-Tageswerte). Ab 13.10. keine Zählerstände vorhanden → Tagessummen dort aus Momentanwerten zu hoch, Neuberechnung offen.
- Offen: Rückfrage an ELMI zu Kapitel 6.1 (Vorzeichen/Funktionscode beim Schreiben).

## v1.11.2 – 20.10.2026
- Impulszähler-Rollout: LiveValues ignoriert für meters.is_pulse_meter den Broadcast-Momentanwert und zeigt den letzten 5-Min-Wert (aus Zählerstandsdifferenz, Worker v1.18) mit Label „Mittelwert (Impulszähler)“. EditMeterDialog: Hinweis-Badge „Impulszähler: bitte Zählerstand mappen“ bei Gas/Wasser mit Quelleinheit m³/h ohne Impulszähler-Schalter. Keine Schemaänderung.

## v1.11.1 – 14.10.2026
- Fix Einladung „Link abgelaufen“: invite-tenant-admin, invite-partner-admin, partner-invite-member und send-auth-email (password_reset) verschickten den einmaligen Recovery-Link direkt; Mail-Scanner (z. B. Defender) verbrauchten ihn vorab. Neu _shared/inviteLink.ts (createSafeInviteLink): Mail enthält nur /accept-invite?t=<invite_tokens.id>, Recovery-Link entsteht erst beim Klick (activate-invited-user getInviteLink, redirectFromStoredLink). Ältere offene Tokens derselben E-Mail werden gesperrt. Fallbacks auf hub-smart-energy.lovable.app entfernt, Ziel über safeAuthRedirect.
- Neu Edge-Function admin-set-temp-password: Startpasswort + must_change_password; Rechte serverseitig (Portal-Admin alle; Kunden-Admin eigener Mandant; Partner-Admin/can_manage_members eigene Mitglieder; Partner-Admin Nutzer eigener Kunden; nie eigenes Konto; Portal-Admin-Ziel nur durch Portal-Admin). Sperrt offene invite_tokens, setzt user_invitations.accepted_at, schreibt audit_logs (action set_temp_password, ohne Passwort).
- UI: SetTempPasswordDialog/Button in SuperAdminTenantDetail (Nutzer + Einladungen), UserManagement, SuperAdminUsers, PartnerMembers. AcceptInvite mit mode=reset. Reset-Mail-Text: 7 Tage statt 60 Minuten.

## v1.11.0 – 13.10.2026
- Migration drizzle 0036: get_power_series_step(meter_ids, start, end, step 5/15/60/1440) – feste Auflösung, max. 400 Tage, gleiche Zugriffsprüfung wie get_power_series_auto.
- Energieanalyse: Auflösung „15min“, Abfrage über fetchPowerSeriesStep (Chunks < 1000 Zeilen, 4 parallel) statt Server-Automatik.
- useGatewayLivePower: 10-s-Poll (nicht im Hintergrund) statt 5 min.
- Dashboard: Größen 1/6, 1/4, 3/4; neues Widget charge_station (ChargeStationWidget, 15-s-Poll).
- shelly-periodic-sync: sensor_missing nur bei > 10 min ohne Messwert, Zählername in Meldung, Auto-Resolve.

## v1.10.0 – 13.10.2026
- Migration drizzle 0035: meters.source_charge_point_id (unique), Trigger sync_charge_point_meter (Anlage/Umbenennung/Liegenschaft, Archivierung bei Löschung), linked_meter_id gesetzt; Backfill Zähler + Historie aus ocpp_meter_samples (5-Min-Leistung, stündlicher Zählerstand). Staging: 2 Ladepunkte mit Liegenschaft angebunden, 5 ohne Liegenschaft (kein Zähler möglich).
- UI: Badge „Ladepunkt“ in Zählerlisten, Name im Zählerdialog gesperrt, Device-Tree erkennt Ladepunkt-Zähler über source_charge_point_id.

## v1.9.0 – 09.10.2026
- Daten: 20 nicht übergebene Rechnungsentwürfe storniert (status voided); 7 Lexware-Rechnungen unverändert.
- Migration drizzle 0034: tenant_invoices.partner_id/invoice_kind/source_ref (Unique auf aktive source_refs), partners.lexware_contact_id, pricing_packages.partner_unlock_fee; Trigger create_setup_invoice auf tenants (Einrichtung aus pricing_unit_prices.setup); RLS: Mandant sieht keine an Partner adressierten Rechnungen, Partner nur an sich adressierte.
- _shared/invoiceDrafts.ts (proRataAmount, createOneTimeDraft); package-book erzeugt Anteilsrechnung; super-admin-set-partner-module erzeugt Freischaltrechnung je Paket (Anker: erster Kunde des Partners).
- generate-monthly-invoices: Paketkunden über Paketkatalog (UVP bzw. EK an Partner, je Partnerkunde ein Entwurf), Altpreis-Kunden unverändert; Einmal- und Partnerrechnungen werden nie zusammengeführt.
- lexware-api: Partner als Rechnungsempfänger; alle Positionstypen werden übertragen (vorher fehlten Rabatt-/Ladepunkt-/Vorkassezeilen).

## Unreleased
- Fix Auth-Mail-Links: Bestätigungs- und Magic-Links führen zurück in die anfragende App (safeAppRedirect, ALLOWED_APP_PATHS /, /ev, /te, /mein-sharing); Passwort-Links bleiben auf /set-password, merken sich die Herkunfts-App als ?next= (Whitelist) und SetPassword navigiert nach dem Speichern dorthin zurück. Betroffen: _shared/appOrigin.ts, send-auth-email, ChargingApp, TenantEnergyApp, SetPassword.
- AICONO Portal → Modulpreise: Karte „Monatliche Standardpreise" ausgeblendet; Altpreise bleiben für Bestandskunden in der Abrechnung aktiv.
- Daten (Migration drizzle 0032): d.markus@bright-networks.de als Partner-Admin der AICONO Partner GmbH (idempotent, per E-Mail aufgelöst; greift auf Live nur, wenn das Konto dort existiert).
- Daten (Migration drizzle 0033): Heimatmandant BrightNetWorks für d.markus@bright-networks.de (nur wenn bisher leer), damit der EMS-Bereich verfügbar ist.
- Fix GettingStarted: „Abbrechen“/Abschluss lädt den Mandanten neu und setzt einen Sitzungs-Merker; Index leitet nicht mehr mit veralteten Mandantendaten zurück in den Assistenten (Umleitungsschleife).

## v1.8.1 – 09.10.2026
- Portal-Navigation: BadgeCheck für aktive Lizenzen, Handshake für Gain-Sharing; gemeinsamer Einstieg „Module & Bundles“ (Layers) mit Reitern Modulpreise (Tags) und Bundles (Package). URLs, Berechtigungen und Abrechnung unverändert.

## v1.8.0 – 09.10.2026
- Neue Preislogik Basis + 6 Pakete (Migration 0030): `pricing_packages`, `pricing_package_modules`, `pricing_unit_prices`, `module_catalog_flags`, `tenant_package_bookings` mit RLS (Lesen angemeldet, Schreiben `can_portal_write(commercial)`).
- `src/lib/packagePricing.ts` (Preisrechnung, Abhängigkeiten, Rabatt/Aufschlag) mit Akzeptanztests (31 €, 242/181 €, 678/506 €).
- Edge Functions `package-book` (schaltet Modul-Codes über portal-/partner-set-tenant-module) und `package-billing-overview` (nur lesend).
- UI: Paketkatalog in Modulpreisen, Paket-Angebotsrechner im Angebotsbaukasten (hidden/on_request-Module ausgeblendet), Paketbuchung in Kundendetail (Portal + Partner), Monatsübersicht in Abrechnung (Portal + Partner).
- Unverändert: `generate-monthly-invoices`, Inhalte `module_prices`, ModuleGuard, alle EMS-Funktionen. Bestandskunden ohne Paketbuchung = „Altpreis“.

## v1.7.2 – 08.10.2026
- Passwort-Mails: `send-auth-email` prüft `redirectTo` serverseitig gegen Positivliste (`_shared/appOrigin.ts`: staging/ems-pro, Pfade `/set-password`, `/mein-sharing/set-password`); Vorschau-/Fremdadressen werden ersetzt.
- Profil: direkte Passwortänderung (aktuelles Passwort prüfen, dann `updateUser`); E-Mail-Weg bleibt.
- Gemeinsame Passwortregeln `src/lib/passwordPolicy.ts` (8 Zeichen, Buchstabe + Ziffer, alt ≠ neu) in Profil, SetPassword, SharingSetPassword; Schutz vor geleakten Passwörtern (HIBP) aktiviert.

## v1.7.1 – 07.10.2026
- Portal-Rollen: Teammitglieder-Tabelle (Rollen-Badges, Status Aktiv/Eingeladen/Deaktiviert, letzter Login) und Dialog „Rollen bearbeiten“. Neue RPCs `portal_staff_overview` und `portal_set_user_roles` (nur super_admin, ändert nur Portal-Rollen), Trigger `guard_last_portal_admin` schützt DB-seitig vor Selbstentzug und Entfernen des letzten Portal-Admins (Migration 0026).
- Audit: Trigger `audit_portal_role_change` schreibt jede Vergabe/Entzug einer Portal-Rolle mit Bearbeiter und Zeitstempel in `audit_logs` (entity_type `portal_role`, Migration 0027); Anzeige „Änderungsprotokoll“ unter Portal-Rollen.

## v1.7.0 – 07.10.2026
- AICONO Portal → Rollen: Spalte „Admin“ in der Portal-Benutzerliste; Admins vergeben/entziehen Admin, Kaufmännisch und Technisch. Selbstentzug und Entzug des letzten Admins gesperrt.
- Partner-Rabatt-Anfragen: Partner-Admins fragen unter Partner-Portal → Abrechnung Rabatte für ein oder mehrere Module an (ein Kunde oder alle Kunden). AICONO Portal → Abrechnung: Freigabe ganz/teilweise oder Ablehnung mit Notiz; Freigabe legt Kundenrabatte an.

## v1.6.9 – 2026-10-07
- Einladungslink: `activate-invited-user` verbraucht den Token nicht mehr beim Klick, sondern erzeugt bei jedem Klick einen frischen Recovery-Link; neuer Modus `consumeInvite` (nach `updateUser` in SetPassword, E-Mail-Abgleich). Fehlercodes `used|expired|not_found` mit klaren Texten und „Passwort vergessen“-Knopf (`/auth?forgot=1`).
- Link-Domain: `resolveOrigin` lässt nur `*.aicono.org` und die veröffentlichte App zu, Vorschau-Hosts werden verworfen (Fallback `APP_URL`).
- Neuer Modus `resendInvite`: neuer 7-Tage-Link, alte offene Links werden gesperrt, Rollen bleiben unangetastet (Kunden-Admin nur eigene Organisation). Knopf im AICONO Portal → Benutzer; Kunden-Benutzerverwaltung nutzt denselben Modus.
- „Profil & Passwort“ im Portal-Benutzermenü und in der Partner-Seitenleiste.

## v1.6.8 – 2026-10-07
- Ladeinfrastruktur → Abrechnung: CSV-Export in den Reitern „Ladevorgänge“ (nach Nutzern bzw. Abrechnungsgruppen) und „Rechnungen“. Exportiert alle gefilterten Zeilen (Zeitraum + Suche, nicht nur aktuelle Seite), UTF-8-BOM, Semikolon, deutsches Zahlenformat. Helper `src/lib/chargingCsvExport.ts`.

## v1.6.7 – 2026-10-07
- Automatische Lückenfüllung für Shelly Cloud: `shelly-api` Aktion `backfillRange` (nur intern) liest `/v2/statistics/power-consumption/em-3p|em-1p` (stündliche Wh je Phase, Europe/Berlin), berechnet mittlere Netto-Leistung je Stunde und schreibt fehlende 5-Min-Buckets mit `source='shelly_cloud_backfill'` (ignoreDuplicates – Live-Werte bleiben). `gap-backfill-scheduler` kennt jetzt `shelly_cloud`. Migration 0024 plant `gap-backfill-hourly` (Minute 23, versetzt) – der Scheduler war bisher gar nicht eingeplant.

## v1.6.6 – 2026-10-07
- CustomWidget: Die im Widget konfigurierte Einheit (W/kW/MW bzw. Wh/kWh/MWh) hat jetzt Vorrang vor der Zähler-Einheit. Werte werden systemweit in kW/kWh gespeichert und für die Anzeige korrekt umgerechnet; W/Wh ganzzahlig, kW/MW/kWh/MWh mit 2 Dezimalstellen (deutsches Zahlenformat). Betrifft Tacho, KPI, Tabelle, Tooltip und Tages-/Periodenverläufe. Behebt: nach STRG+F5 falsche Werte trotz gespeicherter kW-Konfiguration.

## v1.6.5 – 2026-10-07
- Ursache „Werte nach 15 min weg“: Shelly-Rohwerte wurden nie in `meter_power_readings_5min` verdichtet; der Tagesverlauf zeigte nur die letzten 15 min Rohdaten. Neue Funktion `aggregate_raw_power_to_5min` (Migration 0023, inkl. Nachberechnung der letzten 7 Tage), aufgerufen am Ende von `shelly-periodic-sync`. Fremdquellen (Loxone/Bridge) werden nicht überschrieben.
- HTTP 429: `gateway-periodic-sync` ruft Shelly nicht mehr doppelt ab; `shelly-api` bedient Browser-`getSensors` aus frischem Snapshot (<3 min), wiederholt bei 429 einmal, cached v2-Gerätenamen 6 h; Sensor-Historie nur noch bei Server-Abholung.
- CustomWidget: Tacho/KPI im Tag-Zeitraum = letzter Messwert statt Summe; Leistungsverlauf wird bei Zählereinheit W/MW aus kW umgerechnet.

## v1.6.4 – 2026-10-06
- Migration 0022: Leserechte für `tenant_modules` (Partner-Mitglieder eigener Kunden) und `partner_modules` idempotent sichergestellt, GRANTs, Partner-Portfolio aus aktiven Kundenmodulen ergänzt.
- Partner-Portal zeigt Lesefehler bei Modulen statt „0 aktiv“; Portal-Dialog „Module für Partner“ übernimmt nur erfolgreich geladene Daten.

## v1.6.3 – 2026-10-06
- Widgets: Hinweis „keine gespeicherten Werte“ je Zähler statt leerer Grafik.
- Shelly-Abholung meldet Zähler ohne passenden Sensor als Integrationsfehler (`sensor_missing`).
- Neue Edge Function `portal-set-tenant-module`: Portal-Admins setzen Kunden-Module direkt, Partner-Portfolio wird ergänzt, Audit-Log.
- Migration 0021: `audit_logs.entity_label`/`support_session_id` idempotent nachgeliefert (Änderungsprotokoll auf Live).
- Live-Prüfung per Terminal-Befehl im Chat (Diagnose-Datei wieder entfernt; Terminal-Befehle künftig immer direkt im Chat).

## Unreleased
- Live-Fix: Portal-Zugang fällt auf eigene Rollen zurück, falls `portal_roles` in der DB fehlt; Migration 0020 setzt Heimat-Mandant von h.verst auf ESB GmbH.

## 2026-10-06 – v1.6.2
- Benutzerliste: falsches `partner_members.role` durch `partner_role` ersetzt; Abfragefehler werden nicht mehr als leere Liste angezeigt.
- Sichtbare Rollenbezeichnungen Portal-Admin, Partner-Admin und Kunden-Admin vereinheitlicht; Rollenwerte, Adressen und Sicherheitsprüfungen bleiben unverändert.
- Handbuch (DE/EN/ES/NL), Versionsverlauf und Staging-Roadmap aktualisiert.

## 2026-10-07
### Neu
- Benutzerverwaltung (Portal): Partner-Mitgliedschaften werden jetzt unter dem Nutzernamen angezeigt („Partner-Admin: <Name>" / „Partner-Mitglied: <Name>"); Löschdialog warnt, wenn der Nutzer Partner-Mitglied/Admin ist.
### Behoben
- v1.6.1: Roadmap-Menü/-Route nur im Staging (`isStagingEnvironment`), neuer Status `waiting` („Wartet auf Nutzer“); Board mit offenen/erledigten Punkten abgeglichen (Daten, Staging).
- „Database error deleting user“ (nrgy-hub@web.de): Konto war einziger Partner-Admin von „AICONO Partner GmbH“; Trigger `prevent_last_partner_admin_removal` blockierte die Lösch-Kaskade. Trigger lässt jetzt Systemkontext (Konto-Löschung) und Portal-Admins durch; normale Partner-Admins bleiben geschützt (Migration 0019).
- Eigentliche Ursache „Database error loading user“: gesperrte Konten hatten `banned_until = infinity`, das der Auth-Dienst nicht lesen kann → Löschen/Laden gesperrter Konten scheiterte. Sperre setzt jetzt 2999-12-31, Bestand umgestellt (Migration 0018). Zweitkonto h.verst+partner: Super-Admin entzogen, gesperrt, Profil-E-Mail korrigiert (Daten, Staging).
- Benutzer löschen scheiterte („Database error loading user“): `legal_pages.updated_by` verwies ohne ON DELETE auf auth.users und blockierte das Löschen von Konten, die Rechtstexte bearbeitet hatten. Jetzt ON DELETE SET NULL (Migration 0017); `delete-user` mit aktuellen Schutzregeln neu ausgerollt.
### Neu
- v1.6.0: AICONO Portal. Enum `app_role` + `portal_commercial`/`portal_technical`; SQL `portal_roles`, `is_portal_member`, `can_portal_read/write` (Bereiche overview/commercial/technical/roadmap/admin); zusätzliche Policies `portal_read`/`portal_write` auf Kunden-, Abrechnungs- und Technik-Tabellen (Migration 0015). `guard_privileged_roles` schützt auch Portal-Rollen (0016). `SuperAdminWrapper` prüft Bereich je Adresse (Kein Zugriff / Nur Ansicht); Seiten nutzen `usePortalMember`; Seitenleiste gruppiert; `PortalStaffCard` unter Portal-Rollen. super_admin = Portal-Admin, bestehende Policies/Edge Functions unverändert (Edge Functions mit reiner super_admin-Prüfung bleiben Portal-Admins vorbehalten).
- v1.5.0: Einheitspreise – `useModulePrices` liefert für alle Varianten `standard_price`/`standard_charge_point_price_monthly` bzw. Partnerpreis; Preismaske nur noch Partner-Einkauf + Standardpreis; Mitglied/Kommune-Schalter im Mandanten entfernt; alte Spalten DEPRECATED (Migration 0014). `tenant_invoices.document_type` (`invoice`/`subscription_notice`); generate-monthly-invoices: keine 0-€-Modulzeilen, 0-€-Ergebnis → Abo-Beleg ohne Rechnungsnummer; lexware-api und SEPA überspringen Abo-Belege; Rechnungsliste mit Filter/Kennzeichnung.
### Behoben
- v1.4.2: Neue Edge Function `remove-user-from-tenant` (Tenant-Admin/Partner-Admin/Super-Admin, Selbst- und Letzter-Admin-Schutz, Audit) ersetzt `delete-user` in Tenant-Benutzerliste und Super-Admin-Mandantendetail; Konto + super_admin/partner_members bleiben. PartnerTenants: eigener Tenant öffnet direkt (keine Impersonation), 403 verständlich. PartnerModulesDialog: optimistisch, 15-s-Timeout, Rollback, Refetch.
- v1.4.1: EditMeterDialog leerte beim Öffnen Gateway/Sensor, solange Integrationen noch luden (Race) → Speichern löschte `location_integration_id`/`sensor_uuid`, keine Messwerte. Effekt wartet jetzt auf Laden und leert nie automatisch; fehlendes Gateway wird nur angezeigt. MeterManagement: „Keine Zähler angelegt“ nur, wenn auch keine Gateway-Zähler existieren.
### Neu / Behoben
- v1.4.0: Widget `charge_point_power` (letzter OCPP `Power.Active.Import` je Ladepunkt, 30 s Polling) + Knopf „Im Dashboard anzeigen“ in ChargingPoints. `loadProfileExport.ts`: Jahreslastgang 15 min (7-Tage-Abschnitte über `get_power_series_auto`) als Excel in EnergyAnalysis. EditMeterDialog: fehlende Integration/Sensor wird erkannt und muss neu gewählt werden. Integration-Unlink löscht verwaiste Integration; Integrationen-Seite bietet Löschen für verwaiste Einträge. Remote-Ende kehrt in Ausgangsbereich (Partner/Super-Admin) zurück. Neue Edge Function `super-admin-set-partner-module` (Super-Admin-Prüfung serverseitig) ersetzt direkte RLS-Schreibzugriffe auf `partner_modules`.

## 2026-10-06
### Behoben
- v1.3.2: RemoteSupportHistory übergab `started_at` mit `+00:00` im PostgREST-`or`-Filter (→ Leerzeichen, 22007, falscher Hinweis „nicht eingerichtet“); jetzt ISO-`Z`. Hinweis nur noch bei fehlender Tabelle/Spalte. Ladepunkt-Übersicht (Tenant + Super-Admin): offene Session zählt nur noch als belegt, wenn der Stecker nicht „Available“ meldet. charge-point-auto-reboot schließt offene Sessions >2 h ohne Energie, wenn Stecker „Available“ meldet (`stop_reason=stale_auto_close`, 0 kWh).

## 2026-10-05
### Behoben
- v1.3.1: support-session-impersonate verlangt `tenants.remote_support_enabled` (auch für Super-Admins, sonst 403). Trigger beendet offene Support-Sitzungen und widerruft Support-Sessions, wenn der Kunde Remote ausschaltet. `accept_own_invitations()` markiert Einladungen beim Anmelden als angenommen; Backfill für bereits angemeldete Konten; Benutzerliste blendet Einladungen registrierter Personen aus. Migration 0013.

## 2026-10-04
### Sicherheit
- Paket 2c: ocpp-persistent-api prüft Header `x-ocpp-secret` gegen `OCPP_BACKEND_SECRET` (aktiv, sobald gesetzt); OCPP-Server sendet ihn aus `.env`. Anleitung: docs/ocpp-persistent-server/UPDATE-OCPP-BACKEND-SECRET.md.
- Paket 2b: Einladungen (invite-tenant-admin, activate-invited-user) erlauben Tenant-Admins nur noch die eigene Organisation. 27 bisher ungeschützte Server-Funktionen verlangen jetzt internen Schlüssel oder Anmeldung; Rechnungs-/Lexware-Funktionen zusätzlich Admin-, Partner-Admin- oder Super-Admin-Rolle (`requireInternalOrUser`).
- Paket 2a: QR-Druckansichten (Ladepunkt, Scanner) escapen HTML; OCPP-Tag-Prüfung escaped ILIKE-Platzhalter (%/_); Ad-hoc-Testzahlungen nur mit Modul `adhoc_payment`; Gemeinschafts-Tarife nur noch durch Tenant-Admins/Super-Admins änderbar (Migration 0010).
- Paket 1: 16 reine Cron-Funktionen (u. a. peak-shaving-scheduler, dlm-, power-limit-, cheap-/solar-charging-scheduler, automation-scheduler, charge-point-auto-reboot, gateway-/loxone-/brighthub-periodic-sync, send-scheduled-report) prüfen jetzt den internen Service-Schlüssel (`_shared/internalAuth.ts`); anonyme Aufrufe → 401. Cron-Läufe nach Deploy verifiziert.
### Neu
- v1.3.0 – Ladepunktpreis nur noch als Unterpunkt von `ev_charging` (neue Spalten partner_/standard_/industry_standard_charge_point_price_monthly; bisheriger Wert als Standard übernommen, andere Module auf 0). Kundenseite: Unterzeile + Rabattspalte („+ Rabatt“), Karte „Ladepunkt-Abrechnung“ entfernt. `tenant_module_discounts`: bundle_id, duration_value/unit, payment_mode (monthly/prepaid/one_time), one_time_amount, invoiced_at; Leserecht auf gebuchte Bundles für Partner/Tenant. `generate-monthly-invoices`: Bundle-Rabatt auf Bundle-Summe, Vorkasse/Einmalzahlung einmalig berechnet und Laufzeit-Monate übersprungen. `partner-set-tenant-discount`: Bundle-Portfolio-Prüfung. Migration `0009_cp_sub_prices_and_bundle_discounts.sql`.
### Fix
- v1.2.1 – Einladungen: `findAuthUserByEmail` (invite-conflict.ts, auch check-email-availability) nutzt neue RPC `get_auth_user_by_email` (SECURITY DEFINER, nur service_role) statt `listUsers(perPage:1000)`, das der Auth-Dienst ablehnte → „Benutzer-Lookup fehlgeschlagen“. Fallback paginiert mit 50. Migration `0008_get_auth_user_by_email.sql`.
### Neu
- v1.2.0 – Abrechnung: `module_prices.charge_point_price_monthly`/`industry_charge_point_price_monthly` und `tenant_modules.charge_point_price_override` (Pauschale + Preis je aktivem Ladepunkt frei kombinierbar). Neue Tabelle `tenant_module_discounts` (percent/absolute, valid_from/valid_until, RLS: Super-Admin alles, Partner/Tenant-Admin lesen) und RPC `get_active_charge_point_counts` (Heartbeat ≤ 30 Tage, berechtigungsgeprüft). `generate-monthly-invoices`: Zeilen `module_charge_points` (Menge × Preis, aktiv = Heartbeat im Abrechnungsmonat) und `discount` (günstigster überlappender Rabatt, gedeckelt). Edge Function `partner-set-tenant-discount` (Partner-Admin, eigener Mandant, Portfolio-Check). UI: Modulpreise-Spalte „je aktivem Ladepunkt“ mit Gesamtvorschau, Mandanten-Detail (Super-Admin/Partner) mit Ladepunkt-Abrechnung + Vorschau und Rabattverwaltung; Monatssumme inkl. Ladepunkte/Rabatt. Migration `0007_billing_charge_point_price_and_discounts.sql`. Handbuch ergänzt.
- Semantische Versionierung: sichtbare Version = `package.json` `version` (MAJOR.MINOR.PATCH, aktuell 1.1.0), Anzeige „v1.1.0“; Commit-Hash nur noch im Tooltip/Kopie (`formatAppVersionDetails`) und in `version.json` für die Update-Erkennung.
- Benutzerhandbuch nachgezogen: Energieanalyse (Zeitraum pro Grafik, Analytics-Studio-Energieanalyse, Link teilen), Ladepunkte („Status abfragen“), neues Kapitel „Konto, Rollen & Support“ (Bereichswechsel, Modul-Freigabe durch Partner, Remote-Support, Sperren/Löschen, Version & Updates); DE/EN/ES/NL.
- Hilfeseite: Versionsanzeige oben rechts zeigt jetzt die echte Build-Version (`formatAppVersion`) statt der festen Konstante „1.1.0“; Versionsverlauf um Eintrag v1.1.0 (2026-10-04) mit den Oktober-Neuerungen ergänzt (Übersetzungen DE/EN/ES/NL).
- `profiles.company_name` nur noch durch Tenant-Admin (eigener Mandant) oder Super-Admin änderbar (Trigger `guard_profile_privileged_columns`, Migration 0006). Firmenname des Mandanten (`tenants.name`) war bereits auf Tenant-Admin/Partner-Admin/Super-Admin beschränkt. GettingStarted speichert Ansprechpartner getrennt vom Firmennamen.
- Rechte-Audit: Trigger `guard_profile_privileged_columns` – nur Super-Admins ändern `tenant_id`, `email`, `user_id` eines Profils; Tenant-Admins nur `custom_role_id` (nur Rollen des eigenen Mandanten, nicht bei sich selbst) und Sperre im eigenen Mandanten; normale Nutzer nur Name/Firma; Self-Insert mit Mandant/Rolle blockiert. `email_templates` schreibend nur noch für Admins (vorher jeder Mandanten-Nutzer). Migrationen 0004/0005.
- Echte Kontosperre: Trigger `sync_profile_block_to_auth` auf `profiles.is_blocked` setzt `auth.users.banned_until` (infinity/NULL), löscht Sessions/Refresh-Tokens und erlaubt Änderung nur Super-Admin bzw. Tenant-Admin des eigenen Mandanten (vorher konnte ein Nutzer sich über die Own-Profile-Policy selbst entsperren). Bestehende Sperren nachgezogen. Zusätzlich Client-Check in `useAuth` (gesperrt → Abmelden). Migration `drizzle/migrations/0003_real_account_block.sql`.
- Bereichs-Umschalter kein Overlay mehr: `AreaSwitcher floating` rendert jetzt per Portal in einen Slot als erstes Kind von `<main>` (eigene Kopfleiste rechts, im Seitenfluss) statt `fixed z-50` über dem Inhalt – verdeckt keine Header-Elemente (z. B. „Aktualisiert“, Liegenschaftsfilter) mehr.
- Bereichs-Umschalter einheitlich fest oben rechts (Portal via `AreaSwitcher floating`) in EMS, Partner-Portal und Super-Admin; Kapseln aus den Seitenleisten entfernt. Staging: `super_admin` für Haupt-Login h.verst@esb-metelen.de ergänzt.
- Super-Admin → Rollen & Rechte: Button „Super-Admin-Rolle entziehen“ mit Bestätigungsdialog; letzter Super-Admin geschützt; Doppel-Einträge in `user_roles` werden je Person zusammengefasst. Serverseitig durch RLS + `guard_privileged_roles`, Protokoll via `user_role_audit_log`.
- Super-Admin → Benutzer: Löschen-Button (Mülleimer) mit Bestätigungsdialog über `delete-user`; Schutz gegen Selbstlöschung und Löschen des letzten Super-Admins (auch serverseitig in `delete-user`). Rollenanzeige zeigt jetzt die höchste Rolle statt der zufällig ersten Zeile.
- Dashboard: Jede Grafik hat eigenen Zeitraum/Offset (`WidgetPeriodScope` überschreibt nur Zeitraum im Filter-Kontext; Liegenschaft bleibt global), gespeichert in `dashboard_widgets.config.period/offset`. Button „In Analyse öffnen“ in Energieverlauf und eigenen Widgets.
- Neue Seite Energieanalyse `/analytics-studio/analyse` (Modul `analytics_studio`): Mehrfachauswahl Messstellen, Achse je Einheit, Linie/Balken/Fläche/gestapelt, Schnellwahl + freier Zeitraum, Auflösung 5 Min–Monat, Vergleich Vorperiode/Vorjahr/frei, Heatmap Stunde×Tag, Dauerlinie mit Grundlast/Spitze, Kennzahlen, Bezug m² NGF / Heizgradtage (Open-Meteo-Archiv), CSV/Excel. Gesamter Zustand Zod-validiert base64url in `?a=`; Daten nur via `get_power_series_auto`/Sensor-Aggregate mit Tenant-Filter.
- Ladepunkte: Fernfunktion „Status abfragen“ (`ocpp-central` Endpoint `TriggerStatus` → OCPP `TriggerMessage(StatusNotification)`). Stündliche Plausibilitätsprüfung in `charge-point-auto-reboot`: Stecker mit Lade-/Belegt-Status > 2 h, Wallbox online, keine aktive Session → Statusmeldung anfordern (kein blindes Überschreiben).
- Build-Fix: `vite-plugin-version.ts` nach `vite-plugins/` verschoben (Ordner `build/` wird global von git ignoriert, Datei fehlte im Build).
- 3-Wege-Bereichsumschalter (Super-Admin / Kaufmännisch / Technisch): `AreaSwitcher` zeigt nur berechtigte Bereiche, auch in der Super-Admin-Seitenleiste; `Index.tsx` leitet Super-Admins mit Mandant/Partner nicht mehr zwangsweise um. Präferenz ist nur Navigation, Guards/RLS unverändert; während Remote-Sitzung ausgeblendet.
- Remote-Protokoll: Ladefehler statt endlosem „…“, Sitzungen > 24 h ohne Ende als „nicht beendet“ statt „läuft gerade“.
- App-Version sichtbar (Benutzermenü + Profil, klickbar zum Kopieren). Build erzeugt `version.json` (`build/vite-plugin-version.ts`, Commit via `APP_COMMIT`-Build-Arg). Update-Hinweis prüft `/version.json` alle 5 Min, bei Tab-Fokus und Menüwechsel; deaktiviert in der Lovable-Vorschau.
- nginx: kein Caching mehr für SPA-Unterseiten, `version.json`, SW- und Manifest-Dateien; `immutable` nur für `/assets/`. Chunk-Ladefehler (`vite:preloadError`) lösen einmaligen Reload aus (30-s-Sperre).
- Hinweis: `deploy-prod.yml` wird aus `main` geschützt – die Zeile `APP_COMMIT` muss einmal manuell in `main` übernommen werden, sonst greift der git-Fallback.
- Remote-Support ohne Zeitlimit: Sitzung läuft bis „Beenden“ (Rücksprung). Aufräum-Grenze 24 h (`close_stale_support_sessions`, stündlich), Sitzung endet automatisch, wenn der Mandant Remote-Support ausschaltet (Trigger auf `tenants`).
- Remote-Protokoll für Mandanten unter Hilfe → Remote-Support: Sitzungen mit Dauer und protokollierten Änderungen. `audit_logs.support_session_id` wird in `audit-log-write` automatisch gesetzt.
### Behoben
- Super-Admin → Partner → „Module“ öffnete kein Fenster (Dialog war nicht eingebunden).
- Modul-Kaskade Super-Admin → Partner → Mandant: Tabelle `partner_modules`, Super-Admin pflegt das Partner-Portfolio (Partner-Liste → „Module"), Partner schaltet Module für eigene Mandanten unter Kunde → „Module & Lizenzen". Server-Prüfung in der Edge Function `partner-set-tenant-module`. Bestehende Partner wurden mit den heute genutzten Mandanten-Modulen vorbefüllt.
- Multi-Rollen: Eine E-Mail kann gleichzeitig Mandanten-, Partner- und Super-Admin-Rollen haben; Einladung bestehender Nutzer verknüpft statt abzulehnen.
### Geändert
- Bereichs-Umschalter (Kaufmännisch/Technisch) kontrastreicher, beide Hälften gleich breit.
- Rotes Remote-Support-Banner liegt nicht mehr über dem Inhalt, sondern schiebt ihn nach unten.
- Einladungsfehler zeigen den konkreten Grund.
- Datenbankänderungen und gemeinsam genutzte Stammdaten werden ab sofort immer als offizielle, wiederholbar sichere Migration mitgeliefert. Der Hetzner-Deploy verarbeitet dafür nun auch die automatisch erzeugten Migrationen; Modul-Kaskade und Mennekes-AMTRON-Modell sind beim nächsten Live-Deploy enthalten.

## 2026-09 (Rückblick)
- Partner-Portal und EMS verbunden (AreaSwitcher), „Passwort vergessen?" unter den Anmelde-Button verschoben.
- Produktions-Deploy über GitHub Actions → GHCR → Hetzner eingerichtet.
- Mennekes AMTRON 4Business 760 (11/22 kW) als Ladepunkt-Vorlage.
- Roadmap-System, Super-Admin-Gesamtübersicht Ladepunkte, Impulszähler-Support, zentrale Einheitenformatierung.
- Datenbank-Entlastung: gestaffelte Cron-Tasks, Partitionierung, Delta-Guard, 48h-Rohdaten-Retention.

## [Unreleased]
- Sicherheit: gateway-ingest prüft Zähler-Eigentum; Gateways ohne Mandant und fremde tenant_id bei Schneider-Push werden abgewiesen.
- Sicherheit: Wallbox-/Gateway-Befehle nur mit Geräten des eigenen Mandanten; Updates an Ladepunkten, Ladevorgängen, Rechnungen, Gateway-Befehlen und Wallboxen können Datensätze nicht mehr in fremde Mandanten verschieben.
- Sicherheit: E-Mail-Prüfung verrät Kunden-Admins keine Konten außerhalb der eigenen Organisation.
- Sicherheit: Alte HTTP-Schnittstelle der Ladepunkt-Zentrale nur noch mit Backend-Secret; Fernbefehle für unbekannte Ladepunkte abgewiesen.
- Sicherheit: Rechnungsdateien (invoice-files) nur noch im Ordner des eigenen Mandanten lesbar/beschreibbar/löschbar.
