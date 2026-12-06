# Agent notes

This repo ships the `create-fun-lessons` skill in `skills/create-fun-lessons/`.

## Skill & authoring

- Keep skill wording portable (`node`, "a browser", "the output folder", "a URL the phone can reach") rather than referencing one person's setup, wrapper commands, or competing learning products.
- Author courses in a course folder (`course.json`, `syllabus.md`, `lessons/<unit id>.md` with explicit `id:` lines, optional `playgrounds.md`) built by `scripts/lessons.mjs`; treat `index.html` as generated output.
- Keep `scripts/schema.mjs` as the single registry for card and playground validation (SVGs, `ANIM_PRESETS` animated `data-anim` visuals, interactive `viz` including `"type": "playground"`, `PLAYGROUND_KINDS`, languages, `>` diagnostics, and 41-col code width in glossary entries), multi-line `terms:` parsing, and coverage/quality `WARN:` audits.
- Require hard, plausible distractors on `mcq`, `fill`, and `blanks` (matched length, specificity, and grammar; rationales in `why:` rather than inline clauses or meta giveaways; optional `  > ` misconception diagnostics on wrong `mcq`/`fill` choices), enforced in `schema.mjs` and tests.
- Require full subject coverage in `syllabus.md` (every area mapped via `covers` or `skip: <reason>`, enforced by `lessons.mjs build` and `check.mjs`).
- Changes to card/lesson schema update `template.html`, `scripts/schema.mjs`, `scripts/lessons.mjs`, `references/lessons.md`, and `SKILL.md` together. Verify with `node --test test/lessons.test.mjs` and `vp run test:components` (Vitest Browser suites in `test/components/`).
- Code boxes fit `CODE_COLUMNS.pre` (`41` cols at 400px viewport); remeasure in headless Chrome if code font size, padding, or page gutter changes.

## Engine & UI

- Build UI on Basecoat CSS (pinned in `template.html`) with Inter body text, Geist headings, and Geist Mono code; set `.dark` on `<html>` from system theme, reuse Basecoat classes/tokens before custom CSS, and keep `.panel` as the lesson body (Basecoat owns `.card`).
- Keep progress metrics minimal: overall completed lessons out of total only (no XP, streaks, or points) and one lesson-complete CTA (`Next lesson` or `Back to map`).
- Interactive behaviors, ARIA state, overlays, focus management, and WebMCP (`window.agent`) use `@ui-sdk/core` and `@ui-sdk/web` behind `@layer ui-sdk` (keeping Basecoat CSS, Inter, Geist, Geist Mono, and custom theme tokens authoritative — `@ui-sdk/core/web.css` is intentionally omitted).
  - Run `vp run build:template-uisdk` whenever `scripts/template-uisdk-entry.ts` or `scripts/template-uisdk-agent.ts` changes; it bundles the self-contained `<script data-ui-sdk>` IIFE runtime directly into `template.html` so exported courses work 100% offline over `file://`.
  - Keep `data-agent-confirm` on `#cfl-dlg-ok` and all reset buttons, paired with `createAgent({ allow: (step) => !step.confirm })` and `registerTools(..., { allow: (step) => !step.confirm })`, so automated agents cannot trigger destructive resets without human confirmation.
  - Intentionally skipped `@ui-sdk` replacements: native `<select>` controls (`#wb-pg-gate`, Logic/Formula selects) stay native for 360px/400px compactness and synchronous `change` semantics; native `<details id="backup">` stays native for `::details-content` transitions and `#backup.open`; `template.html`'s cross-container `#bank` → `#slots` long-press pointer drag stays custom (routing announcements through `announce()`); and `@ui-sdk/core/web.css` is omitted so Basecoat tokens remain intact.
- Syntax-highlight every code sample, command, and code input via highlight.js (`schema.mjs` rejects unloaded languages).
- Give every quiz card Hint, Skip (miss and reveal; retries once on first miss and advances on a skipped retry), visible acceptance criteria (`type` rule and `blanks` count), and per-part miss feedback showing the right answer. First misses with a `>` diagnostic or unshown authored hint enter a one-step Socratic Probe before Reveal while keeping `Show answer`, dropping first-try credit, and scheduling Box `0`.
- Support tap, keyboard (`Enter`/`Space`, arrows on placed `order` chips), and pointer drag (mouse anywhere; touch via grip or long press) on chip cards (`order`, `blanks`).
- Support stepping back (`Back` in lessons is ungraded practice while resume tracks furthest card), one browser history entry per lesson/flashcards session (`popstate` returns to map), and confirmed resets for lesson, unit, whole course, or flashcard deck.
- Persist state in `localStorage` under `storageKey`; keep `SKILL.md`'s **Saved progress** section in sync with any storage change.
- Support Flashcards (lesson-authored `flashcards:` with glossary fallback, in-place 3D flip, `Again`/`Got it` Leitner scheduling, and `Space`/`Enter`/`1`/`2`/arrow keys), standalone Spaced Repetition Review Quizzes outside lessons (filter pills including `Weak` for Box `0` items, plus a `Repeat lesson` shortcut on misses, second-try recoveries, or skips), and interactive Playgrounds (`arithmetic`, `logic`, `formula`, and `custom` modes both standalone via `playgrounds.md` and inline via `viz`, backed by programmatic validation and verified in `selfcheck`).
- Use explicit `[[Term]]` / `[[display|Term]]` glossary markup keeping homographs unlinked outside intended uses; support rich media entries (inline SVGs, interactive `viz`, tables, `.tip`/`.flow` blocks, highlighted code, `<img>`/`<video>`/`<audio>`) across desktop sidebar, scrollable mobile popover, and flashcards, verified at 400px in `selfcheck`.
- Keep motion crisp (~200ms transitions, soft landings without bounce), use `--ok-text`/`--bad-text`/`--warn-text`/`--ok-fill`/`--bad-fill` for contrast, and honour `prefers-reduced-motion`.

## Visuals & landing page

- Draw static visuals as 320-unit inline SVGs styled strictly with `.viz` theme classes (fitting 360px phones in both themes; CDN libs only when SVG cannot draw). Use `data-anim` presets (`ANIM_PRESETS`) with copy-ready templates in `references/visuals.md` for replayable illustration animations, and prefer interactive step-by-step `viz` blocks (`step`, `inspect`, `switch`, stepped `arithmetic`) with a 1-sentence lead-in over prose-heavy static SVGs. Require inline visual/media aids on spatial and stacked-arithmetic quizzes (stacked `arithmetic` `viz` with `?` cells and aligned single-column `carries`), document new patterns in `references/visuals.md`, and verify in sample lessons or `test/lessons.test.mjs`.
- Keep `site/` aligned with `template.html` tokens, typography, and miniatures (`site/src/styles/product.css`, `site/src/pages/index.astro`, `site/src/components/`) on any template style change.
- Preserve the owner's two landing-page pitch lines verbatim: `"Turn any topic into a course you'll finish."` and `"Small wins, and a reason to come back tomorrow."`.
