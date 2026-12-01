#!/usr/bin/env bash
# AAQUA Production User Login Audit Script
# Displays all registered production users, partitioned into who has logged in vs who has not logged in yet.
#
# Usage (on the production host, e.g. AWS aaqua-host):
#   bash /opt/aaqua/qa-test-gen/scripts/audit-prod-logins.sh
# Or with docker exec:
#   docker exec -i aaqua-postgres psql -U aaqua -d aaqua_security -f <(cat scripts/audit-prod-logins.sh)

set -euo pipefail

PG_CONTAINER="${PG_CONTAINER:-aaqua-postgres}"
PG_USER="${PG_USER:-aaqua}"
PG_DB="${PG_DB:-aaqua_security}"

echo "================================================================================"
echo "          AAQUA PLATFORM — PRODUCTION USER LOGIN AUDIT REPORT"
echo "================================================================================"
echo "Timestamp: $(date -u)"
echo ""

# Query summary counts
echo "--- [1] SUMMARY METRICS ---"
sudo docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -c "
SELECT 
    COUNT(DISTINCT k.id) AS total_registered_users,
    COUNT(DISTINCT CASE WHEN a.id IS NOT NULL THEN k.id END) AS logged_in_users,
    COUNT(DISTINCT CASE WHEN a.id IS NULL THEN k.id END) AS not_logged_in_yet
FROM keycloak.user_entity k
LEFT JOIN public.user_activity a 
    ON LOWER(k.email) = LOWER(a.email) OR LOWER(k.username) = LOWER(a.username)
WHERE k.username != 'superadmin';
"

echo ""
echo "--- [2] USERS WHO HAVE LOGGED IN (ACTIVE) ---"
sudo docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -c "
SELECT 
    k.username,
    k.email,
    COALESCE(k.first_name || ' ' || k.last_name, k.first_name, k.username) AS full_name,
    COUNT(a.id) AS total_operations,
    MIN(a.created_at) AS first_login_timestamp,
    MAX(a.created_at) AS last_active_timestamp
FROM keycloak.user_entity k
INNER JOIN public.user_activity a 
    ON LOWER(k.email) = LOWER(a.email) OR LOWER(k.username) = LOWER(a.username)
WHERE k.username != 'superadmin'
GROUP BY k.username, k.email, k.first_name, k.last_name
ORDER BY last_active_timestamp DESC;
"

echo ""
echo "--- [3] USERS WHO HAVE NOT LOGGED IN YET (PENDING FIRST LOGIN) ---"
sudo docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -c "
SELECT 
    k.username,
    k.email,
    COALESCE(k.first_name || ' ' || k.last_name, k.first_name, k.username) AS full_name,
    k.enabled,
    k.email_verified,
    'PENDING_FIRST_LOGIN' AS status
FROM keycloak.user_entity k
LEFT JOIN public.user_activity a 
    ON LOWER(k.email) = LOWER(a.email) OR LOWER(k.username) = LOWER(a.username)
WHERE k.username != 'superadmin' AND a.id IS NULL
ORDER BY k.username ASC;
"

echo ""
echo "================================================================================"
echo "Report complete."

