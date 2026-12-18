<img src="assets/icon.svg" width="64" height="64" alt="">

# create-fun-lessons

An agent skill that turns any topic, book, document, or codebase into a self-contained HTML course. Each course packs a lesson map, interactive diagrams, playgrounds, flashcards, review quizzes, optional multi-language switching, and a syllabus build check into one offline file.

## What you get

Ask your agent for a course and it writes a single offline HTML file. Open it in any browser on a laptop or a phone.

- **Lesson map and four tabs.** Units progress from foundations to practical application, with three to six cards per lesson. A four-tab navigation bar switches between **Learn**, **Review Quiz**, **Flashcards**, and **Playground**, tracking only overall completed lessons.
- **Nine card types.** Mix concept cards, quick drills, matching pairs, diagram hotspots, and interactive challenges, listed in the table below.
- **Socratic probes and instant feedback.** Every quiz card states its acceptance rule upfront. A first miss with a misconception note or unshown hint opens a one-step **Think again** probe before revealing the answer. Checking shows an explanation whether you answered right or wrong.
- **Hints, skip, and retries.** Every quiz card has **Hint** (authored nudges first, then automatic elimination, placement, or prefix reveals) and **Skip** (reveals the answer and queues the card once at the end). Missed cards return until you solve or skip them, and a **Repeat lesson** button drills misses afterward.
- **Interactive visuals and guided tours.** Learn cards and glossary entries support replayable `data-anim` illustrations, stepped diagrams, responsive `.viz-cards` stages, draggable connected graphs with directed flow arrows, and guided autoplay `param` tours that hand over immediately when you adjust a control or drag a node.
- **Interactive playgrounds.** Standalone (`playgrounds.md`) or inline labs run in four modes: `arithmetic` (multi-base column math with carry and borrow checks), `logic` (gate circuits with live truth tables), `formula` (parameterized problems with `{expr}` interpolation and worked steps), and `custom` scripted sandboxes.
- **Spaced repetition across lessons.** **Review Quiz** pulls cards from every completed lesson with filters including **Weak** (Box 0). **Flashcards** builds a 3D flip deck from lessons and the glossary on a 1, 3, 7, 14, and 30 day Leitner schedule.
- **Rich glossary with lesson-order checks.** Explicit `[[Term]]` links open inline popovers or a searchable sidebar with diagrams, tables, code, and media. The build warns when a quiz tests a term before the course teaches it.
- **Multi-language courses.** One HTML file can bundle multiple languages from `locales/<code>/` with live in-place language switching, built-in English UI chrome, localized UI dictionaries for any other language, automatic RTL layout, and preserved progress across switches.
- **Offline persistence and navigation.** Inline fallback styles and bundled `@ui-sdk` runtime keep exported files working offline over `file://`. Progress saves locally after every card, transfers via a copyable progress code, supports confirmed resets, keeps **Back** inside lessons ungraded, returns to the map on browser Back, and highlights every code snippet and command.

### Card types

| Card | What the learner does | How it is checked |
| --- | --- | --- |
| Learn | Reads one concept with real code, static or animated diagrams, guided `param` tours, `.viz-cards`, or an inline playground | Not graded |
| Multiple choice | Picks one option using taps or number keys | Automatically, with deterministically balanced option order and optional misconception probes |
| Fill the blank | Chooses the missing token in a real line of code | Automatically, with deterministically balanced option order and optional misconception probes |
| Fill the blanks | Places chips into two or more blanks in code or prose by tap, keyboard, or drag | Automatically, with per-blank feedback |
| Order | Arranges steps of a flow into sequence by tap, arrow keys, or drag | Automatically |
| Match | Pairs items across two columns by tap or keyboard (with optional spare distractors) | Automatically, with per-pair feedback |
| Typed answer | Types a command, code snippet, or short answer with live highlighting | Automatically against every accepted literal or regex; the card states the matching rule |
| Hotspot | Taps target regions on an interactive SVG or card stage | Automatically |
| Challenge | Adjusts `param` controls or steps a state `machine` to reach a goal state | Automatically against a pure goal expression |

## Install

The skill lives in [`skills/create-fun-lessons/`](skills/create-fun-lessons/SKILL.md). Install it with the [`skills`](https://www.npmjs.com/package/skills) CLI:

```sh
npx skills add itsfaqih/create-fun-lessons
```

Or copy the folder into your agent's skills directory:

```sh
git clone https://github.com/itsfaqih/create-fun-lessons
cp -r create-fun-lessons/skills/create-fun-lessons ~/.claude/skills/
```

Use the skills directory your agent reads from.

## Use

Open your AI agent and ask for a course on whatever you want to learn:

> Make me a course on behavioral economics, from basics to real decisions.

It works for any subject ("Teach me how memory works as fun lessons"), a PDF or book ("Turn this handbook into an interactive course"), a library ("Make me a course on the public API of this package"), a codebase ("Make me a course on this repo so I can start contributing"), or a bilingual course ("Make me a bilingual English and Spanish course on distributed systems with interactive diagrams").

The agent then:

1. **Maps the subject.** It lists every part of the topic or repository in `syllabus.md`.
2. **Researches each part** to the requested level and depth, tracing facts to files or primary sources.
3. **Outlines** units, lessons, optional playgrounds, and target languages in `course.json`.
4. **Writes** each unit in `lessons/<unit id>.md` (plus optional `playgrounds.md` and `locales/<code>/`) and checks each unit as it goes.
5. **Builds and verifies** the HTML page with `lessons.mjs build` until it prints `OK`, then runs headless `lessons.mjs selfcheck` at 400px across every locale.
6. **Delivers** the course address and lists any skipped syllabus rows with their reasons.

To update a course later, edit a lesson file and rebuild. Existing learner progress carries over.

Progress saves per browser origin, so keep opening the course from one stable address. On a laptop that is the local HTML file. On a phone, serve the course folder on a fixed port at a LAN address the phone can reach.

## Full coverage with `syllabus.md`

`syllabus.md` sits beside the course page and maps every part of the subject to the lessons that teach it:

```md
| Area | Sources | Lessons |
|---|---|---|
| HTTP routing | `src/routes/`, `src/server.ts` | u3l1, u3l2 |
| Generated API client | `gen/client/` | skip: generated from `api.yaml`, taught in u4l2 |
```

Each lesson names the Areas it teaches in its `covers:` line, and `lessons.mjs build` fills the Lessons cells from them. Use `skip: <reason>` only for material the learner does not need (such as generated or vendored code) or topics explicitly placed out of scope.

## Building with `lessons.mjs`

A course folder contains `course.json`, `syllabus.md`, one file per unit in `lessons/`, optional `playgrounds.md`, and optional `locales/<code>/` directories for secondary languages. `scripts/lessons.mjs` runs on Node 18 or later with no install:

```sh
node skills/create-fun-lessons/scripts/lessons.mjs init path/to/course [--from page.html] [--repo path/to/repo]
node skills/create-fun-lessons/scripts/lessons.mjs i18n-init path/to/course es --label "Español"
node skills/create-fun-lessons/scripts/lessons.mjs check path/to/course [u2] [--locale es]
node skills/create-fun-lessons/scripts/lessons.mjs build path/to/course [--repo path/to/repo]
node skills/create-fun-lessons/scripts/lessons.mjs selfcheck path/to/course
```

- `init` scaffolds a course folder from the sample or imports an existing built page with `--from` (including multi-locale bundles).
- `i18n-init` adds a secondary locale folder under `locales/<code>/` with matching structure.
- `check` validates the whole course, specific unit or lesson IDs, or a single `--locale`.
- `build` validates every file and locale, writes `index.html`, and updates `syllabus.md`. It fails and writes nothing when:
  - a lesson, card, visual, tour, or playground violates the schema or misses a required field (such as a recap, explanation, or hint)
  - distractors have obvious length or meta-language giveaways, or a code block exceeds the 41-column phone width limit
  - a code language is not loaded by highlight.js
  - lesson IDs are missing, duplicated, or out of sync with `course.json`
  - any secondary locale diverges in unit, lesson, card, option, or playground structure from the default locale
  - a lesson `covers:` entry matches no syllabus row, a syllabus row has neither lessons nor a `skip:` reason, or a tracked top-level repo directory appears in no Sources cell
- `selfcheck` opens the built `index.html` in headless Chrome at 400px in every locale, exercises cards, hints, interactive visuals, playgrounds, and glossary entries, and fails on runtime errors, horizontal overflow, low SVG text opacity, crowded diagram boxes, inert custom `param` controls, or uninterpolated `{expr}` text leaks.

`scripts/check.mjs path/to/index.html [--repo path/to/repo]` runs the static build checks on a built page and its sibling `syllabus.md`. The full authoring format lives in [`skills/create-fun-lessons/references/lessons.md`](skills/create-fun-lessons/references/lessons.md) and [`skills/create-fun-lessons/references/visuals.md`](skills/create-fun-lessons/references/visuals.md).

## Repository layout

```text
skills/create-fun-lessons/
  SKILL.md                 the skill workflow, syllabus rules, i18n, and saved progress
  references/lessons.md    lesson file format, card types, playgrounds, and authoring guide
  references/visuals.md    SVG, .viz-cards, data-anim, guided tour, and interactive viz guide
  template.html            offline course engine with bundled @ui-sdk runtime and fallback CSS
  scripts/lessons.mjs      init, i18n-init, check, build, and selfcheck CLI
  scripts/schema.mjs       card, visual, playground, glossary, and locale parity validation
  scripts/i18n.mjs         built-in English UI chrome, UI dictionary validation, RTL detection, and locale helpers
  scripts/selfcheck.mjs    headless Chrome 400px multi-locale course verifier
  scripts/check.mjs        static verifier for a built HTML page and syllabus.md
scripts/                   build script and entrypoints that bundle @ui-sdk into template.html
test/                      unit tests (test/lessons.test.mjs) and Vitest Browser component suites (test/components/)
site/                      Astro landing page with live interactive demos
assets/icon.svg            project icon
AGENTS.md                  notes for agents working on this repo
```

## Landing page

The landing page lives in `site/` and uses Astro, CSS aligned with `template.html`, `@ui-sdk/web`, and vanilla TypeScript (`site/src/scripts/`). It includes a playable 3-card Hero mini-lesson with live `EN`/`ID` switching, a 4-step `HowItWorks` walkthrough with a live `EN`/`ID` course map, an 8-tab interactive card workbench (including match cards, the guided autoplay visual tour, draggable connected graph, flashcards, and Addition, Logic, and Formula playgrounds), and an animated `Done` demo.

```sh
cd site
pnpm install
pnpm dev       # local server at http://localhost:4321
pnpm build     # type-checks and builds static output to site/dist/
pnpm preview   # serves site/dist/
```

Run `pnpm run test:components` from the repo root (after building `site/dist/`) to execute the Vitest Browser suites in `test/components/`, including `test/components/site.test.mjs`. [`site/src/components/REHEARSAL.md`](site/src/components/REHEARSAL.md) documents each demo and its reduced-motion poster state.

---

Created in [T3 Code](https://t3.codes).
