# Rechte nur noch aus Paketen (v1.72.0)

Grundlage: Auftrag v2 vom 19.12.2026. Umsetzung zuerst nur in Staging; nach Live geht die Migration über den normalen Deploy.

## Ziel

Ob ein Tenant ein Modul sieht, ergibt sich nur noch aus vier Quellen: Basis-Paket, gültige Paketbuchung, gültige Einheiten (Ladepunkt, weitere Liegenschaft, Remote-Support) und Einzelfreischaltung. Der Modulschalter spielt für die Sichtbarkeit keine Rolle mehr.

## Geprüfter Ist-Stand (Staging, nur gelesen)

- Die heutige Rechteberechnung verlangt zusätzlich den eingeschalteten Modulschalter und behandelt Module ohne Paketzuordnung als aktiv. Beides entfällt.
- Die Oberfläche baut die Modulliste aus den gespeicherten Schalter-Zeilen. Ein gebuchtes Modul ohne Zeile würde heute fehlen.
- Die Prüfung „Modul zuerst über Freigabeweg aktivieren“ steht in drei Buchungsfunktionen: `create_license_sale`, `finalize_license_sale_options`, `finalize_license_sale_discount`. `preflight_license_sale` enthält nur die Portfolio-Prüfung.
- Der Partner-Weg schreibt beim Schalten keinen Protokolleintrag, der Portal-Weg schon.
- Bestandsschutz würde in Staging 31 Modulzeilen bei 2 Tenants betreffen. Kein Modul würde neu sichtbar, kein gebuchtes Modul hat eine fehlende Zeile, bisher gibt es keine Einzelfreischaltung.
- Irrtümlich gebuchte und stornierte Verträge enden mit dem Vortag und fallen damit von selbst heraus.
- Basismodule laut Katalog: Dashboard, Liegenschaften, Grundrisse, Dokumentation. „Auf Anfrage“: Mieterstrom, Energy Sharing, PPA On-/Off-site, Gain Sharing. Versteckt: Berichte, Automation (Gebäudeebene), Aufgabenverwaltung.

## Umsetzung

### 1. Datenbank (eine Migration, wiederholbar)

- Rechteberechnung neu: Ergebnis ist jedes Modul, das für den Tenant gespeichert ist oder aus Quelle 1–3 kommt. Sichtbar = Einzelfreischaltung oder Basis oder dauerhafte Paketbuchung oder gültige Abdeckung. „Gültig bis“ wie bisher. Berechtigungsprüfung am Anfang, Ausführungsrechte und die vom Deploy geprüften Textstellen bleiben wortgleich.
- Bestandsschutz einmalig: jede eingeschaltete, nicht gedeckte Zeile außerhalb der Basis wird Einzelfreischaltung, mit je einem Protokolleintrag. Zweiter Lauf ändert nichts und protokolliert nichts doppelt. Abschluss mit Zusammenfassung der Anzahl. Rein generisch, ohne Namen oder IDs.
- Buchungsfunktionen: „Freigabeweg“-Prüfung in den drei genannten Funktionen entfernen, Portfolio-Prüfung bleibt.
- Neue Funktion für die Einzelfreischaltung: nur kaufmännische Portal-Admins, Begründung Pflicht (mind. 5 Zeichen), Protokolleintrag mit vorher/nachher, kein Zugriff für Unangemeldete.
- Selbsttest-Funktion nur für den Server, die alles zurückrollt (wie bei der Zähler-Sichtbarkeit).

### 2. Buchen und Kündigen

- Beim Buchen werden keine Schalter mehr gesetzt, das Zurückdrehen bei Fehlern entfällt.
- Beim Kündigen wird nichts mehr abgeschaltet; die Rechte enden mit dem Vertragsende.
- Die beiden bisherigen Schalt-Funktionen (Partner und Portal) werden stillgelegt und antworten mit einem klaren Hinweis. Kein Weg ändert Rechte mehr ohne Protokoll.

### 3. Oberfläche

- Portal- und Partner-Kundendetail: alle Ein/Aus-Schalter je Modul entfallen (Ladeinfrastruktur-Karte, „Sonderfälle“, Altvertrag-Tabelle, Partner-Modulliste). Preis- und Rabattfelder bleiben.
- Neue reine Anzeige „Rechte aus Paketen“: je Modul die Quelle (Paketname, Einheit, Basis, Einzelfreischaltung) und „gültig bis“. Einzelfreischaltungen für Module „auf Anfrage“ oder versteckte Module tragen das Kennzeichen „Beta / Pilot“.
- Einzelfreischaltung: Schalter mit Pflicht-Begründung, nur für kaufmännische Portal-Admins sichtbar. Partner sehen nur die Anzeige.
- Modulliste der App kommt aus der Rechteberechnung, nicht mehr aus den Schalter-Zeilen. Bei einem Fehler bleiben nur die Basismodule.
- Handbuch in 4 Sprachen, Versionsverlauf in der Hilfe.

### 4. Tests

Die acht Fälle aus dem Auftrag als automatischer Datenbanktest gegen die Migrationsdatei selbst (Pakete + Ladepunkt bei ausgeschalteten Schaltern; Ende gestern; Ende in 10 Tagen mit „gültig bis“; ohne Paket nur Basis; Einzelfreischaltung; Supportsitzung wie der Kunde; fremder Benutzer abgelehnt; zweimal ausführen). Zusätzlich:

- Einzelfreischaltung: Partner und Tenant-Admin abgelehnt, ohne Begründung abgelehnt, ein Protokolleintrag je Änderung.
- Buchen eines Pakets bei ausgeschalteten Schaltern gelingt; Portfolio-Sperre greift weiter.
- Oberfläche: kein Modulschalter mehr, Fehlerfall zeigt nur Basis.
- In Staging: Selbsttest mit „Pakete, alle Schalter aus“ und „kein Paket, Beta-Modul ein“, danach Sichtprüfung der Anzeige im Portal- und Partner-Kundendetail.

## Entschiedene Zusatzpunkte

1. **Altverträge.** Bei Tenants ohne Paket-Abrechnung setzt die Einzelfreischaltung den alten Schalter mit. Der Dialog zeigt deutlich „Altvertrag: Modul wird ab sofort monatlich berechnet“ bzw. „… nicht mehr berechnet“. Protokolleintrag mit vorher/nachher. Bei Paket-Tenants bleibt der Schalter unberührt.
2. **Vier Server-Stellen.** Ad-hoc-Zahlung (Testlauf), Gain-Sharing-Berechnung (zwei Funktionen) und die Auswahl der Tenants für Lade-Rechnungen lesen künftig die neue Rechteberechnung. Die Abschlussmeldung beschreibt genau, wie sich die Auswahl für Lade-Rechnungen ändert (heute: Schalter „Ladeinfrastruktur“ ein; künftig: Ladeinfrastruktur sichtbar laut Rechteberechnung), damit Live vor dem Deploy darauf geprüft werden kann. Die AICONO-Monatsrechnung bleibt unverändert.
3. **Umstellung auf Paket-Abrechnung.** Die Umstellfunktion erhält Bestandsschutz-Module, solange sie nicht ausdrücklich abgewählt werden; der Paketvorschlag liest die sichtbaren Module.
4. **Tenant aus Angebot.** Geprüft: Die Umwandlung bucht heute keine Pakete, sie legt nur Schalter-Zeilen an. Sie setzt künftig für jedes Angebots-Modul, das nicht durch Basis oder ein Paket gedeckt ist, eine Einzelfreischaltung mit Protokolleintrag (`action='tenant_module.grant_from_offer'`). Schlägt das Protokollieren fehl, wird die Freischaltung nicht gesetzt. Test: Tenant aus Angebot sieht seine Angebots-Module. „Pakete direkt aus dem Angebot buchen“ kommt als offener Punkt ins Roadmap-Board.
5. **Support-Module.** Die Abrechnungsart des Supports bleibt wie sie ist und wird nicht Teil der Sichtbarkeit.

## Weitere Festlegungen

- Der Selbsttest darf nur vom Server ausgeführt werden (kein Zugriff für Unangemeldete und Angemeldete).
- Die alten Schalt-Funktionen werden außer beim Buchen und Kündigen noch an drei Stellen aufgerufen: Partner-Kundendetail, der Modul-Dialog im Portal und die dauerhafte Paketbuchung. Alle drei werden umgestellt (Anzeige statt Schalter; Paketbuchung schaltet nichts mehr). Ein Test schlägt fehl, sobald irgendeine Stelle im Code diese Funktionen noch aufruft.
- Der Freigabetest des Deploys zur Paketkorrektur wird an die neue Regel angepasst. Vor Abschluss läuft die gesamte Testsuite einschließlich `src/test/`; das Ergebnis steht in der Abschlussmeldung.
- Nichts wird nach Live ausgerollt. Umsetzung und Prüfung nur in Staging.

## Technische Details

- Migration `drizzle/migrations/0137_rights_from_packages.sql` plus byte-identische Kopie unter `supabase/migrations/`. Selbsttest als `0138` mit `REVOKE ALL … FROM PUBLIC, anon, authenticated` und `GRANT EXECUTE … TO service_role`.
- `effective_tenant_modules(p_tenant)`: Basis `0084`; Zeilenquelle `tenant_modules` UNION Quelle 1–3; `SECURITY DEFINER`, `SET search_path`, `REVOKE ALL … FROM PUBLIC, anon`, `GRANT EXECUTE … TO authenticated, service_role`; Textstellen für `package-entitlements-ready.sql` bleiben erhalten.
- Bestandsschutz: `UPDATE … SET individual_grant = true … RETURNING` in einer CTE, daraus `audit_logs` (`action='tenant_module.grant_bestandsschutz'`, `actor_email='migration-0137'`); Wiederholung findet keine Zeilen mehr. `RAISE NOTICE` am Ende.
- Neue RPC `set_tenant_module_grant(p_tenant, p_module, p_grant, p_reason)` mit `can_portal_write(auth.uid(),'commercial')`, Audit `tenant_module.individual_grant`; bestehender Trigger `guard_tenant_module_individual` bleibt.
- `supabase/functions/license-sale/index.ts`: `setModule`, `rollback` und der Abschalt-Block im Kündigen entfernt. `partner-set-tenant-module`, `portal-set-tenant-module`: Antwort 410.
- `src/hooks/useTenantModules.tsx`: Liste aus RPC-Ergebnis; `upsertModule`/`toggleModule` entfernt, neu `setIndividualGrant`. Neue Komponente `TenantRightsCard` in `SuperAdminTenantDetail.tsx` und `PartnerTenantDetail.tsx`.
- Auf `effective_tenant_modules` umgestellt: `adhoc-charge-orchestrator`, `savings-share-calculate`, `savings-share-baseline`, `send-charging-invoices`.
- `sales-convert-to-tenant`: `individual_grant` für ungedeckte Angebots-Module plus Audit. `package-book` und `src/components/super-admin/TenantModulesDialog.tsx`: keine Aufrufe der Schalt-Funktionen mehr. `set_tenant_package_billing` und `PackageBillingSwitch.tsx` gemäß Punkt 3.
- `set_tenant_module_grant` setzt bei `tenants.package_billing = false` zusätzlich `is_enabled`; Audit enthält `is_enabled` und `individual_grant` vorher/nachher.
- Anzupassen: `packageCorrectionSql.test.ts` (erwartet noch die alte Schalter-Logik), Regel zu Partner-Modulfreigaben in `AGENTS.md`.
- Unverändert: `generate-monthly-invoices`, `bill_license_sale`, Preise, ausgestellte Rechnungen, Spalte `is_enabled`, `scripts/apply-migrations.sh`, `scripts/deploy.sh`, `.github/workflows/*`.
- `CHANGELOG.md` und `docs/RELEASE_NOTES.md` ohne Kundennamen, `package.json` 1.72.0. Abschlussmeldung mit geänderten Dateien, Migrationsname und Testergebnis.
