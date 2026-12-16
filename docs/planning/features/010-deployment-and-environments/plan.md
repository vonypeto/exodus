# 010 — Deployment and environments: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

One multi-stage `Dockerfile` builds every image; Docker Compose runs the stack locally with per-service
profiles; one Helm chart per service (on a shared library chart) holds one Deployment per process mode
([ADR 0001](../../../adr/0001-monorepo-and-service-modes.md)) and picks its environment block with
`--set environment=<env>`. Nx `deploy:helm` targets deploy the migration chart first. GitHub workflows for
CI, development, release, staging and production are written but manual-only, with cloud steps commented
out. Guides: [getting-started.md](../../../guides/getting-started.md),
[environments.md](../../../guides/environments.md), [releasing.md](../../../guides/releasing.md),
[deploy-aws.md](../../../guides/deploy-aws.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Images (`service`, `web`, `migration` targets) | `Dockerfile` | new |
| Local stack, profiles `services`, `auth`, `account`, `report`, `tools` | `docker-compose.yml`; scripts `docker:up*`, `infra:up` in `package.json` | new |
| Service charts | `apps/{auth,account,report,web,migration}/helm` | new |
| Library chart (workloads, probes, HPA, PDB, NetworkPolicy, Ingress, ExternalSecret, env merge) | `deploy/helm/exodus-lib/templates/` | new |
| Test cluster (k3s) | `deploy/k8s/test/{deploy.sh,infra.yaml,values-test.yaml}`; `pnpm deploy:k8s:test` | new |
| AWS example | `deploy/aws/{values-aws.yaml,external-secret.example.yaml}` | new |
| Deploy targets (migration first via `dependsOn`) | `apps/*/project.json` `deploy:helm` | new |
| Smoke test | `tools/e2e/smoke.sh`; `pnpm test:e2e` | new |
| Workflows | `.github/workflows/{ci,main,release,staging,prod,deploy}.yaml` | new, manual-only |
| Liveness and readiness | `GET /health` (`packages/nestjs-infra/src/libs/health.ts`); `./health` file for non-HTTP modes (`bootstrap.ts`) | reused |

## Data and events

- **Data:** none new. Migrations run as a Compose service (`migration`) or a Helm Job
  (`migration-<revision>`) before services.
- **Domain events (Arque) / async events (Kafka):** none.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Migration fails | Compose: services never start (`service_completed_successfully`); Helm: `--atomic` rolls the migration release back and Nx stops before the service | Schema and services stay on the previous release |
| A pod never becomes ready | `--atomic --wait` rolls the release back | Previous version keeps serving |
| Test cluster node low on disk | Pods evicted, imported images deleted | `docker builder prune -f`, redeploy ([troubleshooting](../../../runbooks/troubleshooting.md)) |
| Test MongoDB restarts (emptyDir) | Data and indexes lost | Test only; rerun the deploy; real environments use standalone MongoDB |
| Signing key regenerated | Every issued token invalid | `deploy.sh` creates `auth-secrets` once and keeps it |
| Smoke test pointed at production | Would create accounts | `deploy.yaml` skips it when `environment == production` |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | `e2e` job in `.github/workflows/ci.yaml` (`docker compose --profile services up --wait`; manual-only) |
| AC2 | manual: every `ports:` entry in `docker-compose.yml` binds `127.0.0.1` |
| AC3 | manual: `pnpm docker:up:<service>` |
| AC4 | `tools/e2e/smoke.sh` (run by the `ci.yaml` `e2e` job and `deploy/k8s/test/deploy.sh`) |
| AC5 | `tools/e2e/smoke.sh` (refresh, then reuse of the old token) |
| AC6 | `tools/e2e/smoke.sh` (with `ADMIN_PASSWORD` and `REPORT_URL`) |
| AC7 | `tools/e2e/smoke.sh` (with `WEB_URL`) |
| AC8 | manual: `deploy/k8s/test/deploy.sh` (runs `tools/e2e/smoke.sh`) |
| AC9 | manual: `deploy/k8s/test/deploy.sh --delete` (deletes the namespace) |
| AC10 | not covered: no `helm template` check per environment |
| AC11 | manual: Nx `dependsOn` + `--wait-for-jobs` in `apps/migration/project.json` |
| AC12 | not covered: `release.yaml` only previews the version |
| AC13 | not covered: `prod.yaml` calls `deploy.yaml`, whose cloud steps are commented out |
| AC14 | not covered: `ci.yaml` triggers commented out, no branch protection |
| AC15 | not covered: `smoke.sh` has no suspension step |

## Tasks

- [x] Multi-stage `Dockerfile` (service, web, migration), non-root runtime
- [x] Compose stack with health checks, migrations first, ports on `127.0.0.1`, per-service profiles
- [x] Helm library chart and one chart per service, `development` / `staging` / `production` blocks
- [x] Migration chart as a Job; Nx `deploy:helm` with migrations first
- [x] k3s test deploy with generated secrets and the smoke test
- [x] Smoke test covering services, backoffice CRUD, audit log, reports and web forwarding
- [x] Workflows for CI, development, release, staging, production and reusable deploy (manual-only)
- [x] Versioning and release flow documented; AWS example values
- [x] Standalone infrastructure in real environments: charts only get URIs through `existingSecret`
- [ ] Suspension step in `smoke.sh` (AC15)
- [ ] `helm lint` / `helm template` per environment in CI (AC10)
- [ ] Enable `ci.yaml` on pull requests and protect `main` (AC14)
- [ ] Choose a cloud; uncomment the login, registry and deploy steps in `deploy.yaml` (AC13)
- [ ] Enable the release steps in `release.yaml` and the `main.yaml` push trigger (AC12)
- [ ] First real deploy to development, then staging and production

## Risks and follow-ups

- Nothing runs automatically yet: a red test can be merged until `ci.yaml` is enabled.
- CI does not run the PostgreSQL suites (spec open question).
- New projections only see events routed after they first start ([backlog](../../backlog.md)): deploy
  consumers before `account` (the test deploy orders `auth report account web` for this reason).
- `deploy.sh` imports images with `k3s ctr`, so it needs k3s specifically.
- The library chart's readiness probe is the liveness `/health`, which checks nothing
  ([011](../011-observability/spec.md)).
- Kafka topics are created on first use (`allowAutoTopicCreation`). Managed Kafka such as Amazon MSK usually
  turns auto-creation off, so the first publish or subscribe fails there. Fix: create the topics (partitions,
  replication) in a deploy step or a migration.
- A chart installed without `--set environment=…` uses its `development` block (`environment: development`
  in each `values.yaml`), for example every web flag on. Fix: no default, so a missing value fails the
  install.
