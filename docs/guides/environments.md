# Environments: development, staging, production

Follows Opexa: one Kubernetes cluster per environment, one Helm chart per service, and the
environment chosen at deploy time with `--set environment=<env>`.

## What runs where

| | Services (Helm) | MongoDB, Kafka/Redpanda, Redis |
|---|---|---|
| development / staging / production | `apps/<service>/helm` in that environment's cluster | **standalone**: managed (Atlas, MSK, ElastiCache) or separately operated clusters; never in the service charts |
| throwaway test cluster | same charts, `-f deploy/k8s/test/values-test.yaml` | `deploy/k8s/test/infra.yaml` (in-cluster, emptyDir, test only) |
| laptop | Docker Compose (`pnpm docker:up`) | Compose containers |

The charts only receive connection URIs, through the Secret named by `existingSecret`.

## Values

Each chart's `values.yaml` holds the defaults plus three blocks. A block contains only what differs
and is merged over the defaults by the library chart (`exodus.environmentValues`):

```yaml
environment: development        # picked with --set environment=<env>
development:                    # 1 replica, no HPA/PDB, NODE_ENV=development, dev host
  workloads: { app: { replicas: 1, autoscaling: { enabled: false } } }
staging:                        # HPA 2–4
production:                     # the defaults (HPA 2–10, PDB)
```

The selected block wins over `-f`/`--set` values for the same key: put per-environment overrides inside
the block (e.g. a staging Ingress host under `staging:`).

Secrets per environment: set `externalSecret.enabled: true` and the chart creates an `ExternalSecret`
reading `exodus/<environment>/<chart>` from the secret manager (Opexa's InfisicalSecret, per `envSlug`).

## Deploy

```bash
# kube contexts are named exodus-<env> (CI: aws eks update-kubeconfig --alias exodus-<env>)
APP_VERSION=0.1.1 IMAGE_REGISTRY=<registry> \
  pnpm nx run @exodus/account:deploy:helm --configuration=staging    # migrations run first
pnpm nx run-many -t deploy:helm --configuration=production -p @exodus/auth,@exodus/account --parallel=1
```

`deploy:helm` runs `helm upgrade --install --atomic --wait` with `image.tag=$APP_VERSION`, so the same
image tag is deployed everywhere a version goes. Versioning and releases: [releasing.md](releasing.md).

## CI/CD

**Disabled for now:** every workflow runs only when started by hand (Actions → Run workflow). The automatic
triggers, the release steps that push, and the cloud deploy steps are commented out; uncomment them to enable.

| Workflow | Runs | Does |
|---|---|---|
| `.github/workflows/ci.yaml` | every PR and push to `main` (commented out) | typecheck, lint, unit + integration tests (retries off), builds, then the stack in Docker + `tools/e2e/smoke.sh` |
| `main.yaml` | every push to `main` (commented out) | development: version `X.Y.Z-dev.<run>` → `deploy.yaml` |
| `release.yaml` | manually (patch, minor, major, or an exact version) | bump, tag `vX.Y.Z`, GitHub Release → staging → production (approval) |
| `staging.yaml`, `prod.yaml` | manually, with a released version | redeploy or roll back that version |
| `deploy.yaml` | called by the workflows above | images → kube context → `nx deploy:helm` → smoke test |

The deploy steps are **commented out** until a cloud is chosen: uncomment the AWS block in `deploy.yaml`
(or replace it with another provider's login, registry and cluster-credentials steps); the rest (Docker
build/push, Helm, smoke test) is cloud-neutral. Protect the `production` GitHub environment with reviewers.

Throwaway test cluster (creates its own infrastructure and secrets): `pnpm deploy:k8s:test [service…]`.
