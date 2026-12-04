# Writing lessons

A course is a folder of plain files that `scripts/lessons.mjs` builds into one page. You write the lesson files; the CLI writes the page and the syllabus's Lessons column. This file is the whole authoring contract: hand it to anyone who writes lessons.

## The course folder

```text
course.json        the course settings and the units, in order
syllabus.md        every part of the subject (see SKILL.md, Syllabus)
lessons/u1.md      one file per unit, holding its lessons in order
index.html         the page; build writes it, so never edit it
```

```sh
node <skill-dir>/scripts/lessons.mjs init <course-dir>                   # start from the sample course
node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html> # import a page built from template.html
node <skill-dir>/scripts/lessons.mjs check <course-dir> u2                # check only these units (or lesson ids)
node <skill-dir>/scripts/lessons.mjs build <course-dir>
```

`check` with unit or lesson ids checks those lessons and nothing course-wide, so writers working in parallel can each check their own units. It writes nothing. `build` checks the whole course, then writes `index.html` and fills each syllabus row's Lessons cell from the lessons' `covers`. It prints `OK: 5 units, 18 lessons, 84 cards, 14 syllabus rows`. On any problem it writes nothing, lists each problem as `lessons/u2.md:14: mcq card 2: <what is wrong>`, and exits non-zero. Building twice gives the same bytes. `check` and `build` with no ids also fail on any tracked top-level directory of the `repo` in `course.json` missing from the syllabus Sources, and on a repo's contributing guide (a `CONTRIBUTING` file at its root, in `docs/` or in `.github/`) missing from the Sources of every row a lesson covers. `--repo <repo-dir>` on any command names a different repo for that run, and `init --repo` writes it into `course.json`.

## course.json

```json
{
  "title": "Orders API",
  "logoHtml": "Orders <span>API</span>",
  "heading": "Learn the orders service, one bite at a time",
  "subtitle": "About 3 minutes each. No prior knowledge needed.",
  "storageKey": "orders-api-v1",
  "homeUrl": "",
  "lang": "typescript",
  "languages": ["haskell"],
  "repo": "../orders-api",
  "units": [
    { "id": "u1", "title": "Getting started", "blurb": "Install, run, and find your way around.",
      "color": "#1f9d6b", "dark": "#157a52", "lessons": ["u1l1", "u1l2"] }
  ]
}
```

- `title` is the browser tab title, two to four words. `logoHtml` is the top bar; its `<span>` takes the brand colour.
- `storageKey` names the saved progress. Keep it for the life of the course; changing it resets every learner (see SKILL.md, Saved progress).
- `homeUrl` is the served home (optional; see SKILL.md, Steps).
- `lang` is the course's main code language, or `text` for a course without code.
- `languages` (optional) adds highlight.js languages the page does not bundle. Build loads each from the highlight.js CDN.
- `repo` is the git repo a whole-codebase low-level course teaches, relative to the course folder, or `null` for a library, topic, single-feature, or high-level course. Build fails while it is missing. `init` writes it: the repo holding the course folder or the working directory, else the one repo directly inside the working directory, else `null`. When the working directory holds several repos, init leaves it out for you to set. A Sources path may start at the repo root (`src/routes/`) or at its parent, under the repo folder's name (`orders-api/src/routes/`). The page never contains it.
- Each unit has its own `color`, readable under white text (it fills the unit dot, finished-lesson checks and the Start badge), and a darker `dark` for their borders. `lessons` lists the unit's lesson ids in order; each is the `id:` of a lesson in `lessons/`.

## Lesson files

A lesson file holds a unit's lessons, in course order, and is named by the unit id, such as `lessons/u1.md`:

````md
# Routing a request
id: u1l1
recap: The router matches the path and hands the request to one handler.
covers: HTTP routing, Request lifecycle
terms:
- Route: A path pattern and the handler that serves it.
- Handler: The function that turns one request into a response.

## learn: Where routes live
<p>Every [[route]] is declared in `src/routes.ts`.</p>
```ts
router.get('/orders/:id', «getOrder»)
```

## mcq
q: Which file declares the routes?
o:
- [ ] `src/server.ts`
- [x] `src/routes.ts`
- [ ] `src/db.ts`
why: `src/routes.ts` maps each path to its handler; the server only starts listening.

## fill
q: Fill the blank so the route serves `GET` requests.
code: router.____(path, getOrder)
o:
- [x] get
- [ ] post
- [ ] delete
why: `router.get` matches `GET`; `post` and `delete` match other methods.

# Handlers
id: u1l2
recap: A handler turns one request into one response.
covers: Request lifecycle

## learn: One handler per route
<p>The `getOrder` [[handler]] reads the order and sends it back as JSON.</p>

## mcq
q: What does `getOrder` send back?
o:
- [ ] The database row as it is stored
- [x] The order as JSON
- [ ] A redirect to the order page
why: `getOrder` reads the order and sends it back as JSON.

## type
q: Name the handler that serves `GET /orders/:id`.
accept:
- getOrder
hint:
- Handlers are named after what they do to an order.
- Open `src/routes.ts` and find the `/orders/:id` line.
why: `src/routes.ts` maps that path to `getOrder`.
````

- A lesson starts at a `# <lesson title>` line outside a fence and runs to the next one, so a `# ` line inside a learn body starts a new lesson; put a heading there as HTML.
- `id:` under the title is the lesson's id, the one `course.json` lists. Saved progress is kept by id, so an id never changes and is never reused, and a new lesson takes a new id wherever it goes in the file. Two lessons with one id, a listed id that no lesson has, and a lesson no unit lists are errors. A file that holds one lesson may leave out `id:`; its file name is then the id, so `lessons/u1l1.md` is lesson `u1l1`.
- The header under the title takes:
  - `recap:` one line shown when the lesson is done.
  - `covers:` the syllabus Areas this lesson teaches, comma-separated, matched without regard to case. Build lists the lesson in those rows. An Area whose name holds a comma still matches on one line; the list form (`covers:` then one `- ` line per Area) also works.
  - `terms:` one `- Term: meaning` line per term the lesson introduces (split at the first `: `). The glossary is every lesson's terms, in course order; a term defined twice keeps its first meaning; link a term inline in prose with `[[Term]]` or `[[display|Term]]` (see HTML fields).
- `## learn: <heading>` starts a learn card. Its body is everything up to the next `## ` line.
- `## mcq`, `## fill`, `## blanks`, `## order`, `## type`, `## hotspot` and `## challenge` start quiz cards made of fields.
- A field is `name: value` at the start of a line. A field the card type does not take is an error that lists the fields it does take.
- A list field is `name:` followed by one `- ` line per item. In `mcq` and `fill` options, mark the right one `- [x]` and every other `- [ ]`; in `hotspot` `targets`, mark one or more right ones `- [x]`.
- `hint:` is one hint, or a list of hints revealed one at a time.
- Inside a ``` fence nothing is structure: `## `, `name:` and `- ` lines there are content.

### HTML fields

`recap`, terms, learn headings and bodies, `q`, `why`, `expect`, `hint` and `mcq` options are HTML. A value continues onto the following lines until the next field line, `- ` line, or `## ` line. Inside them:

- `` `x` `` becomes `<code>x</code>`, escaped for you, so `` `a<b` `` is safe. As in Markdown, a span ends at the next run of the same number of backticks on its line: `` `/` or `?` `` is two spans, and ``` ``x`y`` ``` is code that holds a backtick. An entity in a span stands for its character, so `` `a &lt; b` `` and `` `a < b` `` both show `a < b`. Backticks inside tags, `<pre>` and `<code>` stay as written. A backtick that no run closes is an error; write a literal one as `&#96;`.
- `[[Term]]` or `[[display|Term]]` turns a word or phrase in prose into an inline glossary popover (matched to `terms:` without regard to case; `[[display|Term]]` shows `display` while opening `Term`, which handles plurals and disambiguated terms such as `[[HEAD|Git HEAD]]`). Terms are never auto-underlined, so mark a word only where it carries that glossary sense. Inside tags, `<pre>`, `<code>`, `<svg>`, and backtick spans `[[…]]` stays literal; build rejects unknown glossary terms, malformed brackets, and glossary links inside `mcq` options (which are buttons) or `terms:`. For literal double brackets in prose, write `&#91;&#91;`.
- A ``` fence becomes a code box, `<pre><code class="language-ts">` for ```` ```ts ````, escaped for you. It shows its text exactly, entities included, so write `<` itself; build rejects an entity in a fence named for a language that is not markup (such as ```` ```ts ````). Wrap the part that matters in `«…»` to highlight it. A highlight may run over line breaks, so a highlighted line stays highlighted when you break it to fit the code width. A `«` or `»` without its partner is an error. A fence with no language uses `lang` from course.json.
- A ```` ```raw ```` fence goes into the page exactly as written, for HTML the rules above would change.
- A ```` ```viz ```` fence compiles a JSON spec (plus optional `---` `<svg>` and `---` widget script sections) into an interactive `<figure class="viz viz-ix">`; see [`visuals.md`](visuals.md).
- Everywhere else write HTML: a literal `<` is `&lt;` and `&` is `&amp;`. An entity escaped twice, such as `&amp;lt;`, is an error, because the learner would see `&lt;`. To show that text on purpose, write `&#38;lt;`. For a guillemet in text, write `&laquo;` or `&raquo;`.
- A continuation line that starts with a lowercase `word:` starts a new field. Begin it with a tag, or put the value in a ```` ```raw ```` fence.
- Lesson files are not YAML: write HTML field values bare, without surrounding `'…'` or `"…"`. Build rejects a value wrapped in matching outer quotes so the learner never sees stray quote marks; wrap a literal string in backticks instead.

### Plain fields

`code`, and the items of `accept`, `items`, `answers`, `extra` and `fill` options are plain text, shown exactly as written, so `«…»` does not highlight there and is an error. Give a one-line value on the field line, or write `name:` and a fence on the next line:

````md
code:
```shell
docker run \
  --rm "$IMAGE"
```
````

The fence's language sets the card's `lang`. Alternatively give `lang: shell` as a field; a card's `lang` line and fences must agree. Use a longer fence (```` ```` ````) when the code holds a ``` line.

### Code width

A phone fits 41 columns of code in a code box. A longer line scrolls sideways, so build rejects it. A line judged by eye is usually a few columns longer than it looks, so write each line well under the limit and shape the code as you write it:

- Put one statement on a line, and an `if` body on the line below its `if`.
- Put a comment on its own line above the code, never after it.
- Break a call or object literal that holds more than a short item or two: one argument or key per line, indented two spaces.
- Break a chain before each `.method()`.
- Break a long string or template literal into a variable on the line above.
- A line with no space, such as a long URL or call chain, counts too: break it after a `(` or before a `.`, or shorten it. A URL can go in the text instead, which wraps.
- In `fill` and `blanks`, a `____` counts as wide as the longest chip, wrong options and spare chips included. Keep chips short, or give the blank a line of its own.

`const data = await api.post(url, {json: body}).json()` is 53 columns, so write it as:

````md
code:
```ts
const data = await api
  .post(url, {json: body})
  .json()
```
````

A `code:` value broken over lines goes in a fence, as above.

## Card types

### learn

````md
## learn: A read-through cache
<p>Every read checks the cache first.</p>
<div class="flow"><div class="step">Request<small>GET /orders/42</small></div><div class="arrow">↓</div><div class="step">Cache</div></div>
<div class="where">📄 `src/cache.ts`</div>
<div class="tip">A miss fills the cache, so the next read is fast.</div>
```ts
const hit = await «cache.get(key)»
```
````

Helpers for the body:
- `<div class="flow">` holding `.step` and `.arrow` divs, for a pipeline
- `<table class="tbl">`
- ``<div class="where">📄 `path`</div>``, for a source file
- `<div class="tip">`
- a ``` fence, with `«…»` around the part that matters
- `<figure class="viz">`, an inline SVG diagram, chart, or illustration, in a ```` ```raw ```` fence or as HTML; or a ```` ```viz ```` fence for an interactive visual (`step`, `inspect`, `switch`, `param`, `machine`, or `widget`); see [`visuals.md`](visuals.md)

### mcq

```md
## mcq
q: Which status code means the order was not found?
o:
- [ ] `400`
- [x] `404`
- [ ] `500`
why: `404` says the resource does not exist; `400` blames the request and `500` the server.
```

`q`, the options and `why` are HTML. With only two options, also give a `hint`.

### fill

```md
## fill
q: Fill the blank to read one order.
code: const order = await db.____(id)
o:
- [x] findOrder
- [ ] saveOrder
- [ ] deleteOrder
why: `findOrder` reads; the other two change data.
```

`code` holds exactly one `____`. Options are plain text. With only two options, also give a `hint`.

### blanks

```md
## blanks
q: Keep only the even numbers.
code: nums.____(n => n % 2 ____ 0)
answers:
- filter
- ===
extra:
- map
- =
why: `filter` keeps the items its test passes; `===` compares, where `=` would assign.
```

A line of code or a sentence with 2 or more blanks; tapping a chip from the bank puts it in the next empty blank, and tapping a filled blank sends its chip back. `answers` lists the chip for each `____` in order, and `extra` adds spare chips, as plausible as the wrong options of an `mcq`. A blank passes when its chip's text equals its answer, so repeated chip texts are interchangeable. `lang: text` sets a sentence in prose. Above the bank the page states how many blanks there are and how many chips are spare. Feedback marks each blank right or wrong and, on a miss, shows the correct fill.

### order

```md
## order
q: Put the request's steps in order.
items:
- Router matches the path
- Handler validates the body
- Handler writes the row
- Server sends the response
why: Routing comes first; the response goes out only after the write succeeds.
```

Write `items` in the correct order, as plain text; the page shuffles them. Items must be distinct, at least 3.

### type

```md
## type
q: List every file, hidden ones included, in long format.
lang: shell
accept:
- ls -la
- ls -al
- /^ls -l -a$|^ls -a -l$/
expect: One command, flags in any order.
hint:
- The command that lists files is `ls`.
- Combine two flags: one for long format, one for all files.
why: `-l` is long format and `-a` includes dotfiles; flags combine in any order.
```

A one-line answer, checked automatically. It passes when, with whitespace trimmed and collapsed (and a leading `$` dropped for `shell`), it equals any literal in `accept` or matches any entry written as `/regex/flags`. The first `accept` entry is a literal, shown as the answer on a miss. List every real variant: reordered flags, `--long` forms, optional quotes. Anchor regexes with `^…$`. Give at least two hints. `code` is optional plain-text context above the field. Above the field the page states the expected form, then the matching rule ("One command. Spacing and a leading `$` are ignored; capitals count."). `expect` (HTML) replaces the expected form. It describes the answer's form and what the match ignores beyond spacing, such as "One command, flags in any order." or "A method name, without the parentheses.", and never the answer itself. Build rejects an `expect` that contains an answer `accept` takes.

### hotspot

```md
## hotspot
q: Tap the part that reads from Redis.
<svg viewBox="0 0 320 110" role="img" aria-label="Router forwards to Handlers, which read Redis.">
  <rect class="box" data-id="router" x="12" y="14" width="90" height="34" rx="8"/><text x="57" y="31" dy=".35em" text-anchor="middle" pointer-events="none">Router</text>
  <path class="edge" d="M102 31H134"/>
  <rect class="box" data-id="handlers" x="136" y="14" width="90" height="34" rx="8"/><text x="181" y="31" dy=".35em" text-anchor="middle" pointer-events="none">Handlers</text>
  <path class="edge" d="M181 48V70"/>
  <rect class="box soft" data-id="redis" x="136" y="72" width="90" height="34" rx="8"/><text x="181" y="89" dy=".35em" text-anchor="middle" pointer-events="none">Redis</text>
</svg>
targets:
- [ ] router: Router
- [x] handlers: Handlers
- [ ] redis: Redis
why: Only `Handlers` has an outgoing arrow into `Redis`.
```

`q` is HTML containing an `<svg>` where each candidate element carries `data-id`. `targets` lists each selectable `id: label` (or bare `id`), marking one or more right targets `- [x]` and at least one wrong target `- [ ]`. With fewer than two wrong targets, also give a `hint`. Above the card or below the question the page states how many parts to tap (or `expect`).

### challenge

````md
## challenge
q: Set `start` and `end` so `letters.slice(start, end)` gives `['c', 'd']`.
```viz
{
  "type": "param",
  "kind": "cells",
  "caption": "Move `start` and `end`.",
  "ariaLabel": "Interactive slice challenge",
  "controls": [
    { "id": "start", "label": "start", "kind": "stepper", "min": 0, "max": 5, "value": 0 },
    { "id": "end", "label": "end", "kind": "stepper", "min": 0, "max": 5, "value": 1 }
  ],
  "items": ["'a'", "'b'", "'c'", "'d'", "'e'"],
  "highlight": "i >= start && i < end",
  "pointers": [
    { "label": "start", "at": "start", "hi": true },
    { "label": "end", "at": "end" }
  ],
  "output": "slice({start}, {end}) -> [{selected}]"
}
```
goal: start == 2 && end == 4
solution: start=2, end=4
why: Index `2` is `'c'` and stopping before index `4` keeps `'c'` and `'d'`.
````

`q` embeds a `param` or `machine` interactive visual (in a ```` ```viz ```` fence). `goal` is a pure expression checked on Check (`state`, `steps`, `lastEvent` for `machine`; control IDs for `param`) that must start `false` and become `true` after applying `solution` (`id=val, ...` for `param`; `ev1 -> ev2` for `machine`). With fewer than two changed controls or transition steps in `solution`, also give a `hint`.

## Hints

Every quiz card has a Hint button. Each tap reveals the next step: the card's own `hint` first, then automatic help: `mcq` and `fill` strike out wrong options until one remains, `hotspot` dims wrong targets until one remains, `order` places the next item, `blanks` fills the next blank with its right chip, `challenge` applies the next control change or transition up to the last step, `type` reveals how the answer starts. A right answer after a hint passes without the first-try bonus. Order hints from gentle to specific, each narrowing the search: the concept, then the file, then the part to change. Build names the cards that need an authored `hint`, and rejects a `type` card with fewer than two hints, because its automatic help adds no idea.

## Syntax highlighting

highlight.js colours every code sample, command, and code answer field, live as the learner types. A `lang` is one of:
- `text`: prose, uncoloured (the default for `type`)
- `shell`: bash, with command names and flags coloured; a `type` field also gets a `$` prompt
- `code`: the course language, course.json's `lang`
- any highlight.js name, such as `python`, `sql`, or `yaml`

Give every shell fence the language `shell`, and every fence in another language than the course's its own. A language the page does not bundle goes in course.json's `languages`.

## Explanation flow

Shape each unit and lesson as a causal progression rather than an inventory of facts. Match the pacing to the learner's level (`Master` compresses the naive model to a clause and moves quickly to invariants and edge cases; `Beginner` and `Intermediate` let each step breathe).

- **Framing question.** Open each unit—and each lesson that introduces a core mechanism—with one concrete question about something developers take for granted (what actually happens when X runs, where Y lives, why Z cannot happen). Bookend the lesson or unit by answering that exact question in the closing card and `recap`, flipping the naive intuition where reality breaks it.
- **Naive model first.** Before revealing a non-obvious mechanism or architecture, state the obvious naive approach and the concrete way it breaks (too slow, clobbers shared state, forces mass rewrites, or is too rigid), so the real design lands as an inevitable solution rather than a rule to memorize.
- **Toy before real.** Introduce every new mechanism, notation, or structure with the smallest toy that keeps the same shape (a lamp for a state machine, a 4-line list for a file format, a 3-call job for fault injection). Teach the toy with a visual and let the learner operate it (a `machine`, `step`, or `param` viz). Only then show the real artefact, mapping each real part to its toy counterpart with a toy → real table or sentence. For a new notation or language, write and run the toy in that notation before opening the real file. Never use a real file, real config, or real code as the first example of a mechanism the learner has not met. `Master` compresses the toy to one line rather than skipping it.
- **Job before fields.** Define a structure or mechanism by the problem it solves rather than listing every field or flag. Call out misleading names directly whenever the everyday label hides the real behaviour (for example, an environment being a birth snapshot rather than shared state, or a delete command actually unlinking one name).
- **Falsifiable probes.** Ground abstractions in tiny, concrete commands, inputs, or scenarios—especially cases that fail or surprise—to prove how the internals behave. Turn these probes into quiz cards that ask the learner to predict the outcome or failure mode, then explain the underlying cause in `why`.
- **Earned transitions.** Order cards and lessons so each answer exposes the puzzle, limitation, or contradiction that motivates the next. When a detail belongs to a later lesson or sits out of scope, defer it explicitly in one clause so the learner knows it is parked on purpose.
- **Checkpoint before stretching.** In a unit of four or more lessons, place a brief synthesis beat—a tight causal recap card—once the core mental model is built and right before lessons that stretch it into counterintuitive edge cases.

## Writing the cards

- **Bite.** One idea per card. A learn card fits on a phone screen without scrolling past the code sample; `lessons.mjs selfcheck` warns about any learn card taller than a 400x860px screen.
- **Level.** Pace cards to the learner's background: `Beginner` teaches prerequisites and vocabulary from scratch; `Intermediate` skips general basics and focuses on connections and tradeoffs; `Master` keeps `learn` cards tight and skimmable—leading with architecture, invariants, and gotchas—and quizzes edge cases and judgement.
- **Goal and depth.** Teach and quiz what serves the learner's stated goal and depth, and cut trivia outside it. For a high-level course on how a feature works, quiz the feature's steps, flows, decisions, and tradeoffs rather than syntax or constructs of the language it happens to be written in. For a low-level course, teach and quiz real names: the actual file, function, arguments, return value, callers, and what breaks when it changes, pointing to real paths so the learner can open the code next.
- **Explain why.** Whenever a `learn` card introduces a limitation, constraint, gotcha, or design choice, state the underlying mechanism, architectural constraint, or tradeoff that causes it—never just the rule on its own. Ground the reason in the code or authoritative source rather than inventing one. In quiz feedback, `why` gives the causal reason the right answer holds in one or two sentences instead of restating the answer.
- **Teach first.** Every quiz card is answerable solely from earlier cards in the lesson, earlier lessons in course order, or the code/visual shown in `q` itself. This applies at every level: `Intermediate` and `Master` skip outside prerequisites while still teaching every subject-specific fact, name, rule, and edge case before quizzing it. Trace each quiz answer back to a prior `learn` card or lesson; if a detail sits only in your research notes, a later card, or `why`, teach it first. Quiz each new concept within one or two cards of teaching it.
- **Self-contained.** The learner sees one card at a time, and missed quiz cards return at the end of the lesson. Put every scenario, sample input, state, code snippet, or diagram a card—`learn` or quiz—refers to right on that card (in the `learn` body, or in `q` / `code`), restated briefly or as a fresh case. Earlier cards and lessons supply the taught concepts, rules, and real names, never the details of a specific example case from another card or lesson; when a `learn` card or quiz builds on an earlier example, carry the needed snippet, values, or state onto the card so the learner never flips back.
- **Test behaviour and relationships.** Ask how the subject works in practice: what runs *before* or *after* a step, what one part hands to the next, why an order or choice matters, which branch handles a concrete scenario, or what breaks when something changes. Use an `order` card to test a whole sequence. Never quiz presentation trivia from a `learn` card—which step number something is, what sits at step X, list positions, or item counts; reframe any such question around adjacency, cause, or effect.
- **Link terms in context.** Give overloaded terms specific names in `terms:` (such as `Cache key` or `Git HEAD` rather than bare `Key` or `HEAD`). Link terms inline with `[[Term]]` or `[[display|Term]]` where a word carries that glossary sense—typically its first use in a lesson or where a refresher helps—and leave the same word plain whenever prose uses it in another sense.
- **Picture** every concept that is spatial, a flow, or numeric: a diagram, chart, or illustration in a `learn` card, or in a quiz `q` that asks the learner to read or manipulate it. Draw static or interactive visuals (`step`, `inspect`, `switch`, `param`, `machine`, or `widget`) from [`visuals.md`](visuals.md).
- **Recall over recognition.** Move from recognition (`mcq`, `fill`, `hotspot`) to active assembly (`order`, `blanks`, `challenge`) and exact recall (`type`). Every quiz card is checked programmatically.
- Make wrong options plausible: a real neighbouring file, a real but wrong step or function.
- A lesson holds 3–6 cards, so a bigger area gets more lessons rather than longer ones. Build rejects a lesson with fewer or more.
