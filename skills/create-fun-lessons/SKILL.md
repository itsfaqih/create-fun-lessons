---
name: create-fun-lessons
description: Build a complete course of fun, bite-sized lessons as one HTML page, tailored to the learner's level, scope, and depth, with quizzes, chip exercises, and typed answers. Use when asked for game-like lessons, a quiz, or interactive exercises to learn a codebase, library, or topic.
---

# Create fun lessons

A course is one self-contained HTML page. Its engine, [`template.html`](template.html), holds the lesson map, card player with hints, a Skip button, and instant feedback, retry of missed cards, a Back button to the previous card, interactive visuals (step-through traces, tap-to-inspect hotspots, scenario switchers, parameter playgrounds, state machines, and custom widgets), a searchable glossary sidebar with inline term popovers, overall course progress, saved progress, and reset for one lesson, one unit, or the whole course. You write the content as plain files in a course folder, and [`scripts/lessons.mjs`](scripts/lessons.mjs) builds the page from them. [`references/lessons.md`](references/lessons.md) is the authoring contract: the folder, `course.json`, the lesson file format with an example of every card type, explanation flow, and how to write good cards. Run the CLI with `node` (18 or later); it needs no install.

## Steps

Tailor every course to the learner's level, scope, and depth, and prove coverage of the agreed scope in `syllabus.md` (below).

1. **Level and scope.** Before inventorying, ask the user for any of these not already stated in their request:
   - **Knowledge level**: `Beginner` (introduce terms, concepts, and prerequisites from scratch), `Intermediate` (skip basics; focus on connections, tradeoffs, and real usage), or `Master` (tight and skimmable; lead with architecture, invariants, edge cases, and gotchas).
   - **Scope**: what is in and out of bounds—for example, one feature on its own or the surrounding app too; a whole codebase or specific areas.
   - **Depth**: **high-level** (principles, flows, design, behaviour) or **low-level** (code, files, APIs, implementation details).

   Done when level, scope, and depth are confirmed.
2. **Inventory.** Pick the course folder (the one the user's or project's rules name for pages, else a new folder named after the course) and run `node <skill-dir>/scripts/lessons.mjs init <course-dir>`. It writes `course.json`, `syllabus.md` and a sample unit file, `lessons/u1.md`, whose three lessons show every card type, static visual, and interactive visual. It also sets `repo` in `course.json` to the git repo it finds (the one holding the course folder or the working directory, else the one directly inside the working directory), and prints it. For a whole-codebase low-level course, check that it names the codebase, or set it with `init <course-dir> --repo <repo-dir>`. For a library, topic, single-feature, or high-level course, set `repo` to `null`. Replace the sample syllabus rows with a row for every part of the agreed scope:
   - a whole codebase: every app, package, and module directory; entry points (main, routes, CLI commands, workers, scheduled jobs); data model and storage (schemas, migrations, queries); API surface and contracts; configuration and environment variables; auth and permissions; external services; shared utilities; build, test, lint, CI, and deploy tooling; conventions (naming, errors, logging); docs and decision records
   - a single feature or subsystem: its entry points, stages and flows, state and data movement, edge cases, and (when in scope) the surrounding app touchpoints it depends on
   - a library: every export group of the public API, configuration, errors, extension points, and version differences
   - a topic: every section of the authoritative curriculum or docs table of contents

   Done when every part of the agreed scope sits in some row's Sources (for a whole-codebase course, every top-level directory and every app or package inside one; for a topic, every section of the source's table of contents).
3. **Research.** Study every row to the agreed depth:
   - **Low-level**: what it is for; its key files and main types, functions, and commands; how it connects to its neighbours (who calls it, what it calls, what data goes in and out); how it is configured and tested; its conventions, gotchas, and limitations—and why each exists.
   - **High-level**: what it is for; its core concepts, steps, and flows; how parts interact; its key tradeoffs, limitations, and failure modes—and why each exists.

   Trace every fact to a path or URL. Take behaviour from the code: when a doc or comment disagrees with it, teach what the code does. A rule file (AGENTS.md, CONTRIBUTING, a style guide) states what contributors must do, so teach it as a rule, never as a description of how the code behaves. For a large subject, research rows in parallel with subagents where available, each returning notes for its rows. Done when every row has its sources and answers for the agreed depth.
4. **Outline.** Turn the syllabus into a journey shaped by the confirmed level, scope, and depth, in this order:
   - foundations: what the subject is, its vocabulary, and prerequisites (`Beginner` teaches each where first needed; `Intermediate` keeps this brief; `Master` skips basics and opens with the mental model)
   - the spine: one real request, job, or flow followed end to end, naming every part it touches
   - every remaining in-scope row, one unit per major area
   - cross-cutting concerns (when in scope): configuration, errors, logging, testing, build, deploy
   - capstone: a closing lesson at the agreed depth (for a whole-codebase low-level course, a lesson on contributing—the repo's contributing guide, tests, CI, and public types—and a scenario walking through a real change via `order`, `blanks`, and `type` cards; for a feature or high-level course, a closing scenario tracing an end-to-end flow or diagnosing a failure)

   Write it into `course.json`: the course's title, `storageKey` and `lang` (`text` when a high-level course has no code), then each unit with its lesson ids (see references/lessons.md). Unit count follows the syllabus. A lesson holds 3–6 cards, so a bigger area gets more lessons rather than longer ones. For each unit, pick one **framing question** and order its lessons along **earned transitions**—building the core mental model before stretching it to edge cases, with a synthesis **checkpoint** before edge-case lessons in units of 4 or more lessons (`references/lessons.md`, Explanation flow). For each lesson, plan its title, a one-line recap, the syllabus Areas it covers, its sources, any **naive model** or **falsifiable probe** that makes a non-obvious design click, interactive visuals where stepping through, inspecting parts, toggling branches, tweaking inputs, or firing state transitions builds intuition (`references/visuals.md`), and programmatically checked activities that test what the learner actually needs at the agreed depth: recognise (`mcq`, `fill`, `hotspot`), assemble or manipulate (`blanks`, `order`, `challenge`), or recall an exact command, name, or expression (`type`). Delete the sample unit file. Done when every syllabus row is covered by a planned lesson or reads `skip: <reason>`, each unit has a framing question and earned lesson progression, and lessons are ordered so each relies only on earlier ones.
5. **Write** each unit as one file, `lessons/<unit id>.md`, following references/lessons.md (format, Code width, Explanation flow, and Writing the cards): all its lessons in course order, each under its `# <title>` and `id: <lesson id>` lines. Write every code line to fit a phone as you go, well under 41 columns: one statement per line, comments on their own line, and one argument or key per line in a long call or object (references/lessons.md, Code width). Write the whole file at once, then run `node <skill-dir>/scripts/lessons.mjs check <course-dir> <unit id>` once and fix every problem it lists before checking again. Each lesson names its syllabus Areas in `covers:` and its new terms in `terms:`, and links terms inline in prose with `[[Term]]` or `[[display|Term]]` only where they carry that glossary sense. Write the units yourself, one after another: you already hold the research and the format, and each writer subagent has to read them all again. Only for a course of more than 6 units, where writing every unit yourself would crowd your context, write units in parallel with subagents where available: give each writer references/lessons.md, the full course outline (so it knows what earlier units cover and teaches anything else first), and the research notes for its rows. Done when every unit file exists, checks `OK`, every card is self-contained (any scenario, example, input, or snippet it refers to sits on that card, never requiring the learner to flip back), explains why limitations, constraints, or choices exist, every unit bookends its framing question, motivates non-obvious designs via the naive model that breaks, and grounds abstractions in concrete or failing probes, and every quiz card is taught first (every concept and fact it needs comes from earlier cards, prior lessons, or `q`) and tests behaviour or relationships rather than step numbers or presentation trivia.
6. **Build.** Run `node <skill-dir>/scripts/lessons.mjs build <course-dir>` until it prints `OK`. When `repo` is set in `course.json`, build also fails on any tracked top-level directory missing from the syllabus Sources, and on a contributing guide (`CONTRIBUTING` at the repo root, in `docs/` or in `.github/`) that no covered row's Sources names; a skip row does not count for it. Each problem names its file and line; fix the lesson there and build again. Build writes `index.html` and fills the syllabus's Lessons column from each lesson's `covers`. Then let the page play itself: run `node <skill-dir>/scripts/lessons.mjs selfcheck <course-dir>`. It opens `index.html#selfcheck` in headless Chrome, Chromium or Edge at 400px (Node 22 or later; set `CHROME_PATH` if the browser is elsewhere), reloads, and prints the report and the map's resume card. The self-check plays every lesson through its buttons: it skips the first quiz card of each lesson twice (it comes back once), answers every other quiz card wrong, and answers each of their retries with a hint and the right answer. After every step it checks that nothing is wider than the window and that code is coloured. Its report names each failing card, any error the page threw, and, as a `WARN` line, any learn card taller than the 400x860px screen; fix that lesson (split a tall learn card in two), build, and run selfcheck again. Exit 1 also covers a run that timed out or lost the browser; read the `Self-check FAIL` line, fix its cause, and run it again. Only if the command exits 3 (no browser it can drive), open `index.html#selfcheck` in a browser window 400px wide yourself, wait until the page title starts with `Self-check`, read the page's text, reload, and read the text again, chained into one browser command or script. Take a screenshot only of a card whose failure the text does not explain. Done when build prints `OK` and selfcheck prints `Self-check PASS` and `Resume OK.`
7. **Deliver** the course at its home: the one URL the learner opens on every visit, because progress belongs to that URL's origin (see Saved progress).
   - Desktop only: the home is the course folder's `index.html`. Give its path as a plain markdown link, so it stays clickable.
   - A phone, or a learner who wants a URL: serve the course folder detached, so it outlives your session, on a fixed port and a stable address the phone can reach: `python3 -m http.server <port> --bind 0.0.0.0 --directory <course-dir>`. A stable address is a VPN or mesh-network name or IP (such as Tailscale's), or the machine's `<hostname>.local` name; a DHCP LAN IP can change and strand the progress saved under it. Publishing to a static host gives the most stable home and reaches the phone anywhere, but it makes the course public, so do it only when the user asks.

   Set `homeUrl` in `course.json` to the served home and build again, so a viewer that blocks storage links there. Give the learner the home URL, the command that restarts the server on the same port and address after a reboot, and the habit that keeps progress: one browser on each device, in a normal (not private) window. Report the syllabus's skipped rows with their reasons. Done when the home URL, fetched from another device or from the machine's own network address, serves the page, and the page opened there says "Progress saves automatically on this device".

**Revising a course.** Edit the lesson files or `course.json`, then build. The served folder picks up the new `index.html` on the learner's next reload. To revise a page made before the course folder existed, import it first: `node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html>`, with its `syllabus.md` beside the page. Import keeps the page's `storageKey` and lesson ids, so learners keep their progress. Import runs the page's course content as JavaScript in `node`, so import only a page this skill built.

## Syllabus

`syllabus.md` sits in the course folder and maps every part of the subject to the lessons that teach it. Its first table is the syllabus; a later table is free notes. Write the Area and Sources of each row, with `\|` for a literal pipe in a cell. A codebase path in Sources starts at the repo root (`src/routes/`) or at its parent, under the repo folder's name (`orders-api/src/routes/`). Build fills the Lessons cell from the lessons whose `covers` name that Area, in course order. A row no lesson covers fails the build, unless its Lessons cell reads `skip: <reason>`. Skip only what the learner never needs to read, such as generated or vendored code, or what the user put out of scope; name where it comes from or what replaces it.

```md
| Area | Sources | Lessons |
|---|---|---|
| HTTP routing | `src/routes/`, `src/server.ts` | u3l1, u3l2 |
| Generated API client | `gen/client/` | skip: generated from `api.yaml`, taught in u4l2 |
```

## Saved progress

The engine saves after every card to `localStorage`, under `course.json`'s `storageKey`, with lesson `id`s inside. Browser storage belongs to an origin (scheme, host, and port), so the learner's progress lives in one browser at one origin, and a URL with any of those three changed opens an empty course. Several courses can share one origin, since each has its own `storageKey`. The engine also mirrors progress into the URL hash, which survives reloads of that tab, and the home page offers a progress code to move it between browsers or devices.

Progress persists when the learner opens:
- the same page file, from the same path, in a desktop browser
- the same served URL, with the same host and port, in the same browser

Progress is lost or stranded by:
- a server that picks a new port each run (a random or next-free port); restart on the home's port, freeing it first if something else holds it
- a different address for the same machine: `localhost`, the LAN IP, and a VPN name are three origins, and a LAN IP that changes is a new one
- a private window, which clears storage when it closes
- a sandboxed viewer, such as an in-app preview, which blocks storage; the page warns and links `homeUrl`
- another browser, or on iOS a home-screen web app versus the same URL in a Safari tab, which keep separate storage
- Safari, which can clear a site's storage after about a week without a visit; the progress code restores it
- opening the page as `index.html#selfcheck`, which plays every lesson and replaces that browser's progress for the course

To keep learners' progress when you revise a course:
- keep `storageKey`, existing lesson `id`s (each lesson's `id:` line), and the home URL the same; build never changes them
- add new lessons with new ids, wherever they go in a unit's file
- change `storageKey` only for a deliberate reset
