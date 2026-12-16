#!/usr/bin/env bash
# One-command deploy to a throw-away namespace on a single-node test cluster (k3s).
#   deploy/k8s/test/deploy.sh                 every service (auth, account, report, web), then the smoke test
#   deploy/k8s/test/deploy.sh account         one service: its chart holds all its workloads
#                                             (account: app + projection + asyncevent)
#   deploy/k8s/test/deploy.sh --delete        delete the namespace (and all its data)
# Infrastructure, secrets and migrations are always applied first (idempotent).
# Needs: docker, kubectl, helm, k3s (image import), openssl. Run from the repository root.
set -euo pipefail

NS="${NS:-exodus-test}"
HERE="deploy/k8s/test"
# auth and report project account events, so they start before account (its broker routes them).
ALL_SERVICES=(auth report account web)

if [[ "${1:-}" == "--delete" ]]; then
  kubectl delete namespace "$NS" --ignore-not-found --wait
  exit 0
fi
SERVICES=("${@:-${ALL_SERVICES[@]}}")
for service in "${SERVICES[@]}"; do
  [[ " ${ALL_SERVICES[*]} " == *" $service "* ]] || { echo "unknown service: $service (expected: ${ALL_SERVICES[*]})" >&2; exit 1; }
done

echo "== images: ${SERVICES[*]} + migration"
for app in "${SERVICES[@]}"; do
  if [[ "$app" == web ]]; then
    docker build -q --target web -t exodus/web:local . >/dev/null
  else
    docker build -q --target service --build-arg APP="$app" -t "exodus/$app:local" . >/dev/null
  fi
done
docker build -q --target migration -t exodus/migration:local . >/dev/null
for image in "${SERVICES[@]}" migration; do
  docker save "exodus/$image:local" | k3s ctr -n k8s.io images import - >/dev/null
done

echo "== namespace + infrastructure"
kubectl create namespace "$NS" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n "$NS" apply -f "$HERE/infra.yaml" >/dev/null
kubectl -n "$NS" rollout status statefulset/redpanda --timeout=300s
kubectl -n "$NS" rollout status statefulset/mongodb --timeout=300s
kubectl -n "$NS" rollout status deployment/redis --timeout=120s

echo "== secrets (generated here, never committed)"
MONGO="mongodb://mongodb-0.mongodb:27017"
COMMON=(--from-literal=KAFKA_BROKERS=redpanda-0.redpanda:9092
        --from-literal=REDIS_ENDPOINT=redis:6379
        --from-literal=REDLOCK_REDIS_ENDPOINTS=redis:6379)
apply_secret() { kubectl -n "$NS" create secret generic "$@" --dry-run=client -o yaml | kubectl apply -f - >/dev/null; }
# The signing key is created once: regenerating it would invalidate every issued token.
if ! kubectl -n "$NS" get secret auth-secrets >/dev/null 2>&1; then
  KEY="$(openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 2>/dev/null)"
  apply_secret auth-secrets "${COMMON[@]}" \
    --from-literal=AUTH_MONGODB_URI="$MONGO/auth?replicaSet=rs0" \
    --from-literal=EVENT_STORE_MONGODB_URI="$MONGO/event_store?replicaSet=rs0" \
    --from-literal=AUTH_JWT_PRIVATE_KEY="$KEY" \
    --from-literal=AUTH_JWT_KEY_ID=auth-test-1
fi
# The backoffice admin password is generated once and kept (the admin is created only once).
ACCOUNT_SECRET_BEFORE="$(kubectl -n "$NS" get secret account-secrets -o jsonpath='{.metadata.resourceVersion}' 2>/dev/null || true)"
ADMIN_PASSWORD="$(kubectl -n "$NS" get secret account-secrets -o jsonpath='{.data.BOOTSTRAP_ADMIN_PASSWORD}' 2>/dev/null | base64 -d || true)"
[[ -n "$ADMIN_PASSWORD" ]] || ADMIN_PASSWORD="$(openssl rand -hex 16)"
apply_secret account-secrets "${COMMON[@]}" \
  --from-literal=ACCOUNT_MONGODB_URI="$MONGO/account?replicaSet=rs0" \
  --from-literal=EVENT_STORE_MONGODB_URI="$MONGO/event_store?replicaSet=rs0" \
  --from-literal=BOOTSTRAP_ADMIN_EMAIL=admin@exodus.local \
  --from-literal=BOOTSTRAP_ADMIN_USERNAME=admin \
  --from-literal=BOOTSTRAP_ADMIN_PASSWORD="$ADMIN_PASSWORD"
apply_secret report-secrets "${COMMON[@]}" \
  --from-literal=REPORT_MONGODB_URI="$MONGO/report?replicaSet=rs0" \
  --from-literal=EVENT_STORE_MONGODB_URI="$MONGO/event_store?replicaSet=rs0"
apply_secret migration-secrets \
  --from-literal=MIGRATION_MONGODB_URI="$MONGO/migrations?replicaSet=rs0" \
  --from-literal=AUTH_MONGODB_URI="$MONGO/auth?replicaSet=rs0" \
  --from-literal=ACCOUNT_MONGODB_URI="$MONGO/account?replicaSet=rs0" \
  --from-literal=REPORT_MONGODB_URI="$MONGO/report?replicaSet=rs0"

echo "== charts: migrations first, then ${SERVICES[*]}"
for chart in migration "${SERVICES[@]}"; do
  helm dependency build "apps/$chart/helm" >/dev/null
done
helm upgrade --install migration apps/migration/helm -n "$NS" -f "$HERE/values-test.yaml" \
  --wait --wait-for-jobs --timeout 5m
for service in "${SERVICES[@]}"; do
  helm upgrade --install "$service" "apps/$service/helm" -n "$NS" -f "$HERE/values-test.yaml" --wait --timeout 5m
done
if [[ " ${SERVICES[*]} " == *" account "* && -n "$ACCOUNT_SECRET_BEFORE" &&
      "$ACCOUNT_SECRET_BEFORE" != "$(kubectl -n "$NS" get secret account-secrets -o jsonpath='{.metadata.resourceVersion}')" ]]; then
  kubectl -n "$NS" rollout restart deployment/account deployment/account-projection deployment/account-asyncevent >/dev/null
  kubectl -n "$NS" rollout status deployment/account --timeout=180s
fi
kubectl -n "$NS" get pods

# The smoke test needs both services (register on account, sign in on auth).
if kubectl -n "$NS" get svc auth >/dev/null 2>&1 && kubectl -n "$NS" get svc account >/dev/null 2>&1; then
  echo "== smoke test through port-forwards"
  kubectl -n "$NS" port-forward svc/auth 13002:80 >/dev/null 2>&1 & AUTH_PF=$!
  kubectl -n "$NS" port-forward svc/account 13001:80 >/dev/null 2>&1 & ACCOUNT_PF=$!
  trap 'kill $AUTH_PF $ACCOUNT_PF 2>/dev/null' EXIT
  sleep 3
  EXTRA=(ADMIN_USERNAME=admin ADMIN_PASSWORD="$ADMIN_PASSWORD")
  PIDS="$AUTH_PF $ACCOUNT_PF"
  if kubectl -n "$NS" get svc report >/dev/null 2>&1; then
    kubectl -n "$NS" port-forward svc/report 13003:80 >/dev/null 2>&1 & PIDS="$PIDS $!"
    EXTRA+=(REPORT_URL=http://localhost:13003)
  fi
  if kubectl -n "$NS" get svc web >/dev/null 2>&1; then
    kubectl -n "$NS" port-forward svc/web 13000:80 >/dev/null 2>&1 & PIDS="$PIDS $!"
    EXTRA+=(WEB_URL=http://localhost:13000)
  fi
  trap 'kill $PIDS 2>/dev/null' EXIT
  sleep 2
  env "${EXTRA[@]}" AUTH_URL=http://localhost:13002 ACCOUNT_URL=http://localhost:13001 WAIT_SECONDS=60 bash tools/e2e/smoke.sh
fi
