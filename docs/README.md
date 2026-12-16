# Exodus documentation

Layout follows [Diátaxis](https://diataxis.fr/): how-to **guides** and **runbooks**, **reference** (`api/`),
**explanation** (`architecture/` with C4 diagrams, `adr/` for decisions), plus **planning** with one folder per
feature. Pick the row that matches what you want to do.

## Start here

| I want to… | Read |
|---|---|
| Know what to build and when it is done | [planning/roadmap.md](planning/roadmap.md) → its folder in [planning/features/](planning/features/) (spec, plan, design); process and templates in [planning/README.md](planning/README.md) |
| Take a request from idea to production (steps, roles, briefs) | [guides/feature-workflow.md](guides/feature-workflow.md) |
| Look up a term (AC, projection, quality bar…) | [glossary.md](glossary.md) |
| Develop, deploy and test locally | [guides/getting-started.md](guides/getting-started.md) |
| Deploy to development, staging, production (CI/CD) | [guides/environments.md](guides/environments.md) |
| Version, release, hotfix, roll back | [guides/releasing.md](guides/releasing.md) |
| Deploy on AWS (EKS, MSK, ElastiCache, Secrets Manager, ALB) | [guides/deploy-aws.md](guides/deploy-aws.md) |
| Understand the system | [architecture/overview.md](architecture/overview.md) (C4 context, containers, flows) |
| Pick up or hand over work | [guides/handover.md](guides/handover.md) (pull requests, backlog, personal notes) |
| See known gaps not planned yet | [planning/backlog.md](planning/backlog.md) |

## Understand

| Topic | Document |
|---|---|
| Auth: tokens, sessions, refresh rotation, JWKS, threat model | [architecture/auth.md](architecture/auth.md) |
| Event sourcing, Kafka async events, Redis | [architecture/messaging.md](architecture/messaging.md) |
| Repositories, MongoDB ↔ PostgreSQL, migrations | [architecture/data.md](architecture/data.md) |
| Why things are the way they are | [adr/](adr/) |
| HTTP API reference | [api/auth.md](api/auth.md) · [api/account.md](api/account.md) · [api/report.md](api/report.md) |

## Build

| Task | Document |
|---|---|
| Add a feature | Spec, plan and design first ([planning/README.md](planning/README.md), `project-planning` skill); code with the `nestjs-feature` skill ([SKILL.md](../.claude/skills/nestjs-feature/SKILL.md)); event-sourced: `event-sourcing` skill |
| Build web pages (React SPA, backoffice), feature flags | [guides/frontend.md](guides/frontend.md) |
| Design or change a screen (UI/UX design system, navigation, patterns, accessibility) | [ui/design-system.md](ui/design-system.md) |
| Make, approve and find screen mockups per feature | [ui/README.md](ui/README.md) |
| Write code the house way (SOLID, DRY, errors, logging, layout) | [guides/coding-standards.md](guides/coding-standards.md) |
| Query data: filters, cursor pages, indexes, scaling | [guides/repository-filtering-and-scaling.md](guides/repository-filtering-and-scaling.md) |
| Test: unit, contract, integration fixtures | [guides/testing.md](guides/testing.md) |
| Prove a change works before calling it done | [guides/validation.md](guides/validation.md) |
| Switch a service to PostgreSQL | [guides/database-switching.md](guides/database-switching.md) |
| Work with AI agents, skills and sub-agents | [guides/ai-agents.md](guides/ai-agents.md) |
| Review docs or a PR with AI | [docs-reviewer](../.claude/agents/docs-reviewer.md) sub-agent and `pnpm docs:check`; on GitHub [ai-review.yaml](../.github/workflows/ai-review.yaml) (manual-only for now); see [guides/ai-agents.md](guides/ai-agents.md#ai-peer-review) |

## Operate

| Task | Document |
|---|---|
| Local Docker stack, ports, resetting data | [runbooks/local-infrastructure.md](runbooks/local-infrastructure.md) |
| Known failures and fixes | [runbooks/troubleshooting.md](runbooks/troubleshooting.md) |

**Keeping docs current** is part of the definition of done (see `AGENTS.md`): update the feature's status in its
`spec.md` and the roadmap, and the affected guide; run `pnpm docs:check`. `docs/` holds lasting knowledge only,
status goes in the pull request.
