#!/usr/bin/env bash
# Throwaway Supabase for the browser tests: real Postgres + GoTrue + PostgREST in Docker, this repo's
# migrations, one made-up user with
# made-up data (seed.sql). Nothing in it is real and nothing outlives `down`.
#
#   smoke/stack.sh up     start it, apply every migration, create and fill the test user, write .env.smoke
#   smoke/stack.sh types  write the schema's TypeScript types from the running stack (npm run types)
#   smoke/stack.sh down   stop it and delete its data
#
# Needs Docker and the Supabase CLI. See docs/smoke-testing.md.
set -euo pipefail

WEB="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(dirname "$WEB")"
ENV_FILE="$WEB/.env.smoke"
PROJECT="mr-bridge-smoke"
DB="supabase_db_$PROJECT"
WORKDIR="${TMPDIR:-/tmp}/$PROJECT"
export SUPABASE_TELEMETRY_DISABLED=1

down() {
  if [ -d "$WORKDIR/supabase" ]; then
    supabase stop --no-backup --workdir "$WORKDIR"
    rm -r "$WORKDIR"
  fi
  rm -f "$ENV_FILE"
}

# psql inside the database container, as the role in $1.
sql() {
  local role="$1"
  shift
  docker exec -i -e PGPASSWORD=postgres -e PGOPTIONS='-c client_min_messages=warning' "$DB" \
    psql -h 127.0.0.1 -U "$role" -d postgres -q -v ON_ERROR_STOP=1 "$@"
}

up() {
  down
  # A directory of its own, with the repo's config but not its migrations: the CLI applies those as
  # `postgres`, and the ones that change supabase_admin's grants need supabase_admin.
  mkdir -p "$WORKDIR/supabase"
  sed "s/^project_id = .*/project_id = \"$PROJECT\"/" "$REPO/supabase/config.toml" \
    > "$WORKDIR/supabase/config.toml"
  supabase start --workdir "$WORKDIR" \
    -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor \
    > "$WORKDIR/start.log" 2>&1 || {
    # The log ends with the stack's keys only when the start succeeded.
    tail -40 "$WORKDIR/start.log" >&2
    exit 1
  }

  # GoTrue opens new database connections for most requests, and the suite makes thousands of them, so
  # it runs out of local ports in about a minute and answers 500. Let it reuse the closed ones.
  docker run --rm --privileged --network "container:supabase_auth_$PROJECT" --entrypoint sysctl \
    "$(docker inspect -f '{{.Config.Image}}' "$DB")" -qw net.ipv4.tcp_tw_reuse=1

  local file role
  for file in "$REPO"/supabase/migrations/*.sql; do
    role=postgres
    if grep -q -- '-U supabase_admin' "$file"; then role=supabase_admin; fi
    sql "$role" < "$file" > /dev/null || {
      echo "migration failed: $(basename "$file") (as $role)" >&2
      exit 1
    }
  done
  sql postgres < "$REPO/supabase/invariants.sql"
  sql postgres -c "notify pgrst, 'reload schema'"

  local API_URL ANON_KEY SERVICE_ROLE_KEY email password user_id
  eval "$(supabase status --workdir "$WORKDIR" -o env 2> /dev/null |
    grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
  email="smoke@mr-bridge.test"
  password="$(openssl rand -hex 16)"
  user_id="$(curl -fsS "$API_URL/auth/v1/admin/users" \
    -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$password\",\"email_confirm\":true}" |
    node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8")).id')"

  sql postgres -v uid="$user_id" < "$WEB/smoke/seed.sql" > /dev/null

  cat > "$ENV_FILE" << ENV
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
APP_URL=http://localhost:3000
OWNER_USER_ID=$user_id
ENCRYPTION_KEY=$(openssl rand -hex 32)
USER_TIMEZONE=America/Los_Angeles
GOOGLE_CLIENT_ID=smoke-placeholder
GOOGLE_CLIENT_SECRET=smoke-placeholder
SMOKE_TEST_EMAIL=$email
SMOKE_TEST_PASSWORD=$password
ENV
  echo "smoke stack ready at $API_URL; settings written to ${ENV_FILE#"$REPO"/}"
}

# The types come from the database the migrations build, so they cannot describe a column that no
# migration creates. Written to a temporary file first: a failure must not leave a half-written one.
types() {
  local out="$WEB/src/lib/supabase/database.types.ts" tmp
  tmp="$(mktemp)"
  supabase gen types typescript --local --schema public --workdir "$WORKDIR" > "$tmp"
  grep -q 'export type Database' "$tmp"
  {
    echo "// Generated from supabase/migrations by \`npm run types\`. Do not edit."
    cat "$tmp"
  } > "$out"
  rm "$tmp"
}

case "${1:-}" in
  up | down | types) "$1" ;;
  *)
    echo "usage: $0 up|types|down" >&2
    exit 2
    ;;
esac
