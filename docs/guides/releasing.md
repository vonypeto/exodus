# Versioning and releases

> **Disabled for now:** `release.yaml` only previews the next version; the steps that commit, tag, push and
> publish are commented out, and so are the automatic triggers of `main.yaml` and `ci.yaml`.

The version lives in the root `package.json` (`version`) and follows [semantic versioning](https://semver.org).
Every image is tagged with the version it was built for, and the Helm deploy sets `image.tag` to it.

| Event | Version | Goes to |
|---|---|---|
| Merge to `main` (`main.yaml`) | `<package version>-dev.<run>`, e.g. `0.1.0-dev.57` | development |
| Release (`release.yaml`) | `0.1.1` (patch), `0.2.0` (minor), `1.0.0` (major) or an exact version | staging, then production after approval |
| Redeploy / rollback (`staging.yaml`, `prod.yaml`) | any released version, e.g. `0.1.0` | that environment |

## Cut a release

GitHub → Actions → **release** → Run workflow on `main`, choose `patch`, `minor` or `major` (or type an exact
version). The workflow bumps `package.json`, commits `chore(release): vX.Y.Z`, tags `vX.Y.Z`, publishes a GitHub
Release with generated notes, deploys the tag to staging, and then to production once a reviewer approves the
`production` environment.

| Change | Bump |
|---|---|
| Bug fix, hotfix | patch: 0.1.0 → 0.1.1 |
| New feature, backwards compatible | minor: 0.1.1 → 0.2.0 |
| Breaking API or event-contract change | major: 0.2.0 → 1.0.0 |

## Hotfix

```bash
git switch -c hotfix/0.1.1 v0.1.0      # branch from the release in production
# fix, commit, push the branch
```

Run **release** on `hotfix/0.1.1` with `patch` (tags `v0.1.1` from that branch), then open a pull request
merging the hotfix branch back into `main` so the fix is not lost.

## Rollback

Run **deploy production** (`prod.yaml`) with the previous version, e.g. `0.1.0`. Migrations only move forward:
a rollback across a migration needs that migration to be backwards compatible (add columns/indexes, never drop
in the same release).

## Setup

- If `main` is protected, give the workflow a token that may push the release commit: secret `RELEASE_TOKEN`
  (GitHub App or fine-grained PAT); otherwise `GITHUB_TOKEN` is used.
- Protect the `production` environment with required reviewers.
- Deploy steps stay commented out in `deploy.yaml` until a cloud is chosen ([environments.md](environments.md)).
