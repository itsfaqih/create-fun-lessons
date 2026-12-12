---
name: create-fun-lessons
description: Build a self-contained HTML course with bite-sized lessons, interactive visuals, quizzes, interactive playgrounds, flashcards, and spaced-repetition review. Use when asked to learn or drill a topic, document, library, or codebase with quizzes, exercises, or study decks.
---

# Create fun lessons

Build a single self-contained HTML course from Markdown/JSON files in a course folder using [`template.html`](template.html) and [`scripts/lessons.mjs`](scripts/lessons.mjs) (`node` 18+, zero install):

- **Lesson & card contract** ([`references/lessons.md`](references/lessons.md)): folder schema, causal explanation flow and **ordered derivation**, forward-free card/quiz/hint/distractor rules, flashcards, playgrounds, glossary completeness, and i18n parity.
- **Visuals & interactive diagrams** ([`references/visuals.md`](references/visuals.md)): **directed flow layout** (`LR`/`TB`) and node clearance, CSS-wrapping **`.viz-cards`** for un-wired cards and cells, declarative `viz` modes, `param` control rows, **guided `"tour"` autoplay**, and bindings with **live input mirroring** and **neutral resting state**, `data-anim` presets, 320–440-unit SVG templates, and quiz visuals.

## Steps

1. **Level and scope.** Ask the user for any missing choice before inventorying:
   - **Knowledge level**: `Beginner` (teach terms, prerequisites, and basics from scratch), `Intermediate` (skip basics; focus on connections, tradeoffs, and usage), or `Master` (tight and skimmable; lead with architecture, invariants, edge cases, and gotchas).
   - **Scope**: boundaries (one feature vs surrounding app, or whole codebase vs selected areas).
   - **Depth**: **high-level** (principles, flows, design, behaviour) or **low-level** (code, files, APIs, implementation details).
   - **Languages**: single language or multiple requested languages (such as English and Indonesian), plus the default language.

   When the user is unsure of their level, asks for placement, or has uneven background across areas, ask 3 short diagnostic questions one at a time (easy, medium, hard) to calibrate per-unit depth; otherwise use their stated level.

   Done when level (per-unit if diagnosed), scope, depth, and languages are confirmed.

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
   - foundations (calibrated to level or diagnostic) → spine (one end-to-end request/flow) → remaining major areas → cross-cutting concerns → mixed capstone (3+ unit courses)
   - Keep 3–6 cards per lesson; split larger areas across lessons and give unfamiliar notations/languages their own toy unit first.
   - Assign each unit a **framing question**, sequence along **earned transitions** with a **checkpoint** before edge-case lessons in 4+ lesson units, and close 3+ unit courses with a **mixed capstone** ([`references/lessons.md`](references/lessons.md)).
   - Plan each lesson's `covers`, **ordered derivations** (deriving unfamiliar weights, constants, and formulas from prior concepts before using them), **toy example**, **isomorphic analogies**, **naive model**, **falsifiable probes**, visuals ([`references/visuals.md`](references/visuals.md)), **interleaved callbacks**, **recall progression**, **flashcards**, and any standalone `playgrounds.md` labs when learners benefit from experimenting with their own inputs or diagrams. Delete the sample `lessons/u1.md`.

   Done when every syllabus row maps to planned lessons or `skip: <reason>`, each unit has a framing question and earned progression, 3+ unit courses end with a mixed capstone, and every lesson relies strictly on earlier lessons with zero forward dependencies.

5. **Write.** Author `lessons/<unit id>.md` (plus optional `playgrounds.md`) following every rule in [`references/lessons.md`](references/lessons.md) and [`references/visuals.md`](references/visuals.md). Write units sequentially unless >6 units, where parallel writers receive `references/lessons.md`, `references/visuals.md`, the course outline, and row research notes. Validate each unit with `node <skill-dir>/scripts/lessons.mjs check <course-dir> <unit id>`.

   Done when every unit checks `OK` with every card, ordered derivation, visual, and forward-free glossary/distractor rule satisfied.

6. **Build and audit.** Run `node <skill-dir>/scripts/lessons.mjs build <course-dir>` and `node <skill-dir>/scripts/lessons.mjs selfcheck <course-dir>` (if exit `3`, open `index.html#selfcheck` at 400px wide, inspect `#selfcheck`, reload, and verify Resume). `selfcheck` exercises every card, hint, flashcard, glossary visual, and playground across every configured locale. Run the ordered derivation, term completeness, learn/quiz visual, distractor quality, and mixed capstone audits in [`references/lessons.md`](references/lessons.md), and resolve every `WARN:` from `build` and `selfcheck` before rebuilding.

   Done when `build` exits `0` with zero `WARN:` lines (zero forward `[[Term]]` links, out-of-order quiz acronyms or `<code>` tokens, or quizzed-before-taught terms, and every unfamiliar weight, constant, or formula derived before use) and `selfcheck` prints `Self-check PASS` and `Resume OK.` with zero `WARN:` lines (zero layout overflow, broken SVG geometry, or `box-too-close` node crowding, every visible SVG label `>= 0.5` resting opacity, every custom `param` control mutates `<svg>` or `.viz-cards`, and zero leaked `{...}`, raw markdown, unlocalized or concatenated booleans, or `undefined`/`NaN`).

7. **Deliver.** Deliver the course at its permanent origin (`index.html` path on desktop; for phones, set `homeUrl` in `course.json`, rebuild, and serve detached on a fixed port and stable hostname/VPN address via `python3 -m http.server <port> --bind 0.0.0.0 --directory <course-dir>`). Share the home URL, restart command after reboot, a normal browser window (see Saved progress), and any `skip:` rows with reasons.

   Done when the home URL loads on the target device/address and confirms automatic saving.

## Revising a course

Edit lesson files or `course.json`, then rebuild. To revise a pre-existing built HTML page, verify page origin first (import runs embedded course JS in `node`), then run `node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html>` with `syllabus.md` beside it.

## Multi-language courses (i18n)

- **Default language at root**: single-language courses and the default language of multi-language courses stay at the course root (`course.json`, `syllabus.md`, `lessons/*.md`, optional `playgrounds.md`).
- **Single non-English course**: set `i18n` with one entry in `course.json` (matching `defaultLocale`) and omit `locales/`.
- **Adding a language**: for a new course or an existing course (without moving root files or breaking saved progress), run `node <skill-dir>/scripts/lessons.mjs i18n-init <course-dir> <code> [--default <root-code>] [--label "<Autonym>"]` (pass `--default id` when upgrading an existing Indonesian-root course to add `en`). Translate `locales/<code>/course.json`, `locales/<code>/lessons/*.md`, and `locales/<code>/playgrounds.md` (when present), check that locale with `node <skill-dir>/scripts/lessons.mjs check <course-dir> --locale <code>`, then run `build` and `selfcheck`.
- **UI chrome dictionaries**: built-in UI strings ship for `en` and `id`. Any other language needs a complete `"ui"` dictionary in `locales/<code>/course.json` (or `i18n.ui` in root `course.json` for a non-built-in default locale); `i18n-init` seeds those keys from English automatically.
- See [`references/lessons.md`](references/lessons.md) for the `i18n` schema and strict cross-locale parity rules, and [`references/visuals.md`](references/visuals.md) for localizing diagrams and interactive visuals.

## Syllabus

`syllabus.md` maps every subject part in its first table; subsequent tables hold free notes. Escape literal pipes in cells as `\|`. Repo paths in `Sources` start at the repo root (`src/routes/`) or parent (`orders-api/src/routes/`). `build` fills `Lessons` from `covers`; reserve `skip: <reason>` for generated/vendored files or user-excluded scope.

```md
| Area | Sources | Lessons |
|---|---|---|
| HTTP routing | `src/routes/`, `src/server.ts` | u3l1, u3l2 |
| Generated API client | `gen/client/` | skip: generated from `api.yaml`, taught in u4l2 |
```

## Saved progress

The engine persists progress after every card, review quiz answer, and flashcard rating to `localStorage` under `storageKey` (mirroring to the URL hash and exporting via the map's progress code), keyed by lesson `id`, quiz prompt hash, and flashcard hash:

- **Persisted**: completed lessons, active mid-lesson position/queue, flashcard Leitner boxes and due days (`S.fc`), spaced-repetition review quiz boxes and due days (`S.sr`, with Box 0 weak items surfaced in Review's `Weak` filter), topbar theme preference (`<storageKey>:theme` cycling Auto / Light / Dark, preserved across progress resets), and active display language (`<storageKey>:locale`, mirrored in `#l=<code>` when storage is blocked, overridden on load by `?lang=<code>`, preserved across progress resets, and excluded from progress codes). Standalone Playground tabs also mirror the active lab index, per-lab drafts, and solved indicators in `sessionStorage` under `<storageKey>:pg` without altering lesson completion or spaced-repetition schedules. All reset actions confirm via an in-page modal, and desktop views expose a `?` keyboard shortcuts legend.
- **Navigation**: the bottom bar switches between `Learn`, `Review Quiz`, `Flashcards`, and `Playground` (showing an empty state when a course omits quizzes, flashcards, or playgrounds, and hiding inside active lessons).
- **Kept across visits**: opening the exact same desktop file path or served URL (`scheme`, `host`, `port`) in the same non-private browser tab.
- **Lost or stranded**: changing port, hostname/IP, or browser; private windows; sandboxed viewers (page warns and links `homeUrl`); Safari clearing inactive site data (~7 days; restore via progress code); opening `#selfcheck` in a non-test browser.
- **Keep across revisions**: preserve `storageKey`, default-locale lesson `id:`s, quiz prompts, flashcard fronts, and `homeUrl`; append new lessons with new `id:`s anywhere in a unit file. Review quiz (`S.sr`) and flashcard (`S.fc`) keys derive from the default locale, so switching languages anywhere in the course or adding new languages to an existing course preserves all saved progress. Change `storageKey` only for an intentional reset.
