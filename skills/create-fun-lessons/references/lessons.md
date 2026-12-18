# Writing lessons

A course is a folder of Markdown and JSON files compiled into one HTML page by [`scripts/lessons.mjs`](../scripts/lessons.mjs). This file is the complete authoring contract.

## The course folder

```text
course.json        course settings and ordered unit manifest
syllabus.md        subject coverage table (see SKILL.md, Syllabus)
lessons/u1.md      one file per unit, holding its lessons in order
playgrounds.md     optional standalone interactive labs with programmatic checks
locales/<code>/    optional secondary languages (see Multi-language courses)
index.html         generated page; always update via build
```

```sh
node <skill-dir>/scripts/lessons.mjs init <course-dir>                             # initialize from sample
node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html>          # import built page (incl. locales)
node <skill-dir>/scripts/lessons.mjs i18n-init <course-dir> <code> [--default <root-code>] [--label "..."] # scaffold secondary locale
node <skill-dir>/scripts/lessons.mjs check <course-dir> u2 [--locale <code>]       # check units, lessons, or one locale
node <skill-dir>/scripts/lessons.mjs build <course-dir>                            # validate whole course + build
```

`build` validates the full course (including `syllabus.md` and `repo` top-level directories + contributing guide when `repo` is set), writes `index.html` deterministically, updates `syllabus.md`, and prints `Glossary:` stats plus any `WARN:` gaps. Override `"repo"` for one run with `--repo <repo-dir>`.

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
- `storageKey`: stable progress key kept for the course's lifetime ([`SKILL.md`](../SKILL.md), Saved progress).
- `homeUrl`: served URL when hosted over HTTP (optional).
- `lang`: primary highlight.js programming language, or `text` for non-code courses; `languages` (optional) loads extra highlight.js grammars from CDN. Neither field sets the course's spoken display language (use `i18n` below for spoken languages).
- `i18n` (optional): display-language config (`defaultLocale`, `locales`, optional `ui` overrides for `defaultLocale`); see [Multi-language courses (i18n)](#multi-language-courses-i18n).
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
  > `src/server.ts` only opens the port, not the [[route]] table.
- [x] `src/routes.ts`
- [ ] `src/db.ts`
why: `src/routes.ts` maps each path to its [[handler]]; the server only starts listening.

## fill
q: Fill the blank so the [[route]] serves `GET` requests.
code: router.____('/orders/:id', getOrder)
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
<p>The `getOrder` [[handler]] looks up the order by id and returns `200` JSON when found or `404` when missing.</p>

## mcq
q: What does `getOrder` return for `GET /orders/999` when order `999` is missing?
o:
- [ ] `200` with an empty object
- [x] `404` with a missing-order status
- [ ] `500` with a lookup error status
why: `getOrder` returns `404` when an id has no matching row; `500` is for unexpected server failures.

## type
q: Name the [[handler]] that serves `GET /orders/:id`.
accept:
- getOrder
hint:
- [[Handlers|Handler]] are named after what they do to an order.
- Combine the verb for reading with the singular resource name in camelCase.
why: `src/routes.ts` maps that path to `getOrder`.
````

- A lesson runs from one `# <lesson title>` line outside a fence to the next; write headings inside a `learn` body as HTML (`<h3>`).
- `id:` matches the lesson id listed in `course.json`. Keep each `id:` permanent and unique (progress keys on it; see [`SKILL.md`](../SKILL.md), Saved progress). A single-lesson file may omit `id:` to use its filename (`lessons/u1l1.md` -> `u1l1`).
- The header under the title takes:
  - `recap:` one line shown when the lesson is done.
  - `covers:` the syllabus Areas this lesson teaches, comma-separated, matched without regard to case. Build lists the lesson in those rows. An Area whose name holds a comma still matches on one line; the list form (`covers:` then one `- ` line per Area) also works.
  - `terms:` one `- Term: meaning` line (or `- Term:` with 2-space indented continuation blocks) per term introduced (split at the first `: `). First definition wins across course order; continuation blocks support rich HTML, `<figure class="viz">`, ```` ```viz ````, `<table class="tbl">`, `<div class="flow">`, `<div class="tip">`, fenced code (`<= 41` cols), and `<img>`/`<video>`/`<audio>` media.
  - `flashcards:` (optional) one `- <front> :: <back>` line per review card (split at the first ` :: `; single-line HTML with `` `code` ``). When omitted across all lessons, Flashcards falls back to `terms:`.
- `## learn: <heading>` starts a learn card. Its body is everything up to the next `## ` line.
- `## mcq`, `## fill`, `## blanks`, `## order`, `## match`, `## type`, `## hotspot` and `## challenge` start quiz cards made of fields.
- A field is `name: value` at the start of a line; a list field is `name:` followed by `- ` lines (mark right `mcq`/`fill`/`hotspot` choices `- [x]` and wrong ones `- [ ]`).
- Inside a ``` fence nothing is structure: `## `, `name:` and `- ` lines there are content.

### HTML fields

`recap`, terms, learn headings and bodies, `q`, `why`, `expect`, `hint`, `mcq` options, `match` `pairs` and `extra`, and wrong-option `>` diagnostics are HTML. A value continues onto the following lines until the next field line, `- ` line, or `## ` line. Inside them:

- `` `x` `` becomes `<code>x</code>`, escaped for you, so `` `a<b` `` is safe. As in Markdown, a span ends at the next run of the same number of backticks on its line: `` `/` or `?` `` is two spans, and ``` ``x`y`` ``` is code that holds a backtick. An entity in a span stands for its character, so `` `a &lt; b` `` and `` `a < b` `` both show `a < b`. Backticks inside tags, `<pre>` and `<code>` stay as written. A backtick that no run closes is an error; write a literal one as `&#96;`.
- `[[Term]]` or `[[display|Term]]` links a prose phrase to its `terms:` glossary popover (case-insensitive; `[[display|Term]]` handles plurals and disambiguated entries such as `[[HEAD|Git HEAD]]`). Place links in `learn` bodies, quiz fields (`q`, `why`, `hint`, `expect`, `>` diagnostics), `recap`, and ```` ```viz ```` notes/captions so terms stay inspectable without underlining unrelated homographs. Inside HTML attributes, `<pre>`, `<code>`, `<svg>`, and backticks `[[…]]` stays literal; escape literal double brackets in prose as `&#91;&#91;`. Keep glossary links out of `mcq` buttons, `match` `pairs` and `extra`, `terms:`, and `flashcards:` (`build` rejects them, malformed brackets, and unknown terms).
- A ``` fence becomes a code box, `<pre><code class="language-ts">` for ```` ```ts ````, escaped for you. It shows its text exactly, entities included, so write `<` itself; build rejects an entity in a fence named for a language that is not markup (such as ```` ```ts ````). Wrap the part that matters in `«…»` to highlight it. A highlight may run over line breaks, so a highlighted line stays highlighted when you break it to fit the code width. A `«` or `»` without its partner is an error. A fence with no language uses `lang` from course.json.
- A ```` ```raw ```` fence goes into the page exactly as written, for HTML the rules above would change.
- A ```` ```viz ```` fence compiles a JSON spec (plus optional `---` `<svg>` and `---` widget script sections) into an interactive `<figure class="viz viz-ix">`; see [`visuals.md`](visuals.md).
- Everywhere else write HTML: a literal `<` is `&lt;` and `&` is `&amp;`. An entity escaped twice, such as `&amp;lt;`, is an error, because the learner would see `&lt;`. To show that text on purpose, write `&#38;lt;`. For a guillemet in text, write `&laquo;` or `&raquo;`.
- A continuation line that starts with a lowercase `word:` starts a new field. Begin it with a tag, or put the value in a ```` ```raw ```` fence.
- Write HTML field values bare (lesson files are not YAML); wrap literal strings in backticks instead of outer quotes (`build` rejects values wrapped in matching `'…'` or `"…"`).

### Plain fields

`code`, and the items of `accept`, `items`, `answers`, `blanks` `extra` and `fill` options are plain text, shown exactly as written, so `«…»` does not highlight there and is an error. Give a one-line value on the field line, or write `name:` and a fence on the next line:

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
<div class="where"><code>src/cache.ts</code></div>
<div class="tip">A miss fills the cache, so the next read is fast.</div>
```ts
const hit = await «cache.get(key)»
```
````

Helpers for the body:
- `<div class="flow">` holding `.step` and `.arrow` divs, for a pipeline
- `<table class="tbl">`
- ``<div class="where">`path`</div>``, for a source file (the engine renders an inline file SVG icon automatically and strips legacy `📄` prefixes)
- `<div class="tip">`
- a ``` fence, with `«…»` around the part that matters
- `<figure class="viz">`, an inline SVG diagram, chart, or illustration (add `data-anim="flow|sequence|architecture|bars|line|cells|layers|tree"` for replayable motion), in a ```` ```raw ```` fence or as HTML; or a ```` ```viz ```` fence for an interactive visual (`step`, `inspect`, `switch`, `param`, `machine`, `arithmetic`, `playground`, or `widget`); see [`visuals.md`](visuals.md)

### mcq

```md
## mcq
q: Which status code means the order was not found?
o:
- [ ] `400`
  > `400` blames malformed input syntax, not a missing record. Which code means not found?
- [x] `404`
- [ ] `500`
  > `500` reports an unhandled server crash. Here the lookup ran cleanly and found no row.
why: `404` says the resource does not exist; `400` blames the request and `500` the server.
```

`q`, `o`, and `why` are HTML. Any wrong `[ ]` choice may carry one indented `> <diagnostic>` HTML line directly below it (forbidden on `[x]`) that exposes why that choice fails without spoiling the answer. Aim for 3–4 choices (or 2 for binary contrasts), following `Plausible distractors` below. The player deterministically balances option order at runtime, so never refer to choices by letter or position (such as "option A" or "the first choice").

### fill

```md
## fill
q: Fill the blank to read one order.
code: const order = await db.____(id)
o:
- [x] findOrder
- [ ] saveOrder
  > `saveOrder` writes changes back to storage rather than reading an existing row.
- [ ] deleteOrder
  > `deleteOrder` removes the order instead of fetching it.
why: `findOrder` reads; the other two change data.
```

`code` holds exactly one `____`. Options are plain text; wrong `[ ]` options accept the same indented `> <diagnostic>` HTML line. The player deterministically balances option order at runtime just like `mcq`, so never refer to choices by letter or position.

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

A line of code or a sentence with 2 or more blanks; tapping a chip from the bank puts it in the next empty blank, and tapping a filled blank sends its chip back. `answers` lists the chip for each `____` in order, and `extra` adds plausible spare chips (see `Plausible distractors` below). A blank passes when its chip's text equals its answer, so repeated chip texts are interchangeable. `lang: text` sets a sentence in prose. Above the bank the page states how many blanks there are and how many chips are spare. Feedback marks each blank right or wrong and, on a miss, shows the correct fill.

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

### match

```md
## match
q: Match each HTTP status code to its meaning.
pairs:
- `200` :: Request succeeded with a response body
- `404` :: Requested resource does not exist
- `500` :: Server hit an unexpected error
extra:
- Client sent invalid credentials
why: `200` confirms success, `404` reports a missing resource, and `500` signals a server crash; `401` covers invalid credentials.
```

Pair 3–6 items across two columns by tapping (or keyboard) from either side first. Write `pairs:` as `- <left> :: <right>` lines and optional `extra:` as spare right-side distractors. Left items must be distinct, and right items plus `extra` items must all be distinct. Both `pairs` and `extra` allow inline HTML and `` `code` ``, but forbid `[[Term]]` links and block markup (`<pre>`, `<figure>`, `<svg>`, `<table>`). The player deterministically shuffles the right column at runtime and checks every pair individually.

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

A one-line answer, checked automatically. It passes when, with whitespace trimmed and collapsed (and a leading `$` dropped for `shell`), it equals any literal in `accept` or matches any entry written as `/regex/flags`. `accept[0]` must be a literal shown on a miss; list real variants (reordered flags, `--long` forms, optional quotes) and anchor regexes with `^…$`. `code` is optional plain-text context above the field. Above the field the page states the expected form and matching rule ("One command. Spacing and a leading `$` are ignored; capitals count."); `expect` (HTML) overrides the expected form, describing shape and ignored syntax (such as "One command, flags in any order.") and omitting accepted answer text (`build` rejects leaked answers).

### hotspot

```md
## hotspot
q: Tap the part that reads from Redis.
<figure class="viz"><svg viewBox="0 0 320 110" role="img" aria-label="Router forwards to Handlers, which read Redis.">
  <g data-id="router"><rect class="box" x="12" y="14" width="90" height="34" rx="8"/><text x="57" y="31" dy=".35em" text-anchor="middle">Router</text></g>
  <path class="edge" d="M102 31H134"/>
  <g data-id="handlers"><rect class="box" x="136" y="14" width="90" height="34" rx="8"/><text x="181" y="31" dy=".35em" text-anchor="middle">Handlers</text></g>
  <path class="edge" d="M181 48V70"/>
  <g data-id="redis"><rect class="box soft" x="136" y="72" width="90" height="34" rx="8"/><text x="181" y="89" dy=".35em" text-anchor="middle">Redis</text></g>
</svg></figure>
targets:
- [ ] router: Router
- [x] handlers: Handlers
- [ ] redis: Redis
why: Only `Handlers` has an outgoing arrow into `Redis`.
```

`q` is HTML holding `<figure class="viz">` with an `<svg>` diagram (wrapping each candidate shape and `<text>` label in `<g data-id="...">`) or a `.viz-cards` HTML stage (putting `data-id="..."` on each candidate `.viz-card`; see [`visuals.md`](visuals.md)). `targets` lists each selectable `id: label` (or bare `id`), marking one or more right targets `- [x]` and at least one wrong target `- [ ]`. Above the card or below the question the page states how many parts to tap (or `expect`).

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

`q` embeds a `param` or `machine` interactive visual (in a ```` ```viz ```` fence). `goal` is a pure expression checked on Check (`state`, `steps`, `lastEvent` for `machine`; control IDs for `param`) that must start `false` and become `true` after applying `solution` (`id=val, ...` for `param`; `ev1 -> ev2` for `machine`).

## Hints

Every quiz card has a Hint button. Author `hint:` as one line or a `- ` list, ordered gentle to specific. Each tap reveals the next authored `hint` first, then automatic help: `mcq` and `fill` strike out wrong options until one remains, `hotspot` dims wrong targets until one remains, `order` places the next item, `match` locks one pair at a time (leaving at least two choices when 1-to-1 with no `extra` items), `blanks` fills the next blank with its right chip, `challenge` applies the next control change or transition up to the last step, and `type` reveals how the answer starts. Write authored hints as Socratic narrowing questions that expose a contradiction or test a constraint ("If `start` moves past `end`, how many cells stay highlighted?"); avoid file pointers ("Check line 3"). Build requires 2+ authored hints on `type`, and 1+ on cards with fewer than 2 wrong choices or steps (2-option `mcq`/`fill`, `hotspot` with `<2` wrong targets, `challenge` with `<2` solution steps). A right answer after a hint passes without first-try credit.

**Probe before Reveal.** On a first wrong check (`Skip` reveals immediately), if a `3+` option `mcq`/`fill` card has a matching `>` diagnostic or any card has an unshown authored `hint` (leaving at least two choices on `mcq`/`fill`/`hotspot`, or at least two unlocked pairs on `match`), the engine probes in place without revealing `Answer:`. A probed card loses first-try credit, schedules Box `0` for spaced review, relabels `Skip` to `Show answer`, and reveals the full answer if the learner misses a second time or clicks `Show answer`.

## Syntax highlighting

highlight.js colours every code sample, command, and code answer field, live as the learner types. A `lang` is one of:
- `text`: prose, uncoloured (the default for `type`)
- `shell`: bash, with command names and flags coloured; a `type` field also gets a `$` prompt
- `code`: the course language, course.json's `lang`
- any highlight.js name, such as `python`, `sql`, or `yaml`

Give every shell fence the language `shell`, and every fence in another language than the course's its own. A language the page does not bundle goes in course.json's `languages`.

## Explanation flow

Shape each unit and lesson as a causal progression rather than an inventory of facts, paced to the learner's level (`Master` compresses the naive model to one clause and moves rapidly to invariants and edge cases; `Beginner` and `Intermediate` let each step breathe).

- **Framing question.** Open each unit, and each lesson introducing a core mechanism, with one concrete question about something developers take for granted. Answer that exact question in the closing card and `recap`, flipping naive intuition where reality breaks it.
- **Naive model first.** State the obvious naive approach and the concrete way it breaks (slowness, clobbered shared state, mass rewrites, rigidity) so the real design lands as an inevitable solution rather than an arbitrary rule.
- **Toy before real.** Introduce every new mechanism, notation, or structure on the smallest toy keeping the same shape (a two-state lamp for a state machine, a 4-line list for a file format, a 3-call job for fault injection) using a visual (`machine`, `step`, or `param` `viz`) before opening real files or real code. Map each real part back to its toy counterpart with a table or sentence (`Master` compresses the toy to one line).
- **Isomorphic analogy.** When teaching an unfamiliar system by analogy to a familiar one, state the familiar model's boundary or rollover rule first (such as Base 10 hitting `9 + 1 = 10` to reset the column to `0` and carry `1` left), then pair structurally isomorphic examples where every step, trigger, and overflow maps 1-to-1 (such as Base 10 `9091 + 910 = 10001` beside Base 2 `1011 + 0110 = 10001`, mirroring every `9 + 1 → 10` carry with `1 + 1 → 10₂`).
- **Ordered derivation.** Derive every unfamiliar number sequence, positional weight (such as `8-4-2-1` from Base 2 `2^3, 2^2, 2^1, 2^0` right after familiar Base 10 `10^3, 10^2, 10^1, 10^0`), constant offset (such as BCD `+6` from `16 - 10`), or formula from concepts already in the learner's hands before placing those numbers into headings, control labels, diagrams, or calculation steps.
- **Job before fields.** Define a structure or mechanism by the problem it solves before naming its fields or flags, and call out misleading names directly whenever the everyday label hides true behaviour.
- **Falsifiable probes.** Ground abstractions in tiny, concrete commands, inputs, or breaking edge cases that the learner can test against reality rather than accept on faith.
- **Derivable before lecture.** Keep `Teach first` strict for vocabulary, symbol names, derived numbers, and arbitrary facts. Once a core rule or toy model is taught, place a prediction or flaw-spotting quiz before the `learn` card that summarizes the consequence, so `why` and the next card confirm what the learner derived.
- **Earned transitions.** Order cards and lessons so each answer exposes the puzzle or constraint motivating the next; park out-of-scope details explicitly in one clause.
- **Checkpoint before stretching.** In units of 4+ lessons, place a tight causal recap beat once the core mental model is built and right before edge-case lessons.
- **Mixed capstone.** In courses with 3 or more units, end the final unit with a mixed-assessment capstone lesson (at least 3 quiz cards and at most 1 framing `learn` card) combining cold recall across earlier units with one integrative scenario (`build` emits `WARN:` if omitted).

## Writing the cards

- **Bite.** One idea per card; keep every learn card shorter than a 400x860px phone screen (`lessons.mjs selfcheck` flags `WARN:` on taller learn cards).
- **Level and depth.** Match the confirmed knowledge level ([`SKILL.md`](../SKILL.md)) and depth (`Master` keeps `learn` cards tight and quizzes edge cases and judgement; high-level quizzes behaviour, flows, decisions, and tradeoffs; low-level quizzes real file paths, symbols, arguments, return values, callers, and breakage modes).
- **Explain why.** State the underlying mechanism, architectural constraint, tradeoff, or contradiction in 1–2 direct causal sentences across `why`, `hint`, and `>` diagnostics, grounded in code or authoritative docs.
- **Teach first.** Build every lesson and card strictly from concepts taught in earlier lessons or earlier `learn` cards of the current lesson. Introduce every vocabulary term, symbol, acronym, derived number, and underlying rule before using it in headings, controls, prose, or quizzes, keep prose and `recap` free of forward teasers to future units' terms or acronyms, and draw quiz choices and distractors exclusively from already-taught concepts or concrete misconceptions about the current mechanism (`build` warns on forward `[[Term]]` links and out-of-order quiz acronyms or `<code>` tokens); quiz new concepts within 1–2 cards.
- **Self-contained.** Carry any referenced scenario, sample input, state, snippet, or diagram onto the card itself (missed cards return out of sequence and standalone Review replays quiz cards outside their lesson), relying on earlier cards only for taught concepts and names.
- **Test behaviour and relationships.** Quiz causal order, handoffs, branch behaviour, and failure modes (`order` for whole sequences) rather than step numbers, list positions, or presentation trivia.
- **Full words over abbreviations.** Spell out words in prose and diagrams (`elementary school` / `sekolah dasar`, `for example` / `misalnya`, `through` / `sampai`, `Register`) instead of casual, regional, or shorthand abbreviations (`SD`, `mis.`, `s.d.`, `Reg`, `XFR`). Use an abbreviation only when it is both widely standard in the target language or field and part of what the course actually teaches, expanding it on first use (such as `LSB (Least Significant Bit)`).
- **Term & explanation completeness.** Before finishing a course, audit every domain term, acronym, signal/pin name, and prerequisite concept across sources, prose, diagrams, and quizzes:
  - Explain each concept in a `learn` card where first needed (scaffolding matched to level), spelling out terms per **Full words over abbreviations**.
  - Register domain vocabulary broadly in `terms:` (disambiguating overloaded names such as `[[HEAD|Git HEAD]]`), adding rich visuals, tables, scenario blocks, code, or media (`terms:` above) whenever intuition benefits.
  - Link `[[Term]]` / `[[display|Term]]` across `learn` and quiz fields per **HTML fields** above so terms remain hoverable during quizzes.
  - Run `build` and resolve every `WARN:` (`build` checks unused `terms:`, missing `learn` coverage, forward `[[Term]]` links to later lessons, unlinked terms in quizzes/`recap`, quizzed-before-taught terms, unexplained acronyms, and unexplained `<code>` tokens).
- **Flashcards.** Author 1–3 high-signal `flashcards:` per lesson (`- <front> :: <back>`) targeting key rules, commands, tradeoffs, or failure modes alongside glossary `terms:`.
- **Visuals.** Picture spatial, flow, comparison, or numeric concepts in both `learn` and quiz cards using the copy-ready templates in [`visuals.md`](visuals.md): default `learn` walkthroughs to interactive step-by-step `viz` blocks over prose-heavy static SVGs, add `data-anim="..."` on single-glance illustrations when showing movement, sequence, or growth helps (avoiding `data-anim` on `hotspot` prompts), and attach an inline visual or media aid (`viz`, `<figure class="viz"><svg>`, `<table>`, or `<pre><code>`) inside `q` whenever a quiz tests spatial layout, vertical column math, circuits/pins, waveforms, bit positions, or state structure (attach a stacked `"type": "arithmetic"` block with `"?"` cells rather than writing column math as horizontal prose; `build` warns on prose-heavy static `learn` diagrams, plain-text stacked math quizzes, and shifted single-column carries).
- **Recall over recognition.** Progress from recognition (`mcq`, `fill`, `hotspot`) to assembly (`order`, `match`, `blanks`, `challenge`) and exact recall (`type`).
- **Socratic quiz archetypes.** Test reasoning on fresh inputs, scenarios, or claims across five moves: predict an outcome on concrete code or inputs, explain the causal mechanism in `why`, find the flaw in a plausible claim or broken snippet, apply an invariant to a novel scenario, and probe a boundary edge case right after a core check.
- **Second angle and callbacks.** Re-test important invariants from a second card type later in the unit (`mcq` prediction → `challenge`/`blanks`/`type`), and weave brief interleaved callback questions from earlier units into later lessons without preceding recap cards.
- **Plausible distractors.** Craft wrong choices (`mcq` `o`, `fill` `o`, `blanks` `extra`, `match` `extra`) from real misconceptions, already-taught neighbouring files/APIs/steps, swapped roles, off-by-one/boundary slips, or credible failure modes so luck and elimination fail, pairing wrong `mcq`/`fill` choices with `>` misconception diagnostics whenever a distractor reflects a concrete wrong model. Match length, technical specificity, code styling, and grammar across every option; put rationales in `why:` rather than inline justification clauses on the right choice, use concrete domain alternatives instead of meta fillers (`All/None of the above`), and keep distinctive prompt keywords from echoing solely in the right option.

## Playgrounds

Add an optional `playgrounds.md` file beside `course.json` when a topic benefits from free-form experimentation backed by programmatic verification (for example, creating arithmetic problems or wiring logic gates). You can also embed any playground spec inside a `learn` card using ```` ```viz ```` with `"type": "playground"`.

Each playground entry in `playgrounds.md` starts with `# <title>`, header fields (`id:`, optional `unit:`, `summary:`), and one ```` ```playground ```` fence holding its JSON spec (plus optional `---` `<svg>` and `---` `script` sections for `kind: "custom"`):

````md
# Addition lab
id: pg-add
unit: u1
summary: Create your own addition or subtraction problem in base 10 or base 2 and check your answer.

```playground
{
  "kind": "arithmetic",
  "ops": ["+", "-"],
  "bases": [10, 2],
  "defaultBase": 10,
  "maxDigits": 4,
  "initial": { "a": "47", "b": "38", "op": "+", "base": 10 },
  "presets": [
    { "label": "Carry cascade", "a": "99", "b": "14", "op": "+", "base": 10 },
    { "label": "4-bit binary", "a": "1011", "b": "0110", "op": "+", "base": 2 }
  ]
}
```

# Logic gate builder
id: pg-logic
unit: u1
summary: Wire logic gates, flip inputs, and verify live outputs against the truth table.

```playground
{
  "kind": "logic",
  "inputs": ["A", "B"],
  "outputs": ["OUT"],
  "gates": ["AND", "OR", "NOT", "NAND", "NOR", "XOR"],
  "maxGates": 6,
  "initial": {
    "gates": [{ "id": "g1", "type": "XOR", "inputs": ["A", "B"] }],
    "outputs": { "OUT": "g1" }
  },
  "goals": [
    { "id": "xor", "label": "XOR gate", "prompt": "Output `1` only when `A` and `B` differ.", "expr": { "OUT": "(A && !B) || (!A && B)" } },
    { "id": "nand", "label": "NAND gate", "prompt": "Output `0` only when both `A` and `B` are `1`.", "expr": { "OUT": "!(A && B)" } }
  ]
}
```
````

Supported `kind` values:
- `arithmetic`: Create-your-own column math (`ops`: 1–3 of `+`, `-`, `*`; `bases`: subset of `[2, 8, 10, 16]`; `defaultBase`; `maxDigits`: `1..8`; optional `allowNegative`, `showWork`, `initial`, `presets`). Checks answers with `BigInt` precision, diagnoses the first wrong column, and reveals carries, borrows, or partial products.
- `logic`: Interactive gate builder (`inputs`: `1–4` names; `outputs`: `1–3` names; `gates`: subset of `AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR`, `XNOR`, `BUF`; `maxGates`: `1..8`; optional `initial` circuit; optional `goals` with `id`, `label`, `prompt`, `expr`, `maxGates`, `allowedGates`, where `prompt` compiles inline `` `code` `` and `[[Term]]` links). Enforces acyclic wiring and verifies all $2^n$ truth-table rows programmatically.
- `formula`: General create-your-own-problem lab (`inputs`: `1–4` controls of kind `number`, `stepper`, `range`, `toggle`, or `select`; `question` template compiling inline `` `code` `` and `[[Term]]` links and expanding `{id}` and pure `{expr}` placeholders such as `` `MOD-{2 ** n}` ``; `answer` with pure `expr`, optional `format`, `unit`, `tolerance`; optional `explain` breakdown rows and `presets`; `toggle` inputs share [`param` toggle formatting](visuals.md#param)).
- `custom`: Scripted lab with an optional inline `<svg>` after `---` and a third `---` JS section using `ctx.svg`, `ctx.controls.button(label, fn, { variant })`, `stepper`, `range`, `toggle`, `input(label, { width, inputMode, onSubmit }, fn)`, `select`, and `tabs`, plus `ctx.setNote(html)`, `ctx.setResult({ ok, title, detail, expected })`, `ctx.onCleanup(fn)`, and `ctx.reduced`.

## Multi-language courses (i18n)

A course can ship in one language or multiple languages inside the same self-contained `index.html`. The default language stays at the course root so existing single-language courses upgrade in place without moving files or invalidating saved progress.

### Root `course.json` `i18n` block

Add an `i18n` object to root `course.json`. Keep `lang` and `languages` strictly for highlight.js programming languages.

```json
"i18n": {
  "defaultLocale": "en",
  "locales": [
    { "code": "en", "label": "English", "short": "EN" },
    { "code": "es", "label": "Español", "short": "ES" }
  ]
}
```

- `defaultLocale`: lowercase BCP 47 tag matching one entry in `locales`.
- `locales`: ordered array of `{ code, label, short?, dir? }` objects:
  - `code`: lowercase BCP 47 language tag (`en`, `es`, `pt-br`).
  - `label`: autonym displayed in the language switcher and picker (`English`, `Español`, `日本語`).
  - `short` (optional): 1–4 character uppercase badge shown on the topbar button (defaults to the primary subtag, up to 4 characters).
  - `dir` (optional): `"ltr"` or `"rtl"` (defaults to `"rtl"` for `ar`, `fa`, `he`, `iw`, `ps`, `sd`, `ug`, `ur`, `yi`, and `"ltr"` otherwise).
- `ui` (optional for English, required for any other default locale; root `course.json` only): UI chrome dictionary for `defaultLocale`. English (`en`, matched by exact tag or primary subtag such as `en-gb`) is the sole built-in UI pack in `scripts/i18n.mjs`. For any other default locale, `i18n.ui` must provide every key from `UI_EN` in `scripts/i18n.mjs` with matching `{placeholder}` names and valid `Intl.PluralRules` plural objects (`zero`, `one`, `two`, `few`, `many`, `other`, always including `other`).
- **Monolingual non-English courses**: list a single locale in `i18n.locales` matching `defaultLocale`, provide `i18n.ui`, and omit `locales/`.

### Secondary locale layout (`locales/<code>/`)

Store each non-default locale in `locales/<code>/`:

```text
locales/es/
  course.json       localized title, logoHtml, heading, subtitle, units, and ui
  lessons/u1.md     translated unit files with matching id: lines and no covers:
  playgrounds.md    required if and only if root has playgrounds.md
```

- **`locales/<defaultLocale>/` is forbidden**: `build` rejects it because the default locale lives at the course root.
- **`locales/<code>/course.json` allowlist**: accepts only `title`, `logoHtml`, `heading`, `subtitle`, `units` (an object mapping each root unit `id` to `{ "title": "...", "blurb": "..." }`), and `ui` (optional overrides for `en*`; required full dictionary for every other language). Structural fields (`storageKey`, `homeUrl`, `lang`, `languages`, `repo`, `i18n`, unit `color`/`dark`/`lessons`) belong only in root `course.json`.
- **`locales/<code>/lessons/*.md`**: keep the exact lesson `id:` lines from root. Omit `covers:` because `syllabus.md` coverage lives on root lessons (`build` rejects `covers:` in secondary locales).
- **`locales/<code>/playgrounds.md`**: include it if and only if the course root has `playgrounds.md` (`build` rejects missing or extra `playgrounds.md` files).

### Scaffolding, checking, and round-tripping

```sh
# Add a new locale to a course and scaffold locales/<code>/ from root files
node <skill-dir>/scripts/lessons.mjs i18n-init <course-dir> es --label "Español"
node <skill-dir>/scripts/lessons.mjs i18n-init <course-dir> en --default es --label "English"
node <skill-dir>/scripts/lessons.mjs i18n-init <course-dir> ar --label "العربية" --short AR --dir rtl

# Validate one locale (or specific units/lessons in that locale) against root parity
node <skill-dir>/scripts/lessons.mjs check <course-dir> --locale es
node <skill-dir>/scripts/lessons.mjs check <course-dir> u1 --locale es

# Validate all locales, build index.html, and run multi-locale browser self-checks
node <skill-dir>/scripts/lessons.mjs build <course-dir>
node <skill-dir>/scripts/lessons.mjs selfcheck <course-dir>

# Import a built multi-language HTML page back into root files plus locales/<code>/
node <skill-dir>/scripts/lessons.mjs init <course-dir> --from <page.html>
```

`i18n-init` updates root `course.json`, copies root lessons (without `covers:`) and `playgrounds.md` into `locales/<code>/`, seeds `"ui"` from `UI_EN` for any non-English locale (including `i18n.ui` in root `course.json` when upgrading a non-English root course with `--default <root-code>`), and refuses to overwrite existing files. `init --from` round-trips all embedded locales and preserves custom `ui` dictionaries.

### Structural parity rules

`scripts/schema.mjs` enforces strict structural parity between every secondary locale and the default locale so learners can switch languages mid-lesson, mid-probe, or mid-review without losing state or progress:

- **Units and lessons**: identical unit count, unit IDs, order, `color`, and `dark`; identical lesson count, lesson IDs, and order in each unit.
- **Cards**: identical card count, card type (`t`), `lang`, and authored `hint:` count per lesson.
- **`mcq` and `fill`**: identical option count, same `[x]` correct option index (`a`), and identical wrong-option indices carrying `>` diagnostics.
- **`order`, `match`, and `blanks`**: identical `items:` count on `order`; identical `pairs:` count and `extra:` count on `match`; identical `answers:` count and `extra:` count on `blanks`.
- **`hotspot`**: identical target `data-id` list in the same order and identical `[x]` answer indices (`a`).
- **`challenge`**: identical `goal`, identical `solution`, and matching `param`/`machine` visual type and control/state/event/transition IDs.
- **Interactive `viz` blocks**: identical sequence of `viz` types in each `learn` body and quiz `q`, plus matching structure (`step`/`arithmetic` step count, `switch` view count, `inspect` `items` keys, `param` `kind` and `controls` `id:kind` list, `machine` `initial`/`states`/`events`/`transitions` IDs).
- **Glossary and flashcards**: identical `terms:` count per lesson (and total `GLOSSARY` length), and identical `flashcards:` count per lesson.
- **Playgrounds**: identical playground count, IDs, order, `unit`, `kind`, and structural spec fields (`arithmetic` `ops`/`bases`/`maxDigits`/`allowNegative`; `logic` `inputs`/`outputs`/`gates`/`maxGates`/`goals` IDs, expressions, and gate limits; `formula` `inputs` IDs/kinds/min/max/step/option values and `answer` `expr`/`format`/`tolerance`).

### Glossary links and bilingual search

- `[[Term]]` and `[[display|Term]]` links in each locale resolve strictly against that locale's own `terms:`.
- Keep each locale's `terms:` in the same order as the default locale so glossary entries align by index. The glossary sidebar indexes terms across locales, so learners can search by either the active language term or the default language term.

### Localized authoring quality

- Translate prose, headings, recaps, distractors, hints, `>` diagnostics, `why:` rationales, flashcards, glossary terms/definitions, and visible diagram labels naturally into idiomatic target-language prose instead of literal word-for-word translation.
- Preserve code identifiers, file paths, CLI commands, API names, protocol tokens, and syntax unchanged across locales.
- Keep every `<pre>` code block (including translated code comments) and `fill`/`blanks` chip within the `41`-column phone width limit in every locale.
