#!/bin/sh
set -eu
proof=$(mktemp -d /tmp/siteproof-phase3.XXXXXX)
port=55493
export PGHOST="$proof" PGPORT="$port" PGDATABASE=postgres
trap 'pg_ctl -D "$proof/db" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$proof"' EXIT
initdb --no-sync --auth=trust -D "$proof/db" >"$proof/init.log"
pg_ctl -D "$proof/db" -l "$proof/postgres.log" -o "-k $proof -c listen_addresses='' -p $port" -w start >/dev/null
sql() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
sql -f tests/sql/manual-setup.sql
sql -f supabase/migrations/20261203000100_auth_context.sql
sql -1 -f supabase/phase2-demo.sql
sql -f supabase/migrations/20261203000200_manual_workflow.sql
sql -f supabase/migrations/20261203000300_report_media.sql
sql -f supabase/migrations/20261203000400_report_ai.sql
sql -f supabase/migrations/20261204000100_dashboard.sql
sql -f tests/sql/dashboard.sql >"$proof/dashboard.log"
echo 'PASS: dashboard counts, Kolkata boundaries, scoped grants and quota rollback'
sql -f tests/sql/manual-prime.sql >"$proof/prime.log"
sql -f tests/sql/manual-confirm.sql >"$proof/confirm-a.log" &
first=$!
sql -f tests/sql/manual-confirm.sql >"$proof/confirm-b.log" &
second=$!
wait "$first"
wait "$second"
cmp "$proof/confirm-a.log" "$proof/confirm-b.log"
sql -f tests/sql/manual-lifecycle.sql >"$proof/lifecycle.log"
target=$(sql -At -f tests/sql/ai-prime.sql)
sql -At -v target="$target" -f tests/sql/ai-claim.sql >"$proof/ai-a.log" &
first=$!
sql -At -v target="$target" -f tests/sql/ai-claim.sql >"$proof/ai-b.log" &
second=$!
wait "$first"
wait "$second"
[ "$(sort "$proof/ai-a.log" "$proof/ai-b.log")" = "$(printf 'extracting\nrunning')" ]
sql -v target="$target" -f tests/sql/report-ai.sql >"$proof/ai.log"
echo 'PASS: concurrent AI claims, stage leases, retry, tenant scope and atomic manual fallback'
sql -f tests/sql/report-media.sql >"$proof/report-media.log"
echo 'PASS: report media, interrupted uploads, replay, scoped access and finalisation'
echo 'PASS: concurrent confirmation, replay, scoped lifecycle, audit rollback, private storage policy and work cycles'
