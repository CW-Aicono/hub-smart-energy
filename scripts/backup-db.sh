#!/usr/bin/env bash
# =============================================================================
# Datenbank-Backup Live (Hetzner) -> lokal + verschlüsselt auf die Storage Box
# =============================================================================
# Aufruf:  scripts/backup-db.sh [daily|pre-deploy|manual]
#
# Ablauf:
#   1. Prüft freien Speicher (bricht ab, statt die Platte vollzuschreiben).
#   2. pg_dump im komprimierten Custom-Format + Rollen (pg_dumpall --globals-only)
#      + Zeilenzahlen ausgewählter Tabellen als Prüfliste für den Restore-Test.
#   3. Prüft, ob der Dump lesbar ist (pg_restore --list).
#   4. Lädt alles mit restic verschlüsselt auf die Storage Box (wenn
#      /etc/aicono/backup.env vorhanden ist) und räumt dort nach Plan auf:
#      daily: 7 tägliche, 4 wöchentliche, 6 monatliche; pre-deploy: letzte 10.
#   5. Behält lokal nur die letzten BACKUP_KEEP_LOCAL Sicherungen (Standard 3).
#
# Konfiguration: /etc/aicono/backup.env (siehe docs/BACKUP.md). Ohne diese Datei
# wird nur lokal gesichert; "daily" gilt dann als Fehler, "pre-deploy" nicht.
# =============================================================================
set -euo pipefail

TAG="${1:-manual}"
case "$TAG" in daily|pre-deploy|manual) ;; *) echo "Unbekannter Typ: $TAG" >&2; exit 2;; esac

ENV_FILE="${BACKUP_ENV_FILE:-/etc/aicono/backup.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi

REPO_ROOT="${REPO_ROOT:-/opt/hub-smart-energy}"
LOCAL_DIR="${BACKUP_LOCAL_DIR:-${REPO_ROOT}/backups}"
KEEP_LOCAL="${BACKUP_KEEP_LOCAL:-3}"
DB_CONTAINER="${DB_CONTAINER:-supabase-db}"
DB_USER="${DB_USER:-supabase_admin}"
DB_NAME="${DB_NAME:-postgres}"
DOCKER="${DOCKER:-docker}"
LOCK_FILE="${BACKUP_LOCK_FILE:-/var/lock/aicono-backup.lock}"
# Zusätzliche Pfade für die Storage Box, durch Leerzeichen getrennt
# (z. B. Server-.env und hochgeladene Dateien). Nicht vorhandene werden übersprungen.
EXTRA_PATHS="${BACKUP_EXTRA_PATHS:-${REPO_ROOT}/supabase-docker/.env ${REPO_ROOT}/supabase-docker/volumes/storage}"

log() { printf '[backup %s] %s\n' "$(date '+%d.%m.%Y %H:%M:%S')" "$*"; }

ping() {
  [ -n "${BACKUP_HEALTHCHECK_URL:-}" ] || return 0
  curl -fsS -m 10 --retry 3 "${BACKUP_HEALTHCHECK_URL}${1:-}" > /dev/null 2>&1 || true
}

on_error() {
  local rc=$?
  log "FEHLER (Exit $rc) - Backup unvollständig."
  rm -f "${LOCAL_DIR}"/*.part 2>/dev/null || true
  [ "$TAG" = "daily" ] && ping /fail
  exit "$rc"
}
trap on_error ERR

exec 9> "$LOCK_FILE"
if ! flock -n 9; then
  log "Ein anderes Backup läuft noch - breche ab."
  exit 1
fi

[ "$TAG" = "daily" ] && ping /start

psql_q() { $DOCKER exec -i "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -At -v ON_ERROR_STOP=1 -c "$1"; }

mkdir -p "$LOCAL_DIR"
chmod 700 "$LOCAL_DIR"

# --- 1. Platz prüfen ---------------------------------------------------------
db_bytes="$(psql_q "SELECT pg_database_size(current_database())")"
free_bytes="$(df -B1 --output=avail "$LOCAL_DIR" | tail -1 | tr -d ' ')"
# Der komprimierte Dump ist erfahrungsgemäß deutlich kleiner als die Datenbank;
# wir verlangen trotzdem freien Platz in Höhe der vollen Datenbankgröße + 2 GB.
need_bytes=$(( db_bytes + 2 * 1024 * 1024 * 1024 ))
log "Datenbank: $(( db_bytes / 1024 / 1024 )) MB, frei: $(( free_bytes / 1024 / 1024 )) MB"
if [ "$free_bytes" -lt "$need_bytes" ]; then
  log "FEHLER: Zu wenig freier Speicher für ein sicheres Backup. Abbruch, um die Platte nicht zu füllen."
  false
fi

# --- 2. Dump ----------------------------------------------------------------
TS="$(date +%Y%m%d-%H%M%S)"
BASE="${LOCAL_DIR}/${TS}-${TAG}"

log "Dump der Datenbank '${DB_NAME}'"
$DOCKER exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc -Z 6 > "${BASE}.dump.part"

log "Rollen und Rechte (globals)"
$DOCKER exec "$DB_CONTAINER" pg_dumpall -U "$DB_USER" --globals-only | gzip -6 > "${BASE}-globals.sql.gz.part"

log "Prüfliste (Tabellenanzahl und Zeilen kleiner Stammtabellen)"
psql_q "
  SELECT 'public_tables=' || count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relispartition;
" > "${BASE}-manifest.txt.part"
for t in tenants locations meters profiles user_roles charge_points; do
  if [ "$(psql_q "SELECT to_regclass('public.${t}') IS NOT NULL")" = "t" ]; then
    echo "rows.${t}=$(psql_q "SELECT count(*) FROM public.${t}")" >> "${BASE}-manifest.txt.part"
  fi
done
echo "source_version=$(psql_q "SHOW server_version")" >> "${BASE}-manifest.txt.part"

# --- 3. Lesbarkeit prüfen ----------------------------------------------------
if ! $DOCKER exec -i "$DB_CONTAINER" pg_restore --list < "${BASE}.dump.part" > /dev/null; then
  log "FEHLER: Dump ist nicht lesbar."
  false
fi
for f in "${BASE}.dump" "${BASE}-globals.sql.gz" "${BASE}-manifest.txt"; do mv "${f}.part" "$f"; done
chmod 600 "${BASE}".dump "${BASE}"-globals.sql.gz "${BASE}"-manifest.txt
log "Lokal gesichert: ${BASE}.dump ($(du -h "${BASE}.dump" | cut -f1))"

# --- 4. Storage Box ------------------------------------------------------------
if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  paths=("${BASE}.dump" "${BASE}-globals.sql.gz" "${BASE}-manifest.txt")
  for p in $EXTRA_PATHS; do [ -e "$p" ] && paths+=("$p"); done
  log "Upload zur Storage Box (restic, verschlüsselt)"
  restic backup --quiet --host aicono-live --tag "$TAG" "${paths[@]}"
  case "$TAG" in
    daily)
      restic forget --quiet --host aicono-live --tag daily --group-by host,tags \
        --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune ;;
    pre-deploy)
      restic forget --quiet --host aicono-live --tag pre-deploy --group-by host,tags \
        --keep-last 10 --prune ;;
  esac
  log "Storage Box: OK"
else
  if [ "$TAG" = "daily" ]; then
    log "FEHLER: Keine Storage Box eingerichtet (${ENV_FILE} fehlt oder RESTIC_REPOSITORY leer)."
    false
  fi
  log "WARNUNG: Keine Storage Box eingerichtet - nur lokal gesichert."
fi

# --- 5. Lokal aufräumen --------------------------------------------------------
mapfile -t old < <(ls -1t "${LOCAL_DIR}"/*.dump 2>/dev/null | tail -n +"$(( KEEP_LOCAL + 1 ))")
for d in "${old[@]}"; do
  rm -f "$d" "${d%.dump}-globals.sql.gz" "${d%.dump}-manifest.txt"
done
# Alte unkomprimierte pg_dumpall-Dateien des früheren deploy.sh (eine behalten)
mapfile -t legacy < <(ls -1t "${LOCAL_DIR}"/*.sql 2>/dev/null | tail -n +2)
[ "${#legacy[@]}" -gt 0 ] && rm -f "${legacy[@]}" && log "${#legacy[@]} alte unkomprimierte Dumps entfernt"

[ "$TAG" = "daily" ] && ping
log "Fertig."
