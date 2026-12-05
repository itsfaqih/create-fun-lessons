<img src="assets/icon.svg" width="64" height="64" alt="">

# create-fun-lessons

An agent skill that turns any topic, book, document, or codebase into a course on one HTML page. The course has a lesson map of short units, quick cards with instant feedback, and a syllabus that proves the whole subject is covered.

## What you get

Ask your agent for a course and it writes a single self-contained HTML file. Open it in any browser, on a laptop or a phone.

- **A lesson map.** Units run from the basics to a capstone that plans a real change. Each lesson holds three to six cards.
- **Quick cards.** Six card types, described in the table below.
- **Instant feedback.** Every quiz card states what counts as a right answer before you answer. As soon as you check, it shows an explanation, whether you were right or wrong.
- **Hints.** Every quiz card has a Hint button. The first press gives a nudge. Later presses rule out a wrong option, place a step, or show how the answer starts.
- **Skip.** Every quiz card has a Skip button for a card you cannot answer yet. A skip counts as a miss: it shows the answer and brings the card back once at the end of the lesson.
- **Retries.** A card you miss comes back at the end of the lesson until you answer it right or skip it.
- **Course progress.** The lesson map shows how many lessons are done, and the lesson-complete screen shows the bar moving forward.
- **Saved progress.** The page saves progress on the device after every card, even mid-lesson. A progress code moves it to another browser or device. The map can reset one lesson, one unit, or the whole course.
- **Going back.** The Back button in a lesson returns to the previous card, and answering it again leaves the score as it was. The browser's back button returns from a lesson to the map.
- **Syntax highlighting** for every code sample, command and code answer.

### Card types

| Card | What the learner does | How it is checked |
| --- | --- | --- |
| Learn | Reads one idea, a few sentences and the real code | Not graded |
| Multiple choice | Picks one option | Automatically |
| Fill the blank | Chooses the missing piece of a real line of code | Automatically |
| Fill the blanks | Places chips into two or more blanks in code or a sentence | Automatically |
| Order | Taps the steps of a flow into sequence | Automatically |
| Typed answer | Types a command or a one-liner | Automatically, against every accepted form; the card states the expected form and the matching rule |

## Install

The skill is the [`skills/create-fun-lessons/`](skills/create-fun-lessons/SKILL.md) folder. Install it with the [`skills`](https://www.npmjs.com/package/skills) CLI:

```sh
npx skills add itsfaqih/create-fun-lessons
```

Or copy or link the folder into your agent's skills directory yourself, for example:

```sh
git clone https://github.com/itsfaqih/create-fun-lessons
cp -r create-fun-lessons/skills/create-fun-lessons ~/.claude/skills/
```

Use the skills directory your agent reads from.

## Use

Open your AI agent and ask for a course on whatever you want to learn:

> Make me a course on behavioral economics, from basics to real decisions.

It works for any subject ("Teach me how memory works as fun lessons"), a PDF or book ("Turn this handbook into an interactive course"), a library ("Make me a course on the public API of this package"), or a codebase ("Make me a course on this repo so I can start contributing"). The skill triggers on requests for game-like lessons, a quiz, or interactive exercises.

The agent then:

1. **Maps the subject.** It lists every part of it in `syllabus.md`: each app, package and module, the entry points, data, config, tooling and conventions.
2. **Researches each part** to the depth a contributor needs, and traces each fact to a file or a URL.
3. **Outlines** the units and lessons in `course.json`.
4. **Writes** each unit as a short text file, `lessons/<unit id>.md`, and checks it. For a big course, several writers work on units at once.
5. **Builds** the page with `scripts/lessons.mjs` until it prints `OK`, then plays one lesson in a browser.
6. **Delivers** the path to the page, and lists any skipped syllabus rows with their reasons.

To change the course later, the agent edits a lesson file and builds again. Progress carries over.

Progress saves in the browser, tied to the address the page is opened at, so the agent hands over one home address to use on every visit. On a desktop that is the page file. For a phone, the agent serves the course folder on a fixed port at a stable address the phone can reach, and gives you the command to restart the server after a reboot.

## Full coverage with `syllabus.md`

`syllabus.md` sits beside the course page and maps every part of the subject to the lessons that teach it:

```md
| Area | Sources | Lessons |
|---|---|---|
| HTTP routing | `src/routes/`, `src/server.ts` | u3l1, u3l2 |
| Generated API client | `gen/client/` | skip: generated from `api.yaml`, taught in u4l2 |
```

Each lesson names the Areas it teaches in its `covers:` line, and the build writes the Lessons cells from them. A row reads `skip: <reason>` only for code the learner never needs to read, such as generated or vendored code, or for what the user put out of scope.

## Building with `lessons.mjs`

A course is a folder: `course.json`, `syllabus.md`, and one file per unit in `lessons/`. `scripts/lessons.mjs` builds it into `index.html`. It runs on `node` 18 or later and needs no install:

```sh
node skills/create-fun-lessons/scripts/lessons.mjs init path/to/course
node skills/create-fun-lessons/scripts/lessons.mjs check path/to/course u2
node skills/create-fun-lessons/scripts/lessons.mjs build path/to/course
```

`init` starts a course folder from the sample, or with `--from <page.html>` imports a page built from the template. It records the git repo the course teaches as `repo` in `course.json`, relative to the course folder (the repo it finds, the one `--repo` names, or `null` for a library or topic course). `check` with unit or lesson ids checks just those lessons. `build` checks the whole course and, when it is clean, writes the page and the syllabus's Lessons cells. It fails, and writes nothing, when:

- a lesson file does not follow the format, or a card is missing a required field, such as a lesson's recap, a card's explanation (`why`), or a hint on a card type that has no automatic hints
- a line of code is too wide for a phone's code box
- a unit has no written-answer card
- a code language is one the page does not load
- a lesson is not listed in `course.json`, a listed lesson is in no file, or two lessons share an id
- a lesson's `covers` names no syllabus Area (the message names the closest), or a syllabus row is covered by no lesson and gives no skip reason
- `course.json` has no `repo`, or a tracked top-level directory of that repo appears in no Sources cell (`--repo` names another repo for one run)

On success it prints a summary such as `OK: 5 units, 18 lessons, 84 cards, 14 syllabus rows`. On failure it lists each problem at its file and line, such as `lessons/u2l1.md:14: mcq card 2: …`, and exits with a non-zero code. The lesson format is in `references/lessons.md`.

`scripts/check.mjs path/to/index.html [--repo path/to/repo]` runs the same checks on a built page and the `syllabus.md` beside it.

## Repository layout

```text
skills/create-fun-lessons/
  SKILL.md               the skill: steps, syllabus rules, saved progress
  references/lessons.md  the lesson file format, card types and card-writing guide
  references/visuals.md  diagram, chart and illustration patterns
  template.html          the course engine plus a sample course; build fills its content block
  scripts/lessons.mjs    init, check and build a course folder
  scripts/schema.mjs     the card schema and checks, shared by both scripts
  scripts/check.mjs      checks a built page and its syllabus
test/                    tests for the scripts (node --test test/lessons.test.mjs)
site/                the landing page (Astro)
assets/icon.svg      the project icon
AGENTS.md            notes for agents working on this repo
```

## Landing page

The landing page lives in `site/`. It uses Astro with plain `.astro` components, CSS, and a small vanilla TypeScript player for the demos. Install its packages with pnpm.

```sh
cd site
pnpm install
pnpm dev       # local server at http://localhost:4321
pnpm build     # type-checks, then writes the static site to site/dist/
pnpm preview   # serves the built site
```

The demos are miniature course screens built in HTML and CSS. Each plays once when it scrolls into view. With reduced motion turned on, each shows its finished state instead. `site/src/components/REHEARSAL.md` records how they were checked.

---

Created in [T3 Code](https://t3.codes).
