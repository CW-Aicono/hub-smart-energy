# Plan v1.65.0 – Lademodi je Anschluss umschaltbar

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

Die Punkte 2 bis 7 werden in dieser Version mit behoben.

## Oberfläche

**Ladepunkt-Seite, Reiter Energie, Karte „PV-Überschussladen“**

- Je Anschluss eine Auswahl mit den drei Modi und je einem Satz Erklärung.
- Der gewählte Modus erscheint zusätzlich als kleines Etikett an der Anschluss-Kachel.
- Die PV-Modi sind nur wählbar, wenn PV-Überschussladen eingeschaltet und ein Referenzzähler gewählt ist (am Ladepunkt oder in seiner Gruppe). Sonst steht dort ein Hinweis, was fehlt.
- Bei der Mindestleistung steht künftig, wofür sie gilt: Schwelle für „PV-Überschuss“ und Grundleistung für „Min + PV“.
- Unterstützt eine Wallbox keine Ladeprofile, wird „PV-Überschuss“ nicht angeboten, weil sie nicht pausieren kann. Ein Hinweis erklärt das.
- Stationen, die über das Energiemanagement geregelt werden (z. B. ELMI), zeigen die Auswahl nicht.

**Gruppen-Einstellung PV-Überschussladen**

- Liste aller Anschlüsse der Gruppe mit ihrem Modus und der Schaltfläche „Für alle setzen“.

**Verhalten beim Umschalten**

- Die Änderung wirkt sofort: Für den Ladepunkt wird direkt ein Regellauf ausgelöst, statt bis zu 3 Minuten zu warten.
- Umschalten dürfen Tenant-Admins. Alle anderen sehen den Modus, können ihn aber nicht ändern.
- Jede Änderung wird mit Benutzer und Zeitpunkt festgehalten.

## Regelverhalten

| Modus | Überschuss unter Mindestleistung | Überschuss ab Mindestleistung |
|---|---|---|
| Sofortladen | volle Leistung | volle Leistung |
| PV-Überschuss | Pause (0 A, Ladevorgang bleibt offen) | lädt mit dem Überschuss |
| Min + PV | lädt mit Mindestleistung | lädt mit dem Überschuss |

- Ein Fahrzeug gilt als angeschlossen, wenn es lädt oder pausiert ist. Beide Schreibweisen des Zustands werden erkannt.
- Ein pausiertes Fahrzeug startet wieder, sobald der Überschuss reicht.
- Beim Wechsel auf Sofortladen wird die PV-Begrenzung sofort entfernt.
- Die Begrenzung wird je Anschluss gesendet. Kann eine Wallbox nur als Ganzes begrenzt werden, gilt der höhere Wert; die Oberfläche weist darauf hin.
- „Nacheinander laden“ und „Gleichmäßig“ bleiben wie heute in der Gruppen-Einstellung wählbar.
- Leistungsgrenze, Lastmanagement am Standort und Günstig-Laden bleiben unverändert und haben weiter Vorrang vor dem Lademodus.
- Ohne Verzögerung kann der Modus „PV-Überschuss“ bei wechselnder Bewölkung bei jedem Lauf (alle 3 Minuten) schalten. Die Verzögerungen sind der nächste Schritt.

## Festlegungen von mir

1. Der Modus gilt je Anschluss, nicht je Wallbox.
2. Umschalten dürfen nur Tenant-Admins.
3. Wallboxen ohne Ladeprofile bekommen nur „Sofortladen“ und „Min + PV“.

Wenn du etwas davon anders möchtest, schreib es mir vor der Freigabe.

## Technische Details

**Datenbank – Migration 0115 in `supabase/migrations` und `drizzle/migrations`, wiederholbar**

- `charge_point_connectors.charging_mode`: Prüfregel auf `immediate`, `pv_surplus_only`, `pv_priority`.
- Funktion `set_connector_charging_mode(p_connector_id, p_mode)`: prüft Tenant und Rolle, lehnt `pv_surplus_only` bei `supports_charging_profile = false` ab, schreibt einen Audit-Eintrag.
- Zugriffsregel „Admins can manage connectors“ wird durch eine Regel mit Tenant-Prüfung ersetzt; Portal-Admins behalten ihren Zugriff.

**Regler**

- Neu `supabase/functions/_shared/chargingMode.ts`: reine Rechenlogik für die Zuteilung je Modus (aus `solar-charging-scheduler/index.ts` herausgelöst), Erkennung „Fahrzeug angeschlossen“, Pause als 0 A.
- `solar-charging-scheduler`: nutzt diese Logik, sendet Profile je Anschluss, entfernt das PV-Profil für Anschlüsse auf Sofortladen und auch dann, wenn kein Anschluss mehr im PV-Modus steht. Aufruf für einen einzelnen Ladepunkt als Sofort-Lauf.
- Die Merkeinträge in `charge_point_active_profile` liegen für PV künftig je Anschluss. Heute teilt sich der PV-Regler den Eintrag am Ladepunkt mit anderen Begrenzungen und überschreibt ihn.
- Entscheidung je Lauf weiter in `solar_charging_log.decision`, ergänzt um Modus und Aktion je Anschluss.

**Oberfläche**

- Neu `src/components/charging/ChargingModeSelect.tsx` und `src/lib/chargingMode.ts` (Bezeichnungen, Verfügbarkeit je Wallbox).
- Angepasst: `ChargePointSolarChargingConfig.tsx`, `GroupSolarChargingConfig.tsx`, `ConnectorStatusGrid.tsx`, `useChargePointConnectors.tsx`.
- Texte in DE, EN, ES, NL; Handbuch (neuer Schritt), Hilfe/Version 1.65.0, CHANGELOG, RELEASE_NOTES, Roadmap, Regel in AGENTS.md.

## Tests

- Zuteilung: PV-Überschuss unter und über Mindestleistung, Min + PV unter und über Mindestleistung, gemischte Modi an einer Wallbox, nacheinander und gleichmäßig.
- Zustand: „Charging“ und „charging“, pausiertes Fahrzeug wird fortgesetzt.
- Wechsel auf Sofortladen entfernt die PV-Begrenzung.
- Datenbank: fremder Tenant, Nicht-Admin und ungültiger Modus werden abgelehnt; Tenant-Admin A kann Anschlüsse von Tenant B nicht ändern; Wallbox ohne Ladeprofile lehnt „PV-Überschuss“ ab.
- Staging: ein Durchlauf aller drei Modi mit dem Wallbox-Simulator, Kontrolle der gesendeten Befehle.
- Browser: Auswahl, Hinweise und Sperren auf Desktop und schmaler Ansicht.

## Offen nach der Umsetzung

- Ob die Wallbox des Kunden 0 A als Pause annimmt und Profile je Anschluss unterstützt, lässt sich nur an der echten Wallbox prüfen. In Staging steht dafür nur der Simulator zur Verfügung.
- Umsetzung zuerst nur in Staging.

## Optionale Ideen

- Umschalten des Modus durch den Fahrer in der Lade-App.
- Lademodus nach Zeitplan (z. B. tagsüber PV-Überschuss, nachts Sofortladen).
