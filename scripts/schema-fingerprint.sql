-- =============================================================================
-- Schema-Fingerabdruck für den Abgleich Staging (Lovable Cloud) <-> Live (Hetzner)
-- =============================================================================
-- NUR LESEND. Ändert nichts an Daten oder Struktur.
--
-- Erfasst im Schema "public": Tabellen (inkl. RLS-Status), Spalten, Constraints,
-- Indizes, Views, Funktionen, RLS-Policies, Trigger, Enums, Rechte (Grants)
-- sowie installierte Extensions. Partitionen und Objekte von Extensions werden
-- ausgelassen, ebenso die nur in Live vorhandene Tabelle _deploy_migrations.
--
-- BEDIENUNG: In der Zeile mit  "SELECT 'summary'::text AS mode"  den Modus wählen:
--   'summary'   -> eine Zeile je Objektart: Anzahl + Prüfsumme   (zuerst ausführen)
--   '<art>'     -> alle Objekte dieser Art einzeln, z. B. 'function', 'policy'
--   'all'       -> alles einzeln (lang; für Datei-Export auf dem Server)
--
-- Gleiche Prüfsumme in Staging und Live = diese Objektart ist identisch.
-- Spalte "hash" ist md5 der Definition; Rollennamen der Grantoren sind entfernt,
-- weil sie sich zwischen Lovable Cloud und self-hosted unterscheiden.
-- =============================================================================

WITH params AS (
  SELECT 'summary'::text AS mode
),
ext_objs AS (
  SELECT objid FROM pg_depend WHERE deptype = 'e'
),
tbl AS (
  SELECT c.oid, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.relacl
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND NOT c.relispartition
    AND c.relname <> '_deploy_migrations'
    AND c.oid NOT IN (SELECT objid FROM ext_objs)
),
objs AS (
  -- Tabellen
  SELECT 'table'::text AS kind, t.relname::text AS name,
         concat_ws('|', t.relkind::text, 'rls=' || t.relrowsecurity, 'force=' || t.relforcerowsecurity) AS def
  FROM tbl t

  UNION ALL
  -- Spalten (sortiert nach Name, nicht Position: Reihenfolge darf abweichen)
  SELECT 'column', t.relname || '.' || a.attname,
         concat_ws('|', format_type(a.atttypid, a.atttypmod),
                   CASE WHEN a.attnotnull THEN 'not null' END,
                   pg_get_expr(d.adbin, d.adrelid),
                   NULLIF(a.attgenerated::text, ''),
                   NULLIF(a.attidentity::text, ''))
  FROM tbl t
  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
  LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum

  UNION ALL
  -- Constraints (PK, FK, UNIQUE, CHECK, EXCLUDE)
  SELECT 'constraint', t.relname || '.' || co.conname, pg_get_constraintdef(co.oid)
  FROM tbl t
  JOIN pg_constraint co ON co.conrelid = t.oid

  UNION ALL
  -- Indizes (nur auf Haupttabellen, nicht auf Partitionen)
  SELECT 'index', i.relname::text, pg_get_indexdef(i.oid)
  FROM tbl t
  JOIN pg_index x ON x.indrelid = t.oid
  JOIN pg_class i ON i.oid = x.indexrelid

  UNION ALL
  -- Views und Materialized Views
  SELECT 'view', c.relname::text, c.relkind::text || '|' || pg_get_viewdef(c.oid, true)
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
    AND c.oid NOT IN (SELECT objid FROM ext_objs)

  UNION ALL
  -- Funktionen und Prozeduren (ohne Aggregate und ohne Extension-Funktionen)
  SELECT 'function', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         pg_get_functiondef(p.oid)
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p')
    AND p.oid NOT IN (SELECT objid FROM ext_objs)

  UNION ALL
  -- RLS-Policies
  SELECT 'policy', pol.tablename || '.' || pol.policyname,
         concat_ws('|', pol.permissive, pol.cmd,
                   array_to_string(ARRAY(SELECT unnest(pol.roles) ORDER BY 1), ','),
                   'using=' || pol.qual, 'check=' || pol.with_check)
  FROM pg_policies pol
  WHERE pol.schemaname = 'public'

  UNION ALL
  -- Trigger (ohne interne FK-Trigger, ohne Trigger auf Partitionen)
  SELECT 'trigger', t.relname || '.' || tg.tgname,
         tg.tgenabled::text || '|' || pg_get_triggerdef(tg.oid)
  FROM tbl t
  JOIN pg_trigger tg ON tg.tgrelid = t.oid AND NOT tg.tgisinternal

  UNION ALL
  -- Enums mit Werten in Reihenfolge
  SELECT 'enum', ty.typname::text,
         string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder)
  FROM pg_type ty
  JOIN pg_namespace n ON n.oid = ty.typnamespace
  JOIN pg_enum e ON e.enumtypid = ty.oid
  WHERE n.nspname = 'public'
  GROUP BY ty.typname

  UNION ALL
  -- Rechte auf Tabellen (Grantor entfernt, sortiert)
  SELECT 'grant_table', t.relname::text,
         array_to_string(ARRAY(
           SELECT regexp_replace(acl::text, '/.*$', '')
           FROM unnest(t.relacl) AS acl ORDER BY 1), ',')
  FROM tbl t

  UNION ALL
  -- Rechte auf Funktionen (wichtig für SECURITY DEFINER / RPC-Freigaben)
  SELECT 'grant_function', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         COALESCE(array_to_string(ARRAY(
           SELECT regexp_replace(acl::text, '/.*$', '')
           FROM unnest(p.proacl) AS acl ORDER BY 1), ','), '<default>')
         || '|secdef=' || p.prosecdef
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p')
    AND p.oid NOT IN (SELECT objid FROM ext_objs)

  UNION ALL
  -- Extensions (Versionsunterschiede sind nur ein Hinweis, kein Fehler)
  SELECT 'extension', x.extname::text, x.extversion
  FROM pg_extension x

  UNION ALL
  -- Postgres-Hauptversion: weicht sie ab, können Funktions-/View-Texte
  -- rein formal abweichen. Dann die Detailliste vergleichen.
  SELECT 'postgres', 'major_version', split_part(current_setting('server_version'), '.', 1)
)
SELECT o.kind, '*' AS name,
       CASE WHEN o.kind = 'postgres' THEN max(o.def) ELSE count(*)::text END AS info,
       md5(string_agg(o.name || '=' || md5(COALESCE(o.def, '')), E'\n' ORDER BY o.name)) AS hash
FROM objs o, params p
WHERE p.mode = 'summary'
GROUP BY o.kind

UNION ALL

SELECT o.kind, o.name, '' AS info, md5(COALESCE(o.def, '')) AS hash
FROM objs o, params p
WHERE p.mode = 'all' OR p.mode = o.kind

ORDER BY 1, 2;
