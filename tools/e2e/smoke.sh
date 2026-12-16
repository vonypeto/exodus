#!/usr/bin/env bash
# End-to-end smoke test against running services (Docker Compose or Kubernetes port-forwards).
#   AUTH_URL=http://localhost:3002 ACCOUNT_URL=http://localhost:3001 tools/e2e/smoke.sh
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

pass() { echo "  ok   $*"; }
fail() { echo "  FAIL $*" >&2; exit 1; }
json() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const v=JSON.parse(s)$1;process.stdout.write(v==null?'':String(v))})"; }
# request METHOD URL [BODY] [TOKEN] -> prints "<status> <body>"
request() {
  local args=(-s -o /tmp/smoke-body -w '%{http_code}' -X "$1" "$2" -H 'content-type: application/json')
  [[ -n "${3:-}" ]] && args+=(--data "$3")
  [[ -n "${4:-}" ]] && args+=(-H "authorization: Bearer $4")
  local status; status="$(curl "${args[@]}")"
  echo "$status $(cat /tmp/smoke-body)"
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
echo "smoke test passed"
