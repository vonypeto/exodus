#!/usr/bin/env bash
# End-to-end smoke test against running services (Docker Compose or Kubernetes port-forwards).
#   AUTH_URL=http://localhost:3002 ACCOUNT_URL=http://localhost:3001 tools/e2e/smoke.sh
#   WEB_URL=http://localhost:3000 also checks the web app and its /api/* forwarding.
#   ADMIN_PASSWORD=… (ADMIN_USERNAME, default admin) also checks backoffice CRUD; with
#   REPORT_URL=http://localhost:3003 also the audit log and the account summary.
# Proves the whole chain: register (account aggregate) -> MemberAccountCreated (event store,
# Kafka) -> auth's account projection -> login works, plus /accounts/me, refresh and roles.
# Needs: curl and node (for JSON). Exits non-zero on the first failed check.
set -euo pipefail

AUTH_URL="${AUTH_URL:-http://localhost:3002}"
ACCOUNT_URL="${ACCOUNT_URL:-http://localhost:3001}"
WAIT_SECONDS="${WAIT_SECONDS:-30}"
SUFFIX="$(date +%s)$RANDOM"
EMAIL="smoke.$SUFFIX@example.com"
USERNAME="smoke_$SUFFIX"
PASSWORD="smoke-test-password-$SUFFIX"
BODY="$(mktemp)"; trap 'rm -f "$BODY"' EXIT

pass() { echo "  ok   $*"; }
fail() { echo "  FAIL $*" >&2; exit 1; }
json() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const v=JSON.parse(s)$1;process.stdout.write(v==null?'':String(v))})"; }
# request METHOD URL [BODY] [TOKEN] -> prints "<status> <body>"
request() {
  : > "$BODY"
  local args=(-s -o "$BODY" -w '%{http_code}' -X "$1" "$2" -H 'content-type: application/json')
  [[ -n "${3:-}" ]] && args+=(--data "$3")
  [[ -n "${4:-}" ]] && args+=(-H "authorization: Bearer $4")
  local status; status="$(curl "${args[@]}")"
  echo "$status $(cat "$BODY")"
}
expect() { # expect STATUS "<status> <body>" LABEL
  [[ "${2%% *}" == "$1" ]] && pass "$3 -> $1" || fail "$3: expected $1, got ${2:0:300}"
}

echo "auth=$AUTH_URL account=$ACCOUNT_URL"
expect 200 "$(request GET "$AUTH_URL/health")" "auth health"
expect 200 "$(request GET "$ACCOUNT_URL/health")" "account health"
jwks="$(request GET "$AUTH_URL/.well-known/jwks.json")"; expect 200 "$jwks" "JWKS"
[[ "$(echo "${jwks#* }" | json '.keys[0].alg')" == "ES256" ]] && pass "JWKS key is ES256" || fail "JWKS key"

expect 201 "$(request POST "$ACCOUNT_URL/accounts/register" "{\"email\":\"$EMAIL\",\"username\":\"$USERNAME\",\"password\":\"$PASSWORD\"}")" "register (account)"
expect 409 "$(request POST "$ACCOUNT_URL/accounts/register" "{\"email\":\"$EMAIL\",\"username\":\"other_$SUFFIX\",\"password\":\"$PASSWORD\"}")" "register a taken email"

# Auth learns about the member from its account projection (eventually consistent).
for ((i = 0; i < WAIT_SECONDS; i++)); do
  login="$(request POST "$AUTH_URL/auth/login" "{\"identifier\":\"$USERNAME\",\"password\":\"$PASSWORD\"}")"
  [[ "${login%% *}" == "200" ]] && break
  sleep 1
done
expect 200 "$login" "login after ${i}s (event store -> Kafka -> auth projection)"
access="$(echo "${login#* }" | json '.accessToken')"
refresh="$(echo "${login#* }" | json '.refreshToken')"

expect 200 "$(request GET "$AUTH_URL/auth/me" "" "$access")" "auth /me"
me="$(request GET "$ACCOUNT_URL/accounts/me" "" "$access")"; expect 200 "$me" "account /accounts/me"
[[ "$(echo "${me#* }" | json '.email')" == "$EMAIL" ]] && pass "account email matches" || fail "account email: ${me:0:300}"
expect 401 "$(request POST "$AUTH_URL/auth/login" "{\"identifier\":\"$USERNAME\",\"password\":\"wrong-password-123\"}")" "login with a wrong password"
rotated="$(request POST "$AUTH_URL/auth/refresh" "{\"refreshToken\":\"$refresh\"}")"; expect 200 "$rotated" "refresh"
expect 401 "$(request POST "$AUTH_URL/auth/refresh" "{\"refreshToken\":\"$refresh\"}")" "reusing the old refresh token"
expect 401 "$(request GET "$ACCOUNT_URL/accounts/me")" "account without a token"
expect 403 "$(request GET "$ACCOUNT_URL/accounts" "" "$access")" "member listing accounts (admin only)"

# Backoffice (needs the predefined admin): CRUD on accounts, then the audit log and reports.
if [[ -n "${ADMIN_PASSWORD:-}" ]]; then
  for ((i = 0; i < WAIT_SECONDS; i++)); do
    admin_login="$(request POST "$AUTH_URL/auth/login" "{\"identifier\":\"${ADMIN_USERNAME:-admin}\",\"password\":\"$ADMIN_PASSWORD\"}")"
    [[ "${admin_login%% *}" == "200" ]] && break
    sleep 1
  done
  expect 200 "$admin_login" "backoffice admin login (predefined)"
  admin="$(echo "${admin_login#* }" | json '.accessToken')"

  # The report totals before this run's changes (they also count earlier runs).
  if [[ -n "${REPORT_URL:-}" ]]; then
    before="$(request GET "$REPORT_URL/reports/accounts/summary?days=7" "" "$admin")"; expect 200 "$before" "account summary before"
    base_total="$(echo "${before#* }" | json '.total')"
    base_deleted="$(echo "${before#* }" | json '.byStatus.DELETED')"; base_deleted="${base_deleted:-0}"
  fi

  created="$(request POST "$ACCOUNT_URL/accounts" "{\"email\":\"crud.$SUFFIX@example.com\",\"username\":\"crud_$SUFFIX\",\"password\":\"$PASSWORD\"}" "$admin")"
  expect 201 "$created" "admin creates an account"
  crud_id="$(echo "${created#* }" | json '.id')"
  expect 200 "$(request GET "$ACCOUNT_URL/accounts?first=5" "" "$admin")" "admin lists accounts"
  updated="$(request PATCH "$ACCOUNT_URL/accounts/$crud_id" '{"firstName":"Ada"}' "$admin")"; expect 200 "$updated" "admin updates an account"
  [[ "$(echo "${updated#* }" | json '.firstName')" == "Ada" ]] && pass "update applied" || fail "update: ${updated:0:300}"
  deleted="$(request DELETE "$ACCOUNT_URL/accounts/$crud_id" "" "$admin")"; expect 200 "$deleted" "admin deletes an account"
  [[ "$(echo "${deleted#* }" | json '.status')" == "DELETED" ]] && pass "account status is DELETED" || fail "delete: ${deleted:0:300}"

  if [[ -n "${REPORT_URL:-}" ]]; then
    expect 200 "$(request GET "$REPORT_URL/health")" "report health"
    expect 403 "$(request GET "$REPORT_URL/reports/accounts/summary" "" "$access")" "member reading reports (admin only)"
    # The audit log (async event) and the report read model (projection) are eventually consistent.
    for ((i = 0; i < WAIT_SECONDS; i++)); do
      audit="$(request GET "$REPORT_URL/reports/audit?first=50" "" "$admin")"
      [[ "$audit" == *'"account.deleted"'* && "$audit" == *"$crud_id"* ]] && break
      sleep 1
    done
    expect 200 "$audit" "audit log"
    for action in account.created account.updated account.deleted; do
      [[ "$audit" == *"\"action\":\"$action\""* ]] && pass "audit has $action" || fail "audit missing $action: ${audit:0:400}"
    done
    # This run created one account and deleted it: total and DELETED both go up by at least one.
    for ((i = 0; i < WAIT_SECONDS; i++)); do
      summary="$(request GET "$REPORT_URL/reports/accounts/summary?days=7" "" "$admin")"
      total="$(echo "${summary#* }" | json '.total')"; deleted_count="$(echo "${summary#* }" | json '.byStatus.DELETED')"
      (( ${total:-0} > base_total && ${deleted_count:-0} > base_deleted )) && break
      sleep 1
    done
    expect 200 "$summary" "account summary (aggregation)"
    (( ${total:-0} > base_total && ${deleted_count:-0} > base_deleted )) \
      && pass "summary counts this run (total $base_total -> $total, deleted $base_deleted -> $deleted_count)" \
      || fail "summary did not count this run's account: before ${before:0:200} after ${summary:0:200}"
  fi
fi

if [[ -n "${WEB_URL:-}" ]]; then
  page="$(curl -s -w ' %{http_code}' "$WEB_URL/")"; [[ "$page" == *'<div id="root">'*' 200' ]] && pass "web page -> 200" || fail "web page: ${page: -200}"
  expect 200 "$(request GET "$WEB_URL/config.json")" "web runtime config"
  expect 200 "$(request GET "$WEB_URL/api/account/accounts/me" "" "$access")" "account API through the web origin"
  expect 200 "$(request POST "$WEB_URL/api/auth/auth/login" "{\"identifier\":\"$USERNAME\",\"password\":\"$PASSWORD\"}")" "login through the web origin"
  if [[ -n "${admin:-}" && -n "${REPORT_URL:-}" ]]; then
    expect 200 "$(request GET "$WEB_URL/api/report/reports/accounts/summary" "" "$admin")" "report API through the web origin"
  fi
fi
echo "smoke test passed"
