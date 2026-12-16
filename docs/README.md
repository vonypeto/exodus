# Exodus documentation

Structure follows a lightweight **arc42 + C4** layout with **ADRs** for decisions and **Diátaxis**-style
separation of guides (how-to), reference (API) and explanation (architecture).

| Section | What's inside |
|---|---|
| [architecture/overview.md](architecture/overview.md) | System context, containers, building blocks, runtime flows, deployment (C4 + Mermaid) |
| [architecture/auth.md](architecture/auth.md) | Tokens, sessions, refresh rotation, JWKS, threat model |
| [architecture/messaging.md](architecture/messaging.md) | Arque event sourcing, Kafka async events, Redis roles |
| [architecture/data.md](architecture/data.md) | Repository pattern, MongoDB ↔ PostgreSQL components, migrations |
| [adr/](adr/) | Architecture Decision Records (why things are the way they are) |
| [guides/getting-started.md](guides/getting-started.md) | Install, infrastructure, run services, configuration |
| [guides/coding-standards.md](guides/coding-standards.md) | Clean code, SOLID, DRY, project conventions |
| [guides/adding-a-feature.md](guides/adding-a-feature.md) | Step-by-step feature with Mongo + Postgres repositories |
| [guides/database-switching.md](guides/database-switching.md) | Switching a service from MongoDB to PostgreSQL |
| [guides/testing.md](guides/testing.md) | Unit, contract and integration tests; what runs where |
| [guides/ai-agents.md](guides/ai-agents.md) | AGENTS.md, CLAUDE.md, skills, sub-agents, skills.sh |
| [runbooks/local-infrastructure.md](runbooks/local-infrastructure.md) | Docker stack, ports, resetting data |
| [runbooks/troubleshooting.md](runbooks/troubleshooting.md) | Known failure modes and fixes |
| [api/auth.md](api/auth.md) · [api/account.md](api/account.md) | HTTP API reference |
| [handover/](handover/README.md) | Session handover notes (newest first) and template |
| [plan/](plan/) | Implementation plans |

**Keeping docs current** is part of the definition of done (see `AGENTS.md`). The `handover` skill and
`docs-writer` sub-agent automate most of it.
