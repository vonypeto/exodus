---
name: project-planning
description: Plan work in Exodus as epics and stories with Given/When/Then acceptance criteria and a technical analysis (sequence diagram, data, failure modes) before building, and keep their status current. Use when starting any feature or change, when asked what to build next or what "done" means, or when a request has no story in docs/planning yet.
---

# Plan before building

Planning lives in `docs/planning/` (read `docs/planning/README.md` first).

1. **Find the story.** `docs/planning/roadmap.md` → the epic in `docs/planning/epics/`. If the request has no
   story, copy `docs/planning/TEMPLATE.md` (new epic) or add a story to the right epic, and show it to the user
   before building.
2. **Acceptance criteria.** Given / When / Then, observable behaviour only, one test per criterion. Name the spec
   file that proves each one (`apps/<svc>/tests/<entry-app>/<method>-<route>.spec.ts`).
3. **Technical analysis.** Read the code first, then write: where the change goes, what it reuses, data and index
   changes (with a migration), events added, failure modes (retries, duplicates, timeouts), and a Mermaid
   `sequenceDiagram` of the main flow.
4. **Build and validate** with the `validate-change` skill.
5. **Update status** in the epic and the roadmap in the same change: `planned → in progress → done` (done only
   with the validation report) or `parked`. Record what is unverified.

Keep stories small (one PR, ~400 lines). If review keeps finding the same kind of problem, go back to step 3.
