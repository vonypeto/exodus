---
name: project-planning
description: Plan work in Exodus as a feature folder (spec.md with Given/When/Then acceptance criteria, plan.md with approach and AC-to-test mapping, design.md with architecture, sequence diagrams and request/response contracts) before building, and keep its status current. Use when starting any feature or change, when asked what to build next or what "done" means, or when a request has no feature in docs/planning yet.
---

# Plan before building

Planning lives in `docs/planning/` (read `docs/planning/README.md` first).

1. **Find the feature.** `docs/planning/roadmap.md` → `docs/planning/features/NNN-name/`. If none fits, copy
   `docs/planning/templates/` to the next free number, write `spec.md` only, and show it to the user before
   going further.
2. **Spec (what, why).** Stories and acceptance criteria `AC1…`: Given / When / Then, one behaviour each,
   observable outcomes, no technology. Undecided points are `[NEEDS CLARIFICATION: …]`; ask, don't guess.
3. **Plan and design (how).** Read the code first. `plan.md`: approach (ADRs), where it lives, data and events,
   failure modes, every AC mapped to the test that proves it, tasks. `design.md`: architecture flowchart,
   sequence diagrams with requests and responses, contracts, data model. Link `docs/api`; don't copy it.
4. **Build and validate** with the `validate-change` skill, a few acceptance criteria per pull request.
5. **Update status** in `spec.md` and the roadmap in the same change: `planned → in progress → done` (done only
   when every AC has a passing test and the change was validated) or `parked`. Record what is unverified.

If review keeps finding the same kind of problem, go back to step 3.
