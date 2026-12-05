# Writing lessons

A course is a folder of Markdown and JSON files compiled into one HTML page by [`scripts/lessons.mjs`](scripts/lessons.mjs). This file is the complete authoring contract.

## The course folder

```text
course.json        course settings and ordered unit manifest
syllabus.md        subject coverage table (see SKILL.md, Syllabus)
lessons/u1.md      one file per unit, holding its lessons in order
index.html         generated page; always update via build
```

```sh
node <skill-dir>/scripts/lessons.mjs init <course-dir>                   # initialize from sample
node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html> # import built page
node <skill-dir>/scripts/lessons.mjs check <course-dir> u2                # check units or lessons only
node <skill-dir>/scripts/lessons.mjs build <course-dir>                   # validate whole course + build
```

`check` with unit or lesson ids validates only those lessons; `build` validates the full course (including `syllabus.md` and `repo` top-level directories + contributing guide when `repo` is set), writes `index.html` deterministically, fills `syllabus.md`, and prints `Glossary:` coverage stats plus any `WARN:` gaps. Override `"repo"` for one run with `--repo <repo-dir>`.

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

- `title`: 2–4 words for the browser tab; `logoHtml`: top bar title (`<span>` takes muted styling).
- `storageKey`: stable progress key kept for the course's lifetime (`SKILL.md`, Saved progress).
- `homeUrl`: served URL when hosted over HTTP (optional).
- `lang`: primary highlight.js language, or `text` for non-code courses; `languages` (optional) loads extra highlight.js grammars from CDN.
- `repo`: git repo path relative to the course folder for whole-codebase low-level courses, or `null` for topic, library, single-feature, or high-level courses.
- `units`: ordered units with white-text-legible `color`, darker border `dark`, and ordered `lessons` id list matching `id:` in `lessons/`.

## Lesson files

A lesson file holds a unit's lessons, in course order, and is named by the unit id, such as `lessons/u1.md`:

````md
# Routing a request
id: u1l1
recap: The router matches the path and hands the request to one [[handler]].
covers: HTTP routing, Request lifecycle
terms:
- Route: A path pattern and the handler that serves it.
  <div class="tip"><b>Example:</b> `GET /orders/42` matches `/orders/:id` and invokes `getOrder`.</div>
- Handler: The function that turns one request into a response.
flashcards:
- What does a matching route hand the request to? :: One `handler` function mapped to that path in `src/routes.ts`.
- What is the role of `src/server.ts` vs `src/routes.ts`? :: `src/server.ts` starts listening; `src/routes.ts` maps URL paths to handlers.

## learn: Where routes live
<p>Every [[route]] maps a path to a [[handler]] in `src/routes.ts`.</p>
```ts
router.get('/orders/:id', «getOrder»)
```

## mcq
q: Which file declares the routes?
o:
- [ ] `src/server.ts`
- [x] `src/routes.ts`
- [ ] `src/db.ts`
why: `src/routes.ts` maps each path to its [[handler]]; the server only starts listening.

## fill
q: Fill the blank so the [[route]] serves `GET` requests.
code: router.____(path, getOrder)
o:
- [x] get
- [ ] post
- [ ] delete
why: `router.get` matches `GET`; `post` and `delete` match other methods.

# Handlers
id: u1l2
recap: A [[handler]] turns one request into one response.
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
q: Name the [[handler]] that serves `GET /orders/:id`.
accept:
- getOrder
hint:
- [[Handlers|Handler]] are named after what they do to an order.
- Open `src/routes.ts` and find the `/orders/:id` line.
why: `src/routes.ts` maps that path to `getOrder`.
````

- A lesson starts at a `# <lesson title>` line outside a fence and runs to the next one, so a `# ` line inside a learn body starts a new lesson; put a heading there as HTML.
- `id:` under the title is the lesson's id, the one `course.json` lists. Saved progress is kept by id, so an id never changes and is never reused, and a new lesson takes a new id wherever it goes in the file. Two lessons with one id, a listed id that no lesson has, and a lesson no unit lists are errors. A file that holds one lesson may leave out `id:`; its file name is then the id, so `lessons/u1l1.md` is lesson `u1l1`.
- The header under the title takes:
  - `recap:` one line shown when the lesson is done.
  - `covers:` the syllabus Areas this lesson teaches, comma-separated, matched without regard to case. Build lists the lesson in those rows. An Area whose name holds a comma still matches on one line; the list form (`covers:` then one `- ` line per Area) also works.
  - `terms:` one `- Term: meaning` line (or `- Term:` with 2-space indented continuation blocks) per term introduced (split at the first `: `). First definition wins across course order; continuation blocks support rich HTML, `<figure class="viz">`, ```` ```viz ````, `<table class="tbl">`, `<div class="flow">`, `<div class="tip">`, fenced code (`<= 41` cols), and `<img>`/`<video>`/`<audio>` media (keep `[[Term]]` links out of `terms:`).
  - `flashcards:` (optional) one `- <front> :: <back>` line per review card (split at the first ` :: `; single-line HTML with `` `code` ``, keeping `[[Term]]` links out). When omitted across all lessons, Flashcards falls back to `terms:`.
- `## learn: <heading>` starts a learn card. Its body is everything up to the next `## ` line.
- `## mcq`, `## fill`, `## blanks`, `## order`, `## type`, `## hotspot` and `## challenge` start quiz cards made of fields.
- A field is `name: value` at the start of a line. A field the card type does not take is an error that lists the fields it does take.
- A list field is `name:` followed by one `- ` line per item. In `mcq` and `fill` options, mark the right one `- [x]` and every other `- [ ]`; in `hotspot` `targets`, mark one or more right ones `- [x]`.
- `hint:` is one hint, or a list of hints revealed one at a time.
- Inside a ``` fence nothing is structure: `## `, `name:` and `- ` lines there are content.

### HTML fields

`recap`, terms, learn headings and bodies, `q`, `why`, `expect`, `hint` and `mcq` options are HTML. A value continues onto the following lines until the next field line, `- ` line, or `## ` line. Inside them:

- `` `x` `` becomes `<code>x</code>`, escaped for you, so `` `a<b` `` is safe. As in Markdown, a span ends at the next run of the same number of backticks on its line: `` `/` or `?` `` is two spans, and ``` ``x`y`` ``` is code that holds a backtick. An entity in a span stands for its character, so `` `a &lt; b` `` and `` `a < b` `` both show `a < b`. Backticks inside tags, `<pre>` and `<code>` stay as written. A backtick that no run closes is an error; write a literal one as `&#96;`.
- `[[Term]]` or `[[display|Term]]` turns a phrase in prose into an inline glossary popover (matched to `terms:` case-insensitively; `[[display|Term]]` shows `display` while opening `Term`, which handles plurals and disambiguated entries such as `[[HEAD|Git HEAD]]`). Link intended terms explicitly in `learn` cards, quiz fields (`q`, `why`, `hint`, `expect`), `recap`, and ```` ```viz ```` notes/captions so terms stay inspectable everywhere without underlining unrelated homographs. Inside HTML attributes, `<pre>`, `<code>`, `<svg>`, and backticks `[[…]]` stays literal; build rejects unknown terms, malformed brackets, and glossary links inside `mcq` buttons, `terms:`, or `flashcards:`. Write literal double brackets in prose as `&#91;&#91;`.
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
- Put a comment on its own line above the code.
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
- `<figure class="viz">`, an inline SVG diagram, chart, or illustration, in a ```` ```raw ```` fence or as HTML; or a ```` ```viz ```` fence for an interactive visual (`step`, `inspect`, `switch`, `param`, `machine`, `arithmetic`, or `widget`); see [`visuals.md`](visuals.md)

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

`q`, `o`, and `why` are HTML. Aim for 3–4 plausible choices (reserve two-option prompts for true binary contrasts, paired with an authored `hint`), matching length, specificity, code styling, and grammar across options so only real understanding picks the winner. Keep rationales inside `why:` rather than inline justification clauses on the right choice; `build` emits `WARN:` for meta giveaways (`All/None of the above`) and noticeably longer or self-justifying right options.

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

A one-line answer, checked automatically. It passes when, with whitespace trimmed and collapsed (and a leading `$` dropped for `shell`), it equals any literal in `accept` or matches any entry written as `/regex/flags`. `accept[0]` must be a literal shown on a miss; list real variants (reordered flags, `--long` forms, optional quotes) and anchor regexes with `^…$`. Give at least two hints. `code` is optional plain-text context above the field. Above the field the page states the expected form and matching rule ("One command. Spacing and a leading `$` are ignored; capitals count."); `expect` (HTML) overrides the expected form, describing shape and ignored syntax (e.g. "One command, flags in any order.") while keeping every accepted answer out of `expect` (`build` rejects leaked answers).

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

Shape each unit and lesson as a causal progression rather than an inventory of facts, paced to the learner's level (`Master` compresses the naive model to one clause and moves rapidly to invariants and edge cases; `Beginner` and `Intermediate` let each step breathe).

- **Framing question.** Open each unit—and each lesson introducing a core mechanism—with one concrete question about something developers take for granted. Answer that exact question in the closing card and `recap`, flipping naive intuition where reality breaks it.
- **Naive model first.** State the obvious naive approach and the concrete way it breaks (slowness, clobbered shared state, mass rewrites, rigidity) so the real design lands as an inevitable solution rather than an arbitrary rule.
- **Toy before real.** Introduce every new mechanism, notation, or structure on the smallest toy keeping the same shape (a two-state lamp for a state machine, a 4-line list for a file format, a 3-call job for fault injection) using a visual (`machine`, `step`, or `param` `viz`) before opening real files or real code. Map each real part back to its toy counterpart with a table or sentence (`Master` compresses the toy to one line).
- **Job before fields.** Define a structure or mechanism by the problem it solves before naming its fields or flags, and call out misleading names directly whenever the everyday label hides true behaviour.
- **Falsifiable probes.** Ground abstractions in tiny, concrete commands, inputs, or failing scenarios, turning them into quiz cards that ask learners to predict the outcome or failure mode and explain the underlying cause in `why`.
- **Earned transitions.** Order cards and lessons so each answer exposes the puzzle or constraint motivating the next; park out-of-scope details explicitly in one clause.
- **Checkpoint before stretching.** In units of 4+ lessons, place a tight causal recap beat once the core mental model is built and right before edge-case lessons.

## Writing the cards

- **Bite.** One idea per card; keep every learn card shorter than a 400x860px phone screen (`lessons.mjs selfcheck` flags `WARN:` on taller learn cards).
- **Level.** `Beginner` teaches prerequisites and vocabulary from scratch; `Intermediate` focuses on connections and tradeoffs; `Master` keeps `learn` cards tight and quizzes edge cases and judgement.
- **Goal and depth.** Teach and quiz what serves the confirmed goal and depth; quiz behaviour, flows, decisions, and tradeoffs for high-level courses, and real file paths, symbols, arguments, return values, callers, and breakage modes for low-level courses.
- **Explain why.** State the underlying mechanism, architectural constraint, or tradeoff behind every limitation, gotcha, or design choice—grounded in code or authoritative docs. Keep quiz `why` to 1–2 causal sentences.
- **Teach first.** Ensure every quiz answer is derivable solely from earlier `learn` cards, earlier lessons, or `q` itself; introduce every domain fact, rule, acronym, and edge case before quizzing it, and quiz new concepts within 1–2 cards.
- **Self-contained.** Carry any referenced scenario, sample input, state, snippet, or diagram onto the card itself (since missed cards return out of sequence and standalone Spaced Repetition Review Quizzes replay quiz cards outside their original lesson with a `Repeat lesson` shortcut on misses), relying on earlier cards only for taught concepts and names.
- **Test behaviour and relationships.** Quiz causal order, handoffs, branch behaviour, and failure modes (`order` for whole sequences) rather than step numbers, list positions, or presentation trivia.
- **Term & explanation completeness.** Before finishing a course, audit every domain term, acronym, signal/pin name, and prerequisite concept across sources, card prose, diagrams, and quizzes:
  - Explain each concept cleanly in a `learn` card where first needed (full scaffolding for `Beginner`; concise for `Intermediate`/`Master`), expanding acronyms on first use.
  - Register domain vocabulary broadly in `terms:` (disambiguating overloaded names such as `[[HEAD|Git HEAD]]`), enriching definitions beyond plain text with inline SVGs (`<figure class="viz">`), interactive ```` ```viz ````, comparison/truth tables (`<table class="tbl">`), concrete scenario blocks (`<div class="tip">` / `<div class="flow">`), highlighted code snippets (`<= 41` cols), or `<img>`/`<video>`/`<audio>` whenever a visual or example speeds intuition.
  - Link `[[Term]]` / `[[display|Term]]` inline on first use in `learn` cards and across `q`, `why`, `hint`, `expect`, and `recap` (for intended senses) so terms remain hoverable during quizzes.
  - Run `build` and resolve every `WARN:` (unused `terms:`, terms missing from `learn` cards, unlinked terms in quiz fields/`recap`, quizzed-before-taught terms, unexplained acronyms, and unexplained `<code>` tokens in quizzes).
- **Flashcards.** Author 1–3 high-signal `flashcards:` per lesson (`- <front> :: <back>`) targeting key rules, commands, tradeoffs, or failure modes alongside glossary `terms:`.
- **Picture** spatial, flow, comparison, or numeric concepts using [`visuals.md`](visuals.md). Default to interactive step-by-step walkthroughs (`step`, `inspect`, `switch`, stepped `arithmetic`) paired with a 1-sentence lead-in whenever a `learn` card teaches a multi-part diagram, reserving static `<figure class="viz">` SVGs for single-glance visuals and quiz prompts (`build` emits `WARN:` on static diagrams paired with long prose).
- **Recall over recognition.** Progress from recognition (`mcq`, `fill`, `hotspot`) to assembly (`order`, `blanks`, `challenge`) and exact recall (`type`).
- **Plausible distractors.** Craft wrong choices (`mcq` `o`, `fill` `o`, `blanks` `extra`) from real misconceptions, neighbouring files/APIs/steps, swapped roles, off-by-one/boundary slips, or credible failure modes so luck and elimination fail. Match length, technical specificity, code styling, and grammar across every option; put rationales in `why:` rather than inline justification clauses on the right choice, use concrete domain alternatives instead of meta fillers (`All/None of the above`), and keep distinctive prompt keywords from echoing solely in the right option.
- **Lesson length.** Keep 3–6 cards per lesson; split larger areas across multiple lessons.
