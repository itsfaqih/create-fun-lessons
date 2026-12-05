# Agent notes

This repo ships the `create-fun-lessons` skill in `skills/create-fun-lessons/`.

## Skill & authoring

- Keep skill wording portable (`node`, "a browser", "the output folder", "a URL the phone can reach") rather than referencing one person's setup, wrapper commands, or competing learning products.
- Author courses in a course folder (`course.json`, `syllabus.md`, `lessons/<unit id>.md` with explicit `id:` lines) built by `scripts/lessons.mjs`; treat `index.html` as generated output.
- Keep `scripts/schema.mjs` as the single registry driving card validation (including SVGs, interactive `viz`, languages, and code width inside `GLOSSARY` entries), lesson parsing (including 2-space indented multi-line `terms:`), and glossary coverage checks (`analyzeGlossaryCoverage` reports `Glossary:` link stats and `WARN:` gaps for unlinked terms overall or in `learn` cards, unlinked defined terms in quiz fields/`recap`, quizzed-before-taught terms, and unexplained acronyms/`<code>` terms).
- Require full subject coverage in `syllabus.md` (every area mapped via `covers` or `skip: <reason>`, enforced by `lessons.mjs build` and `check.mjs`).
- Changes to card/lesson schema update `template.html`, `scripts/schema.mjs`, `scripts/lessons.mjs`, `references/lessons.md`, and `SKILL.md` together. Verify with `node --test test/lessons.test.mjs` (which also runs `check.mjs` on a template copy with `u1l1`–`u1l4`).
- Code boxes fit `CODE_COLUMNS.pre` (`41` cols at 400px viewport); remeasure in headless Chrome if code font size, padding, or page gutter changes.

## Engine & UI

- Build UI on Basecoat CSS (pinned in `template.html`) with Inter body text, Geist headings, and Geist Mono code; set `.dark` on `<html>` from system theme, reuse Basecoat classes/tokens before custom CSS, and keep `.panel` as the lesson body (since Basecoat owns `.card`).
- Keep progress metrics minimal: overall completed lessons out of total only (no XP, streaks, or points) and one lesson-complete CTA (`Next lesson` or `Back to map`).
- Syntax-highlight every code sample, command, and `field()` editor via highlight.js (`schema.mjs` rejects unloaded languages).
- Give every quiz card Hint (`hintSteps()` or required `hint`), Skip (miss + reveal; retries once on first miss and advances on a skipped retry via `grade()`), visible acceptance criteria before answering (`type` rule + `blanks` count), and per-part miss feedback showing the right answer.
- Support tap, keyboard (`Enter`/`Space`, arrows on placed `order` chips), and pointer drag (mouse anywhere; touch via grip or long press) on chip cards (`order`, `blanks`).
- Support stepping back (`Back` in lessons is ungraded practice while resume tracks furthest card), one browser history entry per lesson/flashcards session (`popstate` returns to map), and confirmed resets for lesson, unit, whole course, or flashcard deck.
- Persist state in `localStorage` under `storageKey` (`S.done`, `S.cur`, and `S.fc` Leitner intervals); keep `SKILL.md`'s **Saved progress** section in sync with any storage change.
- Support Flashcards via lesson-authored `flashcards:` (`- <front> :: <back>`) with automatic `GLOSSARY` fallback, in-place 3D flip, `Again` (re-queues in session + resets box) / `Got it` (Leitner intervals `[0, 1, 3, 7, 14, 30]` days), and `Space`/`Enter`/`1`/`2`/arrow keys.
- Use explicit glossary markup (`[[Term]]` / `[[display|Term]]` -> `<span class="g-term" data-term="…">`, validated against `GLOSSARY`, wired by `wireTerms()`), keeping homographs underlined only where intended; support rich media glossary entries (inline SVGs, interactive `viz`, tables, `.tip`/`.flow` scenarios, highlighted code, `<img>`/`<video>`/`<audio>`) mounted cleanly in `#g-sidebar`, scrollable `#g-pop`, and `GLOSSARY_FC`, and verified at 400px in `selfCheck()`.
- Keep motion crisp (~200ms colour transitions, `open`+`drop`/`rise`, `relabel`/`roll`, `glide()`, soft landings without bounce), use `--ok-text`/`--bad-text`/`--ok-fill`/`--bad-fill` for contrast, and honour `prefers-reduced-motion`.

## Visuals & landing page

- Draw static visuals as 320-unit inline SVGs styled strictly with `.viz` theme classes (fitting 360px phones in both themes; CDN libs only when SVG cannot draw). Interactive modes (`step`, `inspect`, `switch`, `param`, `machine`, `arithmetic`, `widget`) and visual quizzes (`hotspot`, `challenge`) share those `.viz` classes; document new patterns in `references/visuals.md` and verify in sample lessons or `test/lessons.test.mjs`.
- Keep `site/` aligned with `template.html` tokens, typography, and miniatures (`site/src/styles/product.css`, `site/src/components/CardTypes.astro`) on any template style change.
- Preserve the owner's two landing-page pitch lines verbatim: `"Turn any topic into a course you'll finish."` and `"Small wins, and a reason to come back tomorrow."`.
