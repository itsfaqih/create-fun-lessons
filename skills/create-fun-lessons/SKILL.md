---
name: create-fun-lessons
description: Build a self-contained HTML course of bite-sized lessons, interactive quizzes, visuals, and flashcards. Use when asked for interactive lessons, a quiz, flashcards, or exercises to learn any topic, book, document, library, or codebase.
---

# Create fun lessons

Build a single self-contained HTML course from plain Markdown/JSON files in a course folder using [`template.html`](template.html) and [`scripts/lessons.mjs`](scripts/lessons.mjs) (`node` 18+, zero install). Consult [`references/lessons.md`](references/lessons.md) for the folder format, explanation flow, and card rules, and [`references/visuals.md`](references/visuals.md) for static and interactive visuals.

## Steps

Tailor every course to the learner's level, scope, and depth, proving full coverage in `syllabus.md`.

1. **Level and scope.** Ask the user for any missing choice before inventorying:
   - **Knowledge level**: `Beginner` (teach terms, prerequisites, and basics from scratch), `Intermediate` (skip basics; focus on connections, tradeoffs, and usage), or `Master` (tight and skimmable; lead with architecture, invariants, edge cases, and gotchas).
   - **Scope**: boundaries—one feature vs surrounding app, or whole codebase vs selected areas.
   - **Depth**: **high-level** (principles, flows, design, behaviour) or **low-level** (code, files, APIs, implementation details).

   Done when level, scope, and depth are confirmed.

2. **Inventory.** Choose the output folder and run `node <skill-dir>/scripts/lessons.mjs init <course-dir>` (use `--repo <repo-dir>` for a whole-codebase low-level course, or set `"repo": null` in `course.json` for a library, topic, single-feature, or high-level course). Replace the sample `syllabus.md` rows to cover the whole agreed scope:
   - whole codebase: every app, package, top-level directory, entry point, schema/storage, API contract, config/env, auth, external service, shared utility, build/test/CI/deploy tooling, conventions, and docs/ADRs
   - single feature: entry points, stages, flows, data movement, edge cases, and touched app boundaries
   - library: public API export groups, configuration, errors, extension points, and version differences
   - topic: every section of the authoritative curriculum or table of contents

   Done when every in-scope directory, package, export group, or section sits in a `syllabus.md` row's `Sources`.

3. **Research.** Study every syllabus row to the confirmed depth, tracing every fact to a file path or URL:
   - **Low-level**: purpose, key files/types/functions/commands, neighbours (callers, callees, inputs/outputs), config, tests, conventions, and gotchas with their root causes.
   - **High-level**: purpose, core concepts, steps, flows, interactions, tradeoffs, limitations, and failure modes with their causes.

   Teach actual behaviour from code; teach contributor rule files (`AGENTS.md`, `CONTRIBUTING`, style guides) explicitly as rules contributors follow. For large subjects, dispatch parallel subagents returning per-row notes. Done when every syllabus row has verified sources and depth-matched notes.

4. **Outline.** Sequence units in `course.json`:
   - foundations (calibrated to level) → spine (one end-to-end request/flow) → remaining major areas → cross-cutting concerns → capstone scenario
   - Keep 3–6 cards per lesson; split larger areas across lessons and give unfamiliar notations/languages their own toy unit first.
   - Assign each unit one **framing question** and sequence lessons along **earned transitions** with a **checkpoint** before edge-case lessons in units of 4+ lessons ([`references/lessons.md`](references/lessons.md)).
   - For each lesson, plan its `covers`, **toy example**, **naive model**, **falsifiable probes**, static/interactive visuals ([`references/visuals.md`](references/visuals.md)), quiz activities (recognition `mcq`/`fill`/`hotspot` → assembly `order`/`blanks`/`challenge` → recall `type`), and high-signal **flashcards**. Delete the sample `lessons/u1.md`.

   Done when every syllabus row maps to planned lessons or `skip: <reason>`, each unit has a framing question and earned progression, and every lesson relies solely on earlier ones.

5. **Write.** Author `lessons/<unit id>.md` following [`references/lessons.md`](references/lessons.md) (`code width` <= 41 cols, `explanation flow`, `self-contained` cards, `teach first`, `explain why`, broad `terms:` with visuals/tables/scenarios/code/media + `[[Term]]` links in `learn`, quiz `q`/`why`/`hint`/`expect`, and `recap`, plus 1–3 `flashcards:` per lesson). Write units sequentially unless >6 units, where parallel writers receive `references/lessons.md`, the course outline, and row research notes. Validate each unit once written with `node <skill-dir>/scripts/lessons.mjs check <course-dir> <unit id>`.

   Done when every unit checks `OK`, passes every authoring rule in `references/lessons.md`, links glossary terms with `[[Term]]` in `learn`, quiz prose, and `recap`, and includes `flashcards:` for core recall items.

6. **Build and audit.** Run `node <skill-dir>/scripts/lessons.mjs build <course-dir>` and `node <skill-dir>/scripts/lessons.mjs selfcheck <course-dir>` (if exit `3`, open `index.html#selfcheck` at 400px wide, read `#selfcheck`, reload, and verify Resume). Perform the **term & explanation completeness audit** ([`references/lessons.md`](references/lessons.md)): verify every domain term, acronym, signal/pin name, and prerequisite concept in source materials, card prose, diagrams, and quizzes is explained clearly where first needed (matched to level, especially `Beginner`), registered in `terms:` using visual illustrations (`<figure class="viz">` / ```` ```viz ````), tables, concrete scenarios, code examples, or media (`<img>`/`<video>`/`<audio>`) whenever helpful rather than limiting definitions to text alone, and linked inline with `[[Term]]` (or `[[display|Term]]`) on first use in `learn` cards and in quiz fields (`q`, `why`, `hint`, `expect`) and `recap` (outside `mcq` options, `terms:`, `flashcards:`, `<svg>`, `<code>`, and backticks) so learners can hover/tap terms during quizzes. Clear every `WARN:` from `build` (`terms:` never linked in any lesson or `learn` card, defined terms left unlinked in `q`/`why`/`hint`/`expect`/`recap`, terms quizzed before any `learn` card introduces them, unexplained acronyms, unexplained `<code>` terms) and `selfcheck` (tall learn cards). Rebuild after any fix.

   Done when `build` exits `0` with zero warnings and `selfcheck` prints `Self-check PASS` and `Resume OK.` with zero warnings.

7. **Deliver.** Deliver the course at its permanent origin (`index.html` path on desktop; for phones, set `homeUrl` in `course.json`, rebuild, and serve detached on a fixed port and stable hostname/VPN address via `python3 -m http.server <port> --bind 0.0.0.0 --directory <course-dir>`). Share the home URL, restart command after reboot, browser habit (same non-private browser), and any `skip:` rows with reasons.

   Done when the home URL loads on the target device/address and reports automatic saving.

**Revising a course.** Edit lesson files or `course.json`, then rebuild. To revise a pre-existing built HTML page, import first: `node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html>` (with `syllabus.md` beside it; runs embedded course JS in `node`, so import only pages built by this skill).

## Syllabus

`syllabus.md` maps every subject part in its first table; subsequent tables hold free notes. Escape literal pipes in cells as `\|`. Repo paths in `Sources` start at the repo root (`src/routes/`) or parent (`orders-api/src/routes/`). `build` fills `Lessons` from `covers`; skip only generated/vendored files or user-excluded scope using `skip: <reason>`.

```md
| Area | Sources | Lessons |
|---|---|---|
| HTTP routing | `src/routes/`, `src/server.ts` | u3l1, u3l2 |
| Generated API client | `gen/client/` | skip: generated from `api.yaml`, taught in u4l2 |
```

## Saved progress

The engine persists progress after every card and flashcard rating to `localStorage` under `storageKey` (mirroring to the URL hash and exporting via the map's progress code), keyed by lesson `id` and flashcard hash:

- **Persisted**: completed lessons, active mid-lesson position/queue, and flashcard Leitner boxes and due days (`S.fc`).
- **Kept across visits**: opening the exact same desktop file path or served URL (`scheme`, `host`, `port`) in the same non-private browser tab.
- **Lost or stranded**: changing port, hostname/IP, or browser; private windows; sandboxed viewers (page warns and links `homeUrl`); Safari clearing inactive site data (~7 days; restore via progress code); opening `#selfcheck` in a non-test browser.
- **Keep across revisions**: preserve `storageKey`, existing lesson `id:`s, existing flashcard fronts, and `homeUrl`; append new lessons with new `id:`s anywhere in a unit file. Change `storageKey` only for an intentional reset.
