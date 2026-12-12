# Visuals

CSS-wrapping `.viz-cards` HTML stages, static 320–440-unit inline SVGs, and interactive `viz` blocks styled with `.viz` theme classes. Sample lesson `u1l2` in [`template.html`](../template.html) shows static and animated visuals, and `u1l3` shows interactive modes.

## Picking a pattern

| The concept is | Draw |
|---|---|
| a pipeline with no branches | the `.flow` HTML helper (see [`lessons.md`](lessons.md)) |
| un-wired bit or place-weight rows, side-by-side comparison cards, or summary and inspector card decks | [Card grids (`.viz-cards`)](#card-grids-viz-cards) (static, `param`, `inspect`, `switch`, `step`, or `hotspot`) |
| walking through a multi-part diagram, circuit, flow, sequence, architecture, or code synced with a diagram (default over static + prose) | [Interactive: Step](#step) |
| parts of a system with details on tap | [Interactive: Inspect](#inspect) |
| two branches or a before/after tradeoff | [Interactive: Switch](#switch) |
| inputs affecting cells, bars, curves, or shapes | [Interactive: Param](#param) |
| a lifecycle with valid and blocked transitions | [Interactive: Machine](#machine) |
| vertical column-by-column arithmetic (addition, subtraction, carry/borrow, 2's complement, multiplication, base comparison) | [Arithmetic](#arithmetic) |
| open-ended experimentation with programmatic answer or circuit verification inside a card | [Interactive: Playground](#playground) |
| custom interactive behaviour beyond the above | [Interactive: Widget](#widget) |
| a self-explanatory glance (1 short line), animated diagram, or static quiz `q` | [Flow](#flow), [Sequence](#sequence), [Architecture](#architecture), [Bar chart](#bar-chart), [Line chart](#line-chart), [Illustration](#illustrations) (add `data-anim="..."` for replayable motion) |

A visual earns its card when the learner would otherwise hold the picture in their head. **Interactive step-by-step before static:** whenever a `learn` card walks through multiple parts, branches, signals, gates, or stages of a diagram, pair a 1-sentence framing lead-in with an interactive `step` (or `inspect`, `switch`, `param` with `"tour"`, or stepped `arithmetic`) visual so each step highlights active parts and dims the rest directly beside its `note`. Reserve static `<figure class="viz">` SVGs for single-glance pictures (at most one short sentence) and quiz `q` prompts (`build` emits `WARN:` on static diagrams paired with long prose). Place visuals inside a `learn` card's `body`, a quiz `q` after the question text, or an indented `terms:` glossary entry.

**Visual media on quizzes:** Attach an inline visual or structured media aid inside `q` (```` ```viz ```` `arithmetic`, `step`, `switch`, or `machine`, static `<figure class="viz"><svg>`, compact `<table class="tbl">`, or aligned `<pre><code>`) whenever a quiz (`mcq`, `type`, `fill`, `order`, `blanks`, etc.) tests spatial layout, vertical column math, circuit/gate/pin connections, timing waveforms, bit positions, or state structure so the learner sees the arrangement directly. For stacked arithmetic quizzes (carries, borrows, 2's complement, multi-digit operations), attach a stacked `"type": "arithmetic"` block with `"?"` cells for the target output rather than horizontal prose alone (`build` warns on plain-text stacked or multi-bit column math quizzes). Style every candidate box neutrally in static `mcq` or `hotspot` prompts so layout reveals nothing early.

## The frame

```html
<figure class="viz"><svg viewBox="0 0 W H" role="img" aria-label="What the picture shows, as one or two sentences">
  …shapes…
</svg><figcaption>One line saying what to notice.</figcaption></figure>
```

- **Canvas.** Wrap every static and `hotspot` visual inside `<figure class="viz">…</figure>` (`build` rejects bare `<svg>` or `.viz-cards` outside `.viz` or ```` ```viz ````). Choose `<div class="viz-cards">` for un-wired card or cell collections so CSS Flexbox wraps items cleanly across phone and desktop widths; reserve `<svg>` for connected diagrams with `.edge` wires, charts, and 2D geometric shapes. On `<svg>`, set `viewBox` width `W` to `320` for 1–2 columns, `360–440` for 3-column `LR` circuits or 4-leaf trees, and switch 4+ sequential stages to `TB` layout. Both `.viz-cards` and `<svg>` fill the card up to `520px` wide; `style="--w:360px"` on `figure` caps a compact visual lower. Pick `H` to fit SVG shapes plus `8` units of margin.
- **Text alternative.** `aria-label` says what a reader would take from the picture, with the numbers for a chart. The checker requires `viewBox`, `role="img"`, and `aria-label` on every svg, and rejects a fixed `width`.
- **Labels.** Text renders at 12 units (11 for `sub` and `mono`), about 6.6 units per character, so a 112-wide box holds 15 characters. Centre text with `text-anchor="middle"` and `dy=".35em"` on the box's centre point. Keep every label inside its enclosing `.box`, inside the `viewBox`, and clear of other labels (`selfcheck` audits bounding boxes across all cards and states). Write `<` in a label as `&lt;`.
- **Colour** comes from these classes, which read the theme's tokens; the accent is the unit's `color`.

| Class | On | Draws |
|---|---|---|
| `box` | `rect`, `path` | a node: card fill, border stroke; add `hi` for the one that matters, `soft` for a muted store or external service |
| `zone` | `rect` | a dashed boundary around a group, such as a service or a package |
| `edge` | `path` | an arrow; add `flow` for steady directional motion, `back` for a reply or return (dashed), `hi` for the path that matters |
| `life` | `path` | a sequence diagram lifeline |
| `axis`, `grid` | `path` | chart axes and gridlines |
| `fill` | `rect` | a bar in the accent; add `alt` for a muted comparison bar |
| `series`, `area`, `dot` | `path`, `circle` | a chart line, the tint under it, a marked point |
| `sub`, `mono`, `on` | `text` | muted text, code text, white text on a `fill` |

- **Directed flow layout.** Arrange every multi-node causal, circuit, pipeline, or signal-flow diagram along one primary axis. Left-to-right (`LR`) places inputs and sources on the left, intermediate gates or stages in the middle, and outputs on the right; top-to-bottom (`TB`) places sources at the top, intermediate stages in the middle, and outputs at the bottom. Leave `>= 24` units vertical gap between rows, `>= 32` units horizontal gap between connected columns, `>= 16` units between parallel orthogonal wire trunks, and `>= 18` units of straight arrow entry before `marker-end` (`selfcheck` fails with `box-too-close` when connected `.box` shapes sit closer than `16` units). Connect every stage to its neighbours with orthogonal `.edge` paths (`H` and `V` segments ending 2 units before the target border so the arrowhead touches it) drawn from source `M` to destination `marker-end`, and reserve `.edge.back` for feedback or return loops. Interactive `viz` modes animate active `.is-hi` and `.is-rel` edges and hold inactive `0` wires still; add `data-flow="lr"` or `data-flow="tb"` on static `<svg>` (or `data-flow` on static `<figure class="viz">`, or `class="edge flow"` on individual always-on paths) for steady forward motion.
- **Panning and node dragging.** Node dragging (with live orthogonal `.edge` re-routing, stage `viewBox` panning, and a `Reset view` control) activates automatically on connected node-and-edge `<svg>` graphs (`>= 2` visible `.box` shapes and `>= 1` `.edge` paths, excluding `hotspot`, `sequence`, `cells`, `arithmetic`, `logic` pin-wiring playgrounds, and `.axis`/`.series` charts). Set `data-draggable="true"` on `<figure>` or `<svg>` to opt another `<svg>` in, or `data-draggable="false"` to keep a connected graph fixed.

### Card grids (`.viz-cards`)

Use `<div class="viz-cards">` instead of `<svg>` whenever boxes carry no `.edge` wires between them (such as bit-weight rows, side-by-side comparison cards, and inspector or `hotspot` card decks). Each `.viz-card` grows and wraps cleanly (`flex: 1 1 var(--card-min, 104px); max-width: 260px`; set `style="--card-min:148px"` on `.viz-cards` for wider 2-column comparison cards). Put `.viz-card-k` on the muted header key, `<strong>` or `.viz-card-v` (add `.mono` for code/bit values) on the primary value, and `<small>` on a sub-label; add `.hi` for highlighted cards and `.soft` for muted cards.

```html
<figure class="viz"><div class="viz-cards">
  <div class="viz-card hi" data-id="b3"><span class="viz-card-k">MSB (8)</span><span class="viz-card-v mono">1</span><small>2^3 = 8</small></div>
  <div class="viz-card" data-id="b2"><span class="viz-card-k">Weight 4</span><span class="viz-card-v mono">0</span><small>2^2 = 4</small></div>
  <div class="viz-card hi" data-id="b1"><span class="viz-card-k">Weight 2</span><span class="viz-card-v mono">1</span><small>2^1 = 2</small></div>
  <div class="viz-card" data-id="b0"><span class="viz-card-k">LSB (1)</span><span class="viz-card-v mono">0</span><small>2^0 = 1</small></div>
</div><figcaption>Active bit weights sum to <code>8 + 2 = 10</code>.</figcaption></figure>
```

### Replayable animations

Add `data-anim="<preset>"` on `<figure class="viz" data-anim="...">` whenever showing movement, sequence, or growth makes a diagram easier to digest. The page plays the animation once on entry, attaches a `Replay` button beside `<figcaption>`, and hides playback under `prefers-reduced-motion` while showing the full static diagram. Interactive `viz` modes (`step`, `inspect`, `switch`, `machine`, `arithmetic`) automatically animate active arrows or carry arcs and offer `Replay` at the final step.

| Preset | Motion shown | Required SVG class |
|---|---|---|
| `flow` | Step-by-step control flow along edges | `.edge` |
| `sequence` | Chronological message travel left to right and back | `.edge` |
| `architecture` | Tier-by-tier request propagation across connected boxes | `.edge` |
| `bars` | Left-to-right staggered bar growth from the axis | `.fill` |
| `line` | Left-to-right series draw with focal marker reveal | `.series` |
| `cells` | Pointer drop and left-to-right highlighted slice sweep | `.box` |
| `layers` | Top-to-bottom stack cascade ending on the focal layer | `.box` |
| `tree` | Root-to-leaf parallel branch traversal | `.edge` |

- **Custom beat order.** Add positive integer `data-beat="1"`, `"2"`, … on `flow`, `architecture`, `sequence`, or `tree` elements to control step grouping (such as showing a cache hit before the miss branch and loop-back) without writing JS.
- **Validation and quizzes.** Do not combine `data-anim` with `data-viz` or `hotspot` quiz cards, and keep quiz diagrams neutral so animation never highlights only the answer (`scripts/schema.mjs` validates preset names, required SVG primitives, and `data-beat` integers).

## Flow

Branching steps. The decision is a diamond `path`, each branch is labelled with `sub` text beside its edge, and a loop back is an `edge back`. Add `data-beat` when branches should trace in order.

```html
<figure class="viz" data-anim="flow"><svg viewBox="0 0 320 252" role="img" aria-label="A request checks the cache. A hit returns the cached copy. A miss queries the database, saves the row to the cache, then returns it.">
  <rect class="box" data-beat="1" x="100" y="4" width="120" height="36" rx="8"/><text data-beat="1" x="160" y="22" dy=".35em" text-anchor="middle">Request in</text>
  <path class="edge" data-beat="2" d="M160 40V62"/>
  <path class="box hi" data-beat="2" d="M160 64 216 92 160 120 104 92z"/><text data-beat="2" x="160" y="92" dy=".35em" text-anchor="middle">In cache?</text>
  <path class="edge" data-beat="3" d="M104 92H60V142"/><text class="sub" data-beat="3" x="80" y="84" text-anchor="middle">yes</text>
  <path class="edge" data-beat="4" d="M216 92H260V142"/><text class="sub" data-beat="4" x="240" y="84" text-anchor="middle">no</text>
  <rect class="box" data-beat="3" x="4" y="144" width="112" height="36" rx="8"/><text data-beat="3" x="60" y="162" dy=".35em" text-anchor="middle">Return cached</text>
  <rect class="box" data-beat="4" x="204" y="144" width="112" height="36" rx="8"/><text data-beat="4" x="260" y="162" dy=".35em" text-anchor="middle">Query database</text>
  <path class="edge" data-beat="5" d="M260 180V206"/>
  <rect class="box" data-beat="5" x="204" y="208" width="112" height="36" rx="8"/><text data-beat="5" x="260" y="226" dy=".35em" text-anchor="middle">Save to cache</text>
  <path class="edge back" data-beat="6" d="M204 226H60V182"/><text class="sub" data-beat="6" x="132" y="218" text-anchor="middle">then return</text>
</svg><figcaption>A read-through cache: every miss fills it.</figcaption></figure>
```

Grow it downward: rows sit 64 units apart, two columns centre on x 60 and 260, one column on x 160.

## Sequence

Actors across the top, time running down. Three actors fit at x 50, 160, 270; a fourth fits at x 40, 120, 200, 280 with 72-wide headers. Messages sit 40 units apart, each label 8 units above its arrow in `mono`. Draw each `d` path from sender to receiver so `data-anim="sequence"` traces calls forward and replies back.

```html
<figure class="viz" data-anim="sequence"><svg viewBox="0 0 320 206" role="img" aria-label="The browser sends GET /orders/42 to the server. The server queries the database, gets one row back, and replies 200 with JSON.">
  <rect class="box" x="8" y="4" width="84" height="28" rx="6"/><text x="50" y="18" dy=".35em" text-anchor="middle">Browser</text>
  <rect class="box hi" x="118" y="4" width="84" height="28" rx="6"/><text x="160" y="18" dy=".35em" text-anchor="middle">Server</text>
  <rect class="box" x="228" y="4" width="84" height="28" rx="6"/><text x="270" y="18" dy=".35em" text-anchor="middle">Database</text>
  <path class="life" d="M50 32V202M160 32V202M270 32V202"/>
  <path class="edge" d="M50 64H158"/><text class="mono" x="105" y="56" text-anchor="middle">GET /orders/42</text>
  <path class="edge" d="M160 104H268"/><text class="mono" x="215" y="96" text-anchor="middle">SELECT … 42</text>
  <path class="edge back" d="M270 144H162"/><text class="mono" x="215" y="136" text-anchor="middle">1 row</text>
  <path class="edge back" d="M160 184H52"/><text class="mono" x="105" y="176" text-anchor="middle">200 + JSON</text>
</svg><figcaption>One request, from click to response.</figcaption></figure>
```

A message label spans at most the gap between its two lifelines: 16 `mono` characters between neighbours.

## Architecture

Boxes for the parts, a `zone` for each deployable or package, `soft` boxes for stores and outside services. Stack the tiers top to bottom (caller, service, storage), two boxes per row, so the picture stays narrow. A second line in each box names its file in `sub mono`.

```html
<figure class="viz" data-anim="architecture"><svg viewBox="0 0 320 226" role="img" aria-label="The browser calls the router inside the api service. The router passes requests to the handlers. The handlers connect to Postgres and to Redis.">
  <rect class="box" x="110" y="4" width="100" height="34" rx="8"/><text x="160" y="21" dy=".35em" text-anchor="middle">Browser</text>
  <rect class="zone" x="16" y="56" width="288" height="96" rx="12"/><text class="sub" x="28" y="72">api service</text>
  <path class="edge" d="M160 38V46H90V84"/>
  <rect class="box" x="40" y="86" width="100" height="44" rx="8"/><text x="90" y="101" dy=".35em" text-anchor="middle">Router</text><text class="sub mono" x="90" y="117" dy=".35em" text-anchor="middle">routes.ts</text>
  <path class="edge" d="M140 108H178"/>
  <rect class="box" x="180" y="86" width="100" height="44" rx="8"/><text x="230" y="101" dy=".35em" text-anchor="middle">Handlers</text><text class="sub mono" x="230" y="117" dy=".35em" text-anchor="middle">orders.ts</text>
  <path class="edge" d="M210 130V166H90V184"/><path class="edge" d="M250 130V184"/>
  <rect class="box soft" x="40" y="186" width="100" height="34" rx="8"/><text x="90" y="203" dy=".35em" text-anchor="middle">Postgres</text>
  <rect class="box soft" x="200" y="186" width="100" height="34" rx="8"/><text x="250" y="203" dy=".35em" text-anchor="middle">Redis</text>
</svg></figure>
```

## Bar chart

Horizontal bars, labels on the left, each value printed at its bar's end, so nothing depends on reading an axis. Bars start at x 76 and the longest is 190 wide: `width = value / max × 190`, value text at `x = 76 + width + 6`. Rows sit 34 units apart, bars 20 tall. Use `fill` for the bars the point is about and `fill alt` for the rest.

```html
<figure class="viz" data-anim="bars"><svg viewBox="0 0 320 140" role="img" aria-label="Bundle size by package: core 142 kB, ui 96 kB, cli 38 kB, docs 12 kB.">
  <path class="axis" d="M76 4V136"/>
  <text x="68" y="20" dy=".35em" text-anchor="end">core</text><rect class="fill" x="76" y="10" width="190" height="20" rx="3"/><text class="mono" x="272" y="20" dy=".35em">142 kB</text>
  <text x="68" y="54" dy=".35em" text-anchor="end">ui</text><rect class="fill" x="76" y="44" width="128.5" height="20" rx="3"/><text class="mono" x="210.5" y="54" dy=".35em">96 kB</text>
  <text x="68" y="88" dy=".35em" text-anchor="end">cli</text><rect class="fill alt" x="76" y="78" width="50.8" height="20" rx="3"/><text class="mono" x="132.8" y="88" dy=".35em">38 kB</text>
  <text x="68" y="122" dy=".35em" text-anchor="end">docs</text><rect class="fill alt" x="76" y="112" width="16.1" height="20" rx="3"/><text class="mono" x="98.1" y="122" dy=".35em">12 kB</text>
</svg><figcaption>Bundle size by package. The two that ship to users are in colour.</figcaption></figure>
```

Up to 8 rows fit; past that, show the top entries and say so in the caption.

## Line chart

The plot runs x 36 to 308 and y 12 (the axis maximum) to 140 (zero). For point `i` of `n` with value `v` on an axis topping at `max`: `x = 36 + i × 272 / (n − 1)`, `y = 140 − v / max × 128`. Round the axis maximum up to a round number and draw three gridlines at its quarters or thirds. One `series` path carries the line; the same points closed down to the axis make the `area`. Mark the point the lesson is about with a `dot` and a `sub` label.

```html
<figure class="viz" data-anim="line"><svg viewBox="0 0 320 166" role="img" aria-label="p95 latency per release, in milliseconds: about 120 for v1 to v3, 240 at v4, 230 at v5, 130 at v6 and 115 at v7.">
  <path class="grid" d="M36 12H308M36 54.7H308M36 97.3H308"/><path class="axis" d="M36 140H308"/>
  <text class="sub" x="30" y="12" dy=".35em" text-anchor="end">300</text><text class="sub" x="30" y="54.7" dy=".35em" text-anchor="end">200</text><text class="sub" x="30" y="97.3" dy=".35em" text-anchor="end">100</text><text class="sub" x="30" y="140" dy=".35em" text-anchor="end">0</text>
  <path class="area" d="M36 88.8L81.3 89.7 126.7 86.7 172 37.6 217.3 41.9 262.7 84.5 308 90.9V140H36z"/>
  <path class="series" d="M36 88.8L81.3 89.7 126.7 86.7 172 37.6 217.3 41.9 262.7 84.5 308 90.9"/>
  <circle class="dot" cx="172" cy="37.6" r="4"/><text class="sub" x="172" y="24" text-anchor="middle">N+1 query</text>
  <text class="sub" x="36" y="156" text-anchor="middle">v1</text><text class="sub" x="81.3" y="156" text-anchor="middle">v2</text><text class="sub" x="126.7" y="156" text-anchor="middle">v3</text><text class="sub" x="172" y="156" text-anchor="middle">v4</text><text class="sub" x="217.3" y="156" text-anchor="middle">v5</text><text class="sub" x="262.7" y="156" text-anchor="middle">v6</text><text class="sub" x="308" y="156" text-anchor="middle">v7</text>
</svg><figcaption>p95 latency per release, ms</figcaption></figure>
```

Label at most 8 x positions; with more points, label every second or fourth.

## Illustrations

A picture of a concept's shape, built from the same parts: cells, stacked layers, a tree. Mark what the lesson is about with `hi` and point at it with an `edge hi`.

**Cells** for arrays, buffers, memory, and queues: 48-unit squares in a row, indexes in `sub` below, pointers as labelled `edge`s above. Five cells fit; for more, show the first few, a `…` cell, and the last.

```html
<figure class="viz" data-anim="cells"><svg viewBox="0 0 320 132" role="img" aria-label="An array of five letters, a to e, with indexes 0 to 4. slice(1, 3) starts at index 1 and stops before index 3, giving b and c.">
  <text class="mono" x="88" y="10" dy=".35em" text-anchor="middle">start = 1</text><path class="edge hi" d="M88 20V40"/>
  <text class="mono" x="184" y="10" dy=".35em" text-anchor="middle">end = 3</text><path class="edge" d="M184 20V40"/>
  <rect class="box" x="40" y="44" width="48" height="40"/><rect class="box hi" x="88" y="44" width="48" height="40"/><rect class="box hi" x="136" y="44" width="48" height="40"/><rect class="box" x="184" y="44" width="48" height="40"/><rect class="box" x="232" y="44" width="48" height="40"/>
  <text class="mono" x="64" y="64" dy=".35em" text-anchor="middle">'a'</text><text class="mono" x="112" y="64" dy=".35em" text-anchor="middle">'b'</text><text class="mono" x="160" y="64" dy=".35em" text-anchor="middle">'c'</text><text class="mono" x="208" y="64" dy=".35em" text-anchor="middle">'d'</text><text class="mono" x="256" y="64" dy=".35em" text-anchor="middle">'e'</text>
  <text class="sub" x="64" y="98" dy=".35em" text-anchor="middle">0</text><text class="sub" x="112" y="98" dy=".35em" text-anchor="middle">1</text><text class="sub" x="160" y="98" dy=".35em" text-anchor="middle">2</text><text class="sub" x="208" y="98" dy=".35em" text-anchor="middle">3</text><text class="sub" x="256" y="98" dy=".35em" text-anchor="middle">4</text>
  <text class="mono" x="136" y="122" dy=".35em" text-anchor="middle">→ ['b', 'c']</text>
</svg><figcaption><code>letters.slice(1, 3)</code></figcaption></figure>
```

**Layers** for stacks of abstraction (your code on a framework on a runtime) and middleware: full-width boxes 40 units apart, the layer in focus `hi`, a `sub` note on the right naming what each owns.

```html
<figure class="viz" data-anim="layers"><svg viewBox="0 0 320 164" role="img" aria-label="Four layers from top to bottom: your handlers, the Express framework, the Node.js runtime, and the operating system. Your handlers are highlighted.">
  <rect class="box hi" x="4" y="4" width="312" height="34" rx="8"/><text x="16" y="21" dy=".35em">Your handlers</text><text class="sub" x="304" y="21" dy=".35em" text-anchor="end">src/routes/</text>
  <rect class="box" x="4" y="44" width="312" height="34" rx="8"/><text x="16" y="61" dy=".35em">Express</text><text class="sub" x="304" y="61" dy=".35em" text-anchor="end">routing, middleware</text>
  <rect class="box" x="4" y="84" width="312" height="34" rx="8"/><text x="16" y="101" dy=".35em">Node.js</text><text class="sub" x="304" y="101" dy=".35em" text-anchor="end">event loop, sockets</text>
  <rect class="box soft" x="4" y="124" width="312" height="34" rx="8"/><text x="16" y="141" dy=".35em">Operating system</text><text class="sub" x="304" y="141" dy=".35em" text-anchor="end">files, network</text>
</svg><figcaption>Four layers from routes down to kernel.</figcaption></figure>
```

**Trees** for file layouts, DOM, and ASTs: a file layout reads best as a `<pre><code class="language-text">` tree; draw a DOM or AST as `box` nodes with `edge`s fanning down, at most three levels and four leaves across.

```html
<figure class="viz" data-anim="tree"><svg viewBox="0 0 400 200" role="img" aria-label="DOM tree: article contains header and section. header contains h1 and time; section contains p and figure.">
  <rect class="box hi" x="154" y="8" width="92" height="32" rx="8"/><text class="mono" x="200" y="24" dy=".35em" text-anchor="middle">&lt;article&gt;</text>
  <path class="edge" d="M178 40V62H100V82"/><path class="edge" d="M222 40V62H300V82"/>
  <rect class="box" x="54" y="84" width="92" height="32" rx="8"/><text class="mono" x="100" y="100" dy=".35em" text-anchor="middle">&lt;header&gt;</text>
  <rect class="box" x="254" y="84" width="92" height="32" rx="8"/><text class="mono" x="300" y="100" dy=".35em" text-anchor="middle">&lt;section&gt;</text>
  <path class="edge" d="M82 116V138H50V158"/><path class="edge" d="M118 116V138H150V158"/>
  <path class="edge" d="M282 116V138H250V158"/><path class="edge" d="M318 116V138H350V158"/>
  <rect class="box" x="12" y="160" width="76" height="32" rx="8"/><text class="mono" x="50" y="176" dy=".35em" text-anchor="middle">&lt;h1&gt;</text>
  <rect class="box" x="112" y="160" width="76" height="32" rx="8"/><text class="mono" x="150" y="176" dy=".35em" text-anchor="middle">&lt;time&gt;</text>
  <rect class="box" x="212" y="160" width="76" height="32" rx="8"/><text class="mono" x="250" y="176" dy=".35em" text-anchor="middle">&lt;p&gt;</text>
  <rect class="box" x="312" y="160" width="76" height="32" rx="8"/><text class="mono" x="350" y="176" dy=".35em" text-anchor="middle">&lt;figure&gt;</text>
</svg><figcaption>DOM nodes branch outward from root to leaves.</figcaption></figure>
```

## Interactive visuals

Author an interactive visual in a ```` ```viz ```` fence with sections separated by `---`:

````text
```viz
{ JSON spec }
---
<svg viewBox="0 0 W H" role="img" aria-label="…">…</svg>   (or <div class="viz-cards">…</div>; optional for auto-rendered modes)
---
// JS widget body                                           (widget mode only)
```
````

- **Target elements by `data-id`.** On `<svg>`, wrap every labelled box or clickable target (shape and `<text>` together) in `<g data-id="name">` so clicks on the label register and `.is-hi` (or `.hi` toggled on `<g>` in custom widgets and playgrounds), `.is-dim`, `.is-gone`, and feedback classes style both shape and text; put `data-id` directly on unlabelled shapes, `.edge` paths, or standalone `<text>` labels updated via `text`. On `.viz-cards`, put `data-id` on each `.viz-card` (`inspect` and `hotspot` targets must be `.viz-card[data-id="..."]` elements) and on any nested `.viz-card-v`, `<strong>`, or `<small>` element updated via `text`.
- **Neutral resting state.** Render `0`, off, unlit, or unselected elements as the crisp default `.box` at full opacity, and highlight `1`, active, or selected elements and wires with `hi` (`.is-hi`). Tint completed walkthrough stages with `done` (`.is-done`) and connected neighbours with `related` (`.is-rel`), and attach or detach optional wires with `show` and `hide` (`.is-hidden`). Reserve `dim` (`.is-dim`) for spotlighting one focal stage against secondary stages in `step`, `switch`, or `inspect` (`selfcheck` fails if any visible SVG `<text>` drops below `0.5` resting opacity).
- **JSON fields.** Optional `"caption"` becomes `<figcaption>` (inline `` `code` `` backticks and `[[Term]]` / `[[display|Term]]` glossary links work in `caption`, `note`, `title`, `detail`, and `blocked`); optional `"width"` sets `style="--w:<N>px"`. Auto-rendered `param` (`cells`, `bars`, `line`), `machine`, `arithmetic`, and `widget` visuals with no `<svg>` require either `"caption"` or `"ariaLabel"`.
- **Prefer declarative modes first.** Use `step`, `inspect`, `switch`, `param`, `machine`, `arithmetic`, or `playground` whenever one fits so [`scripts/schema.mjs`](../scripts/schema.mjs) validates `data-id` references, expressions, code lines, columns, circuits, and transitions at build time. Reach for `widget` only when custom scripted drawing is required.

### Step

Frame-by-frame walkthrough (`Prev` / `Next` / `Play`, plus `←` / `→` keys). Put `data-id` on `<g>` groups (box + label + wires), `<rect>`, `<path>`, or standalone `<text>` labels (`hi` colours `<text data-id>` in the unit accent). Optional `"code"` and `"lang"` show a syntax-highlighted snippet synced via 1-based `"lines"` (each line `<= 41` columns).

````md
```viz
{
  "type": "step",
  "caption": "Read-through cache on a miss.",
  "lang": "js",
  "code": "const hit = cache.get(key)\nif (!hit) {\n  const row = db.query(id)\n  cache.set(key, row)\n}",
  "steps": [
    { "note": "Check `cache` first.", "hi": ["app", "e1", "cache"], "text": { "stat": "miss" }, "lines": [1] },
    { "note": "Query `db` on a miss.", "done": ["app", "cache"], "hi": ["e2", "db"], "text": { "stat": "1 row" }, "lines": [2, 3] },
    { "note": "Write back to `cache`.", "done": ["db"], "hi": ["cache", "e3", "app"], "text": { "stat": "saved" }, "lines": [4] }
  ]
}
---
<svg viewBox="0 0 320 96" role="img" aria-label="App checks Cache, misses to Database, and saves the row.">
  <g data-id="app"><rect class="box" x="8" y="24" width="76" height="34" rx="8"/><text x="46" y="41" dy=".35em" text-anchor="middle">App</text></g>
  <g data-id="cache"><rect class="box" x="122" y="24" width="76" height="34" rx="8"/><text x="160" y="41" dy=".35em" text-anchor="middle">Cache</text></g>
  <g data-id="db"><rect class="box soft" x="236" y="24" width="76" height="34" rx="8"/><text x="274" y="41" dy=".35em" text-anchor="middle">DB</text></g>
  <path class="edge" data-id="e1" d="M84 35H120"/>
  <path class="edge" data-id="e2" d="M198 41H234"/>
  <path class="edge back" data-id="e3" d="M122 49H86"/>
  <text class="sub" data-id="stat" x="160" y="80" text-anchor="middle">idle</text>
</svg>
```
````

### Inspect

Tap-to-inspect hotspots (`items` maps `data-id` -> `{ title, detail, where?, edges?, related? }`, optional `"initial"` and `"dimOthers": true|false`). Wrap each inspectable box and its `<text>` in `<g data-id="...">`.

````md
```viz
{
  "type": "inspect",
  "caption": "Tap any box to trace its edges.",
  "initial": "router",
  "items": {
    "router": { "title": "Router", "where": "src/routes.ts", "detail": "Matches path to handler.", "edges": ["e-rh"], "related": ["handlers"] },
    "handlers": { "title": "Handlers", "where": "src/orders.ts", "detail": "Validates input and calls Redis.", "edges": ["e-rh"] }
  }
}
---
<svg viewBox="0 0 320 60" role="img" aria-label="Router forwards requests to Handlers.">
  <g data-id="router"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Router</text></g>
  <path class="edge" data-id="e-rh" d="M120 30H198"/>
  <g data-id="handlers"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Handlers</text></g>
</svg>
```
````

### Switch

A 2–4 tab segmented switcher toggling `hi`, `dim`, `show`, `hide`, `text`, and `attrs` on one SVG.

````md
```viz
{
  "type": "switch",
  "caption": "Toggle query strategy.",
  "views": [
    { "label": "N+1 queries", "note": "Runs 21 round trips.", "hi": ["b1"], "text": { "v1": "21" }, "attrs": { "b1": { "width": 168 } } },
    { "label": "Single JOIN", "note": "Runs 1 query.", "hi": ["b1"], "text": { "v1": "1" }, "attrs": { "b1": { "width": 12 } } }
  ]
}
---
<svg viewBox="0 0 320 44" role="img" aria-label="Round trips: 21 for N+1 vs 1 for Single JOIN.">
  <path class="axis" d="M76 4V40"/>
  <text x="68" y="22" dy=".35em" text-anchor="end">Queries</text><rect class="fill" data-id="b1" x="76" y="12" width="168" height="20" rx="3"/><text class="mono" data-id="v1" x="250" y="22" dy=".35em">21</text>
</svg>
```
````

### Param

Live parameter playground with 1–4 controls (`stepper`, `range`, or `toggle`) driving one of four renderers. Group paired non-`range` controls together: the player stacks 1 or 3 controls full-width, pairs even non-`range` counts into 2 edge-aligned columns at `>= 480px`, and spans `range` full width.
- `cells`: 2–6 array cells (`items`), `highlight` expression (vars: controls + `i`, `len`), optional `pointers` (`{ label, at, hi?, align? }`), optional `output` template (`{selected}`, `{count}`, `{ctrlId}`, `{expr}`).
- `bars`: 2–8 horizontal bars (`{ label, expr, hi? }`), `max` (`"auto"` or number), optional `unit`, optional `output` (`{sum}`, `{min}`, `{max}`, `{ctrlId}`, `{expr}`).
- `line`: `xLabels` (3–12 labels) or `points` (3–12), positive numeric `max`, `yExpr` (vars: controls + `i`, `x`, `n`), optional `mark` & `markLabel`, optional `output` (`{max}`, `{last}`, `{ctrlId}`, `{expr}`).
- `custom`: requires an inline `<svg>` (for connected circuits, charts, or geometry) or `<div class="viz-cards">` stage (for un-wired bit, weight, or comparison cards) + `bindings` (`{ target, hi?, dim?, show?, text?, attrs? }`), optional `output` (`{ctrlId}`, `{expr}`).
  - **Live input mirroring.** Bind every `param` control (`toggle`, `stepper`, `range`) to a visible input node, card, or live substituted value inside `<svg>` or `.viz-cards` (such as `A = 1` pin boxes and `AND (1, 0)`), so changing any control updates the stage even when downstream outputs stay unchanged (`selfcheck` fails when any enabled control leaves `<svg>` or `.viz-cards` unchanged). Keep `0` and inactive nodes in their **neutral resting state**.
- **Guided autoplay tour (`"tour"`, `learn` and `terms:` only; `2–8` frames).** Attach a 3–5 frame `"tour"` on `learn` `"param"` diagrams (especially multi-switch circuits and signal-flow diagrams whose resting state would otherwise sit idle) so the diagram demonstrates key input combinations with 1-sentence annotations on arrival and yields immediately when the learner touches a control, drags a node, or pauses playback (`challenge` quizzes forbid `"tour"` and `"autoplay"`). Each frame takes `{ "set": { "<ctrlId>": <val>, ... }, "title"?: "<short header>", "note": "<1-sentence inline markdown>", "focus"?: ["<data-id>", ...] }` (`focus` highlights custom stage targets with an accent halo). Optional top-level tour fields: `"autoplay"` (`boolean` or `1200–6000` ms per frame, default `2400`), `"hero"` (`0..N-1` representative frame shown paused under `prefers-reduced-motion: reduce`), and `"manualNote"` (`{ctrlId}` / `{expr}` template shown after manual takeover when current inputs match no tour frame).

`output` templates expand renderer summary keys first, then control IDs, then any pure `{expr}` (for example `"Binary: {b3}{b2}{b1}{b0} = {b3 * 8 + b2 * 4 + b1 * 2 + b0}"`). For `toggle` controls:
- Boolean `"value": true` or `false` renders localized `on`/`off` text on the button (and in challenge hints) and interpolates that localized label in `{id}`.
- Numeric `"value": 1` or `0` (or `"format": "bit"`) renders `1 (<on>)` / `0 (<off>)` on the button and interpolates `'1'` / `'0'` in `{id}`, so concatenated bit switches like `{b3}{b2}{b1}{b0}` render `1010`.
- Optional `"onLabel"` and `"offLabel"` override the button text and `{id}` label (unless `"format": "bit"` keeps `{id}` as `'1'` / `'0'`).

Expressions are pure (no `eval`): `+ - * / % **`, comparisons `== != < <= > >=`, logic `&& || ! ?:`, string literals `'...'`, and functions `min max abs floor ceil round pow sqrt log2 clamp`.

````md
```viz
{
  "type": "param",
  "kind": "cells",
  "caption": "Adjust `start` and `end`.",
  "ariaLabel": "Interactive slice of 5 letters",
  "controls": [
    { "id": "start", "label": "start", "kind": "stepper", "min": 0, "max": 5, "value": 1 },
    { "id": "end", "label": "end", "kind": "stepper", "min": 0, "max": 5, "value": 3 }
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
````

Custom SVG `param` with a guided `"tour"`, mirroring every input pin and live gate substitution at full resting contrast:

````md
```viz
{
  "type": "param",
  "kind": "custom",
  "caption": "Flip `A` and `B` to drive the `AND` gate.",
  "hero": 2,
  "manualNote": "Inputs `A = {A}`, `B = {B}` produce `Y = {A && B ? 1 : 0}`.",
  "controls": [
    { "id": "A", "label": "A", "kind": "toggle", "value": 0 },
    { "id": "B", "label": "B", "kind": "toggle", "value": 0 }
  ],
  "bindings": [
    { "target": "pin-a", "hi": "A" },
    { "target": "txt-a", "text": "A ? 'A = 1' : 'A = 0'" },
    { "target": "w-a", "hi": "A" },
    { "target": "pin-b", "hi": "B" },
    { "target": "txt-b", "text": "B ? 'B = 1' : 'B = 0'" },
    { "target": "w-b", "hi": "B" },
    { "target": "gate", "hi": "A && B" },
    { "target": "txt-gate", "text": "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
    { "target": "w-y", "hi": "A && B" },
    { "target": "out-y", "hi": "A && B" },
    { "target": "txt-y", "text": "A && B ? 'Y = 1' : 'Y = 0'" }
  ],
  "tour": [
    { "set": { "A": 0, "B": 0 }, "title": "Both inputs low", "note": "With `A = 0` and `B = 0`, the gate holds `Y = 0`.", "focus": ["pin-a", "pin-b"] },
    { "set": { "A": 1, "B": 0 }, "title": "One input high", "note": "Raising `A = 1` alone keeps `Y = 0` while `B = 0`.", "focus": ["pin-a", "gate"] },
    { "set": { "A": 1, "B": 1 }, "title": "Output active", "note": "Both inputs at `1` drive `Y = 1`.", "focus": ["gate", "out-y"] }
  ],
  "output": "A = {A}, B = {B} -> Y = {A && B ? 1 : 0}"
}
---
<svg viewBox="0 0 380 96" role="img" aria-label="Two input pins A and B driving an AND gate to output Y">
  <g data-id="pin-a"><rect class="box" x="10" y="8" width="66" height="28" rx="6"/><text data-id="txt-a" class="mono" x="43" y="22" dy=".35em" text-anchor="middle">A = 0</text></g>
  <g data-id="pin-b"><rect class="box" x="10" y="60" width="66" height="28" rx="6"/><text data-id="txt-b" class="mono" x="43" y="74" dy=".35em" text-anchor="middle">B = 0</text></g>
  <path class="edge" data-id="w-a" d="M76 22H98V38H122"/>
  <path class="edge" data-id="w-b" d="M76 74H98V58H122"/>
  <g data-id="gate"><rect class="box" x="124" y="28" width="112" height="40" rx="8"/><text data-id="txt-gate" class="mono" x="180" y="48" dy=".35em" text-anchor="middle">AND (0, 0)</text></g>
  <path class="edge" data-id="w-y" d="M236 48H282"/>
  <g data-id="out-y"><rect class="box" x="284" y="34" width="84" height="28" rx="6"/><text data-id="txt-y" class="mono" x="326" y="48" dy=".35em" text-anchor="middle">Y = 0</text></g>
</svg>
```
````

### Machine

Finite-state simulator (2–5 states, 1–4 events) with auto-laid-out SVG (or custom inline `<svg>` with `data-id` for each state and optional `edge` IDs on transitions). Unavailable events stay clickable and explain why they are blocked (`blocked["state:event"]`).

````md
```viz
{
  "type": "machine",
  "caption": "Circuit breaker lifecycle.",
  "ariaLabel": "Circuit breaker states: Closed, Open, Half-open.",
  "initial": "closed",
  "states": [
    { "id": "closed", "label": "Closed", "note": "Requests flow normally." },
    { "id": "open", "label": "Open", "note": "Requests fail fast." },
    { "id": "half", "label": "Half-open", "note": "One probe tests recovery." }
  ],
  "events": [
    { "id": "fail", "label": "fail()" },
    { "id": "wait", "label": "cooldown()" },
    { "id": "ok", "label": "succeed()" }
  ],
  "transitions": [
    { "from": "closed", "event": "fail", "to": "open", "note": "Failures tripped the breaker." },
    { "from": "open", "event": "wait", "to": "half", "note": "Cooldown elapsed." },
    { "from": "half", "event": "ok", "to": "closed", "note": "Probe succeeded." },
    { "from": "half", "event": "fail", "to": "open", "note": "Probe failed." }
  ],
  "blocked": { "open:ok": "Wait for cooldown before probing." }
}
```
````

### Arithmetic

Auto-rendered vertical stacked paper math on a 320-unit viewBox (no `<svg>` section). Supports single calculations or two side-by-side `"panels"` with aligned horizontal rules and a dashed divider, either static or with interactive step-by-step right-to-left column highlighting (`Prev` / `Next` / `Play` + `←` / `→`).

- **Right-aligned columns (`0` = rightmost).** Each row (`operands[i]`, `carries`/`borrows`, `partials[i]`, `result`, `places`) is either a string (one character per column; `' '` leaves a cell blank, leading spaces trim, and trailing spaces like `"111  "` or `"23 "` preserve left shifts; for a single-column carry-in on column `0`, omit trailing spaces, using `"1"` rather than `"1 "` so it does not shift off column `0` and trigger a `build` warning) or a string array (for multi-character tokens such as `["4", "12"]` or `["-8", "4", "2", "1"]`). Up to `16` columns fit in a single panel (`10` per panel side-by-side).
- **Panel fields.** Required: `"op"` (`1–4` chars; `"-"` renders as `"−"`, `"*"` as `"×"`) and `"operands"` (`2–4` rows). Optional: `"title"`, `"places"` (array of column headers), `"carries"` or `"borrows"` (mutually exclusive), `"crossed"` (0-based column indices in `operands[0]` struck through when borrowed), `"partials"` (`1–4` partial product rows) + `"partialOp"` (defaults to `"+"` when 2+ partials), `"result"`, `"drop"` (result column indices styled as discarded overflow), `"hi"` (static highlighted column indices), and right-margin `"rowLabels"`, `"partialLabels"`, `"resultLabel"`. Put `"?"` in any cell to render a neutral dashed blank for quiz cards.
- **Side-by-side panels.** Put 1–2 panel objects in `"panels": [ ... ]` instead of top-level operand fields. When comparing a familiar system against an unfamiliar one, choose isomorphic operands so every column, carry/borrow trigger, and overflow steps together via `"cols": [k, k]` (see **Isomorphic analogy** in [`lessons.md`](lessons.md)).
- **Stepping (`"steps"`, 2+ entries).** Each step requires `"note"`. Optional fields: `"col"` (active 0-based column index from the right), `"panel"` (`0` or `1` to target one side-by-side panel), `"cols"` (array of per-panel column indices or `null` to advance panels together or freeze a panel once done), `"carry"` (`false` to suppress auto carry-out on a step, or explicit column index/list), `"partial"` (0-based partial row index), and `"row"` (`"operands"`, `"result"`, or `"all"`). Carries draw a right-to-left arc (`col` → `col + 1`); borrows draw a left-to-right arc (`col + 1` → `col`). Omit `"steps"` for a clean static stacked figure.

Side-by-side isomorphic base comparison with synchronized column stepping:

````md
```viz
{
  "type": "arithmetic",
  "caption": "Isomorphic carries: base 10 (`9091 + 910 = 10001`) rolls over at `9 + 1 = 10` on the exact same columns as base 2 (`1011 + 0110 = 10001`) at `1 + 1 = 10₂`.",
  "ariaLabel": "Side-by-side stacked addition of 9091 plus 910 equals 10001 in base 10 and 1011 plus 0110 equals 10001 in base 2, with matching carries on columns 1 through 3.",
  "panels": [
    { "title": "Base 10", "carries": "111  ", "operands": ["9091", "910"], "op": "+", "result": "10001" },
    { "title": "Base 2", "carries": "111  ", "operands": ["1011", "0110"], "op": "+", "result": "10001" }
  ],
  "steps": [
    { "cols": [0, 0], "note": "Ones place: both bases stay under their limit (`1 + 0 = 1`) with no carry." },
    { "cols": [1, 1], "note": "Rollover triggers together: base 10 `9 + 1 = 10` and base 2 `1 + 1 = 10₂` both write `0` and carry `1` left." },
    { "cols": [2, 2], "note": "Carry cascade: base 10 `1 + 0 + 9 = 10` and base 2 `1 + 0 + 1 = 10₂` both roll over to `0` and carry `1`." },
    { "cols": [3, 3], "note": "Next column mirrors again: base 10 `1 + 9 = 10` and base 2 `1 + 1 + 0 = 10₂` write `0` and carry `1`." },
    { "cols": [4, 4], "note": "Final overflow carry drops into the 5th column in both bases, producing `10001`." }
  ]
}
```
````

Subtraction with borrows and struck digits:

````md
```viz
{
  "type": "arithmetic",
  "caption": "Borrowing 1 ten from the tens column.",
  "ariaLabel": "Vertical subtraction of 52 minus 17 equals 35 with a borrow from tens to ones.",
  "borrows": ["4", "12"],
  "operands": ["52", "17"],
  "crossed": [0, 1],
  "op": "−",
  "result": "35",
  "steps": [
    { "col": 0, "note": "`2 < 7`, so borrow `1` ten: `5` becomes `4`, `2` becomes `12`, and `12 − 7 = 5`." },
    { "col": 1, "note": "Subtract the tens column using the adjusted `4`: `4 − 1 = 3`, giving `35`." }
  ]
}
```
````

Static 4-bit 2's complement addition with place weights, row labels, and dropped overflow bit:

````md
```viz
{
  "type": "arithmetic",
  "caption": "In 4-bit 2's complement, the 5th carry bit is dropped and the remaining bits equal `+4`.",
  "ariaLabel": "4-bit two's complement addition of 0110 (+6) plus 1110 (-2) equals 0100 (+4) with dropped carry bit 1.",
  "places": ["-8", "4", "2", "1"],
  "carries": "111  ",
  "operands": ["0110", "1110"],
  "rowLabels": ["(+6)", "(−2)"],
  "op": "+",
  "result": "10100",
  "drop": [4],
  "resultLabel": "(+4)"
}
```
````

Multi-digit multiplication with shifted partial products:

````md
```viz
{
  "type": "arithmetic",
  "caption": "Each digit of `14` produces a shifted partial product.",
  "ariaLabel": "Vertical multiplication of 23 times 14 with partial products 92 and 230 summing to 322.",
  "operands": ["23", "14"],
  "op": "×",
  "partials": ["92", "23 "],
  "partialLabels": ["4 × 23", "10 × 23"],
  "result": "322",
  "steps": [
    { "partial": 0, "note": "Multiply `23` by the ones digit `4`: `4 × 23 = 92`." },
    { "partial": 1, "note": "Multiply `23` by the tens digit `1` (shifted one place left): `10 × 23 = 230`." },
    { "row": "result", "note": "Add the partial products: `92 + 230 = 322`." }
  ]
}
```
````

Single-column quiz prompt with carry-in on column `0` (no trailing space in `"carries"`) and `"?"` target cells:

````md
```viz
{
  "type": "arithmetic",
  "caption": "Single column with carry-in `1`: find the Carry Out and Sum.",
  "ariaLabel": "Single-column binary addition of 1 plus 1 with carry-in 1 and two question marks for Carry Out and Sum.",
  "carries": "1",
  "operands": ["1", "1"],
  "op": "+",
  "result": "??"
}
```
````

### Playground

Embeds an interactive, programmatically verified sandbox (`kind`: `arithmetic`, `logic`, `formula`, or `custom`) directly inside a `learn` card (or author standalone course labs in `playgrounds.md`; see [`lessons.md`](lessons.md)). `formula` `question` templates compile inline `` `code` `` and `[[Term]]` links and expand both `{id}` and `{expr}` placeholders (such as `` `MOD-{2 ** n}` ``); `logic` `goals[*].prompt` also compiles inline `` `code` `` and `[[Term]]` links.

````md
```viz
{
  "type": "playground",
  "caption": "Try your own numbers or wire your own circuit.",
  "kind": "formula",
  "inputs": [
    { "id": "a", "label": "a", "kind": "stepper", "min": 1, "max": 20, "value": 7 },
    { "id": "b", "label": "b", "kind": "stepper", "min": 1, "max": 20, "value": 5 }
  ],
  "question": "Compute `2 * {a} + {b}`.",
  "answer": { "expr": "2 * a + b", "label": "Result" },
  "explain": [
    { "label": "Double a", "expr": "2 * a" },
    { "label": "Add b", "expr": "2 * a + b" }
  ]
}
```
````

### Widget

Escape hatch when a visual needs custom JS beyond the declarative modes. Keep the third section after a second `---` (when omitting an initial `<svg>`, leave the middle section empty between two `---` lines). Use `ctx.svg`, `ctx.controls.button/stepper/range/tabs`, `ctx.setNote(html)`, `ctx.onCleanup(fn)`, and `ctx.reduced`, styling SVG strictly with `.viz` classes so both themes work.

````md
```viz
{
  "type": "widget",
  "caption": "Interactive SVG widget."
}
---
<svg viewBox="0 0 320 60" role="img" aria-label="Dynamic counter box">
  <rect class="box hi" x="110" y="10" width="100" height="40" rx="8"/>
  <text id="w-num" class="mono" x="160" y="30" dy=".35em" text-anchor="middle">1</text>
</svg>
---
const txt = ctx.svg.querySelector('#w-num')
ctx.controls.stepper('n', { min: 1, max: 5, value: 1 }, v => {
  txt.textContent = String(v)
  ctx.setNote('Current value: <code>' + v + '</code>')
})
```
````

## Localizing visuals

When translating a course into another locale (see **Multi-language courses (i18n)** in [`lessons.md`](lessons.md)), keep every structural visual identifier unchanged and translate only the learner-visible text:

- **Keep structural keys identical across locales**: preserve every SVG `data-id`, `hotspot` target `data-id` list and order, `inspect` `items` keys, `param` `control.id` and expressions, `machine` `initial`/`state.id`/`event.id`/`transitions`, `challenge` `goal` and `solution`, and the sequence of `viz` types and step/view counts (`scripts/schema.mjs` rejects any mismatch).
- **Translate visible copy**: translate `aria-label` / `ariaLabel`, `caption`, `note`, `title`, `detail`, `blocked`, `control.label`, `state.label`, `event.label`, `view.label`, `output` prose, `places`/`rowLabels`/`partialLabels`/`resultLabel`, and SVG `<text>` nodes. Leave code identifiers, file paths, and syntax tokens unchanged.
- **Fit the `320–440`-unit viewBox**: translated labels in languages such as Indonesian or German often run 20–40% longer than English. Shorten labels, widen boxes (keeping `>= 16` units between connected `.box` shapes), or split text into two `<text>` lines so every label stays inside its enclosing `.box` and clear of neighbours (`selfcheck` audits SVG bounding boxes and node clearance across every locale).
- **Match locale glossary links**: point any `[[Term]]` or `[[display|Term]]` links in `caption`, `note`, `title`, `detail`, or `blocked` to terms defined in that locale's `terms:`.
