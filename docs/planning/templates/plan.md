# NNN — <feature name>: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** YYYY-MM-DD

> The plan says **how**: where the change goes, data, events, flows and risks. Every decision traces back to
> a requirement or acceptance criterion in the spec. Keep it high level; code belongs in the code.

## Approach

Two or three sentences, plus links to the ADRs it follows or adds.

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| … | `apps/<service>/src/...` | … |

## Data and events

- **Data:** collections or tables, indexes, migrations (`apps/migration/migrations/<driver>/<ts>-<name>.ts`).
- **Domain events (Arque):** …
- **Async events (Kafka):** … (target context)

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| … | … | … |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | `apps/<service>/tests/<entry-app>/<spec>.spec.ts` |

## Tasks

- [ ] …

## Risks and follow-ups

- …
