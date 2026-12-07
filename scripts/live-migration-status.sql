-- =============================================================================
-- Migrationsstand in Live (Hetzner): welche Migrationen sind als eingespielt
-- vermerkt? NUR LESEND.
-- Tabelle public._deploy_migrations wird von scripts/apply-migrations.sh geführt.
-- Drizzle-Einträge haben (ab der Staging-Fassung des Skripts) das Präfix "drizzle/".
-- =============================================================================

-- 1) Überblick
SELECT 'gesamt'                           AS was, count(*)::text AS wert FROM public._deploy_migrations
UNION ALL
SELECT 'davon drizzle/',                  count(*)::text FROM public._deploy_migrations WHERE filename LIKE 'drizzle/%'
UNION ALL
SELECT 'davon nummeriert ohne Präfix',    count(*)::text FROM public._deploy_migrations WHERE filename ~ '^[0-9]{4}_'
UNION ALL
SELECT 'neueste supabase-Migration',      max(filename)  FROM public._deploy_migrations WHERE filename ~ '^[0-9]{14}_'
UNION ALL
SELECT 'zuletzt eingetragen am',          to_char(max(applied_at) AT TIME ZONE 'Europe/Berlin', 'DD.MM.YYYY HH24:MI') FROM public._deploy_migrations;

-- 2) Alle Einträge, die nicht zum alten supabase/migrations-Schema passen
--    (Drizzle oder Sonderfälle), mit Zeitpunkt
SELECT filename, to_char(applied_at AT TIME ZONE 'Europe/Berlin', 'DD.MM.YYYY HH24:MI') AS eingespielt
FROM public._deploy_migrations
WHERE filename !~ '^[0-9]{14}_'
ORDER BY filename;
