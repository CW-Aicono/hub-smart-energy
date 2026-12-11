# Plan v1.65.0 bis v1.68.0 – Lademodi je Anschluss, ELMI mit OCPP und Modbus, Vorlagen, statisches Lastmanagement

Teil A (v1.65.0) wird zuerst umgesetzt und geprüft, danach Teil B (v1.66.0), danach Teil C (v1.67.0), danach Teil D (v1.68.0). Alles Folgende bis „Teil B“ gehört zu Teil A.

## Ziel

Je Anschluss einer Wallbox lässt sich in AICONO einer von drei Lademodi wählen:

- **Sofortladen** – volle Leistung innerhalb der geltenden Grenzen
- **PV-Überschuss** – lädt nur, wenn der Überschuss die Mindestleistung erreicht, sonst Pause
- **Min + PV** – lädt immer mit Mindestleistung, Überschuss kommt obendrauf

Die Mindestleistung bleibt frei einstellbar (die 4,2 kW des Kunden sind nur ein Beispiel).

Nicht Teil dieser Version: Zielladen, Start-/Stopp-Verzögerung und Mindestladezeit, Verhalten bei Ausfall des Shelly.

## Was die Prüfung ergeben hat

Die Auswahl allein reicht nicht. Der PV-Regler für Wallboxen hat Lücken, die erst mit umschaltbaren Modi sichtbar würden:

1. Das Feld „Lademodus“ je Anschluss gibt es bereits. Alle 11 Anschlüsse in Staging stehen auf Sofortladen, eine Auswahl in der Oberfläche fehlt.
2. Der Lade-Server speichert den Zustand als „Charging“, der PV-Regler sucht nach „charging“. Ein ladendes Fahrzeug wird so nicht erkannt und nicht geregelt.
3. „Pause“ entfernt heute die PV-Begrenzung, statt das Laden anzuhalten. Die Wallbox würde dann mit voller Leistung laden.
4. Ein pausiertes Fahrzeug wird nicht wieder gestartet, weil nur der Zustand „lädt“ berücksichtigt wird.
5. Beim Wechsel zurück auf Sofortladen bleibt die letzte PV-Begrenzung bestehen.
6. Die Begrenzung wird für die ganze Wallbox gesendet, nicht je Anschluss. Bei zwei Anschlüssen gilt der höhere Wert für beide.
7. Die Zugriffsregel für Anschlüsse prüft nur die Rolle Tenant-Admin, nicht den Tenant. Ein Tenant-Admin könnte Anschlüsse eines fremden Tenants ändern.
8. Bei 6 von 7 OCPP-Ladepunkten in Staging ist nicht hinterlegt, ob die Wallbox Ladeprofile unterstützt.
9. Der Regler hebt jede Leistung unter 6 A auf 6 A an. Die Mindestleistung lässt sich aber ab 0 W einstellen; in Staging stehen zwei Einstellungen auf 1.400 W. Bei „Min + PV“ käme der Rest dann aus dem Netz.
10. PV-Regler, Lastmanagement, Leistungsgrenze, Günstig-Laden und Netzbetreiber-Abregelung teilen sich je Ladepunkt einen Merkeintrag und überschreiben ihn gegenseitig.

11. Die Überschuss-Rechnung nimmt nur die Einspeisung am Zähler. Lädt ein Auto mit dem Überschuss, ist die Einspeisung beim nächsten Lauf etwa 0. Folge: Pause, Einspeisung, Laden, im 3-Minuten-Wechsel, auch bei klarem Himmel.

Die Punkte 2 bis 7 und 9 bis 11 werden in dieser Version mit behoben.

## Oberfläche

**Ladepunkt-Seite, Reiter Energie, Karte „PV-Überschussladen“**

- Je Anschluss eine Auswahl mit den drei Modi und je einem Satz Erklärung.
- Der gewählte Modus erscheint zusätzlich als kleines Etikett an der Anschluss-Kachel.
- Die PV-Modi sind nur wählbar, wenn PV-Überschussladen eingeschaltet und ein Referenzzähler gewählt ist (am Ladepunkt oder in seiner Gruppe). Sonst steht dort ein Hinweis, was fehlt.
- Bei der Mindestleistung steht künftig, wofür sie gilt: Schwelle für „PV-Überschuss“ und Grundleistung für „Min + PV“.
- Die Mindestleistung lässt sich nicht mehr unter 6 A (dreiphasig rund 4,2 kW) speichern. Neben dem Wert in kW steht der Wert in A.
- Bestehende Einstellungen unter 6 A werden nicht still geändert: Der Regler rechnet mit 6 A, die Oberfläche zeigt einen Hinweis, bis der Wert angepasst ist.
- Unterstützt eine Wallbox keine Ladeprofile, wird „PV-Überschuss“ nicht angeboten, weil sie nicht pausieren kann. Ein Hinweis erklärt das.
- Stationen, die über das Energiemanagement geregelt werden (z. B. ELMI), zeigen die Auswahl nicht.

**Gruppen-Einstellung PV-Überschussladen**

- Liste aller Anschlüsse der Gruppe mit ihrem Modus und der Schaltfläche „Für alle setzen“.

**Verhalten beim Umschalten**

- Die Änderung wirkt sofort: Für den Ladepunkt wird direkt ein Regellauf ausgelöst, statt bis zu 3 Minuten zu warten.
- Umschalten dürfen Tenant-Admins und Portal-Admins mit Schreibrecht im technischen Bereich. Alle anderen sehen den Modus, können ihn aber nicht ändern.
- Jede Änderung wird mit Benutzer und Zeitpunkt festgehalten.

## Regelverhalten

| Modus | Überschuss unter Mindestleistung | Überschuss ab Mindestleistung |
|---|---|---|
| Sofortladen | volle Leistung | volle Leistung |
| PV-Überschuss | Pause (0 A, Ladevorgang bleibt offen) | lädt mit dem Überschuss |
| Min + PV | lädt mit Mindestleistung | lädt mit dem Überschuss |

- Ein Fahrzeug gilt als angeschlossen bei den Zuständen Charging, SuspendedEVSE oder SuspendedEV. Erkannt wird das über die gemeinsame Statusfunktion, nicht per Textvergleich.
- Ein pausiertes Fahrzeug startet wieder, sobald der Überschuss reicht, aber nur, wenn sein Ladevorgang noch offen ist.
- Die Mindestleistung beträgt im Regler immer mindestens 6 A.
- Beim Wechsel auf Sofortladen wird die PV-Begrenzung sofort entfernt.
- Einmalig je Wallbox wird die alte PV-Begrenzung für die ganze Wallbox gelöscht, bevor die neue je Anschluss gilt. Es bleibt kein Restprofil zurück.
- Die Begrenzung wird je Anschluss gesendet. Kann eine Wallbox nur als Ganzes begrenzt werden, gilt der höhere Wert; die Oberfläche weist darauf hin.
- „Nacheinander laden“ und „Gleichmäßig“ bleiben wie heute in der Gruppen-Einstellung wählbar.
- Leistungsgrenze, Lastmanagement am Standort und Günstig-Laden bleiben unverändert und haben weiter Vorrang vor dem Lademodus.
- Ohne Verzögerung kann der Modus „PV-Überschuss“ bei wechselnder Bewölkung bei jedem Lauf (alle 3 Minuten) schalten. Die Verzögerungen sind der nächste Schritt.

## Überschuss-Rechnung

Verfügbar = Einspeisung am Zähler + aktuell gemessene Ladeleistung der Anschlüsse im PV-Modus − Sicherheitspuffer − Anteil Speicher

- Gezählt wird nur die gemessene Ladeleistung der Wallbox (Messwerte des Ladevorgangs), nicht der gesendete Grenzwert.
- Anschlüsse auf „Sofortladen“ werden nicht dazugezählt.
- Verwendet wird nur die Wirkleistung der Wallbox (`Power.Active.Import`). Gibt es einen Wert ohne Phase, zählt nur dieser, sonst die Summe aus L1 bis L3. Nie beides zusammen.
- Die Einheit wird umgerechnet (W oder kW).
- Ein Messwert gilt als frisch, wenn sowohl der Zeitpunkt der Wallbox als auch der Zeitpunkt des Eingangs bei AICONO höchstens 3 Minuten alt sind. So zählt ein Wert nicht, wenn die Uhr der Wallbox falsch geht.
- Zugeordnet wird über die Anschlussnummer der Wallbox.
- Sendet eine Wallbox ihre Messwerte seltener als alle 60 Sekunden, zeigt die Ladepunkt-Seite einen Hinweis, weil der Regler die Leistung sonst nie erhöht.
- Fehlt ein frischer Messwert, bleibt der bisherige Wert des Anschlusses bestehen. Er wird nur gesenkt, wenn am Zähler Netzbezug anliegt, und nie erhöht.
- Bezieht das Gebäude Netzstrom, während ein Auto im PV-Modus lädt, sinkt der verfügbare Wert um diesen Bezug.
- Der Regelverlauf zeigt die Ladeleistung der PV-Anschlüsse als eigenen Rechenschritt.

## Private und öffentliche Ladepunkte

Heute gibt es dafür kein eigenes Feld, nur einzelne Zugangseinstellungen (Anmeldung nötig, freies Laden, Nutzergruppen).

**Umschalter „Nutzung: Privat / Öffentlich“ je Ladepunkt (Pflichtbestandteil)**

- Ort: Ladepunkt-Seite, Reiter „Details“. Das Etikett „Privat“ oder „Öffentlich“ steht zusätzlich im Kopf der Ladepunkt-Seite und in der Ladepunkt-Liste.
- Umschalten dürfen Tenant-Admins (dazu Portal-Admins mit Schreibrecht). Jede Umstellung wird mit Benutzer und Zeitpunkt festgehalten.
- Vor dem Wechsel auf „Öffentlich“ zeigt ein Dialog, was sich ändert.
- Dialog und Handbuch sagen klar: „Öffentlich“ steuert nur die Regelung. Zugang, Abrechnung und die rechtliche Einstufung als öffentlicher Ladepunkt ändert der Umschalter nicht.
- Bestehende Ladepunkte starten als „Privat“; nichts ändert sich, bis jemand umstellt.
- Beim Wechsel auf „Öffentlich“ wechseln die Anschlüsse auf „Sofortladen“, das Günstig-Laden des Ladepunkts wird ausgeschaltet und die PV-Begrenzung entfernt. Die Einstellungen seiner Gruppe bleiben unverändert. Beim Wechsel zurück auf „Privat“ bleibt „Sofortladen“ stehen, bis jemand einen anderen Modus wählt.

**Aufstellung der Funktionen**

| Funktion | Privat | Öffentlich |
|---|---|---|
| Sofortladen | ja | ja, fest eingestellt |
| PV-Überschuss (lädt nur mit Sonne, sonst Pause) | ja | gesperrt |
| Min + PV | ja | gesperrt |
| Günstig-Laden (verschiebt in günstige Stunden) | ja | gesperrt |
| Leistungsbegrenzung des Ladepunkts | ja | ja |
| Dynamisches Lastmanagement der Gruppe | ja | ja |
| Lastmanagement am Standort (Netzbezugsgrenze) | ja, hat Vorrang | ja, hat Vorrang |
| Abregelung durch den Netzbetreiber | ja | ja |
| Zugang: Anmeldung, freies Laden, Nutzergruppen, maximale Ladedauer | wie eingestellt | wie eingestellt |
| Tarife, Abrechnung, Bezahlen ohne Vertrag, Eichrecht | wie eingestellt | wie eingestellt |
| Öffentlicher Status-Link | wie eingestellt | wie eingestellt |
| ELMI: Nullregelung, Batterie laden, PV-Laden des Akkus, PV-Konto, Einzelphasen | ja | ja |

- Grundsatz: An einem öffentlichen Ladepunkt wird ein Gast nie wegen Sonne oder Strompreis pausiert oder gedrosselt. Gedrosselt wird nur zum Schutz des Anschlusses.
- Gesperrte Funktionen bleiben sichtbar, sind ausgegraut und tragen den Hinweis „Nur für privat genutzte Ladepunkte“.
- Die Funktionen der ELMI betreffen den Akku der Station, nicht das Fahrzeug. Sie gelten deshalb in beiden Fällen unverändert.
- Zugang und Abrechnung werden durch den Umschalter nicht verändert.

**Durchsetzung**

- Die Regeln gelten unabhängig vom Weg der Änderung. Die Datenbank prüft sie bei jeder Änderung selbst, auch wenn jemand an der Oberfläche vorbei ändert, und schreibt den Eintrag ins Protokoll.
- Zusätzlich behandeln die Regler einen öffentlichen Ladepunkt immer als „Sofortladen“ und überspringen ihn beim Günstig-Laden, egal was gespeichert ist.

**Gruppen**

- Günstig-Laden kann auch an der Gruppe eingeschaltet sein. Öffentliche Ladepunkte der Gruppe sind davon ausgenommen und erscheinen in der Gruppen-Ansicht als „ausgenommen (öffentlich)“.
- „Für alle setzen“ beim Lademodus überspringt öffentliche Ladepunkte.

## Schutz der ELMI-Funktionen

Die bestehenden Funktionen der ELMI (Energiemanagement, Nullregelung, PV-Laden des Akkus, PV-Konto, Einzelphasen-Messung, Heartbeat) bleiben unverändert. Geprüft:

- Die Befehle an Wallboxen gehen schon heute nur an Ladepunkte mit OCPP-Verbindung. Die ELMI wird vom Energiemanagement der Station geregelt und bekommt die Lademodus-Auswahl nicht.
- Die Anschlüsse der ELMI legt die Datenbank selbst an; die strengere Zugriffsregel betrifft das nicht.
- Die Überschuss-Rechnung wird nur erweitert: Ohne Ladeleistung von PV-Anschlüssen liefert sie dieselben Werte wie heute, auch mit gekoppeltem Speicher.
- Nullregelung und Heartbeat laufen im selben Regellauf vor dem PV-Teil für Wallboxen. Diese Reihenfolge bleibt, und ein Fehler im neuen Teil kann sie nicht stoppen.
- Der neue Sofort-Lauf für einen einzelnen Ladepunkt startet weder Nullregelung noch Heartbeat ein zweites Mal.
- Die Datenbankfunktion zum Umschalten lehnt Ladepunkte der ELMI ab.

Absicherung: Alle bestehenden ELMI-Tests bleiben unverändert und müssen bestehen. Nach der Umsetzung vergleiche ich in Staging zwei Regelläufe der ELMI vor und nach dem Ausrollen (Sollwert, Begrenzung, Heartbeat) und melde das Ergebnis.

Verbesserung für die ELMI, die sich anbietet: keine in dieser Version. Vorschläge stehen unter „Optionale Ideen“.

## Festlegungen

Von dir bestätigt:

1. Der Modus gilt je Anschluss, nicht je Wallbox.
2. Umschalten dürfen nur Tenant-Admins (dazu Portal-Admins mit Schreibrecht).
3. Wallboxen ohne Ladeprofile bekommen nur „Sofortladen“ und „Min + PV“.
4. Öffentliche Ladepunkte stehen immer auf „Sofortladen“.

5. Günstig-Laden ist an öffentlichen Ladepunkten ebenfalls gesperrt, weil es das Laden in andere Stunden verschiebt.

## Technische Details

**Datenbank – Migration 0115 in `supabase/migrations` und `drizzle/migrations`, wiederholbar**

- `charge_point_connectors.charging_mode`: Prüfregel auf `immediate`, `pv_surplus_only`, `pv_priority`.
- Funktion `set_connector_charging_mode(p_connector_id, p_mode)`: leitet den Tenant aus dem Anschluss ab, prüft Tenant-Admin oder `can_portal_write(auth.uid(), 'technical')`, lehnt `pv_surplus_only` bei `supports_charging_profile = false` ab, schreibt einen Audit-Eintrag.
- Zugriffsregel „Admins can manage connectors“ wird durch eine Regel mit Tenant-Prüfung ersetzt; Portal-Zugriff über `can_portal_write`, nicht über `super_admin`.
- `charge_points.usage_type` (`private` oder `public`, Standard `private`); Wechsel in der Oberfläche über die Funktion `set_charge_point_usage_type` (Tenant- und Rollenprüfung), die bei `public` die Anschlüsse auf `immediate` setzt und Günstig-Laden in `charge_points.energy_settings` ausschaltet; `charge_point_groups.energy_settings` bleibt unverändert.
- Trigger auf `charge_point_connectors` (`charging_mode`) und auf `charge_points` (`usage_type`): prüfen bei jeder Änderung dieselben Regeln (öffentlich → nur `immediate`; `supports_charging_profile = false` → kein `pv_surplus_only`; `data_source = 'loxone'` → keine Änderung) und schreiben den Audit-Eintrag. Grund: Die Zugriffsregel erlaubt Tenant-Admins weiterhin direkte Updates an den Funktionen vorbei. Die Funktionen prüfen nur noch die Berechtigung, die Regeln liegen einmal im Trigger.
- `solar-charging-scheduler` behandelt öffentliche Ladepunkte immer als Sofortladen; `cheap-charging-scheduler` überspringt sie immer, auch bei Günstig-Laden aus der Gruppe, und entfernt eine bestehende Günstig-Lade-Begrenzung.
- `charge_point_active_profile`: eindeutiger Schlüssel künftig `(charge_point_id, connector_id, profile_purpose, source)` statt ohne `source`.
- `solar_charging_config.min_charge_power_w`: Prüfung auf mindestens 6 A beim Speichern über die Oberfläche; bestehende Zeilen bleiben unverändert.

**Regler**

- `normalizeChargePointStatus` zieht von `src/lib/chargePointStatus.ts` nach `supabase/functions/_shared/chargePointStatus.ts`; die bisherige Datei gibt sie unverändert weiter, damit App und Regler dieselbe Funktion nutzen.
- Neu `supabase/functions/_shared/chargingMode.ts`: reine Rechenlogik für die Zuteilung je Modus (aus `solar-charging-scheduler/index.ts` herausgelöst), „Fahrzeug angeschlossen“ über die Statusfunktion (`charging`, `suspended_evse`, `suspended_ev`), Wiederstart nur bei offenem Eintrag in `charging_sessions`, Pause als 0 A, Mindestleistung mindestens 6 A (eine Konstante, dieselbe Umrechnung wie `kwToAmps`).
- `solar-charging-scheduler`: nutzt diese Logik, sendet Profile je Anschluss, entfernt das PV-Profil für Anschlüsse auf Sofortladen und auch dann, wenn kein Anschluss mehr im PV-Modus steht.
- Umstellung je Wallbox: Findet der Regler einen PV-Merkeintrag auf Anschluss 0, sendet er einmal `ClearChargingProfile` für Anschluss 0 und entfernt den Eintrag, erst danach das Profil je Anschluss.
- Sofort-Lauf aus der Oberfläche: Aufruf mit der Ladepunkt-ID; der Tenant wird serverseitig aus dem Ladepunkt gelesen und mit `resolveCaller` und `canAdminTenant` aus `_shared/authz.ts` geprüft. Eine Tenant-ID vom Browser wird nicht übernommen. Der Zeitplan-Aufruf bleibt intern.
- Alle sechs Schreiber von `charge_point_active_profile` (`solar-charging-scheduler`, `dlm-realtime-controller`, `dlm-scheduler`, `power-limit-scheduler`, `cheap-charging-scheduler`, `grid-curtailment-apply`) schreiben künftig mit der Quelle im Schlüssel. Migration und diese sechs Funktionen werden zusammen ausgerollt.
- `_shared/pvSurplusDecision.ts`: `computeSurplus` erhält die gemessene Ladeleistung der PV-Anschlüsse als Eingabe und einen eigenen Schritt; ohne frischen Wert liefert eine zweite reine Funktion „halten oder senken“. Messwerte aus `ocpp_meter_samples`: `measurand = 'Power.Active.Import'`, Zuordnung über `charge_point_id` und `connector_id` (Nummer, nicht die ID der Anschlusszeile), Wert ohne `phase` vor Summe L1–L3, Umrechnung nach `unit`, frisch nur wenn `sampled_at` und `created_at` beide höchstens 3 Minuten alt sind. Das Auslesen liegt als reine Funktion in `_shared/chargingMode.ts`.
- Hinweis zu `MeterValueSampleInterval` über 60 s: Erster Schritt der Umsetzung ist nachzulesen, wo dieser Wert der Wallbox gespeichert ist; liegt er nicht vor, wird er über die bestehende Konfigurationsabfrage der Wallbox geholt.
- Entscheidung je Lauf weiter in `solar_charging_log.decision`, ergänzt um Modus und Aktion je Anschluss.

**Oberfläche**

- Neu `src/components/charging/ChargingModeSelect.tsx` und `src/lib/chargingMode.ts` (Bezeichnungen, Verfügbarkeit je Wallbox).
- Angepasst: `ChargePointSolarChargingConfig.tsx`, `GroupSolarChargingConfig.tsx`, `ConnectorStatusGrid.tsx`, `useChargePointConnectors.tsx`.
- Texte in DE, EN, ES, NL; Handbuch (neuer Schritt), Hilfe/Version 1.65.0, CHANGELOG, RELEASE_NOTES, Roadmap, Regel in AGENTS.md.

## Tests

- Zuteilung: PV-Überschuss unter und über Mindestleistung, Min + PV unter und über Mindestleistung, gemischte Modi an einer Wallbox, nacheinander und gleichmäßig.
- Zustand: je ein Test für Charging, SuspendedEVSE und SuspendedEV, jeweils in beiden Schreibweisen; Available und Finishing gelten nicht als angeschlossen.
- Wiederstart: pausiertes Fahrzeug mit offenem Ladevorgang wird fortgesetzt, ohne offenen Ladevorgang nicht.
- Mindestleistung: Wert unter 6 A wird beim Speichern abgelehnt; alte Einstellung mit 1.400 W rechnet mit 6 A; „Min + PV“ ohne Überschuss ergibt genau 6 A.
- Umstellung: altes Profil auf Anschluss 0 wird einmal gelöscht, danach gilt nur das Profil je Anschluss, kein Restprofil und kein zweites Löschen.
- Merkeinträge: PV, Lastmanagement und Leistungsgrenze am selben Ladepunkt bestehen nebeneinander.
- Überschuss: Auto lädt 8 kW, Zähler ±0 → bleibt bei 8 kW; Anschluss auf Sofortladen wird nicht dazugezählt; fehlender oder alter Messwert → kein Anstieg; fehlender Messwert mit Netzbezug → Wert sinkt um den Bezug; Netzbezug des Gebäudes bei ladendem PV-Auto senkt den Wert.
- Ladeleistung auslesen: Gesamt- und Phasenwerte gleichzeitig → kein doppeltes Zählen; nur Phasenwerte → Summe; Werte in kW; Wallbox-Uhr falsch (Zeitpunkt der Wallbox frisch, Eingang alt, und umgekehrt) → nicht frisch; anderer Messwert als Wirkleistung wird ignoriert; Zuordnung über die Anschlussnummer.
- Durchsetzung: direktes Update eines öffentlichen Anschlusses auf `pv_surplus_only` wird abgelehnt; direktes Update von `usage_type` auf öffentlich bei Anschlüssen im PV-Modus hinterlässt keinen PV-Modus; direktes Update an einer ELMI und an einer Wallbox ohne Ladeprofile wird abgelehnt; jede Änderung erzeugt einen Audit-Eintrag; der PV-Regler regelt einen öffentlichen Ladepunkt auch mit altem PV-Modus nicht.
- Gruppe mit Günstig-Laden, ein privater und ein öffentlicher Ladepunkt → nur der private wird verschoben; die Gruppen-Einstellung bleibt beim Wechsel auf öffentlich unverändert; „Für alle setzen“ überspringt den öffentlichen.
- Privat/öffentlich: Umschalten durch fremden Tenant oder Nicht-Admin wird abgelehnt; öffentlicher Ladepunkt wird vom Günstig-Laden übersprungen; Leistungsgrenze und Lastmanagement wirken an öffentlichen Ladepunkten weiter; öffentlicher Ladepunkt lehnt PV-Modi ab; Wechsel auf öffentlich setzt Anschlüsse auf Sofortladen und entfernt die PV-Begrenzung; bestehende Ladepunkte sind privat.
- ELMI: Überschuss-Rechnung mit gekoppeltem Speicher liefert ohne PV-Ladeleistung dieselben Werte wie vorher; Sofort-Lauf für einen Ladepunkt löst keine Nullregelung und keinen Heartbeat aus; Fehler im Wallbox-Teil stoppt die Nullregelung nicht; Umschalten an einer ELMI wird abgelehnt.
- Sofort-Lauf: fremder Tenant und Nicht-Admin werden abgelehnt, eine mitgeschickte Tenant-ID wird ignoriert.
- Wechsel auf Sofortladen entfernt die PV-Begrenzung.
- Datenbank: fremder Tenant, Nicht-Admin und ungültiger Modus werden abgelehnt; Tenant-Admin A kann Anschlüsse von Tenant B nicht ändern; Wallbox ohne Ladeprofile lehnt „PV-Überschuss“ ab.
- Staging: ein Durchlauf aller drei Modi mit dem Wallbox-Simulator, Kontrolle der gesendeten Befehle.
- Browser: Auswahl, Hinweise und Sperren auf Desktop und schmaler Ansicht.

## Offen nach der Umsetzung

- Ob die Wallbox des Kunden 0 A als Pause annimmt und Profile je Anschluss unterstützt, lässt sich nur an der echten Wallbox prüfen. In Staging steht dafür nur der Simulator zur Verfügung.
- „PV-Überschuss“ beim Kunden erst einschalten, wenn die Start-/Stopp-Verzögerung umgesetzt ist. Bis dahin beim Kunden nur „Sofortladen“ und „Min + PV“ verwenden.
- Handbuch: Hinweis zu einphasig ladenden Autos. Sie bekommen bei derselben Grenze in A nur ein Drittel der Leistung, also weniger als den Überschuss. Es wird mehr eingespeist, aber kein Netzstrom bezogen.
- Umsetzung zuerst nur in Staging.

## Teil B (v1.66.0) – ELMI mit OCPP und Modbus, Reiter „OCPP“

### Ausgangslage

- Ein Ladepunkt ist heute entweder OCPP oder Modbus. Eine ELMI mit beidem muss doppelt angelegt werden.
- OCPP deckt nur das Laden von Fahrzeugen ab. Akku-Sollwert, Nullregelung, Ladestand des Akkus, Heartbeat und PV-Konto gehen nur über Modbus.
- Über Modbus liefert die ELMI je Ladepunkt A und B Zustand, Leistung, Strom, Spannung, Ladestand des Autos und Energiezähler. Ladevorgänge entstehen daraus bisher nicht.
- Wird die ELMI heute zusätzlich per OCPP verbunden, entstehen zwei Ladepunkte mit je eigenem Zähler und eigenen Anschlüssen. Der OCPP-Eintrag gilt als normale Wallbox: Leistungsgrenze, Lastmanagement, PV und Günstig-Laden würden ihm Ladeprofile senden, parallel zur Regelung über 1200. Die Netzbetreiber-Abregelung prüft die Anbindung gar nicht.
- Die ELMI meldet über OCPP 1.6: höchstens 1 Ladeprofil, Stufe 0, Einheit Leistung, Messwerte alle 30 s, zwei Zähler mit öffentlichem Schlüssel. Zusatzbefehle für den Speicher sind nicht bekannt.

### Vier Anbindungen einer Station

| Anbindung | Regelung | Ladenutzer, Freigabe, Abrechnung | Ladevorgänge und Ladedaten |
|---|---|---|---|
| Nur Modbus, kein OCPP | Energiemanagement über Modbus | nicht in AICONO | aus Modbus |
| Modbus + OCPP an AICONO | Energiemanagement über Modbus | in AICONO über OCPP | aus OCPP, Modbus als Ergänzung |
| Modbus + OCPP an fremdes Backend | Energiemanagement über Modbus | im fremden Backend | aus Modbus |
| Nur OCPP an AICONO, ohne Modbus | nur Leistungsbegrenzung über OCPP 1.6 | in AICONO über OCPP | aus OCPP |

- „Nur OCPP an AICONO“: für eine ELMI mit eigenem Stromanschluss, die keine Regelung braucht. Der Reiter Energie zeigt nur, was über OCPP 1.6 regelbar ist (Leistungsbegrenzung). Energiemanagement, Akku, PV-Konto und Register erscheinen nicht.
- „Modbus + OCPP an AICONO“: wenn die Station den Hausanschluss überlasten könnte. Alle Funktionen des Energiemanagements sind sichtbar und nutzbar.
- „Modbus + OCPP an fremdes Backend“: Verfügbarkeit, Ladevorgänge, Ladeleistung und Energiemanagement in vollem Umfang aus Modbus.

- Neue Auswahl in der Einrichtung der Station: „OCPP-Anbindung: keine / AICONO / fremdes Backend“.
- An eine Station mit Modbus-Regelung gehen nie OCPP-Ladeprofile. Ohne Modbus („Nur OCPP an AICONO“) darf AICONO über OCPP begrenzen. Die Sperre gilt für Lademodi aus Teil A, Leistungsgrenze, beide Lastmanagements, Günstig-Laden und die Netzbetreiber-Abregelung.
- Zentrale Sperre: Die Datenbank lehnt für Stationen mit Modbus-Regelung (Modbus-Ladepunkt oder ELMI) jeden Befehl ab, der die Leistung verändert: Ladeprofil setzen und leistungsbezogene Konfigurationsänderungen. Erlaubt bleiben Ladeprofil löschen (damit sich alte Profile von AICONO entfernen lassen), Laden starten und stoppen, Stecker entriegeln, Konfiguration abfragen und Statusabfrage. Grund: Der OCPP-Server sendet jeden Befehl aus der Warteschlange, ohne die Anbindung zu kennen.
- Die automatische Konfigurationsabfrage des OCPP-Servers fragt bei solchen Stationen nur ab und ändert nichts.
- Abregelung nach § 14a: wirkt heute an der ELMI nicht (nur OCPP-Ladeprofile, Batterien sind nicht umgesetzt). Neu: Eine aktive Abregelung begrenzt den Netzbezug der Station im Energiemanagement über Register 1200. Der Regelverlauf zeigt „Abregelung Netzbetreiber“ als begrenzende Größe.
- Ein Schreiber je Wert: Bei OCPP an AICONO schreibt nur OCPP den Zustand der Anschlüsse. Modbus dient dann nur als Ersatzanzeige, wenn OCPP getrennt ist, ohne den gespeicherten Zustand zu überschreiben. Der Zähler der Station bekommt seine Stände nur aus einer Quelle: OCPP bei „AICONO“, sonst Modbus.
- Die bestehenden Funktionen der ELMI ändern sich in keinem der drei Fälle.

**Modbus + OCPP an AICONO**

- Ein Ladepunkt statt zwei: Die Station bekommt zusätzlich OCPP-ID und Passwort. Die Reiter OCPP, Zugang, Wartung und Eichrecht werden sichtbar.
- Ladenutzer, Freigabe, Ladevorgänge, Tarife und Abrechnung laufen über OCPP wie bei jeder Wallbox.
- Zustand der Anschlüsse: OCPP, solange verbunden; sonst die Werte aus Modbus. Die Anzeige nennt die Quelle.
- Geeichte Zählerstände und Abrechnung kommen aus OCPP, Live-Werte und Energiemanagement aus Modbus.
- Neue OCPP-Verbindung einer bestehenden ELMI zuordnen: Dialog „Mit bestehender Station verbinden“. Ladevorgänge, Zählerstände und Zuordnungen des OCPP-Eintrags wandern in einer Transaktion auf die Station, es bleibt ein Zähler, nichts wird gelöscht, alles wird protokolliert. Ausgestellte Rechnungen bleiben unverändert und verweisen weiter auf den archivierten Eintrag. Beim Zusammenführen werden einmal alle Ladeprofile von AICONO an der Station gelöscht und die zugehörigen Merkeinträge entfernt. Der leere OCPP-Eintrag wird archiviert. Nur von Hand, nichts automatisch, mit Vorschau der betroffenen Daten.

**Fremdes Backend (oder kein OCPP)**

- AICONO bildet Ladevorgänge selbst aus Modbus: Beginn und Ende aus den Statuswechseln, dazu Spitzenleistung, Dauer und Ladestand des Autos bei Beginn und Ende.
- Energie = Stand von Register 1310 (A) bzw. 1360 (B) am Ende des Ladevorgangs. Von dir bestätigt: Diese Register zählen die Wh des Ladevorgangs am Ladepunkt, nicht des Akkus. Die Leistung über die Zeit dient nur als Gegenprobe und als Ersatz, wenn der Zählerwert fehlt; der Ersatz ist gekennzeichnet.
- Ladevorgänge entstehen auch bei ausgeschaltetem oder pausiertem Energiemanagement. Sie werden erst nach dem Senden des Sollwerts gebildet; ein Fehler dabei bricht den Regellauf nicht ab.
- An der Liste steht ein Hinweis zur Genauigkeit: Zeiten auf etwa 3 Minuten genau, sehr kurze Ladevorgänge können fehlen.
- Sichtbar wie bei OCPP: Zustand je Ladepunkt, aktuelle Ladeleistung, Ladestand, geladene Energie, Liste der Ladevorgänge, Auslastung.
- Diese Werte tragen überall den Hinweis „Information, nicht eichrechtskonform“, haben keinen Ladenutzer und werden nie abgerechnet.
- Fällt die Verbindung während eines Ladevorgangs aus, wird er mit dem letzten bekannten Zählerstand geschlossen und markiert.

### Reiter „OCPP“ (bisher „OCPP-Log“)

Gilt für alle Ladepunkte mit OCPP, nicht nur für die ELMI. Aufbau von oben nach unten, wie beim Energiemanagement:

1. **Verbindung:** Adresse zum Eintragen in der Wallbox (mit Kopieren), Ladepunkt-ID, Sicherheitsprofil (ws/wss, Anmeldung, Zertifikat), Verbindungsstatus, letzter Heartbeat. Bearbeiten direkt hier.
2. **Passwort:** wird nie im Klartext angezeigt. Es gibt nur „Neu erzeugen“ mit Rückfrage und der Warnung, dass die Station getrennt bleibt, bis das neue Passwort in ihr eingetragen ist. Das neue Passwort ist genau einmal direkt nach dem Erzeugen sichtbar, damit es in die Wallbox eingetragen werden kann. Jede Erzeugung wird protokolliert. Erlaubt für Tenant-Admins und Portal-Admins mit Schreibrecht.
3. **OCPP-Daten:** Tabelle wie die Modbus-Register im Energiemanagement, mit letztem Wert, Einheit, Zeitpunkt und Hinweis „veraltet“:
   - Herstellerdaten aus der Anmeldung der Wallbox (Hersteller, Modell, Firmware)
   - Status je Anschluss
   - alle Messgrößen je Anschluss und Phase
   - Konfigurationswerte der Wallbox (z. B. Sendeintervall der Messwerte), mit „Neu abfragen“
   - aktive Ladeprofile
   - laufender Ladevorgang
4. **Verlauf:** der bisherige OCPP-Log, dargestellt wie der Regelverlauf im Lastmanagement.

- ELMI mit beiden Anbindungen: OCPP- und Modbus-Werte stehen nebeneinander (Status, Leistung, Energie je Ladepunkt), Abweichungen sind markiert.
- Unter Details → Bearbeiten entfallen Ladepunkt-ID und Passwort; dort steht ein Verweis auf den Reiter „OCPP“. Die Adresse des Reiters bleibt gleich, bestehende Links funktionieren weiter.
- Bei „fremdes Backend“ zeigt der Reiter nur den Hinweis, dass AICONO keine OCPP-Daten erhält.

### Festlegungen für Teil B (von dir bestätigt)

1. An einer Station mit Modbus regelt immer das Energiemanagement, nie OCPP.
2. Ladevorgänge aus Modbus werden nicht abgerechnet.
3. Bei Modbus + OCPP an AICONO zählt für Ladevorgänge und Energie OCPP.
4. Das Passwort ist einmal nach dem Erzeugen sichtbar, danach nie wieder. Wer es verliert, erzeugt ein neues.
5. „Veraltet“ heißt: älter als das doppelte Sendeintervall der Wallbox, mindestens 2 Minuten.

### Technische Details Teil B

- `charge_points.ocpp_link` (`none`, `aicono`, `external`); `data_source` bleibt die Quelle der Regelung. Bestehende Zeilen: `loxone` → `none`, sonst `aicono`. Trigger `charge_points_clear_password_when_no_auth` und die Eindeutigkeit der OCPP-ID werden gegen den neuen Fall geprüft.
- `src/lib/chargePointConnection.ts`: Reiter-Sichtbarkeit aus `data_source` und `ocpp_link`; `isOcppControlled` in `_shared/chargePointControl.ts` schließt jede Station mit Modbus-Regelung aus (`data_source = 'loxone'`), auch wenn sie zusätzlich OCPP hat; eine ELMI nur mit OCPP gilt als OCPP-geregelt und bekommt genau ein Profil (Stufe 0, Watt) aus `power-limit-scheduler`; `grid-curtailment-apply` nutzt denselben Filter und gibt die Abregelung für ELMI-Stationen als Grenze an den Regler in `_shared/zeroGrid.ts`. Tests für alle drei Anbindungen.
- `charging_sessions.source` (`ocpp`, `modbus`); Energie aus `cp_a_energy_wh`/`cp_b_energy_wh` am Ende, Integral der Leistung als Gegenprobe und Ersatz (Lücken über 3 Minuten zählen nicht). Ladevorgänge aus Modbus bildet eine reine Funktion in `_shared` aus den Schnappschüssen in `gateway_sensor_snapshots`, aufgerufen im bestehenden Regellauf nach dem Senden des Sollwerts in eigenem try/catch und unabhängig von Betriebsart und Pause (kein neuer Zeitplan).
- Trigger auf `pending_ocpp_commands` (BEFORE INSERT): lehnt für `data_source = 'loxone'` die Befehle `SetChargingProfile` und `ChangeConfiguration` mit leistungsbezogenem Schlüssel (z. B. `MaxChargingCurrent`) ab, `ClearChargingProfile` bleibt erlaubt; Zuordnung über `charge_point_ocpp_id`.
- `docs/ocpp-persistent-server/src/configurationProbe.ts`: bei solchen Stationen nur `GetConfiguration`. Der OCPP-Server läuft auf Hetzner und muss dafür neu ausgerollt werden.
- § 14a: aktive `grid_curtailment_events` gehen als zusätzliche Grenze in `availableGridKw` (`_shared/storageEms.ts`), neue Quelle `curtailment` in `EmsCapSource`; `grid-curtailment-apply` sendet an ELMI-Stationen kein Profil.
- Zustand: Bei `ocpp_link = 'aicono'` schreibt der Modbus-Pfad `charge_point_connectors.status` nicht; die Ersatzanzeige wird nur beim Lesen gebildet. `sync_charge_point_meter` bleibt bei einem Zähler; Zählerstände nach `linked_meter_id` nur aus der gewählten Quelle. Rechnungsläufe und Eichrecht schließen `source = 'modbus'` aus.
- Zustand bei beiden Verbindungen: eine Funktion wählt OCPP oder `resolveLoxoneChargePointLive`; die Uptime-Regel bleibt.
- Neu `OcppSettingsCard.tsx`, `OcppValuesTable.tsx` (aus `ocpp_meter_samples`, `charge_point_capabilities.raw_config`, `charge_point_connectors`, `charge_point_active_profile`, offenem Eintrag in `charging_sessions`), `OcppLogViewer` darunter.
- Passwort: Erzeugen in einer Edge Function mit `resolveCaller`/`canAdminTenant`, Audit-Eintrag; die Spalte `ocpp_password` wird im Browser nicht mehr gelesen. Zu Beginn prüfe ich, wie der OCPP-Server das Passwort vergleicht, und ob sich statt des Klartexts nur ein Prüfwert speichern lässt.
- Zusammenführen: Funktion `merge_charge_point_into_station` in einer Transaktion (Ladevorgänge, Zählerwerte, Zuordnungen, `linked_meter_id`), mit Audit; `charging_invoices` und ihre Snapshots werden nicht angefasst; danach je bekanntem Profil ein `ClearChargingProfile` und Löschen der Zeilen in `charge_point_active_profile`; der Hetzner-OCPP-Server ordnet die OCPP-ID danach der Station zu.
- Handbuch, 4 Sprachen, Version 1.66.0, CHANGELOG, RELEASE_NOTES.

### Tests Teil B

- Drei Anbindungen: sichtbare Reiter, Regelung bleibt bei Modbus, OCPP-Regler senden nichts an die Station.
- Ladevorgang aus Modbus: Beginn, Ende, Energie = Stand von 1310/1360 am Ende, fehlender Zählerwert → Ersatz aus der Leistung mit Kennzeichnung, Verbindungsausfall mitten im Laden, zwei Ladepunkte gleichzeitig, Energiemanagement aus oder pausiert, Fehler beim Bilden bricht den Regellauf nicht ab und der Sollwert ist vorher gesendet.
- Zentrale Sperre: Ladeprofil setzen und `MaxChargingCurrent` für die ELMI werden abgelehnt; Löschen eines Profils, Starten, Stoppen, Entriegeln, Abfragen bleiben erlaubt;
- Zusammenführen einer ELMI mit bestehenden AICONO-Profilen: alle Profile werden einmal gelöscht, kein Merkeintrag bleibt; eine normale Wallbox ist nicht betroffen.
- Konfigurationsabfrage: ELMI erhält nur `GetConfiguration`.
- § 14a: Abregelung aktiv → Sollwert der ELMI begrenzt; Abregelung beendet → alte Grenze gilt wieder.
- Ein Schreiber: kein doppelter Zählerstand; Zustand springt bei OCPP und Modbus mit unterschiedlichen Werten nicht hin und her; Ersatzanzeige bei getrenntem OCPP schreibt nichts.
- Abrechnung überspringt Ladevorgänge aus Modbus.
- Kein doppelter Ladevorgang bei Modbus + OCPP an AICONO.
- Kein Regler sendet ein Ladeprofil an eine ELMI, auch nicht mit OCPP an AICONO: je ein Test für Leistungsgrenze, beide Lastmanagements, PV, Günstig-Laden und Netzbetreiber-Abregelung.
- Zusammenführen: Ladevorgänge vollständig übernommen, danach ein Zähler und zwei Anschlüsse; Rechnungsinhalt und Snapshot vor und nach dem Zusammenführen identisch; Abbruch mitten im Vorgang ändert nichts; Audit-Eintrag vorhanden.
- Passwort: nach dem Erzeugen einmal sichtbar, danach von keiner Rolle lesbar; Nicht-Admin und fremder Tenant werden abgelehnt; Audit-Eintrag vorhanden.
- OCPP-Daten: veralteter Wert wird markiert; Abweichung zwischen OCPP und Modbus wird markiert.
- ELMI-Tests unverändert grün; Vergleich zweier Regelläufe vor und nach dem Ausrollen.
- Browser: Reiter „OCPP“ an einer Wallbox und an der ELMI, Desktop und schmal.

### Ausrollen

- Reihenfolge: zuerst Teil A umsetzen und prüfen, dann Teil B. Beides nur in Staging, Live bleibt unverändert.
- OCPP-Server: Laut den Anleitungen im Projekt laufen zwei getrennte Container, Test/Staging (`ocpp.aicono.org`) und Live (`cp.aicono.org`). Die Änderung an `configurationProbe.ts` wird nur im Test-Container ausgerollt. Vorher prüfen wir gemeinsam mit einem Befehl auf dem Server, dass beide Container wirklich getrennt laufen.
- Läuft doch nur ein Server für beide, bleibt die Änderung an `configurationProbe.ts` unter der Live-Sperre bis A6. Der Rest von Teil B wird in Staging umgesetzt, und bis dahin wird keine ELMI an AICONO-OCPP angebunden.

### Offen für Teil B

- Ob die ELMI über OCPP eine Strombegrenzung je Anschluss oder eigene Zusatznachrichten annimmt, zeigt nur die Herstellerdoku oder eine Abfrage an der echten Station. Bis dahin plant Teil B ohne Regelung über OCPP.
- Ein Register für die Ladedauer steht nicht in unserer Registerliste; die Dauer wird aus den Statuswechseln gebildet. Das Protokoll v1.4 selbst liegt nicht im Projekt.
- § 14a, Grenze der Lösung: Über 1200 steuert AICONO nur den Akku. Die Ladeleistung der Fahrzeuge lässt sich über die bekannten Register nicht begrenzen. Ist der Akku leer, kann die Station die Vorgabe so nicht einhalten. Ob die ELMI dafür ein Register oder ein OCPP-Profil (Stufe 0, Einheit Leistung) annimmt, muss mit dem Hersteller geklärt werden. Bis dahin zeigt AICONO in diesem Fall eine Warnung.
- Welche OCPP-Version die ELMI außer 1.6 unterstützt, ist nicht bekannt.
- „Nur OCPP an AICONO“: Die ELMI meldet höchstens 1 Ladeprofil, Stufe 0, Einheit Leistung. Unsere Regler senden höhere Stufen in Ampere. Für die ELMI-Vorlage wird die Leistungsbegrenzung als ein Profil in Stufe 0 und in Watt gesendet. Ob die Station es annimmt, zeigt nur ein Versuch an der echten Station; bis dahin steht an der Karte „an dieser Station noch nicht bestätigt“.

## Teil C (v1.67.0) – Vorlage und Verbindungsart beim Anlegen

### Ausgangslage

- Beim Anlegen gibt es eine Auswahl „Vorlage“, sie legt nur Stecker, Leistung und Kabel fest.
- Die ELMI-Oberfläche (Energiemanagement, Register, PV-Konto) erscheint heute, wenn in Hersteller oder Modell „ELMI“ steht. Die bestehende Station ist mit keiner Vorlage verknüpft.
- Modbus-Stationen werden über einen eigenen Assistenten angelegt, getrennt vom normalen Dialog.

### Ladepunkt anlegen

Ein gemeinsamer Ablauf in drei Schritten:

1. **Vorlage wählen:** „ELMI Power AiO 360“ oder „Standard-Wallbox (OCPP)“. Weitere Vorlagen kommen später dazu.
2. **Anbindung wählen** (nur die Arten, die die Vorlage kann):
   - Nur Modbus
   - Modbus + OCPP an AICONO
   - Modbus + OCPP an fremdes Backend
   - Nur OCPP an AICONO (ELMI ohne Regelung und Standard-Wallbox)
3. **Angaben:** Name, Standort, Nutzung privat/öffentlich und je nach Anbindung die Modbus- oder OCPP-Angaben. Stecker, Anschlüsse und Leistung kommen aus der Vorlage.

- Die Vorlage bestimmt, was die Ladepunkt-Seite zeigt. Mit „ELMI Power AiO 360“ erscheint alles Bisherige: Einrichtung der Station, Energiemanagement mit Wochenplan, Nullregelung, PV-Laden, PV-Konto, Einzelphasen, Registertabelle, Regelverlauf, Heartbeat.
- Mit einer anderen Vorlage ändert sich die Oberfläche entsprechend, z. B. die OCPP-Karten für Lademodi, Leistungsgrenze und Lastmanagement.
- Vorlage und Anbindung stehen sichtbar auf der Ladepunkt-Seite. Die Anbindung lässt sich später ändern (wie in Teil B), die Vorlage nicht.

### Vorlage „ELMI Power AiO 360“

- Fasst alles zusammen, was bisher für die ELMI gebaut wurde: Registerliste, Regelung über 1200, Heartbeat über 1204, zwei Ladepunkte A und B, optionaler Akku, Sperre für OCPP-Ladeprofile.
- Die ELMI wird künftig an der Vorlage erkannt, nicht mehr am Namen.
- Die bestehende Station wird auf die Vorlage umgestellt. Gelöscht wird nichts; Einstellungen, Regelverlauf und PV-Konto bleiben. Die Regelung ändert sich dadurch nicht.

### Weitere Vorlagen (später, nicht Teil dieser Version)

- Alle Vorlagen sollen dieselben Funktionen bieten, mit anderen Modbus-Registern oder nur über OCPP.
- Dafür beschreibt jede Vorlage an einer Stelle: mögliche Anbindungen, Registerliste, Schreibregister, was sie regeln kann (Akku, Ladepunkte) und welche Abschnitte die Oberfläche zeigt.
- Diese Version legt nur diesen Aufbau an und füllt ihn für die ELMI und die Standard-Wallbox. Welche Vorlagen folgen, besprechen wir noch.

### Technische Details Teil C

- `charge_points.station_template` (Text, z. B. `elmi_aio_360`, `ocpp_generic`); Rückfüllung: Ladepunkte mit `isElmiChargePoint` oder Speicher mit `device_template = 'elmi_aio'` → `elmi_aio_360`, alle anderen `ocpp_generic`. `energy_storages.device_template` bleibt.
- Neu `supabase/functions/_shared/stationTemplates.ts` (von `src/lib` weitergegeben): eine Liste der Vorlagen mit Anbindungen, Registern, Fähigkeiten und sichtbaren Abschnitten. `isElmiChargePoint`, `usesStationEnergyManagement`, `visibleChargePointTabs`, `stationEnergySections`, `isOcppControlled` und der Trigger auf `pending_ocpp_commands` lesen daraus bzw. aus `station_template` statt aus dem Namen.
- Trigger: `station_template` ist nach dem Anlegen unveränderlich; die Anbindung muss zur Vorlage passen.
- Anlegen: ein Dialog in `ChargingPoints.tsx`, der `ModbusWallboxWizard` und das bisherige Formular zusammenführt; `charger_models` (Stecker, Leistung, Kabel) bleibt als Gerätekatalog für Standard-Wallboxen.
- Handbuch, 4 Sprachen, Version 1.67.0, CHANGELOG, RELEASE_NOTES.

### Tests Teil C

- Vorlage ELMI zeigt genau die bisherigen Reiter und Abschnitte, mit und ohne Akku, für alle drei Anbindungen.
- Standard-Wallbox zeigt die bisherigen OCPP-Karten unverändert.
- Erkennung: Station mit Vorlage ELMI und beliebigem Namen gilt als ELMI; Wallbox mit „ELMI“ im Namen, aber anderer Vorlage, nicht.
- Rückfüllung: bestehende ELMI-Station behält Einstellungen, Zeitplan und PV-Konto; zwei Regelläufe vor und nach der Umstellung stimmen überein.
- Datenbank: Vorlage nachträglich ändern wird abgelehnt; Anbindung, die die Vorlage nicht kann, wird abgelehnt.
- Browser: Station neu anlegen mit jeder der drei Anbindungen, Desktop und schmal.

### Offen für Teil C

- Nach der Umsetzung legst du eine Station von Hand neu an und meldest, ob alles so erscheint wie gedacht.

## Teil D (v1.68.0) – Statisches Lastmanagement ohne Messgerät

### Ausgangslage

Heute braucht die Leistungsbegrenzung der ELMI einen Messwert vom Hausanschluss. Fehlt er, regelt die Station auf 0 kW.

### Neue Auswahl „Lastmanagement: Dynamisch / Statisch“

Im Energiemanagement der Station, bewusst zu wählen:

| | Dynamisch (wie bisher) | Statisch (neu) |
|---|---|---|
| Wann | Station teilt sich den Anschluss mit anderen Verbrauchern | nur die ELMI hängt am Anschluss, keine Gefahr weiterer Überlast |
| Messgerät | Energiezähler am Hausanschluss nötig | keines, nur die eigenen Werte der Station |
| Grenze | Absicherung − Reserve − Verbrauch des Gebäudes | Absicherung − Reserve |
| Regelung nach | Gesamtleistung kW oder L1/L2/L3 | Gesamtleistung kW oder L1/L2/L3 |

- Statisch nach kW: Die Station darf höchstens (Absicherung − Reserve) aus dem Netz beziehen; geprüft gegen ihre gemessene Netzleistung (Register 1070/1072).
- Statisch nach L1/L2/L3: je Phase gegen die Ströme der Station (Register 1030–1034) und ihre Spannungen (1036–1040). Diese Ströme haben kein Vorzeichen und gelten deshalb immer als Bezug. Das ist die vorsichtige Richtung.
- Fehlen die eigenen Werte der Station, regelt sie wie heute auf 0 kW, mit Hinweis im Regelverlauf.
- Beim Umschalten auf „Statisch“ erscheint eine Rückfrage: „Nur wählen, wenn an diesem Anschluss ausschließlich die Station hängt.“
- Nullregelung, PV-Überschuss und PV-Konto brauchen weiter einen Messwert am Hausanschluss. Im statischen Betrieb sind diese Betriebsarten ausgegraut, mit Hinweis. Batterie laden und Entladen nach Zeitplan bleiben nutzbar.
- „Dynamisch“ bleibt Standard und rechnet unverändert; bestehende Stationen ändern sich nicht.
- Der Regelverlauf zeigt die Art des Lastmanagements und die begrenzende Größe.

### Technische Details Teil D

- `energy_storages.load_management_mode` (`dynamic`, `static`, Standard `dynamic`); `save_station_energy_setup` verlangt im statischen Betrieb keinen Hausanschlusszähler und lehnt Zeitfenster mit Betriebsarten ab, die einen Messwert brauchen.
- `_shared/storageEms.ts`: `availableGridKw` bekommt den Modus; statisch rechnet eine eigene reine Funktion mit Stationsleistung bzw. Stationsströmen statt `gridKw` und `housePhases`. Die dynamische Rechnung und `phaseLimit.ts` bleiben unverändert.
- Sofort-Lauf (`storageEmsTrigger.ts`) und Regellauf (`zeroGrid.ts`) nutzen dieselbe Funktion; Log-Spalte für den Modus.
- Oberfläche: Auswahl in `StationEnergySetup.tsx`; im statischen Betrieb entfällt der Abschnitt „Messung am Hausanschluss“. Handbuch, 4 Sprachen, Version 1.68.0, CHANGELOG, RELEASE_NOTES.

### Tests Teil D

- Statisch kW: Grenze = Absicherung − Reserve; Station über der Grenze → Sollwert sinkt.
- Statisch L1/L2/L3: Schieflast 58/6/6 A begrenzt nach der höchsten Phase; nie großzügiger als die kW-Rechnung.
- Fehlende Stationswerte → 0 kW mit Hinweis.
- Dynamisch: alle bestehenden Tests unverändert grün, gleiche Ergebnisse wie vorher.
- Speichern: statisch ohne Zähler erlaubt; statisch mit Nullregelung im Zeitplan abgelehnt.

### Festlegung von mir für Teil D, bitte prüfen

1. Im statischen Betrieb sind Nullregelung, PV-Überschuss und PV-Konto nicht wählbar, weil sie ohne Messwert am Hausanschluss nicht rechnen können.

## Optionale Ideen

- Umschalten des Modus durch den Fahrer in der Lade-App.
- Lademodus nach Zeitplan (z. B. tagsüber PV-Überschuss, nachts Sofortladen).
- ELMI: die Ladeleistung der beiden Ladepunkte A und B auch für die Fahrzeug-Lademodi nutzen (PV-Überschuss und Min + PV je Ladepunkt über das Energiemanagement der Station).
- PV-Prognose (Stundenwerte je Standort) einbinden: Grundlage für Zielladen, Anzeige „voraussichtlicher PV-Überschuss heute“ und Netzstrom bei „Min + PV“ nur an sonnenarmen Tagen. Für Start/Stopp im Minutenbereich ist sie zu grob.
