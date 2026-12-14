import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { loadPage } from '../skills/create-fun-lessons/scripts/check.mjs'
import { selfcheck, resumeMatches, findChrome, chromeArgs, SCREEN } from '../skills/create-fun-lessons/scripts/selfcheck.mjs'
import { ANIM_PRESETS, CODE_COLUMNS, analyzeGlossaryCoverage, validateCourse, validateLesson, validateLessonParity } from '../skills/create-fun-lessons/scripts/schema.mjs'
import { UI_EN, UI_ID, extractPlaceholders, formatUiMessage, normalizeI18nConfig, resolveUiPack } from '../skills/create-fun-lessons/scripts/i18n.mjs'

const SKILL = fileURLToPath(new URL('../skills/create-fun-lessons/', import.meta.url))
const LESSONS = join(SKILL, 'scripts/lessons.mjs')
const CHECK = join(SKILL, 'scripts/check.mjs')
const TEMPLATE = join(SKILL, 'template.html')
const TWO_ROWS = '| Area | Sources | Lessons |\n|---|---|---|\n| Card types | `template.html` | u1l1 |\n| Visual patterns | `references/visuals.md` | u1l2 |\n| Interactive visuals | `references/visuals.md` | u1l3 |\n| Toy before real | `references/lessons.md` | u1l4 |\n'

const tmp = () => mkdtempSync(join(tmpdir(), 'lessons-test-'))
const run = (cwd, script, ...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' })
  return { code: r.status, out: r.stdout + r.stderr }
}
const lessons = (cwd, ...args) => run(cwd, LESSONS, ...args)
const read = (...p) => readFileSync(join(...p), 'utf8')
const edit = (file, from, to) => {
  const s = readFileSync(file, 'utf8')
  assert.ok(s.includes(from), `${file} contains ${from}`)
  writeFileSync(file, s.replace(from, to))
}
const lineOf = (file, text) => readFileSync(file, 'utf8').split('\n').findIndex(l => l.includes(text)) + 1
const freshCourse = () => {
  const root = tmp()
  assert.equal(lessons(root, 'init', 'course').code, 0)
  return { root, dir: join(root, 'course') }
}
const pageData = file => loadPage(readFileSync(file, 'utf8')).data
const STRAY = '# Stray\nrecap: Not in any unit.\ncovers: Card types\n\n## learn: Hi\n<p>Hi.</p>\n'
// The unit file init writes, cut into one file per lesson named by its id,
// with no id lines: the shape of a course folder made before unit files.
const splitUnit = dir => {
  const unit = read(dir, 'lessons/u1.md')
  const at2 = unit.indexOf('\n# Visuals\n') + 1
  const at3 = unit.indexOf('\n# Interactive visuals\n') + 1
  const at4 = unit.indexOf('\n# Toy before real\n') + 1
  writeFileSync(join(dir, 'lessons/u1l1.md'), unit.slice(0, at2 - 1).replace('\nid: u1l1\n', '\n'))
  writeFileSync(join(dir, 'lessons/u1l2.md'), unit.slice(at2, at3 - 1).replace('\nid: u1l2\n', '\n'))
  writeFileSync(join(dir, 'lessons/u1l3.md'), unit.slice(at3, at4 - 1).replace('\nid: u1l3\n', '\n'))
  writeFileSync(join(dir, 'lessons/u1l4.md'), unit.slice(at4).replace('\nid: u1l4\n', '\n'))
  rmSync(join(dir, 'lessons/u1.md'))
}

test('init then build gives a page that check.mjs passes', () => {
  const root = tmp()
  const init = lessons(root, 'init', 'my-course')
  assert.equal(init.code, 0, init.out)
  const built = lessons(root, 'build', 'my-course')
  assert.equal(built.code, 0, built.out)
  assert.match(built.out, /^OK: 1 units, 4 lessons, 22 cards, \d+ syllabus rows/)
  const checked = run(root, CHECK, 'my-course/index.html')
  assert.equal(checked.code, 0, checked.out)
  assert.match(checked.out, /^OK: /)
  const { COURSE } = pageData(join(root, 'my-course/index.html'))
  assert.equal(COURSE.storageKey, 'my-course-v1')
  assert.equal(COURSE.title, 'My Course')
})

test('init refuses a folder that already has course.json', () => {
  const { root } = freshCourse()
  const again = lessons(root, 'init', 'course')
  assert.equal(again.code, 1)
  assert.match(again.out, /course\.json already exists/)
})

test('init refuses to replace a syllabus.md or lesson file already in the folder', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'syllabus.md'), 'mine\n')
  writeFileSync(join(dir, 'lessons/u1.md'), 'mine too\n')
  const r = lessons(root, 'init', 'course')
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /^init would replace course\/syllabus\.md, course\/lessons\/u1\.md; move them aside, or init a new folder\n$/)
  assert.equal(read(dir, 'syllabus.md'), 'mine\n')
  assert.equal(read(dir, 'lessons/u1.md'), 'mine too\n')
  assert.ok(!existsSync(join(dir, 'course.json')))
})

test('a lesson file reports a number entity past the last character, an empty option list, and a file name that is no id, without crashing', () => {
  const { root, dir } = freshCourse()
  const f = join(dir, 'lessons/u1.md')
  const recap = /^id: u1l2\nrecap: .*$/m.exec(read(f))[0]
  edit(f, recap, 'id: u1l2\nrecap: Code `&#99999999;` stays as written.')
  const big = lessons(root, 'build', 'course')
  assert.equal(big.code, 1, big.out)
  assert.match(big.out, new RegExp(`^1 problem\\(s\\):\ncourse/lessons/u1\\.md:${lineOf(f, 'recap: Code')}: the learner sees the text "&#99999999;"`), big.out)
  edit(f, 'id: u1l2\nrecap: Code `&#99999999;` stays as written.', recap)
  const mcq = /\n## mcq\n[\s\S]*?\n(o:\n(?:- .*\n)+)/.exec(read(f))
  edit(f, mcq[1], 'o:\n')
  const empty = lessons(root, 'check', 'course')
  assert.equal(empty.code, 1)
  assert.match(empty.out, new RegExp(`\ncourse/lessons/u1\\.md:${lineOf(f, 'o:') }: mcq card \\d: o has no items; o takes a list: "o:" then one "- " line per item, marking the right one \\[x\\]\n`), empty.out)
  writeFileSync(join(dir, 'lessons/my lesson.md'), STRAY)
  const named = lessons(root, 'check', 'course')
  assert.match(named.out, /\ncourse\/lessons\/my lesson\.md:1: the file name "my lesson" is not a lesson id/, named.out)
})

test('syllabus: a later table is notes, \\| is a literal pipe that build keeps, and a lesson id in a skip reason maps nothing', () => {
  const { root, dir } = freshCourse()
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Card types | `template.html` \\| `a \\| b` | |\n| Visual patterns | `references/visuals.md` | |\n| Interactive visuals | `references/visuals.md` | |\n| Toy before real | `references/lessons.md` | |\n\nNotes:\n\n| Term | Meaning |\n|---|---|\n| x | y |\n')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  assert.match(read(dir, 'syllabus.md'), /^\| Card types \| `template\.html` \\\| `a \\\| b` \| u1l1 \|$/m)
  assert.match(read(dir, 'syllabus.md'), /\n\| x \| y \|\n$/)
  edit(join(dir, 'syllabus.md'), '| Visual patterns | `references/visuals.md` | u1l2 |', '| Visual patterns | `references/visuals.md` | skip: taught in u1l2 |')
  const checked = run(root, CHECK, 'course/index.html')
  assert.equal(checked.code, 1, checked.out)
  assert.match(checked.out, /syllabus\.md: lesson "u1l2" is in no row/)
})

test('check.mjs reports UNITS that is not a list instead of crashing', () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const page = join(dir, 'index.html')
  writeFileSync(page, read(page).replace(/const UNITS = [\s\S]*?;\n\nconst GLOSSARY/, 'const UNITS = {};\n\nconst GLOSSARY'))
  const r = run(root, CHECK, 'course/index.html')
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /\n- UNITS: empty\n/, r.out)
})

test('selfcheck turns Chrome\'s sandbox off only for root on Linux', () => {
  assert.ok(chromeArgs('p', { platform: 'linux', uid: 0 }).includes('--no-sandbox'))
  assert.ok(!chromeArgs('p', { platform: 'linux', uid: 1000 }).includes('--no-sandbox'))
  assert.ok(!chromeArgs('p', { platform: 'darwin', uid: 0 }).includes('--no-sandbox'))
  assert.ok(!chromeArgs('p', { platform: 'win32', uid: undefined }).includes('--no-sandbox'))
})

test('importing the template and building gives back the same content', () => {
  const root = tmp()
  copyFileSync(TEMPLATE, join(root, 'page.html'))
  writeFileSync(join(root, 'syllabus.md'), TWO_ROWS)
  const init = lessons(root, 'init', 'imported', '--from', 'page.html')
  assert.equal(init.code, 0, init.out)
  const importedMd = read(root, 'imported/lessons/u1.md')
  assert.match(importedMd, /```viz/)
  assert.doesNotMatch(importedMd, /```raw/)
  const built = lessons(root, 'build', 'imported')
  assert.equal(built.code, 0, built.out)
  const want = pageData(TEMPLATE), got = pageData(join(root, 'imported/index.html'))
  const course = ({ storageKey, title, ...rest }) => rest
  assert.deepEqual(course(got.COURSE), course(want.COURSE))
  assert.deepEqual(got.UNITS, want.UNITS)
  assert.deepEqual(got.GLOSSARY, want.GLOSSARY)
  assert.deepEqual(got.PLAYGROUNDS, want.PLAYGROUNDS)
})

test('a second build changes no byte', () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const page = read(dir, 'index.html'), syllabus = read(dir, 'syllabus.md')
  assert.equal(lessons(root, 'build', 'course').code, 0)
  assert.equal(read(dir, 'index.html'), page)
  assert.equal(read(dir, 'syllabus.md'), syllabus)
})

const broken = [
  ['an mcq with no [x]', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- [x] `mcq`', '- [ ] `mcq`')
    return [f, lineOf(f, '- [ ] `learn`'), /mcq card 2: mark exactly one o item \[x\]; 0 are marked/]
  }],
  ['an unknown field', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'items:\n', 'answer: First\nitems:\n')
    return [f, lineOf(f, 'answer: First'), /order card 4: unknown field "answer" in a order card; its fields are q, items, hint, why/]
  }],
  ['covers naming no Area', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'covers: Visual patterns', 'covers: Visual pattern')
    return [f, lineOf(f, 'covers: Visual pattern'), /covers "Visual pattern" matches no syllabus Area; the closest is "Visual patterns"/]
  }],
  ['a lesson file no unit lists', dir => {
    const f = join(dir, 'lessons/u1l9.md')
    writeFileSync(f, STRAY)
    return [f, null, /not listed in course\.json; add "u1l9" to a unit's lessons/]
  }],
  ['a code line too wide for a phone', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, "const x = «highlighted»('text', 42)", "const x = «highlighted»('text', 42)\nconst total = items.reduce((sum, item) => sum + item.price, 0)")
    return [f, lineOf(f, 'const total'), /learn card 1: code line "const total = items\.reduce\(\(…" is 62 columns; 41 fit a code box/]
  }],
  ['a code line with no space that is too wide for a phone', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, "const x = «highlighted»('text', 42)", "const x = «highlighted»('text', 42)\n  validateAndMerge(cloneDeep(defaultOptions))")
    return [f, lineOf(f, 'validateAndMerge'), /learn card 1: code line "validateAndMerge\(cloneDeep\(d…" is 45 columns; 41 fit a code box on a phone without sideways scrolling, and it has no space/]
  }],
  ['a fill line that a long option makes too wide', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- [ ] "forty-two"', '- [ ] "forty-two, spelled out in full words"')
    return [f, lineOf(f, 'code: const answer = ____'), /fill card 3: code line "const answer = ____" is 55 columns, counting each ____ as 40, the width of its longest chip; 41 fit a code box on a phone without sideways scrolling, so shorten the longest chip/]
  }],
  ['an entity written in a TypeScript fence', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '## mcq', '## learn: Generics\n```ts\nconst a = ky(u).json&lt;User&gt;()\n```\n\n## mcq')
    return [f, lineOf(f, 'json&lt;User'), /learner sees "&lt;" as written: a ``` fence shows code exactly as typed/]
  }],
  ['a «…» highlight that never closes', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, "const x = «highlighted»('text', 42)", "const x = «highlighted('text', 42)")
    return [f, lineOf(f, 'const x ='), /learn card 1: the learner sees raw «…» markers: they highlight code only inside a ``` fence/]
  }],
  ['a backtick span that never closes', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'Use `code`, lists', 'Use `code, lists')
    return [f, lineOf(f, 'Use `code, lists'), /learn card 1: the learner sees a stray backtick: a `code` span ends at the next run of the same number of backticks on its line/]
  }],
  ['an expect that shows an accepted answer', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'expect: One command, flags in any order.', 'expect: One command, such as `LS  -la`.')
    return [f, lineOf(f, 'expect: One command, such as'), /type card 5: expect shows "ls -la", an answer accept takes, so the learner reads the answer before typing it; describe its form and what the match ignores instead/]
  }],
  ['a type card with one hint', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '\n- Combine two flags: one for long format, one for all files.', '')
    return [f, lineOf(f, 'expect: One command, flags in any order.') + 1, /type card 5: hint needs 2\+ hints as a list, gentle to specific/]
  }],
  ['a lesson of 7 cards', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '## order', '## learn: One more\n<p>One more.</p>\n\n## order')
    return [f, lineOf(f, '# Card types'), /the lesson has 7 cards; a lesson holds 3–6, so split it into two lessons, or move a card to the lesson before or after it/]
  }],
  ['a lesson of 1 card', dir => {
    const f = join(dir, 'lessons/u1l9.md')
    writeFileSync(f, STRAY)
    edit(join(dir, 'course.json'), '"u1l3"', '"u1l3", "u1l9"')
    return [f, 1, /the lesson has 1 card; a lesson holds 3–6, so add a card, or move one here from the lesson before or after it/]
  }],
  ['an entity escaped twice', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'why: `mcq` shows options', 'why: `Array&amp;lt;T&amp;gt;` shows options')
    return [f, lineOf(f, 'Array&amp;lt;'), /mcq card 2: the learner sees the text "&lt;", an entity escaped twice/]
  }],
  ['malformed JSON inside a viz fence', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '"type": "step",', '"type": "step"')
    return [f, lineOf(f, '"type": "step"') - 1, /viz JSON error/]
  }],
  ['step referencing a missing data-id', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '"hi": [\n        "app",', '"hi": [\n        "missing",')
    return [f, lineOf(f, '<p>Step through code'), /step 1 hi references data-id "missing" not found in <svg>/]
  }],
  ['inspect referencing a missing data-id', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '"browser": {', '"missing": {')
    return [f, lineOf(f, '<p>Hotspots highlight'), /item "missing" matches no data-id in <svg>/]
  }],
  ['switch with more than 4 views', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '{\n      "label": "Single JOIN",', '{\n      "label": "V2",\n      "note": "Two."\n    },\n    {\n      "label": "V3",\n      "note": "Three."\n    },\n    {\n      "label": "V4",\n      "note": "Four."\n    },\n    {\n      "label": "Single JOIN",')
    return [f, lineOf(f, '<p>Switch views in place'), /views needs 2–4 entries/]
  }],
  ['param expression with an unknown variable', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '"highlight": "i >= start && i < end",', '"highlight": "i >= nope && i < end",')
    return [f, lineOf(f, 'q: Set `start`'), /unknown variable "nope"/]
  }],
  ['machine with a duplicate transition', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '"transitions": [', '"transitions": [\n    {\n      "from": "closed",\n      "event": "fail",\n      "to": "open"\n    },')
    return [f, lineOf(f, '<p>Fire events to move'), /duplicate transition for "closed:fail"/]
  }],
  ['widget with a script syntax error', dir => {
    const f = join(dir, 'lessons/u1.md')
    const s = readFileSync(f, 'utf8')
    const replaced = s.replace(/(## learn: Try a state machine\n<p>[^\n]+\n)```viz[\s\S]*?```\n/, '$1```viz\n{\n  "type": "widget",\n  "caption": "Broken"\n}\n---\n---\nconst x =\n```\n')
    assert.notEqual(replaced, s)
    writeFileSync(f, replaced)
    return [f, lineOf(f, '<p>Fire events to move'), /script syntax error/]
  }],
  ['hotspot naming an id not in svg', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, "- [ ] c0: index 0 ('a')", "- [ ] nope: index 0 ('a')")
    return [f, lineOf(f, 'targets:'), /target "nope" matches no data-id in q's <svg>/]
  }],
  ['hotspot marking every target right', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, "- [ ] c0: index 0 ('a')\n- [x] c1: index 1 ('b')\n- [x] c2: index 2 ('c')\n- [ ] c3: index 3 ('d')\n- [ ] c4: index 4 ('e')", "- [x] c0: index 0 ('a')\n- [x] c1: index 1 ('b')\n- [x] c2: index 2 ('c')\n- [x] c3: index 3 ('d')\n- [x] c4: index 4 ('e')")
    return [f, lineOf(f, 'targets:'), /mark at least one wrong target/]
  }],
  ['challenge whose goal starts true', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'goal: start == 2 && end == 4', 'goal: start == 0 && end == 1')
    return [f, lineOf(f, 'goal: start == 0'), /goal is already true in the initial state/]
  }],
  ['challenge whose solution misses the goal', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'solution: start=2, end=4', 'solution: start=1, end=4')
    return [f, lineOf(f, 'solution: start=1'), /goal is not satisfied after applying solution/]
  }],
  ['challenge machine solution firing a blocked event', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '## learn: Try a state machine', '## challenge\nq: Trip and probe.\n```viz\n{\n  "type": "machine",\n  "ariaLabel": "Breaker",\n  "initial": "closed",\n  "states": [\n    { "id": "closed", "label": "Closed" },\n    { "id": "open", "label": "Open" },\n    { "id": "half", "label": "Half" }\n  ],\n  "events": [\n    { "id": "fail", "label": "fail()" },\n    { "id": "ok", "label": "ok()" }\n  ],\n  "transitions": [\n    { "from": "closed", "event": "fail", "to": "open" },\n    { "from": "half", "event": "ok", "to": "closed" }\n  ]\n}\n```\ngoal: state == \'open\'\nsolution: fail -> ok\nwhy: Blocked.\n\n## learn: Try a state machine')
    return [f, lineOf(f, 'solution: fail -> ok'), /fires "ok" in state "open", which has no transition/]
  }],
  ['unknown glossary term link', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">See [[Crad]] here.</div>')
    return [f, lineOf(f, '[[Crad]]'), /learn card 1: unknown glossary term "Crad"; add it to a lesson's terms: or use "Card"/]
  }],
  ['unclosed glossary link [[', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">Broken [[Card here.</div>')
    return [f, lineOf(f, 'Broken [[Card'), /learn card 1: the learner sees stray "\[\[": close a glossary link with "\]\]", or write &#91;&#91; for literal brackets/]
  }],
  ['empty glossary link [[]]', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">Empty [[]].</div>')
    return [f, lineOf(f, 'Empty [[]].'), /learn card 1: empty glossary link "\[\[\]\]"/]
  }],
  ['malformed glossary link [[|Card]]', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">Bad [[|Card]].</div>')
    return [f, lineOf(f, 'Bad [[|Card]].'), /learn card 1: bad glossary link "\[\[\|Card\]\]"/]
  }],
  ['glossary link with trailing pipe [[Card|]]', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">Bad [[Card|]].</div>')
    return [f, lineOf(f, 'Bad [[Card|]].'), /learn card 1: bad glossary link "\[\[Card\|\]\]"/]
  }],
  ['glossary link with two pipes [[a|b|c]]', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">Bad [[a|b|c]].</div>')
    return [f, lineOf(f, 'Bad [[a|b|c]].'), /learn card 1: bad glossary link "\[\[a\|b\|c\]\]"/]
  }],
  ['glossary link with backticks [[`Card`]]', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '<div class="tip">A highlighted tip.</div>', '<div class="tip">Bad [[`Card`]].</div>')
    return [f, lineOf(f, 'Bad [[`Card`]].'), /learn card 1: remove backticks inside "\[\[`Card`\]\]"/]
  }],
  ['glossary link inside an mcq option', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- [ ] `order`', '- [ ] [[Card]] `order`')
    return [f, lineOf(f, '[[Card]] `order`'), /mcq card 2: glossary link \[\[Card\]\] cannot go inside an mcq option \(options are buttons\)/]
  }],
  ['glossary link inside terms:', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- Card: One screen', '- Card: [[Visual]] screen')
    return [f, lineOf(f, '[[Visual]] screen'), /glossary links \[\[…\]\] cannot go inside terms:/]
  }],
  ['arithmetic with an inline <svg>', dir => {
    const f = join(dir, 'lessons/u1.md')
    const s = readFileSync(f, 'utf8')
    const replaced = s.replace(/(## learn: Try a state machine\n<p>[^\n]+\n)```viz[\s\S]*?```\n/, '$1```viz\n{\n  "type": "arithmetic",\n  "caption": "Bad",\n  "op": "+",\n  "operands": ["1", "2"]\n}\n---\n<svg viewBox="0 0 320 40" role="img" aria-label="Bad"></svg>\n```\n')
    assert.notEqual(replaced, s)
    writeFileSync(f, replaced)
    return [f, lineOf(f, '<p>Fire events to move'), /interactive visual \(arithmetic\): builds its own <svg>; remove the inline <svg> section/]
  }],
  ['arithmetic mixing carries and borrows', dir => {
    const f = join(dir, 'lessons/u1.md')
    const s = readFileSync(f, 'utf8')
    const replaced = s.replace(/(## learn: Try a state machine\n<p>[^\n]+\n)```viz[\s\S]*?```\n/, '$1```viz\n{\n  "type": "arithmetic",\n  "caption": "Bad",\n  "op": "+",\n  "carries": "1 ",\n  "borrows": "1 ",\n  "operands": ["27", "15"]\n}\n```\n')
    assert.notEqual(replaced, s)
    writeFileSync(f, replaced)
    return [f, lineOf(f, '<p>Fire events to move'), /interactive visual \(arithmetic\): use carries or borrows, not both/]
  }],
  ['arithmetic mixing top-level operands with panels', dir => {
    const f = join(dir, 'lessons/u1.md')
    const s = readFileSync(f, 'utf8')
    const replaced = s.replace(/(## learn: Try a state machine\n<p>[^\n]+\n)```viz[\s\S]*?```\n/, '$1```viz\n{\n  "type": "arithmetic",\n  "caption": "Bad",\n  "op": "+",\n  "operands": ["1", "2"],\n  "panels": [{ "op": "+", "operands": ["1", "2"] }]\n}\n```\n')
    assert.notEqual(replaced, s)
    writeFileSync(f, replaced)
    return [f, lineOf(f, '<p>Fire events to move'), /interactive visual \(arithmetic\): do not mix top-level operands with panels/]
  }],
  ['arithmetic step with out-of-range col', dir => {
    const f = join(dir, 'lessons/u1.md')
    const s = readFileSync(f, 'utf8')
    const replaced = s.replace(/(## learn: Try a state machine\n<p>[^\n]+\n)```viz[\s\S]*?```\n/, '$1```viz\n{\n  "type": "arithmetic",\n  "caption": "Bad",\n  "op": "+",\n  "operands": ["12", "34"],\n  "result": "46",\n  "steps": [\n    { "col": 0, "note": "Ones." },\n    { "col": 2, "note": "Out of range." }\n  ]\n}\n```\n')
    assert.notEqual(replaced, s)
    writeFileSync(f, replaced)
    return [f, lineOf(f, '<p>Fire events to move'), /interactive visual \(arithmetic\): step 2 col must be a 0-based column index below 2/]
  }],
  ['arithmetic side-by-side panel with more than 10 columns', dir => {
    const f = join(dir, 'lessons/u1.md')
    const s = readFileSync(f, 'utf8')
    const replaced = s.replace(/(## learn: Try a state machine\n<p>[^\n]+\n)```viz[\s\S]*?```\n/, '$1```viz\n{\n  "type": "arithmetic",\n  "caption": "Too wide",\n  "panels": [\n    { "op": "+", "operands": ["10101010101", "1"] },\n    { "op": "+", "operands": ["1", "1"] }\n  ]\n}\n```\n')
    assert.notEqual(replaced, s)
    writeFileSync(f, replaced)
    return [f, lineOf(f, '<p>Fire events to move'), /interactive visual \(arithmetic\): panel 1: has 11 columns; at most 10 fit per side-by-side panel/]
  }],
  ['flashcard missing :: separator', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- What does `learn` do compared to quiz cards? :: `learn` teaches one concept ungraded; quiz cards check recall and queue misses for retry.', '- Front without separator')
    return [f, lineOf(f, '- Front without separator'), /a flashcard is "- <front> :: <back>"/]
  }],
  ['flashcard with empty back', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- What does `learn` do compared to quiz cards? :: `learn` teaches one concept ungraded; quiz cards check recall and queue misses for retry.', '- Front ::   ')
    return [f, lineOf(f, '- Front ::'), /a flashcard needs both front and back: "- <front> :: <back>"/]
  }],
  ['flashcard containing glossary link', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- What does `learn` do compared to quiz cards? :: `learn` teaches one concept ungraded; quiz cards check recall and queue misses for retry.', '- What is a [[Card]]? :: One screen.')
    return [f, lineOf(f, '[[Card]]? ::'), /glossary links \[\[…\]\] cannot go inside flashcards:/]
  }],
  ['duplicate flashcard front in the same lesson', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, '- What happens when you use a hint before answering right? :: The card passes without counting toward first-try accuracy.', '- What does `learn` do compared to quiz cards? :: Repeated prompt.')
    return [f, lineOf(f, 'flashcards:'), /duplicate flashcard front "What does learn do compared to quiz cards\?" in this lesson/]
  }],
  ['empty flashcards header with no items', dir => {
    const f = join(dir, 'lessons/u1.md')
    edit(f, 'flashcards:\n- What does `learn` do compared to quiz cards? :: `learn` teaches one concept ungraded; quiz cards check recall and queue misses for retry.\n- What happens when you use a hint before answering right? :: The card passes without counting toward first-try accuracy.', 'flashcards:')
    return [f, lineOf(f, 'flashcards:'), /flashcards: has no items; write "- <front> :: <back>" lines or remove flashcards:/]
  }],
]
for (const [name, breakIt] of broken) {
  test(`build reports ${name} at its file and line, and writes nothing`, () => {
    const { root, dir } = freshCourse()
    const syllabus = read(dir, 'syllabus.md')
    const [file, line, msg] = breakIt(dir)
    const r = lessons(root, 'build', 'course')
    assert.equal(r.code, 1)
    assert.match(r.out, /^\d+ problem\(s\):\n/)
    const where = `course/lessons/${file.split('/lessons/')[1]}${line ? `:${line}` : ''}: `
    assert.ok(r.out.includes(where), `${r.out} names ${where}`)
    assert.match(r.out, msg)
    assert.equal(existsSync(join(dir, 'index.html')), false)
    assert.equal(read(dir, 'syllabus.md'), syllabus)
  })
}

test('check reports what the learner would see wrongly, as build does', () => {
  const { root, dir } = freshCourse()
  const f = join(dir, 'lessons/u1.md')
  writeFileSync(f, read(f).replace(/^(id: u1l2\nrecap: ).*$/m, '$1Draw «what» is spatial.'))
  const checked = lessons(root, 'check', 'course'), one = lessons(root, 'check', 'course', 'u1l2')
  assert.equal(checked.code, 1)
  assert.match(checked.out, new RegExp(`^1 problem\\(s\\):\ncourse/lessons/u1\\.md:${lineOf(f, 'recap: Draw')}: the learner sees raw «…» markers`))
  assert.equal(one.out, checked.out)
})

test('backtick spans and «…» highlights render as the author meant', () => {
  const { root, dir } = freshCourse()
  writeFileSync(join(dir, 'lessons/u1l9.md'), [
    '# Spans', 'recap: `?` starts a query.', 'covers: Card types', 'terms:', '- `/`: the root path', '',
    '## learn: Paths and `?`',
    '<p>`/` is the root and `?` starts the query.</p>',
    '<p>Call `.json&lt;User&gt;()` once, or ``a`b`` for a backtick.</p>',
    '```ts', 'const total = «items.reduce(', '  (sum, x) => sum + x, 0)»', '```', '',
    '## mcq', 'q: Which one starts the query?', 'o:', '- [ ] `/`', '- [x] `?`', '- [ ] `#`', 'why: `?` starts it; `/` is the root.', '',
    '## learn: Next', '<p>Next.</p>', '',
  ].join('\n'))
  edit(join(dir, 'course.json'), '"u1l3"', '"u1l3", "u1l9"')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  const { UNITS, GLOSSARY } = pageData(join(dir, 'index.html'))
  const lesson = UNITS[0].lessons[3], [learn, mcq] = lesson.cards
  assert.equal(lesson.recap, '<code>?</code> starts a query.')
  assert.deepEqual(GLOSSARY.at(-1), ['<code>/</code>', 'the root path'])
  assert.equal(learn.h, 'Paths and <code>?</code>')
  assert.equal(learn.body, [
    '<p><code>/</code> is the root and <code>?</code> starts the query.</p>',
    '<p>Call <code>.json&lt;User&gt;()</code> once, or <code>a`b</code> for a backtick.</p>',
    '<pre><code class="language-ts">const total = <span class="hl">items.reduce(</span>',
    '  <span class="hl">(sum, x) =&gt; sum + x, 0)</span></code></pre>',
  ].join('\n'))
  assert.deepEqual(mcq.o, ['<code>/</code>', '<code>?</code>', '<code>#</code>'])
  assert.equal(mcq.why, '<code>?</code> starts it; <code>/</code> is the root.')
  assert.equal(run(root, CHECK, 'course/index.html').code, 0)

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  assert.equal(lessons(root, 'init', 'again', '--from', 'page.html').code, 0)
  assert.equal(lessons(root, 'build', 'again').code, 0)
  assert.deepEqual(pageData(join(root, 'again/index.html')).UNITS, UNITS)
})

test('check.mjs reports raw «…» markers and entities escaped twice in a page written by hand', () => {
  const root = tmp()
  const page = read(TEMPLATE).replace("storageKey: 'create-fun-lessons-sample-v1'", "storageKey: 'test-copy-v1'")
  writeFileSync(join(root, 'syllabus.md'), TWO_ROWS)
  writeFileSync(join(root, 'quoted.html'), page.replace('shows options;', 'shows options, as in “the `a` option”;'))
  assert.equal(run(root, CHECK, 'quoted.html').code, 0)
  writeFileSync(join(root, 'broken.html'), page
    .replace('<span class="hl">highlighted</span>', '«highlighted»')
    .replace('shows options;', 'shows options for <code>Array&amp;lt;T&amp;gt;</code>;'))
  const r = run(root, CHECK, 'broken.html')
  assert.equal(r.code, 1)
  assert.match(r.out, /- lesson u1l1 card 1 \(learn\): the learner sees raw «…» markers/)
  assert.match(r.out, /- lesson u1l1 card 2 \(mcq\): the learner sees the text "&lt;", an entity escaped twice/)
})

test('explicit [[Term]] and [[display|Term]] glossary links compile, stay literal in code/plain fields, and round-trip through init --from', () => {
  const { root, dir } = freshCourse()
  writeFileSync(join(dir, 'lessons/u1l9.md'), [
    '# Context terms', 'recap: Use a [[store]] only when intended.', 'covers: Card types',
    'terms:', '- Store: In-memory state container.', '- Git HEAD: Pointer to the active commit.', '- HTTP HEAD: Metadata-only HTTP method.', '',
    '## learn: Disambiguation',
    '<p>We store settings in the [[store]], compare [[HEAD|Git HEAD]] and [[HEAD|HTTP HEAD]], and keep `[[store]]` and &#91;&#91;literal&#93;&#93; unlinked.</p>',
    '```js', 'const x = "[[store]]"', '```',
    '```viz',
    JSON.stringify({
      type: 'step',
      caption: 'A [[store]] trace.',
      steps: [
        { note: 'Read [[store]] first.', hi: ['a'] },
        { note: 'Leave store plain here.', hi: ['b'] },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 44" role="img" aria-label="A to B"><rect class="box" data-id="a" x="20" y="4" width="80" height="36" rx="8"/><text x="60" y="22" dy=".35em" text-anchor="middle">[[store]]</text><rect class="box" data-id="b" x="220" y="4" width="80" height="36" rx="8"/><text x="260" y="22" dy=".35em" text-anchor="middle">B</text></svg>',
    '```', '',
    '## type', 'q: Echo the literal bracket text.', 'code: const s = "[[store]]"', 'accept:', '- [[store]]', 'hint:', '- Keep both bracket pairs.', '- Write `[[store]]` directly.', 'why: Plain fields keep `[[store]]` literal.', '',
    '## learn: Closing', '<p>Done.</p>', '',
  ].join('\n'))
  edit(join(dir, 'course.json'), '"u1l3"', '"u1l3", "u1l9"')
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  const { UNITS } = pageData(join(dir, 'index.html'))
  const lesson = UNITS[0].lessons[3], [learn, type] = lesson.cards
  assert.equal(lesson.recap, 'Use a <span class="g-term" data-term="store">store</span> only when intended.')
  assert.match(learn.body, /<span class="g-term" data-term="store">store<\/span>/)
  assert.match(learn.body, /<span class="g-term" data-term="Git HEAD">HEAD<\/span>/)
  assert.match(learn.body, /<span class="g-term" data-term="HTTP HEAD">HEAD<\/span>/)
  assert.match(learn.body, /<code>\[\[store\]\]<\/code>/)
  assert.match(learn.body, /const x = "\[\[store\]\]"/)
  assert.match(learn.body, /<text[^>]*>\[\[store\]\]<\/text>/)
  assert.equal(type.code, 'const s = "[[store]]"')
  assert.deepEqual(type.accept, ['[[store]]'])
  assert.equal(run(root, CHECK, 'course/index.html').code, 0)

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  assert.equal(lessons(root, 'init', 'again', '--from', 'page.html').code, 0)
  const importedMd = read(root, 'again/lessons/u1.md')
  assert.match(importedMd, /\[\[store\]\]/)
  assert.match(importedMd, /\[\[HEAD\|Git HEAD\]\]/)
  assert.match(importedMd, /\[\[HEAD\|HTTP HEAD\]\]/)
  assert.doesNotMatch(importedMd, /```raw/)
  assert.equal(lessons(root, 'build', 'again').code, 0)
  assert.deepEqual(pageData(join(root, 'again/index.html')).UNITS, UNITS)
})

test('check.mjs rejects unknown data-term and .g-term inside GLOSSARY or <button> in a hand-written page', () => {
  const root = tmp()
  const base = read(TEMPLATE).replace("storageKey: 'create-fun-lessons-sample-v1'", "storageKey: 'test-terms-v1'")
  writeFileSync(join(root, 'syllabus.md'), TWO_ROWS)

  writeFileSync(join(root, 'unknown.html'), base.replace('Body is HTML.', 'Body has <span class="g-term" data-term="Missing">Missing</span>.'))
  const u = run(root, CHECK, 'unknown.html')
  assert.equal(u.code, 1)
  assert.match(u.out, /- lesson u1l1 card 1 \(learn\): unknown glossary term "Missing"/)

  writeFileSync(join(root, 'in-glossary.html'), base.replace("['Hint','Help on a quiz card.", "['Hint','Help on a <span class=\"g-term\" data-term=\"Card\">card</span>."))
  const g = run(root, CHECK, 'in-glossary.html')
  assert.equal(g.code, 1)
  assert.match(g.out, /- GLOSSARY\[2\]: glossary link \[\[Card\]\] cannot go inside a glossary entry/)

  writeFileSync(join(root, 'in-button.html'), base.replace('Body is HTML.', '<button><span class="g-term" data-term="Card">Card</span></button>.'))
  const b = run(root, CHECK, 'in-button.html')
  assert.equal(b.code, 1)
  assert.match(b.out, /- lesson u1l1 card 1 \(learn\): glossary link \[\[Card\]\] cannot go inside <button>/)
})

test('check with ids validates only those lessons and units', () => {
  const { root, dir } = freshCourse()
  edit(join(dir, 'lessons/u1.md'), '- [x] v4', '- [ ] v4')
  writeFileSync(join(dir, 'lessons/stray.md'), STRAY)
  const one = lessons(root, 'check', 'course', 'u1l1')
  assert.equal(one.code, 0, one.out)
  assert.match(one.out, /^OK: 1 lessons, 6 cards \(u1l1\)/)
  const other = lessons(root, 'check', 'course', 'u1l2')
  assert.equal(other.code, 1)
  assert.match(other.out, new RegExp(`^1 problem\\(s\\):\ncourse/lessons/u1\\.md:${lineOf(join(dir, 'lessons/u1.md'), '- [ ] v3')}: mcq card 5: mark exactly one o item`))
  const unit = lessons(root, 'check', 'course', 'u1')
  assert.equal(unit.code, 1)
  assert.match(unit.out, /u1\.md/)
  assert.doesNotMatch(unit.out, /stray/)
  assert.equal(existsSync(join(dir, 'index.html')), false)
})

test('covers on one line matches an Area whose name holds a comma', () => {
  const { root, dir } = freshCourse()
  edit(join(dir, 'syllabus.md'), '| Card types |', '| Card types, hints |')
  edit(join(dir, 'lessons/u1.md'), 'covers: Card types', 'covers: Card types, hints')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  assert.match(read(dir, 'syllabus.md'), /\| Card types, hints \|[^\n]*\| u1l1/)
})

test('build writes each Lessons cell from covers and keeps skip rows', () => {
  const { root, dir } = freshCourse()
  writeFileSync(join(dir, 'syllabus.md'), [
    '# What the course covers', '',
    '| Area | Sources | Lessons |', '|---|---|---|',
    '| Card types | `template.html` | old-id |',
    '| Visual patterns | `references/visuals.md` |  |',
    '| Interactive visuals | `references/visuals.md` |  |',
    '| Toy before real | `references/lessons.md` |  |',
    '| Hints | `template.html` | |',
    '| Build output | `index.html` | skip: generated from the lesson files |', '',
  ].join('\n'))
  edit(join(dir, 'lessons/u1.md'), 'covers: Card types', 'covers: Card types, hints')
  edit(join(dir, 'lessons/u1.md'), 'covers: Visual patterns', 'covers: Visual patterns, Card types')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  assert.equal(read(dir, 'syllabus.md'), [
    '# What the course covers', '',
    '| Area | Sources | Lessons |', '|---|---|---|',
    '| Card types | `template.html` | u1l1, u1l2 |',
    '| Visual patterns | `references/visuals.md` | u1l2 |',
    '| Interactive visuals | `references/visuals.md` | u1l3 |',
    '| Toy before real | `references/lessons.md` | u1l4 |',
    '| Hints | `template.html` | u1l1 |',
    '| Build output | `index.html` | skip: generated from the lesson files |', '',
  ].join('\n'))
  assert.equal(run(root, CHECK, 'course/index.html').code, 0)
})

test('code with backticks, ${, <T> and a shell line continuation comes through verbatim', () => {
  const { root, dir } = freshCourse()
  const ts = 'const s = `${a}-${b}`\nfunction id<T>(x: T): T {\n  return x\n}'
  const sh = 'docker run \\\n  --rm "$IMAGE"'
  writeFileSync(join(dir, 'lessons/u1l9.md'), [
    '# Tricky code', 'recap: Code survives the lesson format.', 'covers: Card types', '',
    '## learn: Generics', '<p>`id<T>` keeps the type.</p>', '```ts', ts, '```', '',
    '## type', 'q: Run the image once.', 'code:', '```shell', sh, '```',
    'accept:', '- docker run --rm "$IMAGE"', 'expect: One command.', 'hint:', '- Start the container with docker run.', '- Add the flag that removes it on exit.', 'why: `--rm` removes it after.', '',
    '## mcq', 'q: What does `id` take?', 'o:',
    '- [x] Takes `<T>`', '- [ ] Returns ``x`${y}`` or `x`', '- [ ] Takes nothing', 'why: Done.', '',
  ].join('\n'))
  edit(join(dir, 'course.json'), '"u1l3"', '"u1l3", "u1l9"')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  const lesson = pageData(join(dir, 'index.html')).UNITS[0].lessons[3]
  const [learn, type, mcq] = lesson.cards
  assert.equal(learn.body, '<p><code>id&lt;T&gt;</code> keeps the type.</p>\n<pre><code class="language-ts">const s = `${a}-${b}`\nfunction id&lt;T&gt;(x: T): T {\n  return x\n}</code></pre>')
  assert.equal(type.code, sh)
  assert.equal(type.lang, 'shell')
  assert.deepEqual(type.accept, ['docker run --rm "$IMAGE"'])
  assert.deepEqual(mcq.o, ['Takes <code>&lt;T&gt;</code>', 'Returns <code>x`${y}</code> or <code>x</code>', 'Takes nothing'])

  const again = join(root, 'again')
  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  assert.equal(lessons(root, 'init', 'again', '--from', 'page.html').code, 0)
  assert.equal(lessons(root, 'build', 'again').code, 0)
  assert.deepEqual(pageData(join(again, 'index.html')).UNITS, pageData(join(dir, 'index.html')).UNITS)
})

test('a copy of the template with its own storageKey passes check.mjs', () => {
  const root = tmp()
  writeFileSync(join(root, 'index.html'), read(TEMPLATE).replace("storageKey: 'create-fun-lessons-sample-v1'", "storageKey: 'test-copy-v1'"))
  writeFileSync(join(root, 'syllabus.md'), TWO_ROWS)
  const r = run(root, CHECK, 'index.html')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /^OK: 1 units, 4 lessons, 22 cards, 4 syllabus rows/)
})

test('every example in references/lessons.md builds', () => {
  const doc = read(SKILL, 'references/lessons.md').split('\n'), blocks = []
  for (let i = 0; i < doc.length; i++) {
    const m = /^(`{3,})(\w*)$/.exec(doc[i])
    if (!m) continue
    const end = doc.indexOf(m[1], i + 1)
    blocks.push({ info: m[2], text: doc.slice(i + 1, end).join('\n') })
    i = end
  }
  const md = blocks.filter(b => b.info === 'md').map(b => b.text)
  const root = tmp(), dir = join(root, 'docs')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  const course = JSON.parse(blocks.find(b => b.info === 'json').text)
  gitRepo(join(dir, course.repo), ['src/server.ts'])
  course.units[0].lessons.push('u1l3', 'u1l4')
  writeFileSync(join(dir, 'course.json'), JSON.stringify(course))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| HTTP routing | `src/` | |\n| Request lifecycle | `src/` | |\n| Caching | `src/` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), md.find(t => t.startsWith('# ')))
  const examples = md.filter(t => t.startsWith('## ')), half = Math.ceil(examples.length / 2)
  const lesson = (id, cards) => [`# Cards from ${id}`, `id: ${id}`, 'recap: Card examples.', 'covers: Caching', '', ...cards].join('\n')
  writeFileSync(join(dir, 'lessons/u2.md'), [lesson('u1l3', examples.slice(0, half)), lesson('u1l4', examples.slice(half))].join('\n'))
  const r = lessons(root, 'build', 'docs')
  assert.equal(r.code, 0, r.out)
  const { UNITS } = pageData(join(dir, 'index.html'))
  assert.deepEqual(UNITS[0].lessons.map(l => l.id), ['u1l1', 'u1l2', 'u1l3', 'u1l4'])
  const cards = UNITS[0].lessons.slice(2).flatMap(l => l.cards.map(c => c.t))
  assert.deepEqual([...new Set(cards)].sort(), ['blanks', 'challenge', 'fill', 'hotspot', 'learn', 'mcq', 'order', 'type'])
})

test('a unit file of several lessons builds the same page as one file per lesson', () => {
  const { root, dir } = freshCourse()
  assert.deepEqual(readdirSync(join(dir, 'lessons')), ['u1.md'])
  assert.equal(lessons(root, 'check', 'course', 'u1').code, 0)
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const page = read(dir, 'index.html')
  splitUnit(dir)
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  assert.equal(read(dir, 'index.html'), page)
})

test('a folder of one file per lesson, named by id, builds the lessons it always did', () => {
  const { root, dir } = freshCourse()
  splitUnit(dir)
  assert.doesNotMatch(read(dir, 'lessons/u1l1.md') + read(dir, 'lessons/u1l2.md') + read(dir, 'lessons/u1l3.md') + read(dir, 'lessons/u1l4.md'), /^id:/m)
  const one = lessons(root, 'check', 'course', 'u1l2')
  assert.match(one.out, /^OK: 1 lessons, 6 cards \(u1l2\)/)
  assert.equal(lessons(root, 'build', 'course').code, 0)
  assert.deepEqual(pageData(join(dir, 'index.html')).UNITS, pageData(TEMPLATE).UNITS)
})

test('a lesson inserted mid-unit leaves every other id and its progress key alone', () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const before = pageData(join(dir, 'index.html')).UNITS[0].lessons
  edit(join(dir, 'lessons/u1.md'), '\n# Visuals\n', '\n# Between\nid: u1n\nrecap: Inserted.\ncovers: Card types\n\n## learn: New\n<p>New.</p>\n\n## mcq\nq: New?\no:\n- [x] Yes\n- [ ] No\nhint: Yes.\nwhy: It is new.\n\n## learn: Next\n<p>Next.</p>\n\n# Visuals\n')
  edit(join(dir, 'course.json'), '"u1l1",', '"u1l1", "u1n",')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 0, r.out)
  const after = pageData(join(dir, 'index.html')).UNITS[0].lessons
  assert.deepEqual(after.map(l => l.id), ['u1l1', 'u1n', 'u1l2', 'u1l3', 'u1l4'])
  assert.deepEqual([after[0], after[2], after[3], after[4]], before)
})

test('two lessons with one id are reported at both places, and nothing is written', () => {
  const { root, dir } = freshCourse()
  const unit = join(dir, 'lessons/u1.md')
  writeFileSync(join(dir, 'lessons/u2.md'), '# Again\nid: u1l2\nrecap: A copy.\ncovers: Card types\n\n## learn: Hi\n<p>Hi.</p>\n')
  writeFileSync(join(dir, 'lessons/u1l1.md'), STRAY)
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 1)
  assert.ok(r.out.includes(`course/lessons/u2.md:2: id "u1l2" is also the id of the lesson at course/lessons/u1.md:${lineOf(unit, 'id: u1l2')}; give each lesson its own id`), r.out)
  assert.ok(r.out.includes(`course/lessons/u1l1.md:1: id "u1l1" is also the id of the lesson at course/lessons/u1.md:${lineOf(unit, 'id: u1l1')}`), r.out)
  const one = lessons(root, 'check', 'course', 'u1l2')
  assert.equal(one.code, 1)
  assert.match(one.out, /^1 problem\(s\):\ncourse\/lessons\/u2\.md:2: id "u1l2" is also/)
  assert.equal(existsSync(join(dir, 'index.html')), false)
})

test('a lesson with no id in a unit file, and a listed id no lesson has, are reported', () => {
  const { root, dir } = freshCourse()
  const unit = join(dir, 'lessons/u1.md')
  edit(unit, '\nid: u1l2\n', '\n')
  edit(join(dir, 'course.json'), '"u1l3"', '"u1l3", "u1l9"')
  const r = lessons(root, 'build', 'course')
  assert.equal(r.code, 1)
  assert.ok(r.out.includes(`course/lessons/u1.md:${lineOf(unit, '# Visuals')}: this file holds 4 lessons, so each needs an "id: <lesson id>" line under its # title`), r.out)
  assert.match(r.out, /course\/course\.json: unit 1 \(u1\) lists "u1l2", but no lesson in lessons\/ has that id/)
  assert.match(r.out, /course\/course\.json: unit 1 \(u1\) lists "u1l9", but no lesson in lessons\/ has that id/)
  const one = lessons(root, 'check', 'course', 'u1l1')
  assert.equal(one.code, 1)
  assert.match(one.out, /^1 problem\(s\):\ncourse\/lessons\/u1\.md:\d+: this file holds 4 lessons/)
})

// A git repo with each file added, as `git ls-files` lists them.
const gitRepo = (dir, files) => {
  for (const f of files) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), '') }
  for (const args of [['init', '-q'], ['add', '.']]) assert.equal(spawnSync('git', args, { cwd: dir }).status, 0)
}
const courseJson = dir => JSON.parse(read(dir, 'course.json'))
const setRepo = (dir, repo) => {
  const { repo: _, ...json } = courseJson(dir)
  writeFileSync(join(dir, 'course.json'), JSON.stringify(repo === undefined ? json : { ...json, repo }))
}

test('init beside one git repo names it in course.json, and build then needs its top-level directories in Sources', () => {
  const root = tmp()
  gitRepo(join(root, 'ky'), ['source/index.ts', 'test/main.ts', 'readme.md'])
  const init = lessons(root, 'init', 'ky-course')
  assert.equal(init.code, 0, init.out)
  assert.match(init.out, /course\.json "repo": "\.\.\/ky"/)
  assert.equal(courseJson(join(root, 'ky-course')).repo, '../ky')
  const dir = join(root, 'ky-course')
  for (const cmd of ['check', 'build']) {
    const r = lessons(root, cmd, 'ky-course')
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /course\/syllabus\.md: top-level directory "source\/" of the repo "ky" appears in no Sources cell/)
    assert.match(r.out, /"test\/" of the repo "ky"/)
  }
  assert.equal(existsSync(join(dir, 'index.html')), false)
  edit(join(dir, 'syllabus.md'), '`template.html` | u1l1', '`source/index.ts`, `ky/test/` | u1l1')
  const built = lessons(root, 'build', 'ky-course')
  assert.equal(built.code, 0, built.out)
  assert.equal(pageData(join(dir, 'index.html')).COURSE.repo, undefined)
  gitRepo(join(root, 'other'), ['lib/a.ts'])
  const flagged = lessons(root, 'build', 'ky-course', '--repo', 'other')
  assert.equal(flagged.code, 1)
  assert.match(flagged.out, /"lib\/" of the repo "other"/)
})

test('build needs the repo\'s contributing guide in the Sources of a row a lesson covers', () => {
  const root = tmp()
  gitRepo(join(root, 'cli'), ['lib/a.js', '.github/CONTRIBUTING.md'])
  assert.equal(lessons(root, 'init', 'course').code, 0)
  const dir = join(root, 'course')
  const unnamed = /course\/syllabus\.md: the contributing guide "\.github\/CONTRIBUTING\.md" of the repo "cli" appears in no Sources cell of a row a lesson covers/
  edit(join(dir, 'syllabus.md'), '`template.html` | u1l1', '`lib/`, `.github/` | u1l1')
  assert.match(lessons(root, 'build', 'course').out, unnamed)
  // The sample syllabus's index.html row is a skip row.
  edit(join(dir, 'syllabus.md'), '`index.html` |', '`index.html`, `cli/.github/CONTRIBUTING.md` |')
  assert.match(lessons(root, 'build', 'course').out, unnamed)
  edit(join(dir, 'syllabus.md'), '`lib/`, `.github/` | u1l1', '`lib/`, `cli/.github/CONTRIBUTING.md` | u1l1')
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
})

test('a repo with non-ASCII paths builds once Sources name its directories', () => {
  const root = tmp()
  gitRepo(join(root, 'cli'), ['lib/a.js', 'docs/zh-CN/选项.md'])
  assert.equal(lessons(root, 'init', 'course').code, 0)
  const dir = join(root, 'course')
  assert.match(lessons(root, 'build', 'course').out, /top-level directory "docs\/" of the repo "cli" appears in no Sources cell/)
  edit(join(dir, 'syllabus.md'), '`template.html` | u1l1', '`lib/`, `docs/` | u1l1')
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
})

test('init in a folder inside a git repo names that repo', () => {
  const root = tmp()
  gitRepo(root, ['src/a.ts'])
  mkdirSync(join(root, 'docs'))
  const r = lessons(join(root, 'docs'), 'init', 'course')
  assert.equal(r.code, 0, r.out)
  assert.equal(courseJson(join(root, 'docs/course')).repo, '../..')
})

test('init with no git repo near sets repo to null, and the course builds as a topic course', () => {
  const { root, dir } = freshCourse()
  assert.equal(courseJson(dir).repo, null)
  assert.equal(lessons(root, 'build', 'course').code, 0)
})

test('a course.json with no repo fails check and build, but not a check of some units, and init --repo picks one', () => {
  const root = tmp()
  gitRepo(join(root, 'a'), ['x/1'])
  gitRepo(join(root, 'b'), ['y/1'])
  const init = lessons(root, 'init', 'course')
  assert.equal(init.code, 0, init.out)
  assert.match(init.out, /no "repo" yet, as the working directory holds several git repos \(a, b\)/)
  const dir = join(root, 'course')
  assert.equal('repo' in courseJson(dir), false)
  for (const cmd of ['check', 'build']) {
    const r = lessons(root, cmd, 'course')
    assert.equal(r.code, 1)
    assert.match(r.out, /course\/course\.json: missing "repo"; set it to the git repo the course teaches, relative to the course folder \(such as "\.\.\/ky"\), or null for a library or topic course/)
  }
  assert.equal(lessons(root, 'check', 'course', 'u1').code, 0)
  setRepo(dir, 'nowhere')
  assert.match(lessons(root, 'build', 'course').out, /course\/course\.json: "repo" nowhere: cannot list tracked files in course\/nowhere/)
  setRepo(dir, null)
  assert.equal(lessons(root, 'build', 'course').code, 0)
  assert.equal(lessons(root, 'init', 'picked', '--repo', 'b').code, 0)
  assert.equal(courseJson(join(root, 'picked')).repo, '../b')
})

test('a check of some units skips the repo coverage rule, even with --repo', () => {
  const { root, dir } = freshCourse()
  gitRepo(join(root, 'other'), ['lib/a.ts'])
  const some = lessons(root, 'check', 'course', 'u1', '--repo', 'other')
  assert.equal(some.code, 0, some.out)
  assert.match(some.out, /^OK: 4 lessons, 22 cards \(u1\)/)
  const all = lessons(root, 'check', 'course', '--repo', 'other')
  assert.equal(all.code, 1)
  assert.match(all.out, /course\/syllabus\.md: top-level directory "lib\/" of the repo "other" appears in no Sources cell/)
  assert.equal(existsSync(join(dir, 'index.html')), false)
})

const CHROME = findChrome()

test('index.html#selfcheck plays every card at 400px, names a card that sticks out, and leaves a lesson to resume', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const wide = join(root, 'wide')
  mkdirSync(join(wide, 'lessons'), { recursive: true })
  for (const f of ['course.json', 'syllabus.md']) copyFileSync(join(dir, f), join(wide, f))
  writeFileSync(join(wide, 'lessons/u1.md'), read(dir, 'lessons/u1.md').replace('<div class="tip">A highlighted tip.</div>', '<div class="tip">A highlighted tip.</div><div style="width:600px">Too wide.</div>'))
  assert.equal(lessons(root, 'build', 'wide').code, 0)
  const good = await selfcheck(join(dir, 'index.html'))
  if (good.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(good.report, /^Self-check PASS\nPlayed 22 cards in 4 lessons in a 400px window: 4 quiz cards skipped twice and 8 answered wrong, then retried with 8 hints and answered right; 7 code blocks checked for colour\./, good.report)
  assert.match(good.resume, /Continue where you left off\s+Card types\s+Card 2 of 6/)
  assert.ok(resumeMatches(good.report, good.resume))
  const r = lessons(root, 'selfcheck', 'course')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /^Self-check PASS\n[\s\S]*\nAfter a reload, the map's resume card reads: Continue where you left off Card types Card 2 of 6\nResume OK\.\n$/)
  const bad = lessons(root, 'selfcheck', 'wide')
  assert.equal(bad.code, 1, bad.out)
  assert.match(bad.out, /^Self-check FAIL: 2 problem\(s\)\n/, bad.out)
  assert.match(bad.out, /\nthe page is wider than the window \(616px in 400px\): u1l1 card 1 \(learn\)\n/, bad.out)
  assert.match(bad.out, /\ndiv "Too wide\." sticks out past the window \(16 to 616px of 400px\): u1l1 card 1 \(learn\)\n/, bad.out)
})

test('selfcheck names a learn card taller than a phone screen, and exits 1 naming an error the page threw', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, () => {
  const { root, dir } = freshCourse()
  edit(join(dir, 'lessons/u1.md'), '<div class="tip">A highlighted tip.</div>', '<div class="tip">A highlighted tip.</div><div style="height:900px">Tall.</div><img alt="" src="data:," onerror="throw new Error(\'selfcheck boom\')">')
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const r = lessons(root, 'selfcheck', 'course')
  if (r.out.includes('highlight.js did not load')) return
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /^Self-check PASS\n/, r.out)
  assert.match(r.out, /\nWARN: learn card taller than a 400x860px phone screen; split it in two: u1l1 card 1 \(\d+px\)\n/, r.out)
  assert.match(r.out, /\nFAIL: the page threw while it played:\nError: selfcheck boom \(line \d+\)\n$/, r.out)
})

async function fakeBrowser() {
  const { createServer } = await import('node:http')
  const { createHash } = await import('node:crypto')
  const { writeFileSync } = await import('node:fs')
  const profile = process.argv.find(a => a.startsWith('--user-data-dir=')).split('=')[1]
  const server = createServer((req, res) => res.end(JSON.stringify([{ type: 'page', webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/page` }])))
  server.on('upgrade', (req, socket) => {
    const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    if (process.env.FAKE_CDP !== 'silent') socket.once('data', () => socket.destroy())
  })
  server.listen(0, '127.0.0.1', () => writeFileSync(`${profile}/DevToolsActivePort`, `${server.address().port}\n/devtools/browser/fake\n`))
}
const fakeChrome = (root, mode = '') => {
  const js = join(root, 'fake-browser.mjs'), sh = join(root, `fake-browser${mode}`)
  writeFileSync(js, `(${fakeBrowser})()\n`)
  writeFileSync(sh, `#!/bin/sh\nFAKE_CDP=${mode} exec "${process.execPath}" "${js}" "$@"\n`, { mode: 0o755 })
  return sh
}

test('selfcheck exits 1 with the cause, not 3, when the browser drops its DevTools connection', { skip: process.platform === 'win32' }, () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const r = spawnSync(process.execPath, [LESSONS, 'selfcheck', 'course'], { cwd: root, encoding: 'utf8', env: { ...process.env, CHROME_PATH: fakeChrome(root) }, timeout: 30_000 })
  assert.equal(r.status, 1, r.stdout + r.stderr)
  assert.equal(r.stderr, 'Self-check FAIL: the browser closed its DevTools connection while waiting for the page to open\n')
})

test('selfcheck gives up on a browser that stops answering, naming what it waited for', { skip: process.platform === 'win32' }, async () => {
  const { root, dir } = freshCourse()
  await assert.rejects(selfcheck(join(dir, 'index.html'), { chrome: fakeChrome(root, 'silent'), timeoutMs: 1000 }), { message: 'timed out after 1s waiting for the page to open' })
})

async function withChrome(file, fn, { blockedUrls = [] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'glossary-test-'))
  const proc = spawn(CHROME, chromeArgs(profile), { stdio: 'ignore' })
  const gone = new Promise(r => { proc.on('exit', r); proc.on('error', r) })
  const waiting = new Map()
  let ws, id = 0
  const send = (method, params = {}) => new Promise((ok, no) => {
    waiting.set(++id, [ok, no])
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evalJs = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value
  }
  try {
    let port
    for (let i = 0; i < 200 && !port; i++) {
      await sleep(50)
      const f = join(profile, 'DevToolsActivePort')
      if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]
    }
    assert.ok(port, 'Chrome started DevTools port')
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json())
    const page = targets.find(t => t.type === 'page')
    ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
    ws.onmessage = e => {
      const m = JSON.parse(e.data)
      const [ok, no] = waiting.get(m.id) ?? []
      waiting.delete(m.id)
      if (m.error) no?.(new Error(m.error.message))
      else ok?.(m.result)
    }
    await send('Runtime.enable')
    if (blockedUrls.length) {
      await send('Network.enable')
      await send('Network.setBlockedURLs', { urls: blockedUrls })
    }
    await send('Emulation.setDeviceMetricsOverride', { ...SCREEN, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: pathToFileURL(file).href })
    for (let i = 0; i < 100; i++) {
      if (await evalJs("document.readyState === 'complete' && !!document.getElementById('g-open')")) break
      await sleep(50)
    }
    return await fn({ send, evalJs })
  } finally {
    ws?.close()
    for (const signal of ['SIGTERM', 'SIGKILL']) {
      if (proc.exitCode !== null || proc.signalCode !== null) break
      proc.kill(signal)
      await Promise.race([gone, sleep(5000)])
    }
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch {}
  }
}

test('glossary sidebar, fuzzy search, inline term dotted underlines, hover and click-to-pin popovers work end-to-end', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    // 1. Home screen: Glossary button opens sidebar, no duplicate Cheat sheet details
    const homeState = await evalJs(`(() => {
      const openBtn = document.getElementById('g-open')
      const hasCheatSheet = [...document.querySelectorAll('summary')].some(s => /Cheat sheet/i.test(s.textContent))
      openBtn.click()
      const opened = !document.getElementById('g-sidebar').hidden && document.getElementById('g-sidebar').classList.contains('is-open')
      const initialTerms = [...document.querySelectorAll('#g-list dt')].map(el => el.textContent.trim())
      return { hasOpenBtn: !!openBtn, hasCheatSheet, opened, initialTerms }
    })()`)
    assert.equal(homeState.hasOpenBtn, true)
    assert.equal(homeState.hasCheatSheet, false)
    assert.equal(homeState.opened, true)
    assert.deepEqual(homeState.initialTerms, ['Card', 'Visual', 'Hint'])

    // 2. Fuzzy search over term names and definitions
    const searchResults = await evalJs(`(() => {
      const search = document.getElementById('g-search')
      const query = q => {
        search.value = q
        search.dispatchEvent(new Event('input'))
        return {
          terms: [...document.querySelectorAll('#g-list dt')].map(el => el.textContent.trim()),
          empty: document.querySelector('#g-list .g-empty')?.textContent || null,
        }
      }
      const subseq = query('vsl')
      const defInline = query('inline svg')
      const defFirstTry = query('first try')
      const ranked = query('card')
      const none = query('zzzzz')
      query('')
      document.getElementById('g-close').click()
      return { subseq, defInline, defFirstTry, ranked, none, closed: document.getElementById('g-sidebar').hidden }
    })()`)
    assert.deepEqual(searchResults.subseq.terms, ['Visual'])
    assert.deepEqual(searchResults.defInline.terms, ['Visual'])
    assert.deepEqual(searchResults.defFirstTry.terms, ['Hint'])
    assert.equal(searchResults.ranked.terms[0], 'Card')
    assert.deepEqual(searchResults.none.terms, [])
    assert.equal(searchResults.none.empty, 'No matching terms.')
    assert.equal(searchResults.closed, true)

    // 3. Inside a lesson: Glossary button accessible, inline .g-term highlighting with dotted underline,
    //    and no .g-term inside pre, code, svg, or button
    const lessonState = await evalJs(`(() => {
      document.querySelector('[data-lesson="u1l1"]').click()
      const hasBtn = !!document.querySelector('.lesson-top #g-open')
      const term = document.querySelector('.panel .g-term')
      const cs = term ? getComputedStyle(term) : null
      const badAncestors = [...document.querySelectorAll('.panel .g-term')].filter(el => el.closest('pre,code,svg,button')).length
      const rect = term.getBoundingClientRect()
      return {
        hasBtn,
        termText: term?.textContent,
        decorationStyle: cs?.textDecorationStyle,
        decorationLine: cs?.textDecorationLine,
        badAncestors,
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
      }
    })()`)
    assert.equal(lessonState.hasBtn, true)
    assert.equal(lessonState.termText.toLowerCase(), 'card')
    assert.equal(lessonState.decorationStyle, 'dotted')
    assert.match(lessonState.decorationLine, /underline/)
    assert.equal(lessonState.badAncestors, 0)

    // 4. Hovering .g-term opens popover; moving away closes it
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: lessonState.x, y: lessonState.y })
    const hoverOpen = await evalJs(`(() => {
      const pop = document.getElementById('g-pop')
      const r = pop.getBoundingClientRect()
      return {
        visible: !pop.hidden,
        pinned: pop.classList.contains('is-pinned'),
        text: pop.textContent,
        inBounds: r.left >= 10 && r.right <= window.innerWidth - 10,
      }
    })()`)
    assert.equal(hoverOpen.visible, true)
    assert.equal(hoverOpen.pinned, false)
    assert.match(hoverOpen.text, /Card/)
    assert.match(hoverOpen.text, /One screen of a lesson/)
    assert.equal(hoverOpen.inBounds, true)

    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 })
    let hoverClosed = false
    for (let i = 0; i < 20 && !hoverClosed; i++) {
      await sleep(50)
      hoverClosed = await evalJs("document.getElementById('g-pop').hidden")
    }
    assert.equal(hoverClosed, true)

    // 5. Clicking .g-term pins popover; moving away does NOT close it; X button closes it
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: lessonState.x, y: lessonState.y })
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: lessonState.x, y: lessonState.y, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lessonState.x, y: lessonState.y, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 })
    await sleep(250)
    const pinnedStillOpen = await evalJs(`(() => {
      const pop = document.getElementById('g-pop')
      return { visible: !pop.hidden, pinned: pop.classList.contains('is-pinned'), hasClose: !!document.getElementById('g-pop-close') }
    })()`)
    assert.equal(pinnedStillOpen.visible, true)
    assert.equal(pinnedStillOpen.pinned, true)
    assert.equal(pinnedStillOpen.hasClose, true)

    const closedByX = await evalJs(`(() => {
      document.getElementById('g-pop-close').click()
      const pop = document.getElementById('g-pop')
      return { hidden: pop.hidden, pinned: pop.classList.contains('is-pinned') }
    })()`)
    assert.equal(closedByX.hidden, true)
    assert.equal(closedByX.pinned, false)

    // 6. Sidebar inside lesson blocks lesson keyboard shortcuts and closes on Escape;
    //    and Lesson complete screen has Glossary trigger while keeping a single footer button
    const shortcutsAndDone = await evalJs(`(() => {
      document.getElementById('cta').click() // move to MCQ card 2
      document.getElementById('g-open').click()
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }))
      const selectedWhileOpen = !!document.querySelector('.opt.sel')
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      const closedOnEsc = document.getElementById('g-sidebar').hidden
      // Check SVG card in u1l2 never highlights inside svg
      startLesson('u1l2')
      const svgTerms = document.querySelectorAll('svg .g-term').length
      // Advance to Lesson complete screen
      L.pos = L.queue.length
      renderCard()
      const doneHasBtn = !!document.querySelector('.lesson-top #g-open')
      const footerBtns = document.querySelectorAll('.footer button').length
      document.getElementById('g-open').click()
      const doneOpensSidebar = !document.getElementById('g-sidebar').hidden
      document.getElementById('g-close').click()
      return { selectedWhileOpen, closedOnEsc, svgTerms, doneHasBtn, footerBtns, doneOpensSidebar }
    })()`)
    assert.equal(shortcutsAndDone.selectedWhileOpen, false)
    assert.equal(shortcutsAndDone.closedOnEsc, true)
    assert.equal(shortcutsAndDone.svgTerms, 0)
    assert.equal(shortcutsAndDone.doneHasBtn, true)
    assert.equal(shortcutsAndDone.footerBtns, 1)
    assert.equal(shortcutsAndDone.doneOpensSidebar, true)
  })
})

test('all six interactive modes, hotspot, and challenge round-trip through init --from and build cleanly', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Interactive Test',
    logoHtml: 'Interactive <span>Test</span>',
    heading: 'Interactive visuals',
    subtitle: 'All modes.',
    storageKey: 'interactive-test-v1',
    homeUrl: '',
    lang: 'javascript',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'All modes.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Interactive | `src/` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Part one',
    'id: u1l1',
    'recap: Param and widget modes work.',
    'covers: Interactive',
    '',
    '## learn: Exponential backoff bars',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'bars',
      caption: 'Wait time per retry (`base * 2 ** attempt`).',
      ariaLabel: 'Exponential backoff bar chart',
      unit: 'ms',
      max: 'auto',
      controls: [{ id: 'base', label: 'base', kind: 'range', min: 50, max: 200, step: 50, value: 100 }],
      bars: [
        { label: 'try 1', expr: 'base', hi: 'false' },
        { label: 'try 2', expr: 'base * 2' },
        { label: 'try 3', expr: 'base * 4' },
      ],
      output: 'total = {sum} ms',
    }, null, 2),
    '```',
    '',
    '## learn: Growth curve',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'line',
      caption: 'Curve over 4 points.',
      ariaLabel: 'Line chart',
      xLabels: ['1', '2', '3', '4'],
      max: 100,
      yExpr: 'scale * (x ** 2)',
      mark: '2',
      markLabel: 'x=3',
      controls: [{ id: 'scale', label: 'scale', kind: 'stepper', min: 1, max: 5, value: 2 }],
      output: 'max = {max}',
    }, null, 2),
    '```',
    '',
    '## learn: Custom param SVG',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      caption: 'Toggle cache.',
      controls: [{ id: 'warm', label: 'warm', kind: 'toggle', value: false }],
      bindings: [
        { target: 'box', hi: 'warm == 1' },
        { target: 'lbl', text: "warm ? 'hit' : 'miss'" },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Cache toggle box"><rect class="box" data-id="box" x="110" y="10" width="100" height="40" rx="8"/><text data-id="lbl" x="160" y="30" dy=".35em" text-anchor="middle">miss</text></svg>',
    '```',
    '',
    '## learn: Custom widget',
    '```viz',
    JSON.stringify({
      type: 'widget',
      caption: 'Custom SVG widget.',
      ariaLabel: 'Widget box',
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Counter"><rect class="box hi" x="110" y="10" width="100" height="40" rx="8"/><text id="wn" class="mono" x="160" y="30" dy=".35em" text-anchor="middle">0</text></svg>',
    '---',
    'let n = 0',
    'const el = ctx.svg.querySelector("#wn")',
    'ctx.controls.button("Inc", () => {',
    '  n++',
    '  el.textContent = String(n)',
    '  ctx.setNote("Count is <code>" + n + "</code>")',
    '})',
    'ctx.onCleanup(() => { window.__widgetCleaned = true })',
    '```',
    '',
    '## mcq',
    'q: Which param mode accepts custom SVG bindings?',
    'o:',
    '- [ ] `cells`',
    '- [x] `custom`',
    '- [ ] `bars`',
    'why: `custom` targets elements in an inline SVG by `data-id`.',
    '',
    '# Part two',
    'id: u1l2',
    'recap: Machine challenge and hotspot work.',
    'covers: Interactive',
    '',
    '## learn: Intro',
    '<p>Ready for quizzes.</p>',
    '',
    '## hotspot',
    'q: Tap the node that connects to DB.',
    '<figure class="viz"><svg viewBox="0 0 320 60" role="img" aria-label="API calls DB"><g data-id="api"><rect class="box" x="20" y="10" width="90" height="36" rx="8"/><text x="65" y="28" dy=".35em" text-anchor="middle">API</text></g><path class="edge" d="M110 28H198"/><g data-id="db"><rect class="box" x="200" y="10" width="90" height="36" rx="8"/><text x="245" y="28" dy=".35em" text-anchor="middle">DB</text></g></svg></figure>',
    'targets:',
    '- [x] api: API',
    '- [ ] db: DB',
    'hint: The arrow starts at the caller.',
    'why: API initiates the edge to DB.',
    '',
    '## challenge',
    'q: Recover the circuit breaker to Closed after a failure.',
    '```viz',
    JSON.stringify({
      type: 'machine',
      caption: 'Trip and recover.',
      ariaLabel: 'Breaker',
      initial: 'closed',
      states: [
        { id: 'closed', label: 'Closed' },
        { id: 'open', label: 'Open' },
        { id: 'half', label: 'Half-open' },
      ],
      events: [
        { id: 'fail', label: 'fail()' },
        { id: 'wait', label: 'cooldown()' },
        { id: 'ok', label: 'succeed()' },
      ],
      transitions: [
        { from: 'closed', event: 'fail', to: 'open' },
        { from: 'open', event: 'wait', to: 'half' },
        { from: 'half', event: 'ok', to: 'closed' },
      ],
    }, null, 2),
    '```',
    'goal: state == \'closed\' && steps == 3',
    'solution: fail -> wait -> ok',
    'why: Firing fail, cooldown, and succeed walks all three transitions.',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.equal(run(root, CHECK, 'course/index.html').code, 0)
  const sc = lessons(root, 'selfcheck', 'course')
  if (CHROME && !sc.out.includes('highlight.js did not load')) {
    assert.equal(sc.code, 0, sc.out)
    assert.match(sc.out, /^Self-check PASS/)
    assert.doesNotMatch(sc.out, /^WARN:/m)
  }

  // Round-trip through init --from -> build
  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const imp = lessons(root, 'init', 'imported', '--from', 'page.html')
  assert.equal(imp.code, 0, imp.out)
  const mdOut = read(root, 'imported/lessons/u1.md')
  assert.match(mdOut, /```viz/)
  assert.doesNotMatch(mdOut, /```raw/)
  assert.equal(lessons(root, 'build', 'imported').code, 0)
  assert.deepEqual(pageData(join(root, 'imported/index.html')).UNITS, pageData(join(dir, 'index.html')).UNITS)
})

test('interactive visuals and hotspot/challenge quizzes work end-to-end in Chrome', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const { root, dir } = freshCourse()
  const cj = JSON.parse(read(dir, 'course.json'))
  cj.units.push({ id: 'u2', title: 'More interactive', blurb: 'Bars, line, custom, widget.', color: '#2563eb', dark: '#1d4ed8', lessons: ['u2l1'] })
  writeFileSync(join(dir, 'course.json'), JSON.stringify(cj, null, 2))
  edit(join(dir, 'syllabus.md'), '| Visual patterns | `references/visuals.md` | u1l2 |\n', '| Visual patterns | `references/visuals.md` | u1l2 |\n| Custom modes | `template.html` |  |\n')
  writeFileSync(join(dir, 'lessons/u2.md'), [
    '# Extra modes',
    'id: u2l1',
    'recap: All param and widget modes work.',
    'covers: Custom modes',
    '',
    '## learn: Bars, line, custom',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'bars',
      caption: 'Backoff bars.',
      ariaLabel: 'Backoff',
      unit: 'ms',
      controls: [{ id: 'base', label: 'base', kind: 'range', min: 50, max: 200, step: 50, value: 100 }],
      bars: [{ label: 'a', expr: 'base' }, { label: 'b', expr: 'base * 2' }],
      output: 'sum={sum}',
    }),
    '```',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'line',
      caption: 'Line curve.',
      ariaLabel: 'Curve',
      points: 4,
      max: 100,
      yExpr: 'scale * (i + 1) * 5',
      mark: '2',
      controls: [{ id: 'scale', label: 'scale', kind: 'stepper', min: 1, max: 4, value: 1 }],
      output: 'max={max}',
    }),
    '```',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      caption: 'Toggle.',
      controls: [{ id: 'on', label: 'on', kind: 'toggle', value: false }],
      bindings: [{ target: 'b', hi: 'on == 1' }, { target: 't', text: "on ? 'ON' : 'OFF'" }],
    }),
    '---',
    '<svg viewBox="0 0 320 50" role="img" aria-label="Toggle"><rect class="box" data-id="b" x="110" y="5" width="100" height="40" rx="8"/><text data-id="t" x="160" y="25" dy=".35em" text-anchor="middle">OFF</text></svg>',
    '```',
    '',
    '## learn: Widget with cleanup',
    '```viz',
    JSON.stringify({ type: 'widget', caption: 'Widget', ariaLabel: 'Widget' }),
    '---',
    '<svg viewBox="0 0 320 50" role="img" aria-label="W"><text id="wt" x="160" y="25" dy=".35em" text-anchor="middle">0</text></svg>',
    '---',
    'let v = 0; ctx.controls.button("Bump", () => { v++; ctx.svg.querySelector("#wt").textContent = String(v); ctx.setNote("v=" + v); }); ctx.onCleanup(() => { window.__cleaned = true; });',
    '```',
    '',
    '## challenge',
    'q: Trip breaker to Half-open.',
    '```viz',
    JSON.stringify({
      type: 'machine',
      ariaLabel: 'Breaker',
      initial: 'closed',
      states: [{ id: 'closed', label: 'Closed' }, { id: 'open', label: 'Open' }, { id: 'half', label: 'Half-open' }],
      events: [{ id: 'fail', label: 'fail()' }, { id: 'wait', label: 'cooldown()' }],
      transitions: [{ from: 'closed', event: 'fail', to: 'open' }, { from: 'open', event: 'wait', to: 'half' }],
    }),
    '```',
    'goal: state == \'half\'',
    'solution: fail -> wait',
    'why: Fail then cooldown.',
    '',
  ].join('\n'))
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    // 1. u1l3 Card 1: Step with synced code lines + keyboard navigation
    const stepRes = await evalJs(`(() => {
      startLesson('u1l3')
      const initOn = [...document.querySelectorAll('.viz-ln.is-on')].map(el => +el.dataset.ln)
      const initHi = [...document.querySelectorAll('svg .is-hi')].map(el => el.dataset.id)
      document.querySelector('[data-act="next"]').click()
      const step2On = [...document.querySelectorAll('.viz-ln.is-on')].map(el => +el.dataset.ln)
      const step2Done = [...document.querySelectorAll('svg .is-done')].map(el => el.dataset.id)
      const step2Text = document.querySelector('[data-id="stat"]').textContent
      const fig = document.querySelector('.viz-ix')
      fig.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
      const backOn = [...document.querySelectorAll('.viz-ln.is-on')].map(el => +el.dataset.ln)
      return { initOn, initHi, step2On, step2Done, step2Text, backOn }
    })()`)
    assert.deepEqual(stepRes.initOn, [1])
    assert.deepEqual(stepRes.initHi.sort(), ['app', 'cache', 'e-ac'])
    assert.deepEqual(stepRes.step2On, [2, 3])
    assert.deepEqual(stepRes.step2Done, ['app', 'cache'])
    assert.equal(stepRes.step2Text, '1 row returned')
    assert.deepEqual(stepRes.backOn, [1])

    // 2. u1l3 Card 2: Inspect hotspots + edges + where badge
    const inspectRes = await evalJs(`(() => {
      document.getElementById('cta').click()
      const initWhere = document.querySelector('.viz-where')?.textContent
      document.querySelector('[data-id="handlers"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))
      const where = document.querySelector('.viz-where')?.textContent
      const title = document.querySelector('.viz-note-head b')?.textContent
      const rel = [...document.querySelectorAll('svg .is-rel')].map(el => el.dataset.id)
      const dim = [...document.querySelectorAll('svg .is-dim')].map(el => el.dataset.id)
      return { initWhere, where, title, rel, dim }
    })()`)
    assert.equal(inspectRes.initWhere, 'src/routes.ts')
    assert.equal(inspectRes.where, 'src/orders.ts')
    assert.equal(inspectRes.title, 'Handlers')
    assert.deepEqual(inspectRes.rel.sort(), ['e-hr', 'e-rh', 'redis', 'router'])
    assert.deepEqual(inspectRes.dim.sort(), ['browser', 'e-br'])

    // 3. u1l3 Card 3: Switch tabs update attrs & text
    const switchRes = await evalJs(`(() => {
      document.getElementById('cta').click()
      const wBefore = document.querySelector('[data-id="b1"]').getAttribute('width')
      document.querySelectorAll('.viz-tab')[1].click()
      const wAfter = document.querySelector('[data-id="b1"]').getAttribute('width')
      const txtAfter = document.querySelector('[data-id="v1"]').textContent
      return { wBefore, wAfter, txtAfter }
    })()`)
    assert.equal(switchRes.wBefore, '168')
    assert.equal(switchRes.wAfter, '12')
    assert.equal(switchRes.txtAfter, '1')

    // 4. u1l3 Card 4: Machine transitions, blocked event, and reset
    const machineRes = await evalJs(`(() => {
      document.getElementById('cta').click()
      document.querySelector('[data-ev="fail"]').click()
      const afterFail = document.querySelector('.viz-note-head b').textContent
      document.querySelector('[data-ev="ok"]').click() // blocked in open
      const afterBlockedState = document.querySelector('.viz-note-head b').textContent
      const blockedMsg = document.querySelector('.viz-note p').textContent
      document.querySelector('[data-ev="wait"]').click()
      document.querySelector('[data-ev="ok"]').click()
      const afterRecover = document.querySelector('.viz-note-head b').textContent
      document.querySelector('.viz-ev-reset').click()
      const afterReset = document.querySelector('.viz-note-head b').textContent
      const stepReset = document.querySelector('.viz-where').textContent
      return { afterFail, afterBlockedState, blockedMsg, afterRecover, afterReset, stepReset }
    })()`)
    assert.equal(machineRes.afterFail, 'Open')
    assert.equal(machineRes.afterBlockedState, 'Open')
    assert.match(machineRes.blockedMsg, /Wait for cooldown/)
    assert.equal(machineRes.afterRecover, 'Closed')
    assert.equal(machineRes.afterReset, 'Closed')
    assert.equal(machineRes.stepReset, 'step 0')

    // 5. u1l3 Card 5: Hotspot quiz (hint dims wrong target, wrong tap marks wrong+miss, retry passes)
    const hotspotRes = await evalJs(`(() => {
      document.getElementById('cta').click()
      const ctaDisabledInit = document.getElementById('cta').disabled
      document.getElementById('hintbtn').click()
      const goneCount = document.querySelectorAll('svg .is-gone').length
      const availWrong = [...document.querySelectorAll('.panel svg .viz-hit:not(.is-gone)')].filter(el => ![1, 2].includes(+el.dataset.targetIdx))
      availWrong[0].dispatchEvent(new MouseEvent('click', { bubbles: true }))
      document.querySelector('[data-target-idx="1"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))
      const ctaEnabled = !document.getElementById('cta').disabled
      document.getElementById('cta').click()
      const wrongMark = availWrong[0].classList.contains('is-wrong')
      const rightMark = document.querySelector('[data-target-idx="1"]').classList.contains('is-right')
      const missMark = document.querySelector('[data-target-idx="2"]').classList.contains('is-miss')
      const retryQueued = L.queue.some(x => x._i === 4 && x._retry)
      return { ctaDisabledInit, goneCount, ctaEnabled, wrongMark, rightMark, missMark, retryQueued }
    })()`)
    assert.equal(hotspotRes.ctaDisabledInit, true)
    assert.equal(hotspotRes.goneCount, 1)
    assert.equal(hotspotRes.ctaEnabled, true)
    assert.equal(hotspotRes.wrongMark, true)
    assert.equal(hotspotRes.rightMark, true)
    assert.equal(hotspotRes.missMark, true)
    assert.equal(hotspotRes.retryQueued, true)

    // 6. u1l3 Card 6: Challenge param quiz (hint applies step, wrong shows solution, skip queues once)
    const chalRes = await evalJs(`(() => {
      document.getElementById('cta').click()
      const initDisabled = document.getElementById('cta').disabled
      document.getElementById('hintbtn').click()
      const afterHintStart = L.challenge.handle.getState().start
      const hintShown = document.querySelectorAll('.hint-item').length
      const afterHintEnabled = !document.getElementById('cta').disabled
      document.getElementById('cta').click() // wrong (end is still 1)
      const markedWrong = document.querySelector('.viz-ix').classList.contains('wrong')
      const fbText = document.getElementById('fb').textContent
      // Move to retry of card 5 (hotspot) -> skip -> retry of card 6 (challenge) -> answer right
      document.getElementById('cta').click()
      const retry5SkippedBefore = L.queue.length
      document.getElementById('skipbtn').click() // skips hotspot retry
      const retry5SkippedQueue = L.queue.length
      document.getElementById('cta').click() // now on challenge retry
      const sPlus = document.querySelector('[data-ctrl-id="start"] [data-step="1"]')
      const ePlus = document.querySelector('[data-ctrl-id="end"] [data-step="1"]')
      sPlus.click(); sPlus.click()
      ePlus.click(); ePlus.click(); ePlus.click()
      document.getElementById('cta').click()
      const retryRight = document.querySelector('.viz-ix').classList.contains('right')
      return { initDisabled, afterHintStart, hintShown, afterHintEnabled, markedWrong, fbText, retry5SkippedBefore, retry5SkippedQueue, retryRight }
    })()`)
    assert.equal(chalRes.initDisabled, true)
    assert.equal(chalRes.afterHintStart, 2)
    assert.equal(chalRes.hintShown, 1)
    assert.equal(chalRes.afterHintEnabled, true)
    assert.equal(chalRes.markedWrong, true)
    assert.match(chalRes.fbText, /start=2, end=4/)
    assert.equal(chalRes.retry5SkippedQueue, chalRes.retry5SkippedBefore)
    assert.equal(chalRes.retryRight, true)

    // 7. u2l1: bars range, line stepper, custom toggle, widget button + cleanup, machine challenge
    const extraRes = await evalJs(`(() => {
      startLesson('u2l1')
      const rng = document.querySelector('input[type="range"]')
      rng.value = '200'; rng.dispatchEvent(new Event('input'))
      const barsOut = document.querySelectorAll('.viz-out')[0].textContent
      const lineBefore = document.querySelector('.series').getAttribute('d')
      document.querySelector('[data-ctrl-id="scale"] [data-step="1"]').click()
      const lineAfter = document.querySelector('.series').getAttribute('d')
      const lineOut = document.querySelectorAll('.viz-out')[1].textContent
      document.querySelector('.viz-toggle').click()
      const toggleTxt = document.querySelector('[data-id="t"]').textContent
      document.getElementById('cta').click() // widget card
      document.querySelector('[data-widget-ctrl]').click()
      const widgetTxt = document.getElementById('wt').textContent
      const widgetNote = document.querySelector('.viz-note').textContent
      document.getElementById('cta').click() // machine challenge (triggers widget cleanup)
      const cleaned = !!window.__cleaned
      document.querySelector('[data-ev="fail"]').click()
      document.querySelector('[data-ev="wait"]').click()
      document.getElementById('cta').click()
      const machRight = document.querySelector('.viz-ix').classList.contains('right')
      return { barsOut, lineChanged: lineBefore !== lineAfter, lineOut, toggleTxt, widgetTxt, widgetNote, cleaned, machRight }
    })()`)
    assert.equal(extraRes.barsOut, 'sum=600')
    assert.equal(extraRes.lineChanged, true)
    assert.equal(extraRes.lineOut, 'max=40')
    assert.equal(extraRes.toggleTxt, 'ON')
    assert.equal(extraRes.widgetTxt, '1')
    assert.equal(extraRes.widgetNote, 'v=1')
    assert.equal(extraRes.cleaned, true)
    assert.equal(extraRes.machRight, true)
  })
})

test('explicit glossary links avoid false positives, disambiguate homographs, and wire viz notes in Chrome', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Glossary Context',
    logoHtml: 'Glossary <span>Context</span>',
    heading: 'Context terms',
    subtitle: 'No false positives.',
    storageKey: 'glossary-context-v1',
    homeUrl: '',
    lang: 'javascript',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Terms in context.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Terms | `src/` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Context check',
    'id: u1l1',
    'recap: Context keeps definitions accurate.',
    'covers: Terms',
    'terms:',
    '- Store: Shared reactive state container.',
    '- Git HEAD: Pointer to the active branch or commit.',
    '- HTTP HEAD: Request method returning headers without a body.',
    '',
    '## learn: Context-aware terms',
    '<p>Do not store secrets here; use the [[store]] instead.</p>',
    '<p>Compare [[HEAD|Git HEAD]] and [[HEAD|HTTP HEAD]] side by side.</p>',
    '```viz',
    JSON.stringify({
      type: 'step',
      steps: [
        { note: 'Read from the [[store]].', hi: ['a'] },
        { note: 'Store nothing extra here.', hi: ['b'] },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 44" role="img" aria-label="A and B"><rect class="box" data-id="a" x="20" y="4" width="80" height="36" rx="8"/><text x="60" y="22" dy=".35em" text-anchor="middle">A</text><rect class="box" data-id="b" x="220" y="4" width="80" height="36" rx="8"/><text x="260" y="22" dy=".35em" text-anchor="middle">B</text></svg>',
    '```',
    '',
    '## mcq',
    'q: Which HEAD returns only HTTP headers?',
    'o:',
    '- [ ] Git HEAD',
    '- [x] HTTP HEAD',
    'hint: HTTP methods match the request layer.',
    'why: HTTP HEAD asks for response headers without the body.',
    '',
    '## learn: End',
    '<p>Done.</p>',
    '',
  ].join('\n'))
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    const res = await evalJs(`(() => {
      startLesson('u1l1')
      const pTerms = [...document.querySelectorAll('.panel > p .g-term')].map(el => ({
        text: el.textContent,
        term: el.dataset.term,
        wired: el.dataset.termId !== undefined,
        underline: getComputedStyle(el).textDecorationLine,
      }))
      const noteTerms = [...document.querySelectorAll('.panel .viz-note .g-term')].map(el => ({
        text: el.textContent,
        wired: el.dataset.termId !== undefined,
      }))
      const openTerm = el => {
        el.click()
        const head = document.querySelector('#g-pop h4')?.textContent
        const def = document.querySelector('#g-pop .g-pop-def')?.textContent
        document.getElementById('g-pop-close')?.click()
        return { head, def }
      }
      const pops = [...document.querySelectorAll('.panel > p .g-term'), ...document.querySelectorAll('.panel .viz-note .g-term')].map(openTerm)
      document.querySelector('[data-act="next"]').click()
      const step2Terms = document.querySelectorAll('.panel .viz-note .g-term').length
      return { pTerms, noteTerms, pops, step2Terms }
    })()`)
    assert.equal(res.pTerms.length, 3)
    assert.deepEqual(res.pTerms.map(t => t.text), ['store', 'HEAD', 'HEAD'])
    assert.ok(res.pTerms.every(t => t.wired && /underline/.test(t.underline)))
    assert.deepEqual(res.noteTerms, [{ text: 'store', wired: true }])
    assert.equal(res.pops[0].head, 'Store')
    assert.match(res.pops[0].def, /Shared reactive state container/)
    assert.equal(res.pops[1].head, 'Git HEAD')
    assert.match(res.pops[1].def, /Pointer to the active branch or commit/)
    assert.equal(res.pops[2].head, 'HTTP HEAD')
    assert.match(res.pops[2].def, /Request method returning headers without a body/)
    assert.equal(res.pops[3].head, 'Store')
    assert.equal(res.step2Terms, 0)
  })
})

test('check and build reject YAML-style outer quotes on HTML fields while allowing plain string literals and multi-quote prose', () => {
  const { root, dir } = freshCourse()
  const f = join(dir, 'lessons/u1.md')
  edit(f, 'why: `mcq` shows options; `a` is the index of the right one.', "why: '`mcq` shows options; `a` is the index of the right one.'")
  const single = lessons(root, 'check', 'course', 'u1l1')
  assert.equal(single.code, 1, single.out)
  assert.match(single.out, new RegExp(`course/lessons/u1\\.md:${lineOf(f, "why: '`mcq`")}: mcq card 2: the learner sees the outer '…' quotes`), single.out)

  edit(f, "why: '`mcq` shows options; `a` is the index of the right one.'", 'why: "Double quoted reason."')
  const dbl = lessons(root, 'build', 'course')
  assert.equal(dbl.code, 1, dbl.out)
  assert.match(dbl.out, /mcq card 2: the learner sees the outer "…" quotes/, dbl.out)

  edit(f, 'why: "Double quoted reason."', 'why: "OK" means success, not "ERROR".')
  const okDouble = lessons(root, 'check', 'course', 'u1l1')
  assert.equal(okDouble.code, 0, okDouble.out)

  edit(f, 'why: "OK" means success, not "ERROR".', "why: 'a' comes before 'b'")
  const okSingle = lessons(root, 'check', 'course', 'u1l1')
  assert.equal(okSingle.code, 0, okSingle.out)
})

test('a step visual with lang "text" and code sets language-text and passes selfcheck', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const { root, dir } = freshCourse()
  const f = join(dir, 'lessons/u1.md')
  edit(f, '"lang": "js",\n  "code": "const hit = cache.get(key)\\nif (!hit) {\\n  const row = db.query(id)\\n  cache.set(key, row)\\n}",', '"lang": "text",\n  "code": "1. check cache\\n2. miss -> query db\\n3. save row\\n4. return row",')
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  const good = await selfcheck(join(dir, 'index.html'))
  if (good.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(good.report, /^Self-check PASS\n/, good.report)
  assert.doesNotMatch(good.report, /code shows without colour/, good.report)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    const cls = await evalJs(`(() => { startLesson('u1l3'); return document.querySelector('.viz-code code')?.className })()`)
    assert.equal(cls, 'language-text')
  })
})

test('every arithmetic example in references/visuals.md plus static quiz arithmetic builds, selfchecks, and round-trips cleanly', () => {
  const doc = read(SKILL, 'references/visuals.md').split('\n'), vizBlocks = []
  for (let i = 0; i < doc.length; i++) {
    if (doc[i].trim() !== '```viz') continue
    const end = doc.indexOf('```', i + 1)
    const body = doc.slice(i + 1, end).join('\n')
    if (body.includes('"type": "arithmetic"')) vizBlocks.push(body)
    i = end
  }
  assert.equal(vizBlocks.length, 5)

  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Arithmetic Docs',
    logoHtml: 'Arithmetic <span>Docs</span>',
    heading: 'Stacked arithmetic',
    subtitle: 'Docs and quiz.',
    storageKey: 'arithmetic-docs-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Paper math.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Arithmetic | `references/visuals.md` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Stacked examples',
    'id: u1l1',
    'recap: Stacked paper math aligns digits by place value.',
    'covers: Arithmetic',
    'terms:',
    '- Carry: Digit sent one column left when a sum reaches the base.',
    '',
    '## learn: Side-by-side bases',
    '```viz', vizBlocks[0], '```',
    '',
    '## learn: Subtraction borrows',
    '```viz', vizBlocks[1], '```',
    '',
    '## mcq',
    'q: Which digit fills the blank?',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Base 2 addition with a missing digit.',
      operands: ['1011', '0110'],
      op: '+',
      result: '10?01',
    }, null, 2),
    '```',
    'o:',
    '- [x] `0`',
    '- [ ] `1`',
    '- [ ] `2`',
    'why: Adding the carry and bits gives `0` in the fours place.',
    '',
    '# More stacked arithmetic',
    'id: u1l2',
    'recap: Two-complement overflow and partial products stack cleanly.',
    'covers: Arithmetic',
    '',
    '## learn: Two-complement overflow',
    '```viz', vizBlocks[2], '```',
    '',
    '## learn: Multi-digit multiplication',
    '```viz', vizBlocks[3], '```',
    '',
    '## mcq',
    'q: What is the [[carry]] from `7 + 5` in base 10?',
    'o:',
    '- [x] `1`',
    '- [ ] `2`',
    '- [ ] `5`',
    'why: `12` writes `2` and sends `1` ten left.',
    '',
    '## mcq',
    'q: With [[carry]]-in `1`, what are the Carry Out and Sum?',
    '```viz', vizBlocks[4], '```',
    'o:',
    '- [ ] `1` Carry Out, `0` Sum',
    '- [x] `1` Carry Out, `1` Sum',
    '- [ ] `0` Carry Out, `1` Sum',
    'why: `1 + 1 + 1 = 3`, which writes `1` and carries `1` left in base 2.',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.equal(run(root, CHECK, 'course/index.html').code, 0)
  const sc = lessons(root, 'selfcheck', 'course')
  if (CHROME && !sc.out.includes('highlight.js did not load')) {
    assert.equal(sc.code, 0, sc.out)
    assert.match(sc.out, /^Self-check PASS/)
    assert.doesNotMatch(sc.out, /^WARN:/m)
  }

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  assert.equal(lessons(root, 'init', 'imported', '--from', 'page.html').code, 0)
  const mdOut = read(root, 'imported/lessons/u1.md')
  assert.match(mdOut, /"type": "arithmetic"/)
  assert.doesNotMatch(mdOut, /```raw/)
  assert.equal(lessons(root, 'build', 'imported').code, 0)
  assert.deepEqual(pageData(join(root, 'imported/index.html')).UNITS, pageData(join(dir, 'index.html')).UNITS)
})

test('arithmetic visuals render aligned panels, step right-to-left with carries/borrows, fit 360px/400px, and adapt to dark/light themes in Chrome', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Arith Chrome',
    logoHtml: 'Arith <span>Chrome</span>',
    heading: 'Chrome verification',
    subtitle: 'All arithmetic layouts.',
    storageKey: 'arith-chrome-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Arithmetic.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Arithmetic | `template.html` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Arithmetic Chrome',
    'id: u1l1',
    'recap: Vertical arithmetic works across all modes.',
    'covers: Arithmetic',
    'terms:',
    '- Carry: Value forwarded one column to the left.',
    '',
    '## learn: Side-by-side base comparison',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Base 10 vs Base 2',
      ariaLabel: '27 + 15 = 42 beside 1011 + 0110 = 10001',
      panels: [
        { title: 'Base 10', carries: '1 ', operands: ['27', '15'], op: '+', result: '42' },
        { title: 'Base 2', carries: '111  ', operands: ['1011', '0110'], op: '+', result: '10001' },
      ],
      steps: [
        { cols: [0, 0], note: 'Column 0 produces a [[carry]] in Base 10 only.' },
        { cols: [1, 1], note: 'Column 1 finishes Base 10 (`42`) and carries in Base 2.' },
        { panel: 1, col: 2, note: 'Base 2 fours column.' },
        { panel: 1, col: 3, note: 'Base 2 eights column.' },
        { panel: 1, col: 4, note: 'Base 2 final carry drops down.' },
      ],
    }),
    '```',
    '',
    '## learn: Subtraction borrows',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: '52 minus 17',
      ariaLabel: '52 minus 17 equals 35',
      borrows: ['4', '12'],
      operands: ['52', '17'],
      crossed: [0, 1],
      op: '-',
      result: '35',
      steps: [
        { col: 0, note: 'Borrow 1 ten so 2 becomes 12.' },
        { col: 1, note: 'Subtract tens from adjusted 4.' },
      ],
    }),
    '```',
    '',
    '## learn: Two-complement overflow',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: '4-bit 2s complement',
      ariaLabel: '0110 + 1110 = 10100 with bit 4 dropped',
      places: ['-8', '4', '2', '1'],
      carries: '111  ',
      operands: ['0110', '1110'],
      rowLabels: ['(+6)', '(−2)'],
      op: '+',
      result: '10100',
      drop: [4],
      resultLabel: '(+4)',
    }),
    '```',
    '',
    '## learn: Multi-digit multiplication',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: '23 times 14',
      ariaLabel: '23 * 14 = 322',
      operands: ['23', '14'],
      op: '*',
      partials: ['92', '23 '],
      partialLabels: ['4 x 23', '10 x 23'],
      result: '322',
      steps: [
        { partial: 0, note: 'Ones partial 92.' },
        { partial: 1, note: 'Tens partial 230.' },
        { row: 'result', note: 'Sum gives 322.' },
      ],
    }),
    '```',
    '',
    '## mcq',
    'q: Find the missing digit.',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Quiz stacked addition',
      operands: ['27', '15'],
      op: '+',
      result: '4?',
    }),
    '```',
    'o:',
    '- [x] `2`',
    '- [ ] `3`',
    '- [ ] `1`',
    'why: `7 + 5 = 12`, so the ones digit is `2`.',
    '',
  ].join('\n'))
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    const checkViewportBounds = async width => {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 860, deviceScaleFactor: 1, mobile: false })
      return evalJs(`(() => {
        const w = document.documentElement.clientWidth
        const page = document.documentElement.scrollWidth
        const out = [...document.querySelectorAll('.panel svg *')].filter(el => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && (r.left < -1 || r.right > w + 1)
        }).map(el => el.tagName + ':' + el.textContent)
        return { w, page, out }
      })()`)
    }

    // 1. Card 1: side-by-side layout, 400px & 360px bounds, aligned rules, step progression, glossary link, ArrowLeft
    await evalJs(`startLesson('u1l1')`)
    const b400 = await checkViewportBounds(400)
    assert.equal(b400.page <= 400, true, `400px scrollWidth=${b400.page}`)
    assert.deepEqual(b400.out, [])
    const b360 = await checkViewportBounds(360)
    assert.equal(b360.page <= 360, true, `360px scrollWidth=${b360.page}`)
    assert.deepEqual(b360.out, [])
    await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 1, mobile: false })

    const sbs = await evalJs(`(() => {
      const snap = () => ({
        div: !!document.querySelector('.arith-div'),
        ruleY0: document.querySelector('[data-arith="rule1"][data-panel="0"]')?.getAttribute('y1'),
        ruleY1: document.querySelector('[data-arith="rule1"][data-panel="1"]')?.getAttribute('y1'),
        bands: [...document.querySelectorAll('.arith-band')].map(el => el.dataset.panel + ':' + el.dataset.col),
        p0Res: [...document.querySelectorAll('[data-arith="result"][data-panel="0"]')].map(el => el.dataset.col + '=' + el.textContent),
        p1Res: [...document.querySelectorAll('[data-arith="result"][data-panel="1"]')].map(el => el.dataset.col + '=' + el.textContent),
        p0Out: [...document.querySelectorAll('[data-arith="carry"][data-panel="0"] .arith-carry-bg.is-out')].map(el => el.closest('[data-col]').dataset.col),
        arcs: [...document.querySelectorAll('[data-arith="arc"]')].map(el => el.dataset.panel),
      })
      const step0 = snap()
      document.querySelector('.viz-note .g-term').click()
      const popTitle = document.querySelector('#g-pop h4')?.textContent
      document.getElementById('g-pop-close')?.click()
      document.querySelector('[data-act="next"]').click()
      const step1 = snap()
      document.querySelector('[data-act="next"]').click()
      const step2 = snap()
      document.querySelector('[data-act="next"]').click()
      document.querySelector('[data-act="next"]').click()
      const step4 = snap()
      document.querySelector('.viz-ix').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
      const backStep3 = snap()
      return { step0, popTitle, step1, step2, step4, backStep3 }
    })()`)
    assert.equal(sbs.step0.div, true)
    assert.equal(sbs.step0.ruleY0, sbs.step0.ruleY1)
    assert.deepEqual(sbs.step0.bands, ['0:0', '1:0'])
    assert.deepEqual(sbs.step0.p0Res, ['0=2'])
    assert.deepEqual(sbs.step0.p1Res, ['0=1'])
    assert.deepEqual(sbs.step0.p0Out, ['1'])
    assert.deepEqual(sbs.step0.arcs, ['0'])
    assert.equal(sbs.popTitle, 'Carry')
    assert.deepEqual(sbs.step1.bands, ['0:1', '1:1'])
    assert.deepEqual(sbs.step1.p0Res, ['1=4', '0=2'])
    assert.deepEqual(sbs.step1.arcs, ['1'])
    assert.deepEqual(sbs.step2.bands, ['1:2'])
    assert.deepEqual(sbs.step2.p0Res, ['1=4', '0=2'])
    assert.deepEqual(sbs.step4.p1Res, ['4=1', '3=0', '2=0', '1=0', '0=1'])
    assert.deepEqual(sbs.backStep3.bands, ['1:3'])

    // 2. Card 2: subtraction borrows + crossed digits + left-to-right borrow arc
    const sub = await evalJs(`(() => {
      document.getElementById('cta').click()
      const crossed0 = [...document.querySelectorAll('[data-arith="op-digit"].is-crossed')].map(el => el.dataset.col)
      const borrows0 = [...document.querySelectorAll('[data-arith="carry"]')].map(g => ({
        col: g.dataset.col,
        txt: g.textContent,
        out: !!g.querySelector('.is-out'),
        hi: !!g.querySelector('.is-hi'),
      }))
      const arcD = document.querySelector('[data-arith="arc"]')?.getAttribute('d') || ''
      const m = arcD.match(/^M([\\d.]+)\\s+[\\d.]+\\s+Q[\\d.]+\\s+[\\d.]+\\s+([\\d.]+)/)
      const arcLeftToRight = m ? Number(m[1]) < Number(m[2]) : false
      document.querySelector('[data-act="next"]').click()
      const res1 = [...document.querySelectorAll('[data-arith="result"]')].map(el => el.textContent).join('')
      return { crossed0, borrows0, arcLeftToRight, res1 }
    })()`)
    assert.deepEqual(sub.crossed0, ['1', '0'])
    assert.deepEqual(sub.borrows0, [
      { col: '1', txt: '4', out: true, hi: false },
      { col: '0', txt: '12', out: false, hi: true },
    ])
    assert.equal(sub.arcLeftToRight, true)
    assert.equal(sub.res1, '35')

    // 3. Card 3: static 2's complement (places, rowLabels, resultLabel, drop) + light/dark themes
    const tc = await evalJs(`(() => {
      document.getElementById('cta').click()
      const hasStepbar = !!document.querySelector('.viz-stepbar')
      const places = [...document.querySelectorAll('.arith-place')].map(el => el.textContent)
      const labels = [...document.querySelectorAll('.arith-lbl')].map(el => el.textContent)
      const dropped = [...document.querySelectorAll('[data-arith="result"].is-drop')].map(el => el.dataset.col)
      const dropBox = !!document.querySelector('.arith-drop')
      const digit = document.querySelector('[data-arith="op-digit"]')
      const carryBg = document.querySelector('.arith-carry-bg')
      document.documentElement.classList.remove('dark')
      const light = { digit: getComputedStyle(digit).fill, carry: getComputedStyle(carryBg).fill }
      document.documentElement.classList.add('dark')
      const dark = { digit: getComputedStyle(digit).fill, carry: getComputedStyle(carryBg).fill }
      document.documentElement.classList.remove('dark')
      return { hasStepbar, places, labels, dropped, dropBox, light, dark }
    })()`)
    const tcBounds = await checkViewportBounds(360)
    assert.equal(tcBounds.page <= 360, true)
    assert.deepEqual(tcBounds.out, [])
    await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 1, mobile: false })
    assert.equal(tc.hasStepbar, false)
    assert.deepEqual(tc.places, ['-8', '4', '2', '1'])
    assert.deepEqual(tc.labels, ['(+6)', '(−2)', '(+4)'])
    assert.deepEqual(tc.dropped, ['4'])
    assert.equal(tc.dropBox, true)
    assert.notEqual(tc.light.digit, tc.dark.digit)
    assert.notEqual(tc.light.carry, tc.dark.carry)

    // 4. Card 4: multiplication partials -> result
    const mul = await evalJs(`(() => {
      document.getElementById('cta').click()
      const hasR1 = !!document.querySelector('[data-arith="rule1"]')
      const hasR2 = !!document.querySelector('[data-arith="rule2"]')
      const p0 = [...document.querySelectorAll('[data-arith="partial-digit"]')].map(el => el.dataset.row + ':' + el.dataset.col + '=' + el.textContent)
      document.querySelector('[data-act="next"]').click()
      const p1 = [...document.querySelectorAll('[data-arith="partial-digit"][data-row="1"]')].map(el => el.dataset.col + '=' + el.textContent)
      document.querySelector('[data-act="next"]').click()
      const res = [...document.querySelectorAll('[data-arith="result"]')].map(el => el.textContent).join('')
      return { hasR1, hasR2, p0, p1, res }
    })()`)
    assert.equal(mul.hasR1, true)
    assert.equal(mul.hasR2, true)
    assert.deepEqual(mul.p0, ['0:1=9', '0:0=2'])
    assert.deepEqual(mul.p1, ['2=2', '1=3'])
    assert.equal(mul.res, '322')

    // 5. Card 5: static mcq quiz with ? blank
    const quiz = await evalJs(`(() => {
      document.getElementById('cta').click()
      return {
        hasStepbar: !!document.querySelector('.viz-stepbar'),
        hasQBox: !!document.querySelector('.arith-q'),
        res: [...document.querySelectorAll('[data-arith="result"]')].map(el => el.textContent).join(''),
      }
    })()`)
    assert.equal(quiz.hasStepbar, false)
    assert.equal(quiz.hasQBox, true)
    assert.equal(quiz.res, '4?')
  })
})

test('authored flashcards round-trip through init --from and build cleanly, and courses without flashcards still build', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Flash Test',
    logoHtml: 'Flash <span>Test</span>',
    heading: 'Flashcards',
    subtitle: 'Round trip.',
    storageKey: 'flash-test-v1',
    homeUrl: '',
    lang: 'shell',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Deck.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Git CLI | `git` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Checking status',
    'id: u1l1',
    'recap: `git status` shows modified and staged files.',
    'covers: Git CLI',
    'terms:',
    '- Working tree: Your checked-out files on disk.',
    'flashcards:',
    '- What does `git status` inspect? :: The [[Working tree]]? Wait no — the `working tree` and staging area.',
    '- How do you stage one file? :: Run `git add <file>`.',
    '',
    '## learn: Inspecting the working tree',
    '<p>Run `git status` to inspect your [[working tree]].</p>',
    '',
    '## mcq',
    'q: Which command shows modified files?',
    'o:',
    '- [x] `git status`',
    '- [ ] `git init`',
    'hint: It reports status.',
    'why: `git status` prints unstaged and staged changes.',
    '',
    '## learn: Next',
    '<p>Done.</p>',
    '',
  ].join('\n').replace('The [[Working tree]]? Wait no — the `working tree`', 'Your `working tree`'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.match(built.out, /Glossary: 1\/1 terms linked \(100%\), 1\/1 in learn cards · 2 flashcards/)
  assert.doesNotMatch(built.out, /^WARN:/m)
  const sc = lessons(root, 'selfcheck', 'course')
  if (CHROME && !sc.out.includes('highlight.js did not load')) {
    assert.equal(sc.code, 0, sc.out)
    assert.match(sc.out, /^Self-check PASS/)
  }

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  assert.equal(lessons(root, 'init', 'imported', '--from', 'page.html').code, 0)
  const importedMd = read(root, 'imported/lessons/u1.md')
  assert.match(importedMd, /^flashcards:\n- What does `git status` inspect\? :: Your `working tree` and staging area\.$/m)
  assert.doesNotMatch(importedMd, /```raw/)
  assert.equal(lessons(root, 'build', 'imported').code, 0)
  assert.deepEqual(pageData(join(root, 'imported/index.html')).UNITS, pageData(join(dir, 'index.html')).UNITS)

  // Backward compatibility: course with zero flashcards
  const noFc = join(root, 'nofc')
  mkdirSync(join(noFc, 'lessons'), { recursive: true })
  writeFileSync(join(noFc, 'course.json'), read(dir, 'course.json').replace('flash-test-v1', 'nofc-test-v1'))
  writeFileSync(join(noFc, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Git CLI | `git` | |\n')
  writeFileSync(join(noFc, 'lessons/u1.md'), read(dir, 'lessons/u1.md').replace(/flashcards:[\s\S]*?\n\n/, '\n'))
  const builtNoFc = lessons(root, 'build', 'nofc')
  assert.equal(builtNoFc.code, 0, builtNoFc.out)
  assert.equal(pageData(join(noFc, 'index.html')).UNITS[0].lessons[0].flashcards, undefined)
})

test('flashcards review deck flips, reschedules with Leitner boxes, falls back to glossary, and fits 360px/400px in light and dark mode', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    // 1. Check 360px and 400px bottom bar fit and initial due count (8)
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 860, deviceScaleFactor: 1, mobile: false })
    const home360 = await evalJs(`(() => {
      const w = document.documentElement.clientWidth
      const sw = document.documentElement.scrollWidth
      const btn = document.querySelector('[data-nav="flashcards"]')
      const due = document.querySelector('[data-nav="flashcards"] .bnav-badge')?.textContent
      const topOut = [...document.querySelectorAll('.topbar *, #bnav *')].filter(el => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && (r.left < -1 || r.right > w + 1)
      }).length
      return { w, sw, hasBtn: !!btn, due, topOut }
    })()`)
    assert.equal(home360.sw <= 360, true)
    assert.equal(home360.hasBtn, true)
    assert.equal(home360.due, '8')
    assert.equal(home360.topOut, 0)
    await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 1, mobile: false })

    // 2. Open Flashcards -> pushes history -> Space flips -> Again requeues -> Got it schedules -> reload persists
    const flow = await evalJs(`(() => {
      document.querySelector('[data-nav="flashcards"]').click()
      const hasHist = !!history.state?.flash
      const frontBefore = document.getElementById('fc-card').classList.contains('is-flipped')
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
      const flippedSpace = document.getElementById('fc-card').classList.contains('is-flipped')
      const nextHint = document.querySelector('#fc-good small')?.textContent
      document.getElementById('fc-card').click()
      const flippedBack = document.getElementById('fc-card').classList.contains('is-flipped')
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
      const firstId = F.queue[0].id
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true })) // Again
      const requeued = F.queue.some((c, i) => i > 0 && c.id === firstId && c._retry)
      const boxAfterAgain = S.fc[firstId]?.[0]
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
      const secondId = F.queue[1].id
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true })) // Got it
      const boxAfterGood = S.fc[secondId]?.[0]
      document.getElementById('fc-prev').click()
      const wentBack = F.pos === 1
      document.querySelector('[data-fc-scope="glossary"]').click()
      const glossLen = F.queue.length
      document.querySelector('[data-fc-scope="all"]').click()
      const allLen = F.queue.length
      document.getElementById('fc-shuffle').click()
      return { hasHist, frontBefore, flippedSpace, nextHint, flippedBack, requeued, boxAfterAgain, boxAfterGood, wentBack, glossLen, allLen }
    })()`)
    assert.equal(flow.hasHist, true)
    assert.equal(flow.frontBefore, false)
    assert.equal(flow.flippedSpace, true)
    assert.equal(flow.nextHint, 'Next: 1d')
    assert.equal(flow.flippedBack, false)
    assert.equal(flow.requeued, true)
    assert.equal(flow.boxAfterAgain, 0)
    assert.equal(flow.boxAfterGood, 1)
    assert.equal(flow.wentBack, true)
    assert.equal(flow.glossLen, 3)
    assert.equal(flow.allLen, 8)

    // Light vs Dark theme contrast & 360px overflow check inside Flashcards
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 860, deviceScaleFactor: 1, mobile: false })
    const themeRes = await evalJs(`(() => {
      const face = document.querySelector('.fc-front')
      document.documentElement.classList.remove('dark')
      const lightBg = getComputedStyle(face).backgroundColor
      document.documentElement.classList.add('dark')
      const darkBg = getComputedStyle(face).backgroundColor
      document.documentElement.classList.remove('dark')
      return { sw: document.documentElement.scrollWidth, lightBg, darkBg }
    })()`)
    assert.equal(themeRes.sw <= 360, true)
    assert.notEqual(themeRes.lightBg, themeRes.darkBg)
    await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 1, mobile: false })

    // Reload persists due count (7) in localStorage, then finish due deck + reset
    await send('Page.reload')
    for (let i = 0; i < 100; i++) {
      if (await evalJs("document.readyState === 'complete' && !!document.querySelector('[data-nav=\"flashcards\"]')")) break
      await sleep(50)
    }
    const afterReload = await evalJs(`(() => {
      const dueReload = document.querySelector('[data-nav="flashcards"] .bnav-badge')?.textContent
      document.querySelector('[data-nav="flashcards"]').click()
      while (F && F.pos < F.queue.length) {
        flipCard()
        rateCard(true)
      }
      const doneTitle = document.querySelector('.done h2')?.textContent
      document.querySelector('[data-fc-scope="due"]').click()
      const caughtUp = document.querySelector('.done h2')?.textContent
      const nextMsg = document.querySelector('.done p')?.textContent
      const dlg = document.getElementById('cfl-dialog')
      document.getElementById('fc-reset').click()
      const dlgOpen = !!dlg?.open
      document.getElementById('cfl-dlg-cancel').click()
      const cancelQueueLen = F.queue.length
      document.getElementById('fc-reset').click()
      document.getElementById('cfl-dlg-ok').click()
      const resetQueueLen = F.queue.length
      const dlgClosed = !dlg?.open
      document.getElementById('fc-quit').click()
      return { dueReload, doneTitle, caughtUp, nextMsg, dlgOpen, cancelQueueLen, resetQueueLen, dlgClosed }
    })()`)
    assert.equal(afterReload.dueReload, '7')
    assert.equal(afterReload.doneTitle, 'Deck complete')
    assert.equal(afterReload.caughtUp, 'All caught up')
    assert.match(afterReload.nextMsg, /Next review in 1 day/)
    assert.equal(afterReload.dlgOpen, true)
    assert.equal(afterReload.cancelQueueLen, 0)
    assert.equal(afterReload.resetQueueLen, 8)
    assert.equal(afterReload.dlgClosed, true)
  })

  // Fallback to GLOSSARY when no lesson defines flashcards:
  const fbRoot = tmp(), fbDir = join(fbRoot, 'course')
  mkdirSync(join(fbDir, 'lessons'), { recursive: true })
  writeFileSync(join(fbDir, 'course.json'), JSON.stringify({
    title: 'Glossary Deck',
    logoHtml: 'Glossary <span>Deck</span>',
    heading: 'Fallback flashcards',
    subtitle: 'Uses terms.',
    storageKey: 'glossary-deck-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Terms.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(fbDir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Terms | `src/` | |\n')
  writeFileSync(join(fbDir, 'lessons/u1.md'), [
    '# Terms',
    'id: u1l1',
    'recap: Terms become flashcards automatically.',
    'covers: Terms',
    'terms:',
    '- Alpha: First term.',
    '- Beta: Second term.',
    '',
    '## learn: Intro',
    '<p>Read [[Alpha]] and [[Beta]].</p>',
    '',
    '## mcq',
    'q: Which comes first?',
    'o:',
    '- [x] Alpha',
    '- [ ] Beta',
    'hint: Alphabetical.',
    'why: Alpha comes before Beta.',
    '',
    '## learn: End',
    '<p>Done.</p>',
    '',
  ].join('\n'))
  assert.equal(lessons(fbRoot, 'build', 'course').code, 0)
  await withChrome(join(fbDir, 'index.html'), async ({ evalJs }) => {
    const res = await evalJs(`(() => {
      const due = document.querySelector('[data-nav="flashcards"] .bnav-badge')?.textContent
      document.querySelector('[data-nav="flashcards"]').click()
      const fronts = F.queue.map(c => c.front)
      return { due, fronts }
    })()`)
    assert.equal(res.due, '2')
    assert.deepEqual(res.fronts, ['Alpha', 'Beta'])
  })
})

test('glossary coverage stats and explanation completeness warnings detect gaps and clear when taught', () => {
  const { root, dir } = freshCourse()
  const builtSample = lessons(root, 'build', 'course')
  assert.equal(builtSample.code, 0, builtSample.out)
  assert.match(builtSample.out, /Glossary: 3\/3 terms linked \(100%\), 3\/3 in learn cards · 8 flashcards/)
  assert.doesNotMatch(builtSample.out, /^WARN:/m)

  const checkSample = run(root, CHECK, 'course/index.html')
  assert.equal(checkSample.code, 0, checkSample.out)
  assert.match(checkSample.out, /Glossary: 3\/3 terms linked \(100%\), 3\/3 in learn cards · 8 flashcards/)
  assert.doesNotMatch(checkSample.out, /^WARN:/m)

  // Course with all 4 gap kinds
  const gapDir = join(root, 'gaps')
  mkdirSync(join(gapDir, 'lessons'), { recursive: true })
  writeFileSync(join(gapDir, 'course.json'), JSON.stringify({
    title: 'Gap Audit',
    logoHtml: 'Gap <span>Audit</span>',
    heading: 'Completeness check',
    subtitle: 'Audit warnings.',
    storageKey: 'gap-audit-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Audit.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }))
  writeFileSync(join(gapDir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Logic | `src/` | |\n')
  writeFileSync(join(gapDir, 'lessons/u1.md'), [
    '# First lesson',
    'id: u1l1',
    'recap: First lesson.',
    'covers: Logic',
    'terms:',
    '- UnusedTerm: Never linked anywhere.',
    '- EarlyTerm: Quizzed before being taught in learn.',
    '',
    '## learn: Basics',
    '<p>Simple intro.</p>',
    '',
    '## mcq',
    'q: What does the ALU do with [[EarlyTerm]] and `twos_complement`?',
    'o:',
    '- [x] Adds bits',
    '- [ ] Stores files',
    'hint: Arithmetic.',
    'why: Arithmetic logic unit handles math.',
    '',
    '## learn: Summary',
    '<p>Done.</p>',
    '',
    '# Second lesson',
    'id: u1l2',
    'recap: Second lesson.',
    'covers: Logic',
    '',
    '## learn: Delayed intro',
    '<p>Now we mention [[EarlyTerm]].</p>',
    '',
    '## mcq',
    'q: True or false?',
    'o:',
    '- [x] True',
    '- [ ] False',
    'hint: True.',
    'why: True.',
    '',
    '## learn: End',
    '<p>End.</p>',
    '',
  ].join('\n'))

  const gapBuild = lessons(root, 'build', 'gaps')
  assert.equal(gapBuild.code, 0, gapBuild.out)
  assert.match(gapBuild.out, /Glossary: 1\/2 terms linked \(50%\), 1\/2 in learn cards/)
  assert.match(gapBuild.out, /WARN: .*glossary term "UnusedTerm" is never linked inline with \[\[UnusedTerm\]\]/)
  assert.match(gapBuild.out, /WARN: .*glossary term "EarlyTerm" is quizzed before lesson u1l2 learn card 1 introduces it/)
  assert.match(gapBuild.out, /WARN: .*acronym "ALU" appears in quiz without appearing in a prior learn card or terms:/)
  assert.match(gapBuild.out, /WARN: .*code term "twos_complement" appears in quiz without appearing in a prior learn card or terms:/)

  const gapCheck = run(root, CHECK, 'gaps/index.html')
  assert.equal(gapCheck.code, 0, gapCheck.out)
  assert.match(gapCheck.out, /WARN: GLOSSARY: glossary term "UnusedTerm"/)
  assert.match(gapCheck.out, /WARN: lesson u1l1 card 2 \(mcq\): .*ALU/)

  // Fix every gap -> 0 warnings and 100% coverage
  writeFileSync(join(gapDir, 'lessons/u1.md'), [
    '# First lesson',
    'id: u1l1',
    'recap: First lesson.',
    'covers: Logic',
    'terms:',
    '- UnusedTerm: Now linked properly.',
    '- EarlyTerm: Introduced before quizzing.',
    '',
    '## learn: Basics',
    '<p>The Arithmetic Logic Unit (ALU) uses `twos_complement` along with [[EarlyTerm]] and [[UnusedTerm]].</p>',
    '',
    '## mcq',
    'q: What does the ALU do with [[EarlyTerm]] and `twos_complement`?',
    'o:',
    '- [x] Adds bits',
    '- [ ] Stores files',
    'hint: Arithmetic.',
    'why: Arithmetic logic unit handles math.',
    '',
    '## learn: Summary',
    '<p>Done.</p>',
    '',
    '# Second lesson',
    'id: u1l2',
    'recap: Second lesson.',
    'covers: Logic',
    '',
    '## learn: Delayed intro',
    '<p>Recap of [[EarlyTerm]].</p>',
    '',
    '## mcq',
    'q: True or false?',
    'o:',
    '- [x] True',
    '- [ ] False',
    'hint: True.',
    'why: True.',
    '',
    '## learn: End',
    '<p>End.</p>',
    '',
  ].join('\n'))

  const cleanBuild = lessons(root, 'build', 'gaps')
  assert.equal(cleanBuild.code, 0, cleanBuild.out)
  assert.match(cleanBuild.out, /Glossary: 2\/2 terms linked \(100%\), 2\/2 in learn cards/)
  assert.doesNotMatch(cleanBuild.out, /^WARN:/m)

  const cleanCheck = run(root, CHECK, 'gaps/index.html')
  assert.equal(cleanCheck.code, 0, cleanCheck.out)
  assert.match(cleanCheck.out, /Glossary: 2\/2 terms linked \(100%\), 2\/2 in learn cards/)
  assert.doesNotMatch(cleanCheck.out, /^WARN:/m)

  // Unlinked terms in quiz fields/recap, terms linked only in quizzes (not in learn),
  // overlapping multi-word terms, all-caps short terms, false-positive guards, and hint/why acronyms
  const quizDir = join(root, 'quizgaps')
  mkdirSync(join(quizDir, 'lessons'), { recursive: true })
  writeFileSync(join(quizDir, 'course.json'), JSON.stringify({
    title: 'Quiz Links',
    logoHtml: 'Quiz <span>Links</span>',
    heading: 'Hoverable quizzes',
    subtitle: 'Check quiz and recap term linking.',
    storageKey: 'quiz-links-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Logic.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(quizDir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Gates | `src/` | |\n')
  writeFileSync(join(quizDir, 'lessons/u1.md'), [
    '# Logic gates',
    'id: u1l1',
    'recap: Watch how Carry propagates across stages.',
    'covers: Gates',
    'terms:',
    '- Carry: Overflow bit forwarded to the next column.',
    '- Carry lookahead: Circuit computing carries in parallel.',
    '- OR: Gate outputting 1 if any input is 1.',
    '- QuizOnlyTerm: Term introduced as plain prose and linked only in a quiz.',
    '',
    '## learn: Carries and OR gates',
    '<p>Start with [[Carry]], [[Carry lookahead]], and the [[OR]] gate. QuizOnlyTerm appears here as plain prose.</p>',
    '',
    '## type',
    'q: Compare carry lookahead with a ripple carry and `Carry` inside code, plus [[Carry]] once before plain Carry.<figure class="viz"><svg viewBox="0 0 80 30" role="img" aria-label="Carry block"><text x="40" y="15" dy=".35em" text-anchor="middle">Carry</text></svg></figure>',
    'accept:',
    '- parallel',
    'expect: Describe the Carry optimization using OR timing.',
    'hint:',
    '- Think about Carry propagation speed.',
    '- One word starting with p.',
    'why: Carry propagates via [[QuizOnlyTerm]] and DMA paths.',
    '',
    '## mcq',
    'q: True or false?',
    'o:',
    '- [x] True',
    '- [ ] False',
    'hint: Pick the true row.',
    'why: It holds as written.',
    '',
  ].join('\n'))

  const qBuild = lessons(root, 'build', 'quizgaps')
  assert.equal(qBuild.code, 0, qBuild.out)
  assert.match(qBuild.out, /Glossary: 4\/4 terms linked \(100%\), 3\/4 in learn cards · \d+ unlinked quiz\/recap mentions/)
  assert.match(qBuild.out, /WARN: .*GLOSSARY: glossary term "QuizOnlyTerm" is never linked inline with \[\[QuizOnlyTerm\]\] in any learn card/)
  assert.match(qBuild.out, /WARN: .*type card 2: glossary term "Carry lookahead" appears unlinked in q/)
  assert.doesNotMatch(qBuild.out, /type card 2: glossary term "Carry" appears unlinked in q/)
  assert.match(qBuild.out, /WARN: .*type card 2: glossary term "Carry" appears unlinked in expect/)
  assert.match(qBuild.out, /WARN: .*type card 2: glossary term "OR" appears unlinked in expect/)
  assert.match(qBuild.out, /WARN: .*type card 2: glossary term "Carry" appears unlinked in hint/)
  assert.match(qBuild.out, /WARN: .*type card 2: glossary term "Carry" appears unlinked in why/)
  assert.match(qBuild.out, /WARN: .*glossary term "Carry" appears unlinked in recap/)
  assert.match(qBuild.out, /WARN: .*type card 2: acronym "DMA" appears in quiz without appearing in a prior learn card or terms:/)
  assert.doesNotMatch(qBuild.out, /glossary term "OR" appears unlinked.*mcq card 3/)

  const qCheck = run(root, CHECK, 'quizgaps/index.html')
  assert.equal(qCheck.code, 0, qCheck.out)
  assert.match(qCheck.out, /WARN: GLOSSARY: glossary term "QuizOnlyTerm" is never linked inline with \[\[QuizOnlyTerm\]\] in any learn card/)
  assert.match(qCheck.out, /WARN: lesson u1l1 card 2 \(type\): glossary term "Carry" appears unlinked in expect/)
  assert.match(qCheck.out, /WARN: lesson u1l1: glossary term "Carry" appears unlinked in recap/)

  // Linking terms in learn/q/expect/hint/why/recap and explaining DMA clears every WARN
  writeFileSync(join(quizDir, 'lessons/u1.md'), [
    '# Logic gates',
    'id: u1l1',
    'recap: Watch how [[Carry]] propagates across stages.',
    'covers: Gates',
    'terms:',
    '- Carry: Overflow bit forwarded to the next column.',
    '- Carry lookahead: Circuit computing carries in parallel.',
    '- OR: Gate outputting 1 if any input is 1.',
    '- QuizOnlyTerm: Term introduced and linked right in learn prose.',
    '',
    '## learn: Carries and OR gates',
    '<p>Start with [[Carry]], [[Carry lookahead]], [[OR]], Direct Memory Access (DMA), and [[QuizOnlyTerm]].</p>',
    '',
    '## type',
    'q: Compare [[carry lookahead]] with a ripple [[Carry]] and `Carry` inside code.<figure class="viz"><svg viewBox="0 0 80 30" role="img" aria-label="Carry block"><text x="40" y="15" dy=".35em" text-anchor="middle">Carry</text></svg></figure>',
    'accept:',
    '- parallel',
    'expect: Describe the [[Carry]] optimization using [[OR]] timing.',
    'hint:',
    '- Think about [[Carry]] propagation speed.',
    '- One word starting with p.',
    'why: [[Carry]] propagates via [[QuizOnlyTerm]] and DMA paths.',
    '',
    '## mcq',
    'q: True or false?',
    'o:',
    '- [x] True',
    '- [ ] False',
    'hint: Pick the true row.',
    'why: It holds as written.',
    '',
  ].join('\n'))

  const qCleanBuild = lessons(root, 'build', 'quizgaps')
  assert.equal(qCleanBuild.code, 0, qCleanBuild.out)
  assert.match(qCleanBuild.out, /Glossary: 4\/4 terms linked \(100%\), 4\/4 in learn cards/)
  assert.doesNotMatch(qCleanBuild.out, /unlinked quiz\/recap/)
  assert.doesNotMatch(qCleanBuild.out, /^WARN:/m)

  const qCleanCheck = run(root, CHECK, 'quizgaps/index.html')
  assert.equal(qCleanCheck.code, 0, qCleanCheck.out)
  assert.match(qCleanCheck.out, /Glossary: 4\/4 terms linked \(100%\), 4\/4 in learn cards/)
  assert.doesNotMatch(qCleanCheck.out, /^WARN:/m)
})

test('glossary links inside quiz q, expect, hint, why, and recap open popovers in Chrome', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Quiz Popovers',
    logoHtml: 'Quiz <span>Popovers</span>',
    heading: 'Hover terms during quizzes',
    subtitle: 'All quiz slots wired.',
    storageKey: 'quiz-popovers-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Circuit.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Adders | `src/` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Half adder outputs',
    'id: u1l1',
    'recap: A [[Half adder]] produces a sum and a [[Carry]].',
    'covers: Adders',
    'terms:',
    '- Carry: Bit overflowed to the next column.',
    '- Adder: Circuit that sums binary digits.',
    '- Truth table: Table listing all input/output rows.',
    '- Half adder: Adder without a carry-in input.',
    '- Bit: Binary 0 or 1 digit.',
    '',
    '## learn: Half adder basics',
    '<p>An [[Adder]] works one [[Bit]] at a time; a [[Half adder]] writes a [[Truth table]] tracking sum and [[Carry]].</p>',
    '',
    '## type',
    'q: What digit sits beside [[Carry]] in a [[Half adder]]?',
    'accept:',
    '- sum',
    'expect: Name one [[Bit]] output of the circuit.',
    'hint:',
    '- Check the [[Adder]] output column next to [[carry|Carry]].',
    '- Three lowercase letters.',
    'why: Every [[Truth table]] row pairs `sum` with [[carry|Carry]].',
    '',
    '## learn: Closing',
    '<p>Recap next.</p>',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    const res = await evalJs(`(() => {
      const clickPop = sel => {
        const el = document.querySelector(sel)
        if (!el) return null
        el.click()
        const head = document.querySelector('#g-pop h4')?.textContent
        const def = document.querySelector('#g-pop .g-pop-def')?.textContent
        document.getElementById('g-pop-close')?.click()
        return { term: el.dataset.term, wired: el.dataset.termId !== undefined, head, def }
      }
      startLesson('u1l1')
      document.getElementById('cta').click() // -> type card
      const qCarry = clickPop('.panel h3 .g-term[data-term="Carry"]')
      const qHalf = clickPop('.panel h3 .g-term[data-term="Half adder"]')
      const expBit = clickPop('#expect .g-term[data-term="Bit"]')
      document.getElementById('hintbtn').click()
      const hintAdder = clickPop('#hints .g-term[data-term="Adder"]')
      const entry = document.getElementById('entry')
      entry.value = 'sum'
      entry.dispatchEvent(new Event('input', { bubbles: true }))
      document.getElementById('cta').click() // Check
      const whyTruth = clickPop('#fb .g-term[data-term="Truth table"]')
      document.getElementById('cta').click() // -> Closing learn
      document.getElementById('cta').click() // -> finish screen
      const recapHalf = clickPop('.recap .g-term[data-term="Half adder"]')
      const recapCarry = clickPop('.recap .g-term[data-term="Carry"]')
      return { qCarry, qHalf, expBit, hintAdder, whyTruth, recapHalf, recapCarry }
    })()`)

    assert.equal(res.qCarry?.wired, true)
    assert.equal(res.qCarry?.head, 'Carry')
    assert.match(res.qCarry?.def, /Bit overflowed/)
    assert.equal(res.qHalf?.wired, true)
    assert.equal(res.qHalf?.head, 'Half adder')
    assert.equal(res.expBit?.wired, true)
    assert.equal(res.expBit?.head, 'Bit')
    assert.equal(res.hintAdder?.wired, true)
    assert.equal(res.hintAdder?.head, 'Adder')
    assert.equal(res.whyTruth?.wired, true)
    assert.equal(res.whyTruth?.head, 'Truth table')
    assert.equal(res.recapHalf?.wired, true)
    assert.equal(res.recapHalf?.head, 'Half adder')
    assert.equal(res.recapCarry?.wired, true)
    assert.equal(res.recapCarry?.head, 'Carry')
  })
})

test('rich glossary entries with visuals, tables, scenarios, code, and media validate and round-trip losslessly', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Rich Glossary',
    logoHtml: 'Rich <span>Glossary</span>',
    heading: 'Multimedia glossary',
    subtitle: 'Visuals, tables, scenarios, code.',
    storageKey: 'rich-glossary-v1',
    homeUrl: '',
    lang: 'javascript',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Concepts.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Core | `src/` | |\n')
  const imgUri = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 24"><rect width="80" height="24" rx="4" fill="#1f9d6b"/></svg>')
  const goodU1 = [
    '# Rich terms',
    'id: u1l1',
    'recap: Glossaries can pair prose with diagrams, tables, examples, and media.',
    'covers: Core',
    'terms:',
    '- Pipeline: Steps run in sequence.',
    '  <div class="flow"><div class="step">Parse</div><div class="arrow">↓</div><div class="step">Build</div></div>',
    '  <div class="tip"><b>Example:</b> Input flows top to bottom.</div>',
    '- Latency: Delay between request and first byte.',
    '  <figure class="viz"><svg viewBox="0 0 320 48" role="img" aria-label="Warm cache takes 12 ms while cold miss takes 90 ms."><rect class="fill" x="70" y="6" width="40" height="14" rx="3"/><text x="64" y="13" dy=".35em" text-anchor="end">Warm</text><rect class="fill alt" x="70" y="26" width="180" height="14" rx="3"/><text x="64" y="33" dy=".35em" text-anchor="end">Cold</text></svg><figcaption>Hit vs miss latency.</figcaption></figure>',
    '  <table class="tbl"><thead><tr><th>Path</th><th>Time</th></tr></thead><tbody><tr><td>Warm hit</td><td>12 ms</td></tr><tr><td>Cold miss</td><td>90 ms</td></tr></tbody></table>',
    '- Cache:',
    '  ```viz',
    '  {',
    '    "type": "switch",',
    '    "caption": "Compare hit vs miss",',
    '    "views": [',
    '      { "label": "Miss", "note": "Reads the backing database.", "hi": ["box"] },',
    '      { "label": "Hit", "note": "Returns memory copy directly.", "hi": ["box"] }',
    '    ]',
    '  }',
    '  ---',
    '  <svg viewBox="0 0 320 44" role="img" aria-label="Cache lookup diagram"><rect class="box" data-id="box" x="100" y="6" width="120" height="32" rx="8"/><text x="160" y="22" dy=".35em" text-anchor="middle">Cache</text></svg>',
    '  ```',
    '- Guard: Early return when a check fails.',
    '  ```js',
    '  if (!item) return null',
    '  ```',
    '- Waveform: Visual pulse over time.',
    `  <img src="${imgUri}" alt="Square clock pulse"><audio controls src="data:audio/wav;base64,"></audio>`,
    '',
    '## learn: Five rich concepts',
    '<p>Explore [[Pipeline]], [[Latency]], [[Cache]], [[Guard]], and [[Waveform]].</p>',
    '',
    '## mcq',
    'q: Which option describes an early return?',
    'o:',
    '- [x] Stop early when invalid',
    '- [ ] Retry forever',
    'hint: Check the [[guard|Guard]] snippet.',
    'why: Returning early keeps nesting shallow.',
    '',
    '## learn: Wrap up',
    '<p>Done.</p>',
    '',
  ].join('\n')
  writeFileSync(join(dir, 'lessons/u1.md'), goodU1)

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.match(built.out, /Glossary: 5\/5 terms linked \(100%\), 5\/5 in learn cards/)
  assert.doesNotMatch(built.out, /^WARN:/m)

  const checked = run(root, CHECK, 'course/index.html')
  assert.equal(checked.code, 0, checked.out)
  assert.doesNotMatch(checked.out, /^WARN:/m)

  // Lossless round-trip via init --from
  assert.equal(lessons(root, 'init', 'rt', '--from', join(dir, 'index.html')).code, 0)
  assert.equal(lessons(root, 'build', 'rt').code, 0)
  assert.deepEqual(pageData(join(root, 'rt/index.html')).GLOSSARY, pageData(join(dir, 'index.html')).GLOSSARY)

  // Schema rejections inside rich terms:
  const badSvg = goodU1.replace('aria-label="Warm cache takes 12 ms while cold miss takes 90 ms."', '')
  writeFileSync(join(dir, 'lessons/u1.md'), badSvg)
  let bad = lessons(root, 'build', 'course')
  assert.notEqual(bad.code, 0)
  assert.match(bad.out, /aria-label/)

  const badLang = goodU1.replace('  ```js', '  ```haskell')
  writeFileSync(join(dir, 'lessons/u1.md'), badLang)
  bad = lessons(root, 'build', 'course')
  assert.notEqual(bad.code, 0)
  assert.match(bad.out, /not a highlight\.js language/)

  const badWidth = goodU1.replace('  if (!item) return null', '  const excessivelyLongVariableNameForGlossaryCodeBox = true')
  writeFileSync(join(dir, 'lessons/u1.md'), badWidth)
  bad = lessons(root, 'build', 'course')
  assert.notEqual(bad.code, 0)
  assert.match(bad.out, /columns/)

  const badVizTerm = goodU1.replace('"note": "Reads the backing database."', '"note": "Reads past [[Pipeline]]."')
  writeFileSync(join(dir, 'lessons/u1.md'), badVizTerm)
  bad = lessons(root, 'build', 'course')
  assert.notEqual(bad.code, 0)
  assert.match(bad.out, /cannot go inside (?:terms:|a glossary entry)/)

  // Corrupt built page directly -> check.mjs also rejects SVG/viz/width errors in GLOSSARY
  writeFileSync(join(dir, 'lessons/u1.md'), goodU1)
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const html = read(dir, 'index.html')
  const corrupted = html.replace('aria-label=\\"Warm cache takes 12 ms while cold miss takes 90 ms.\\"', '')
  assert.notEqual(corrupted, html)
  writeFileSync(join(root, 'bad-svg-glossary.html'), corrupted)
  writeFileSync(join(root, 'syllabus.md'), read(dir, 'syllabus.md'))
  const chkBadSvg = run(root, CHECK, 'bad-svg-glossary.html')
  assert.notEqual(chkBadSvg.code, 0)
  assert.match(chkBadSvg.out, /GLOSSARY\[1\]: .*aria-label/)
})

test('rich glossary media renders, highlights, mounts interactive viz, and fits 360px/400px in sidebar, popovers, flashcards, and selfcheck', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Rich Glossary UI',
    logoHtml: 'Rich <span>UI</span>',
    heading: 'Multimedia glossary UI',
    subtitle: 'Interactive terms everywhere.',
    storageKey: 'rich-glossary-ui-v1',
    homeUrl: '',
    lang: 'javascript',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Inspect.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Core | `src/` | |\n')
  const imgUri = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 48"><rect width="160" height="48" rx="6" fill="#1f9d6b"/><text x="80" y="28" text-anchor="middle" fill="#fff" font-size="14">Diagram</text></svg>')
  const tallFiller = Array.from({ length: 14 }, (_, i) => `<p>Detail row ${i + 1}: concrete trace example.</p>`).join('')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Glossary surfaces',
    'id: u1l1',
    'recap: All glossary surfaces support rich media.',
    'covers: Core',
    'terms:',
    '- SwitchTerm: Toggles before and after.',
    '  ```viz',
    '  {',
    '    "type": "switch",',
    '    "caption": "Toggle mode",',
    '    "views": [',
    '      { "label": "Before", "note": "Unoptimized path.", "hi": ["node"], "attrs": { "node": { "width": 80 } } },',
    '      { "label": "After", "note": "Indexed fast path.", "hi": ["node"], "attrs": { "node": { "width": 160 } } }',
    '    ]',
    '  }',
    '  ---',
    '  <svg viewBox="0 0 320 44" role="img" aria-label="Switchable box"><rect class="fill" data-id="node" x="12" y="10" width="80" height="24" rx="4"/></svg>',
    '  ```',
    '  ```js',
    '  const fast = true',
    '  ```',
    '- TableTerm: Tabular and scenario summary.',
    '  <table class="tbl"><thead><tr><th>Mode</th><th>Latency</th></tr></thead><tbody><tr><td>Cold</td><td>90 ms</td></tr><tr><td>Warm</td><td>8 ms</td></tr></tbody></table>',
    '  <div class="tip"><b>Scenario:</b> Warm requests skip parsing.</div>',
    `  <img src="${imgUri}" alt="Timing diagram">`,
    `  ${tallFiller}`,
    '',
    '## learn: Using rich terms',
    '<p>Read [[SwitchTerm]] and [[TableTerm]] below.</p>',
    '',
    '## mcq',
    'q: Which mode skips parsing?',
    'o:',
    '- [x] Warm',
    '- [ ] Cold',
    'hint: Check the scenario tip.',
    'why: Warm caches hold parsed data.',
    '',
    '## learn: Done',
    '<p>All clear.</p>',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m)

  const sc = lessons(root, 'selfcheck', 'course')
  assert.equal(sc.code, 0, sc.out)
  assert.match(sc.out, /^Self-check PASS/)
  assert.match(sc.out, /Resume OK\./)
  assert.doesNotMatch(sc.out, /^WARN:/m)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    for (const vw of [360, 400]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vw, height: 860, deviceScaleFactor: 1, mobile: false })
      const sbBgs = []
      for (const dark of [false, true]) {
        const sb = await evalJs(`(async () => {
          document.documentElement.classList.toggle('dark', ${dark})
          showHome()
          const s = document.getElementById('g-sidebar')
          document.getElementById('g-open').click()
          await Promise.all(s.getAnimations().map(a => a.finished))
          const bg = getComputedStyle(s).backgroundColor
          const hljs = s.querySelectorAll('pre code [class^="hljs-"], pre code [class*=" hljs-"]').length
          const tabs = s.querySelectorAll('.viz-tab')
          tabs[1].click()
          const noteAfter = s.querySelector('.viz-note')?.textContent
          const wAttr = s.querySelector('[data-id="node"]')?.getAttribute('width')
          const out = [...s.querySelectorAll('*')].filter(el => {
            if (el.closest('pre')) return false
            const r = el.getBoundingClientRect()
            return r.width && (r.right > ${vw} + 1 || r.left < -1)
          }).map(el => ({ tag: el.tagName, cls: el.className, l: Math.round(el.getBoundingClientRect().left), r: Math.round(el.getBoundingClientRect().right) }))
          const preOverflow = [...s.querySelectorAll('pre')].filter(p => p.scrollWidth > p.clientWidth + 1).length
          const hasImg = !!s.querySelector('dd img')
          const hasTbl = !!s.querySelector('dd .tbl')
          document.getElementById('g-close').click()
          return { bg, hljs, noteAfter, wAttr, out, preOverflow, hasImg, hasTbl, docSw: document.documentElement.scrollWidth }
        })()`)
        sbBgs.push(sb.bg)
        assert.ok(sb.hljs > 0, `expected hljs tokens in sidebar at ${vw}px dark=${dark}`)
        assert.match(sb.noteAfter, /Indexed fast path/)
        assert.equal(sb.wAttr, '160')
        assert.deepEqual(sb.out, [], `sidebar element overflowed at ${vw}px dark=${dark}`)
        assert.equal(sb.preOverflow, 0, `sidebar pre overflowed at ${vw}px dark=${dark}`)
        assert.equal(sb.docSw <= vw, true, `document scrollWidth ${sb.docSw} > ${vw}`)
        assert.equal(sb.hasImg, true)
        assert.equal(sb.hasTbl, true)
      }
      assert.notEqual(sbBgs[0], sbBgs[1])

      // Inline popover: hover -> pointerdown auto-pins -> viz tab works -> pre highlighted -> tall pop scrolls -> outside click dismisses
      const popRes = await evalJs(`(() => {
        document.documentElement.classList.remove('dark')
        startLesson('u1l1')
        const sw = document.querySelector('.panel .g-term[data-term="SwitchTerm"]')
        sw.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))
        const pop = document.getElementById('g-pop')
        const openedHover = !pop.hidden && !pop.classList.contains('is-pinned')
        const tab2 = pop.querySelectorAll('.viz-tab')[1]
        pop.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        tab2.click()
        const pinnedAfterTap = pop.classList.contains('is-pinned')
        const popNote = pop.querySelector('.viz-note')?.textContent
        const popHljs = pop.querySelectorAll('pre code [class^="hljs-"], pre code [class*=" hljs-"]').length
        const pr = pop.getBoundingClientRect()
        document.getElementById('g-pop-close').click()

        const tb = document.querySelector('.panel .g-term[data-term="TableTerm"]')
        tb.click()
        const defBox = pop.querySelector('.g-pop-def')
        const scrollable = defBox.scrollHeight > defBox.clientHeight
        const tRect = pop.getBoundingClientRect()
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        const dismissedOutside = pop.hidden
        return { openedHover, pinnedAfterTap, popNote, popHljs, prLeft: pr.left, prRight: pr.right, scrollable, tTop: tRect.top, tBottom: tRect.bottom, dismissedOutside }
      })()`)
      assert.equal(popRes.openedHover, true)
      assert.equal(popRes.pinnedAfterTap, true)
      assert.match(popRes.popNote, /Indexed fast path/)
      assert.ok(popRes.popHljs > 0)
      assert.ok(popRes.prLeft >= 10 && popRes.prRight <= vw - 10)
      assert.equal(popRes.scrollable, true, 'expected tall glossary popover body to scroll')
      assert.ok(popRes.tTop >= 0 && popRes.tBottom <= 860)
      assert.equal(popRes.dismissedOutside, true)

      // Flashcards glossary deck mounts viz and highlights code on back without accidental flip when tapping viz tab
      const fcRes = await evalJs(`(() => {
        startFlashcards('all')
        document.getElementById('fc-flip').click()
        const card = document.getElementById('fc-card')
        const tab2 = card.querySelectorAll('.fc-back .viz-tab')[1]
        tab2.click()
        const stillFlipped = card.classList.contains('is-flipped')
        const fcNote = card.querySelector('.fc-back .viz-note')?.textContent
        const fcHljs = card.querySelectorAll('.fc-back pre code [class^="hljs-"], .fc-back pre code [class*=" hljs-"]').length
        const sw = document.documentElement.scrollWidth
        showHome()
        return { stillFlipped, fcNote, fcHljs, sw }
      })()`)
      assert.equal(fcRes.stillFlipped, true, 'clicking viz control on flashcard back must not flip card')
      assert.match(fcRes.fcNote, /Indexed fast path/)
      assert.ok(fcRes.fcHljs > 0)
      assert.equal(fcRes.sw <= vw, true)
    }
  })
})

test('static_viz_needs_step warns on long prose paired with static diagram and clears on 1-sentence or interactive step viz', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Half Adder',
    logoHtml: 'Half <span>Adder</span>',
    heading: 'From paper rules to logic gates',
    subtitle: 'Interactive circuit walkthrough.',
    storageKey: 'half-adder-warn-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Gates.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Adders | `circuit` | |\n')

  const staticSvg = '<figure class="viz"><svg viewBox="0 0 320 120" role="img" aria-label="Half adder with inputs A and B feeding an XOR gate for Sum and an AND gate for Carry."><rect class="box" x="10" y="12" width="44" height="28" rx="6"/><text x="32" y="26" dy=".35em" text-anchor="middle">A</text><rect class="box" x="10" y="76" width="44" height="28" rx="6"/><text x="32" y="90" dy=".35em" text-anchor="middle">B</text><path class="edge" d="M54 26H110"/><rect class="box hi" x="112" y="10" width="90" height="32" rx="8"/><text x="157" y="26" dy=".35em" text-anchor="middle">XOR</text><path class="edge" d="M202 26H252"/><text x="278" y="26" dy=".35em">S</text><path class="edge" d="M54 90H110"/><rect class="box" x="112" y="74" width="90" height="32" rx="8"/><text x="157" y="90" dy=".35em" text-anchor="middle">AND</text><path class="edge" d="M202 90H252"/><text x="278" y="90" dy=".35em">C</text></svg><figcaption>One XOR for Sum, one AND for Carry.</figcaption></figure>'

  // 1. Long multi-paragraph prose paired with multi-part static diagram triggers WARN
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Gates of an adder',
    'id: u1l1',
    'recap: A [[Half adder]] combines an [[XOR gate]] for Sum and an [[AND gate]] for Carry.',
    'covers: Adders',
    'terms:',
    '- Half adder: Circuit adding two single bits into Sum and Carry.',
    '- XOR gate: Outputs 1 when inputs differ.',
    '- AND gate: Outputs 1 only when both inputs are 1.',
    '',
    '## learn: From rules to logic gates',
    '<p>Now we turn the 2-bit addition table into our first adder circuit, the [[Half adder]]. It takes two single-bit inputs (`A` and `B`) and produces two outputs: `Sum` (`S`) and `Carry` (`C`).</p>',
    '<p>Watch the rule pattern closely: output `S` becomes `1` only when inputs differ using the [[XOR gate]], whereas output `C` becomes `1` only when both inputs are `1` via the [[AND gate]].</p>',
    staticSvg,
    '',
    '## mcq',
    'q: Which gate produces the Carry output?',
    'o:',
    '- [x] AND',
    '- [ ] XOR',
    'hint: Carry is 1 only when both inputs are 1.',
    'why: Only both-ones produces a carry out.',
    '',
    '## learn: Closing',
    '<p>Next step.</p>',
    '',
  ].join('\n'))

  const longBuild = lessons(root, 'build', 'course')
  assert.equal(longBuild.code, 0, longBuild.out)
  assert.match(longBuild.out, /WARN: .*learn card 1: learn card pairs long prose with a static diagram; convert it to an interactive/)

  const longCheck = run(root, CHECK, 'course/index.html')
  assert.equal(longCheck.code, 0, longCheck.out)
  assert.match(longCheck.out, /WARN: lesson u1l1 card 1 \(learn\): learn card pairs long prose with a static diagram/)

  // 2. Short 1-sentence lead-in before static diagram clears WARN
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Gates of an adder',
    'id: u1l1',
    'recap: A [[Half adder]] combines an [[XOR gate]] for Sum and an [[AND gate]] for Carry.',
    'covers: Adders',
    'terms:',
    '- Half adder: Circuit adding two single bits into Sum and Carry.',
    '- XOR gate: Outputs 1 when inputs differ.',
    '- AND gate: Outputs 1 only when both inputs are 1.',
    '',
    '## learn: From rules to logic gates',
    '<p>A [[Half adder]] wires inputs `A` and `B` into an [[XOR gate]] and an [[AND gate]].</p>',
    staticSvg,
    '',
    '## mcq',
    'q: Which gate produces the Carry output?',
    'o:',
    '- [x] AND',
    '- [ ] XOR',
    'hint: Carry is 1 only when both inputs are 1.',
    'why: Only both-ones produces a carry out.',
    '',
    '## learn: Closing',
    '<p>Next step.</p>',
    '',
  ].join('\n'))

  const shortBuild = lessons(root, 'build', 'course')
  assert.equal(shortBuild.code, 0, shortBuild.out)
  assert.doesNotMatch(shortBuild.out, /^WARN:/m)

  // 3. Interactive step walkthrough with 1-sentence lead-in passes with 0 WARN
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Gates of an adder',
    'id: u1l1',
    'recap: A [[Half adder]] combines an [[XOR gate]] for Sum and an [[AND gate]] for Carry.',
    'covers: Adders',
    'terms:',
    '- Half adder: Circuit adding two single bits into Sum and Carry.',
    '- XOR gate: Outputs 1 when inputs differ.',
    '- AND gate: Outputs 1 only when both inputs are 1.',
    '',
    '## learn: From rules to logic gates',
    '<p>Step through how a [[Half adder]] turns two input bits into Sum and Carry.</p>',
    '```viz',
    JSON.stringify({
      type: 'step',
      caption: 'One XOR computes Sum; one AND computes Carry.',
      steps: [
        { note: 'Inputs `A` and `B` split toward both gates.', hi: ['inA', 'inB'], dim: ['xor', 'and', 'wXor', 'wAnd', 'outS', 'outC'] },
        { note: 'The [[XOR gate]] outputs `S = 1` when `A` and `B` differ.', done: ['inA', 'inB'], hi: ['xor', 'wXor', 'outS'], dim: ['and', 'wAnd', 'outC'] },
        { note: 'The [[AND gate]] outputs `C = 1` only when both `A` and `B` are `1`.', done: ['inA', 'inB', 'xor', 'wXor', 'outS'], hi: ['and', 'wAnd', 'outC'] },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 120" role="img" aria-label="Half adder wiring inputs A and B to XOR and AND gates."><g data-id="inA"><rect class="box" x="10" y="12" width="44" height="28" rx="6"/><text x="32" y="26" dy=".35em" text-anchor="middle">A</text></g><g data-id="inB"><rect class="box" x="10" y="76" width="44" height="28" rx="6"/><text x="32" y="90" dy=".35em" text-anchor="middle">B</text></g><g data-id="xor"><path class="edge" d="M54 26H110"/><path class="edge" d="M54 90H82V34H110"/><rect class="box" x="112" y="10" width="90" height="32" rx="8"/><text x="157" y="26" dy=".35em" text-anchor="middle">XOR (+)</text></g><path class="edge" data-id="wXor" d="M202 26H246"/><text class="mono" data-id="outS" x="252" y="26" dy=".35em">S = A^B</text><g data-id="and"><path class="edge" d="M54 90H110"/><path class="edge" d="M54 26H70V82H110"/><rect class="box" x="112" y="74" width="90" height="32" rx="8"/><text x="157" y="90" dy=".35em" text-anchor="middle">AND (·)</text></g><path class="edge" data-id="wAnd" d="M202 90H246"/><text class="mono" data-id="outC" x="252" y="90" dy=".35em">C = A·B</text></svg>',
    '```',
    '',
    '## mcq',
    'q: Which gate produces the Carry output?',
    'o:',
    '- [x] AND',
    '- [ ] XOR',
    'hint: Carry is 1 only when both inputs are 1.',
    'why: Only both-ones produces a carry out.',
    '',
    '## learn: Closing',
    '<p>Next step.</p>',
    '',
  ].join('\n'))

  const stepBuild = lessons(root, 'build', 'course')
  assert.equal(stepBuild.code, 0, stepBuild.out)
  assert.doesNotMatch(stepBuild.out, /^WARN:/m)
  const stepCheck = run(root, CHECK, 'course/index.html')
  assert.equal(stepCheck.code, 0, stepCheck.out)
  assert.doesNotMatch(stepCheck.out, /^WARN:/m)
})

test('interactive step and switch SVG <g data-id> groups and <text> highlights preserve children and pass Chrome selfcheck', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Step Groups',
    logoHtml: 'Step <span>Groups</span>',
    heading: 'Interactive step walkthrough',
    subtitle: 'Highlighted SVG groups.',
    storageKey: 'step-groups-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Circuit.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Adders | `circuit` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Half adder walkthrough',
    'id: u1l1',
    'recap: Follow Sum and Carry step by step with [[XOR gate]] and [[AND gate]].',
    'covers: Adders',
    'terms:',
    '- XOR gate: Outputs 1 when inputs differ.',
    '- AND gate: Outputs 1 only when both inputs are 1.',
    '',
    '## learn: Half adder circuit',
    '<p>Step through both branches of the adder circuit.</p>',
    '```viz',
    JSON.stringify({
      type: 'step',
      caption: 'Step-by-step circuit.',
      steps: [
        { note: 'The [[XOR gate]] computes Sum `S`.', hi: ['xor', 'outS'], dim: ['and', 'outC'] },
        { note: 'The [[AND gate]] computes Carry `C`.', done: ['xor', 'outS'], hi: ['and', 'outC'] },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 110" role="img" aria-label="Half adder with grouped XOR and AND gates."><g data-id="xor"><rect class="box" x="40" y="10" width="90" height="32" rx="8"/><text x="85" y="26" dy=".35em" text-anchor="middle">XOR</text></g><text class="mono" data-id="outS" x="150" y="26" dy=".35em">S = A^B</text><g data-id="and"><rect class="box" x="40" y="62" width="90" height="32" rx="8"/><text x="85" y="78" dy=".35em" text-anchor="middle">AND</text></g><text class="mono" data-id="outC" x="150" y="78" dy=".35em">C = A·B</text></svg>',
    '```',
    '',
    '## learn: Switch gate branch',
    '<p>Compare branches inside grouped SVG nodes.</p>',
    '```viz',
    JSON.stringify({
      type: 'switch',
      caption: 'Switch active branch.',
      views: [
        { label: 'Sum', note: 'Highlights XOR group.', hi: ['gA'], dim: ['gB'] },
        { label: 'Carry', note: 'Highlights AND group.', hi: ['gB'], dim: ['gA'] },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Two grouped gates XOR and AND."><g data-id="gA"><rect class="box" x="20" y="14" width="110" height="32" rx="8"/><text x="75" y="30" dy=".35em" text-anchor="middle">XOR</text></g><g data-id="gB"><rect class="box" x="190" y="14" width="110" height="32" rx="8"/><text x="245" y="30" dy=".35em" text-anchor="middle">AND</text></g></svg>',
    '```',
    '',
    '## mcq',
    'q: Which gate produces Carry?',
    'o:',
    '- [x] AND',
    '- [ ] XOR',
    'hint: Look at step 2.',
    'why: Carry requires both inputs to be 1.',
    '',
  ].join('\n'))

  assert.equal(lessons(root, 'build', 'course').code, 0)
  const sc = lessons(root, 'selfcheck', 'course')
  assert.equal(sc.code, 0, sc.out)
  assert.match(sc.out, /^Self-check PASS/)
  assert.match(sc.out, /Resume OK\./)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    const res = await evalJs(`(() => {
      startLesson('u1l1')
      const snap = () => {
        const xor = document.querySelector('[data-id="xor"]')
        const and = document.querySelector('[data-id="and"]')
        const outS = document.querySelector('[data-id="outS"]')
        const outC = document.querySelector('[data-id="outC"]')
        return {
          xorRects: xor.querySelectorAll('rect').length,
          xorText: xor.querySelector('text')?.textContent,
          andRects: and.querySelectorAll('rect').length,
          andText: and.querySelector('text')?.textContent,
          xorHi: xor.classList.contains('is-hi'),
          andHi: and.classList.contains('is-hi'),
          outSHi: outS.classList.contains('is-hi'),
          outSWeight: Number(getComputedStyle(outS).fontWeight),
          outCWeight: Number(getComputedStyle(outC).fontWeight),
          termCount: document.querySelectorAll('.viz-note .g-term[data-term-id]').length,
        }
      }
      const s1 = snap()
      document.querySelector('.viz-note .g-term')?.click()
      const popHead = document.querySelector('#g-pop h4')?.textContent
      document.getElementById('g-pop-close')?.click()
      document.querySelector('[data-act="next"]').click()
      const s2 = snap()
      document.querySelector('[data-act="prev"]').click()
      const s1Back = snap()

      // Switch card
      document.getElementById('cta').click()
      const tabs = document.querySelectorAll('.viz-tab')
      tabs[1].click()
      const sw2 = {
        gARects: document.querySelector('[data-id="gA"]').querySelectorAll('rect').length,
        gAText: document.querySelector('[data-id="gA"] text')?.textContent,
        gBHi: document.querySelector('[data-id="gB"]').classList.contains('is-hi'),
      }
      tabs[0].click()
      const sw1 = {
        gBRects: document.querySelector('[data-id="gB"]').querySelectorAll('rect').length,
        gBText: document.querySelector('[data-id="gB"] text')?.textContent,
        gAHi: document.querySelector('[data-id="gA"]').classList.contains('is-hi'),
      }
      return { s1, s2, s1Back, popHead, sw2, sw1 }
    })()`)

    assert.equal(res.s1.xorRects, 1)
    assert.equal(res.s1.xorText, 'XOR')
    assert.equal(res.s1.andRects, 1)
    assert.equal(res.s1.andText, 'AND')
    assert.equal(res.s1.xorHi, true)
    assert.equal(res.s1.outSHi, true)
    assert.ok(res.s1.outSWeight >= 600)
    assert.ok(res.s1.outCWeight < 600)
    assert.equal(res.s1.termCount, 1)
    assert.equal(res.popHead, 'XOR gate')

    assert.equal(res.s2.xorRects, 1, 'step 2 must not clobber <g> children')
    assert.equal(res.s2.xorText, 'XOR')
    assert.equal(res.s2.andHi, true)

    assert.equal(res.s1Back.xorRects, 1, 'stepping back must not clobber <g> children')
    assert.equal(res.s1Back.xorText, 'XOR')
    assert.equal(res.s1Back.xorHi, true)

    assert.equal(res.sw2.gARects, 1)
    assert.equal(res.sw2.gAText, 'XOR')
    assert.equal(res.sw2.gBHi, true)
    assert.equal(res.sw1.gBRects, 1)
    assert.equal(res.sw1.gBText, 'AND')
    assert.equal(res.sw1.gAHi, true)
  })
})

test('spaced repetition review quizzes schedule via Leitner, offer Repeat lesson on wrong/skip, and pass 360px/400px + selfcheck in Chrome', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)

  const sc = lessons(root, 'selfcheck', 'course')
  assert.equal(sc.code, 0, sc.out)
  assert.match(sc.out, /^Self-check PASS/)
  assert.match(sc.out, /Played 22 cards in 4 lessons/)
  assert.match(sc.out, /Resume OK\./)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    // 1. Fresh home map at 360px & 400px in light & dark modes
    for (const vw of [360, 400]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vw, height: 860, deviceScaleFactor: 1, mobile: false })
      for (const dark of [false, true]) {
        const home = await evalJs(`(() => {
          document.documentElement.classList.toggle('dark', ${dark})
          showHome()
          const rv = document.querySelector('[data-nav="review"]')
          const topOut = [...document.querySelectorAll('.topbar *, #bnav *')].filter(el => {
            const r = el.getBoundingClientRect()
            return r.width && (r.right > ${vw} + 1 || r.left < -1)
          }).length
          const rvRect = rv.getBoundingClientRect()
          return {
            hasReview: !!rv,
            text: rv.textContent,
            topOut,
            rvOk: rvRect.left >= 0 && rvRect.right <= ${vw} + 1,
            sw: document.documentElement.scrollWidth,
          }
        })()`)
        assert.equal(home.hasReview, true)
        assert.match(home.text, /Review Quiz/)
        assert.equal(home.topOut, 0)
        assert.equal(home.rvOk, true)
        assert.equal(home.sw <= vw, true)
      }
    }
    await evalJs('document.documentElement.classList.remove("dark")')

    // 2. Complete u1l1 with 1 missed quiz card (card 2 mcq) & rest clean -> 1 due, others Box 1
    const afterU1L1 = await evalJs(`(() => {
      startLesson('u1l1')
      document.getElementById('cta').click() // learn card 1 -> mcq card 2
      document.querySelector('.opt[data-i="0"]').click() // wrong option
      document.getElementById('cta').click() // Check -> retry queued
      document.getElementById('cta').click() // Got it -> card 3 fill
      document.querySelector('.opt[data-i="0"]').click() // right
      document.getElementById('cta').click()
      document.getElementById('cta').click() // -> card 4 order
      ;[0, 1, 2, 3].forEach(i => document.querySelector('#bank .chip[data-i="' + i + '"]').click())
      document.getElementById('cta').click()
      document.getElementById('cta').click() // -> card 5 type
      const en = document.getElementById('entry')
      en.value = 'ls -la'
      en.dispatchEvent(new Event('input', { bubbles: true }))
      document.getElementById('cta').click()
      document.getElementById('cta').click() // -> card 6 match
      ;[0, 1, 2, 3].forEach(i => { document.querySelector('.match-left[data-i="' + i + '"]').click(); document.querySelector('.match-right[data-j="' + i + '"]').click() })
      document.getElementById('cta').click()
      document.getElementById('cta').click() // -> mcq retry
      document.querySelector('.opt[data-i="1"]').click() // right on retry
      document.getElementById('cta').click()
      document.getElementById('cta').click() // finish u1l1
      showHome()
      const srKeys = Object.keys(S.sr || {}).filter(k => k.startsWith('u1l1:'))
      const dueCount = srKeys.filter(k => srMeta(k).due).length
      const box1Count = srKeys.filter(k => S.sr[k][0] === 1).length
      return {
        srTotal: srKeys.length,
        dueCount,
        box1Count,
        badge: document.querySelector('[data-nav="review"] .bnav-badge')?.textContent,
      }
    })()`)
    assert.equal(afterU1L1.srTotal, 5)
    assert.equal(afterU1L1.dueCount, 1)
    assert.equal(afterU1L1.box1Count, 4)
    assert.equal(afterU1L1.badge, '1')

    // 3. Start u1l2 partially so S.cur exists, then open Review -> S.cur preserved, wrong shows Repeat lesson
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 860, deviceScaleFactor: 1, mobile: false })
    const wrongReview = await evalJs(`(() => {
      startLesson('u1l2')
      document.getElementById('cta').click() // now S.cur = { id: 'u1l2', pos: 1 }
      showHome()
      document.querySelector('[data-nav="review"]').click()
      const inReview = L.mode === 'review' && L.scope === 'due'
      const curPreserved = S.cur?.id === 'u1l2' && S.cur?.pos === 1
      const kicker = document.querySelector('.kicker')?.textContent
      document.querySelector('.opt[data-i="0"]').click() // wrong answer in review
      document.getElementById('cta').click()
      const rep = document.getElementById('repeat-lesson')
      const repRect = rep?.getBoundingClientRect()
      return {
        inReview,
        curPreserved,
        kicker,
        hasRepeat: !!rep,
        repeatText: rep?.textContent?.trim(),
        repFits: repRect ? (repRect.left >= 0 && repRect.right <= 361) : false,
        sw: document.documentElement.scrollWidth,
      }
    })()`)
    assert.equal(wrongReview.inReview, true)
    assert.equal(wrongReview.curPreserved, true)
    assert.match(wrongReview.kicker, /Card types/)
    assert.match(wrongReview.kicker, /Box 0/)
    assert.equal(wrongReview.hasRepeat, true)
    assert.match(wrongReview.repeatText, /Repeat lesson: Card types/)
    assert.equal(wrongReview.repFits, true)
    assert.equal(wrongReview.sw <= 360, true)

    // Clicking Repeat lesson restarts u1l1 from card 1; then check Skip in review also shows Repeat lesson
    const repeatAndSkip = await evalJs(`(() => {
      document.getElementById('repeat-lesson').click()
      const restarted = { mode: L.mode, id: L.lesson?.id, pos: L.pos }
      showHome()
      startReview('due')
      document.getElementById('skipbtn').click()
      const skipRep = document.getElementById('repeat-lesson')?.textContent?.trim()
      return { restarted, skipRep }
    })()`)
    assert.deepEqual(repeatAndSkip.restarted, { mode: 'lesson', id: 'u1l1', pos: 0 })
    assert.match(repeatAndSkip.skipRep, /Repeat lesson: Card types/)

    // 4. Answering right on first try advances Box 0 -> Box 1 without Repeat lesson, survives reload, shows All caught up
    const passReview = await evalJs(`(() => {
      showHome()
      startReview('due')
      const srId = L.queue[0]._srId
      document.querySelector('.opt[data-i="1"]').click() // right answer on first try
      document.getElementById('cta').click()
      const hasRepeatOnRight = !!document.getElementById('repeat-lesson')
      const entry = S.sr[srId]
      const note = document.getElementById('fb').textContent
      document.getElementById('cta').click() // finishReview
      const doneHead = document.querySelector('.done h2')?.textContent
      return { srId, hasRepeatOnRight, entry, note, doneHead, today: todayDay() }
    })()`)
    assert.equal(passReview.hasRepeatOnRight, false)
    assert.equal(passReview.entry[0], 1)
    assert.ok(passReview.entry[1] > passReview.today)
    assert.match(passReview.note, /Next review in 1 day \(Box 1\)/)
    assert.equal(passReview.doneHead, 'Review complete')

    await send('Page.reload')
    for (let i = 0; i < 40; i++) {
      if (await evalJs("document.readyState === 'complete' && !!document.querySelector('[data-nav=\"review\"]')")) break
      await sleep(50)
    }
    const afterReload = await evalJs(`(() => {
      const badgeAfterReload = document.querySelector('[data-nav="review"] .bnav-badge')?.textContent || null
      document.querySelector('[data-nav="review"]').click()
      const emptyHead = document.querySelector('.done h2')?.textContent
      const emptySub = document.querySelector('.done p')?.textContent
      const altText = document.getElementById('sr-alt')?.textContent
      return { badgeAfterReload, emptyHead, emptySub, altText, boxAfterReload: S.sr[${JSON.stringify(passReview.srId)}]?.[0] }
    })()`)
    assert.equal(afterReload.badgeAfterReload, null)
    assert.equal(afterReload.emptyHead, 'All caught up')
    assert.match(afterReload.emptySub, /Next review in 1 day/)
    assert.equal(afterReload.altText, 'Practice learned quizzes')
    assert.equal(afterReload.boxAfterReload, 1)

    // 5. Review complete screen after a miss lists Repeat: <Lesson> and resetLessons clears S.sr keys
    const missedSummary = await evalJs(`(() => {
      startReview('learned')
      // Miss question 0, then advance through remaining items via Skip/retry or jump to finish check cleanly
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click()
      // Walk remaining queue cleanly using skip on retries or right answer on retries so finishReview runs
      while (L && L.queue[L.pos]) {
        if (L.phase === 'answer') document.getElementById('skipbtn').click()
        document.getElementById('cta').click()
      }
      const heading = document.querySelector('.done h2')?.textContent
      const missedBtn = document.querySelector('[data-repeat-lesson]')
      const missedLabel = missedBtn?.textContent?.trim()
      missedBtn.click()
      const restartedId = L.lesson?.id
      const restartedMode = L.mode
      showHome()
      const u1l1KeysBefore = Object.keys(S.sr || {}).filter(k => k.startsWith('u1l1:')).length
      resetLessons([ALL[0]])
      const u1l1KeysAfter = Object.keys(S.sr || {}).filter(k => k.startsWith('u1l1:')).length
      return { heading, missedLabel, restartedId, restartedMode, u1l1KeysBefore, u1l1KeysAfter }
    })()`)
    assert.equal(missedSummary.heading, 'Review complete')
    assert.match(missedSummary.missedLabel, /Repeat: Card types/)
    assert.equal(missedSummary.restartedId, 'u1l1')
    assert.equal(missedSummary.restartedMode, 'lesson')
    assert.ok(missedSummary.u1l1KeysBefore > 0)
    assert.equal(missedSummary.u1l1KeysAfter, 0)
  })
})

test('mcq distractor warnings flag meta giveaways, lopsided or self-justifying right options, and clear on balanced plausible choices', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'MCQ Distractors',
    logoHtml: 'MCQ <span>Distractors</span>',
    heading: 'Checking option balance',
    subtitle: 'Distractor quality test.',
    storageKey: 'mcq-distractor-warn-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Caching.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Caching | `cache` | |\n')

  const header = [
    '# Read-through cache',
    'id: u1l1',
    'recap: A [[cache]] serves hits from memory and backfills storage on a miss.',
    'covers: Caching',
    'terms:',
    '- Cache: Stores recent query results in fast memory to avoid repeated storage reads.',
    '',
    '## learn: How reads behave',
    '<p>A [[cache]] checks memory before hitting storage, records a miss, and backfills fresh entries for subsequent reads.</p>',
    '',
  ]

  // 1. Weak meta option, lopsided long right option, and solo self-justifying right option all trigger WARN
  writeFileSync(join(dir, 'lessons/u1.md'), [
    ...header,
    '## mcq',
    'q: Which actions can a [[cache]] perform on a miss?',
    'o:',
    '- [x] Query storage and save the entry',
    '- [ ] Flush old entries to disk',
    '- [ ] All of the above',
    'why: A miss reads backing storage and stores the fetched row.',
    '',
    '## mcq',
    'q: Why store read results in the [[cache]]?',
    'o:',
    '- [ ] Skip writes',
    '- [x] Serve repeated reads directly from fast memory without hitting slow backing storage',
    '- [ ] Drop indexes',
    'why: Fast in-memory lookups avoid repeated round trips to backing storage.',
    '',
    '## mcq',
    'q: What keeps stale data bounded in a [[cache]]?',
    'o:',
    '- [x] Entries expire because a per-key timeout evicts old rows',
    '- [ ] Keys grow monotonically with reads',
    '- [ ] Writes append rows without deleting',
    'why: Per-key timeouts bound how long stale values stay cached.',
    '',
  ].join('\n'))

  const badBuild = lessons(root, 'build', 'course')
  assert.equal(badBuild.code, 0, badBuild.out)
  assert.match(badBuild.out, /WARN: .*mcq card 2: mcq option "All of the above" is a meta giveaway/)
  assert.match(badBuild.out, /WARN: .*mcq card 3: correct mcq option \(\d+ chars\) is much longer than every distractor/)
  assert.match(badBuild.out, /WARN: .*mcq card 4: only the correct mcq option justifies itself inline/)

  const badCheck = run(root, CHECK, 'course/index.html')
  assert.equal(badCheck.code, 0, badCheck.out)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 2 \(mcq\): mcq option "All of the above" is a meta giveaway/)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 3 \(mcq\): correct mcq option \(\d+ chars\) is much longer than every distractor/)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 4 \(mcq\): only the correct mcq option justifies itself inline/)

  // 2. Balanced, plausible options with matched length/phrasing produce 0 WARN lines
  writeFileSync(join(dir, 'lessons/u1.md'), [
    ...header,
    '## mcq',
    'q: What does a read-through [[cache]] do first on a miss?',
    'o:',
    '- [x] Queries storage, saves the row, then returns it',
    '- [ ] Returns an empty response and schedules a backfill',
    '- [ ] Reads an expired slot while refreshing in front',
    'why: Read-through fetches from backing storage synchronously, saves the value, then responds.',
    '',
    '## mcq',
    'q: Why store read results in the [[cache]]?',
    'o:',
    '- [ ] Avoid persisting updates to backing storage',
    '- [x] Serve repeated reads from memory without storage',
    '- [ ] Bypass validation before writing new records',
    'why: Fast in-memory lookups avoid repeated round trips to backing storage.',
    '',
    '## mcq',
    'q: Why do entries stop returning stale data after updates?',
    'o:',
    '- [x] Because a per-key expiry removes old rows on timeout',
    '- [ ] Because storage writes rewrite every index on disk',
    '- [ ] Because reads validate checksums against all nodes',
    'why: Per-key expiry clears older rows once their lifetime ends.',
    '',
  ].join('\n'))

  const cleanBuild = lessons(root, 'build', 'course')
  assert.equal(cleanBuild.code, 0, cleanBuild.out)
  assert.doesNotMatch(cleanBuild.out, /^WARN:/m, cleanBuild.out)

  const cleanCheck = run(root, CHECK, 'course/index.html')
  assert.equal(cleanCheck.code, 0, cleanCheck.out)
  assert.doesNotMatch(cleanCheck.out, /^WARN:/m, cleanCheck.out)
})

test('mcq and fill wrong option diagnostics parse, validate, audit glossary/acronyms, and round-trip via init --from', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Wrong Diagnostics',
    logoHtml: 'Wrong <span>Diagnostics</span>',
    heading: 'Misconception probes',
    subtitle: 'Per-option diagnostics.',
    storageKey: 'wrong-diag-v1',
    homeUrl: '',
    lang: 'haskell',
    languages: ['haskell'],
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Routing and types.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Routing | `routes.ts` | |\n')

  const validLesson = [
    '# Routes and types',
    'id: u1l1',
    'recap: A [[Handler]] runs after a [[Route]] matches.',
    'covers: Routing',
    'terms:',
    '- Route: A URL pattern paired with a target function.',
    '- Handler: The function that turns one request into a response.',
    '',
    '## learn: Routes dispatch handlers',
    '<p>Every [[Route]] in `src/routes.ts` points to one [[Handler]], and Haskell bindings use <code>::</code> for type signatures.</p>',
    '',
    '## mcq',
    'q: Which file maps URL paths to a [[Handler]]?',
    'o:',
    '- [ ] `src/server.ts`',
    '  > `src/server.ts` only starts the port listener, not the [[Route]] table.',
    '- [x] `src/routes.ts`',
    '- [ ] `src/db.ts`',
    '  > `src/db.ts` executes queries after a [[Handler]] runs.',
    'why: `src/routes.ts` holds every [[Route]] mapping.',
    '',
    '## fill',
    'q: Give `x` a whole-number type annotation.',
    'code: x ____',
    'o:',
    '- [x] :: Int',
    '- [ ] :: Bool',
    '  > `Bool` only holds `True` or `False`, not numbers.',
    '- [ ] :: String',
    '  > `String` holds characters rather than integers.',
    'why: `:: Int` declares a fixed-width integer type.',
    '',
  ].join('\n')

  writeFileSync(join(dir, 'lessons/u1.md'), validLesson)
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m, built.out)

  const checked = run(root, CHECK, 'course/index.html')
  assert.equal(checked.code, 0, checked.out)
  assert.doesNotMatch(checked.out, /^WARN:/m, checked.out)

  const { UNITS } = pageData(join(dir, 'index.html'))
  assert.deepEqual(UNITS[0].lessons[0].cards[1].wrong, {
    0: '<code>src/server.ts</code> only starts the port listener, not the <span class="g-term" data-term="Route">Route</span> table.',
    2: '<code>src/db.ts</code> executes queries after a <span class="g-term" data-term="Handler">Handler</span> runs.',
  })
  assert.deepEqual(UNITS[0].lessons[0].cards[2].wrong, {
    1: '<code>Bool</code> only holds <code>True</code> or <code>False</code>, not numbers.',
    2: '<code>String</code> holds characters rather than integers.',
  })

  const imported = lessons(root, 'init', 'rebuilt', '--from', 'course/index.html')
  assert.equal(imported.code, 0, imported.out)
  const importedMd = read(root, 'rebuilt/lessons/u1.md')
  assert.match(importedMd, /- \[ \] `src\/server\.ts`\n  > `src\/server\.ts` only starts the port listener, not the \[\[Route\]\] table\./)
  assert.match(importedMd, /- \[ \] :: Bool\n  > `Bool` only holds `True` or `False`, not numbers\./)
  const rebuilt = lessons(root, 'build', 'rebuilt')
  assert.equal(rebuilt.code, 0, rebuilt.out)
  assert.deepEqual(pageData(join(root, 'rebuilt/index.html')).UNITS, UNITS)

  const badCases = [
    ['[x] `src/routes.ts`', '[x] `src/routes.ts`\n  > Right answer note.', /a ">" diagnostic belongs only on wrong \[ \] options/],
    ['  > `src/db.ts` executes queries after a [[Handler]] runs.', '  >   ', /">" diagnostic is empty/],
    ['  > `src/db.ts` executes queries after a [[Handler]] runs.', '  > First line.\n  > Second line.', /only one ">" diagnostic line is allowed per option/],
    ['  > `src/db.ts` executes queries after a [[Handler]] runs.', '  > "Quoted diagnostic."', /the learner sees the outer "…" quotes/],
    ['why: `src/routes.ts` holds every [[Route]] mapping.', 'wrong:\n- bad\nwhy: `src/routes.ts` holds every [[Route]] mapping.', /unknown field "wrong"/],
  ]
  for (const [from, to, pattern] of badCases) {
    writeFileSync(join(dir, 'lessons/u1.md'), validLesson.replace(from, to))
    const r = lessons(root, 'check', 'course')
    assert.equal(r.code, 1, `expected failure for ${to}`)
    assert.match(r.out, pattern)
  }

  writeFileSync(join(dir, 'lessons/u1.md'), validLesson.replace(
    '  > `src/db.ts` executes queries after a [[Handler]] runs.',
    '  > `src/db.ts` runs Handler queries via TCP.',
  ))
  const warnBuild = lessons(root, 'build', 'course')
  assert.equal(warnBuild.code, 0, warnBuild.out)
  assert.match(warnBuild.out, /WARN: .*glossary term "Handler" appears unlinked in wrong/)
  assert.match(warnBuild.out, /WARN: .*acronym "TCP" appears in quiz without appearing in a prior learn card or terms:/)
  assert.match(warnBuild.out, /course\/lessons\/u1\.md:\d+: mcq card 2:/)

  writeFileSync(join(dir, 'lessons/u1.md'), validLesson)
  lessons(root, 'build', 'course')
  const tampered = read(dir, 'index.html').replace('"0":', '"1":')
  writeFileSync(join(dir, 'tampered.html'), tampered)
  copyFileSync(join(dir, 'syllabus.md'), join(dir, 'syllabus.md'))
  const badBuilt = run(root, CHECK, 'course/tampered.html')
  assert.equal(badBuilt.code, 1, badBuilt.out)
  assert.match(badBuilt.out, /targets the right option; diagnostics belong only on wrong options/)
})

test('capstone_needs_mixed_review warns on 3+ unit courses lacking a closing mixed-assessment capstone and clears when added', () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Three Units',
    logoHtml: 'Three <span>Units</span>',
    heading: 'Multi-unit capstone check',
    subtitle: 'Testing capstone audit.',
    storageKey: 'capstone-audit-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [
      { id: 'u1', title: 'Unit 1', blurb: 'Basics.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] },
      { id: 'u2', title: 'Unit 2', blurb: 'Middle.', color: '#2563eb', dark: '#1d4ed8', lessons: ['u2l1'] },
      { id: 'u3', title: 'Unit 3', blurb: 'Closing.', color: '#9333ea', dark: '#7e22ce', lessons: ['u3l1'] },
    ],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Core | `a` | |\n| Flow | `b` | |\n| Review | `c` | |\n')
  const mkUnit = (id, title, area) => [
    `# ${title}`,
    `id: ${id}`,
    `recap: [[Concept]] recap.`,
    `covers: ${area}`,
    ...(id === 'u1l1' ? ['terms:', '- Concept: A core domain idea.'] : []),
    '',
    '## learn: Intro',
    '<p>Meet [[Concept]].</p>',
    '',
    '## learn: Detail',
    '<p>How [[Concept]] behaves.</p>',
    '',
    '## mcq',
    'q: Check [[Concept]].',
    'o:',
    '- [x] Matches the taught rule',
    '- [ ] Breaks the taught rule',
    '- [ ] Skips the taught rule',
    'why: [[Concept]] follows the taught rule.',
    '',
  ].join('\n')
  writeFileSync(join(dir, 'lessons/u1.md'), mkUnit('u1l1', 'Start', 'Core'))
  writeFileSync(join(dir, 'lessons/u2.md'), mkUnit('u2l1', 'Next', 'Flow'))
  writeFileSync(join(dir, 'lessons/u3.md'), mkUnit('u3l1', 'Not capstone', 'Review'))

  const missingCap = lessons(root, 'build', 'course')
  assert.equal(missingCap.code, 0, missingCap.out)
  assert.match(missingCap.out, /WARN: course\/course\.json: unit 3 \(u3\): final unit has no mixed-assessment capstone lesson/)
  const missingCheck = run(root, CHECK, 'course/index.html')
  assert.equal(missingCheck.code, 0, missingCheck.out)
  assert.match(missingCheck.out, /WARN: unit 3: final unit has no mixed-assessment capstone lesson/)

  writeFileSync(join(dir, 'lessons/u3.md'), [
    '# Mixed capstone',
    'id: u3l1',
    'recap: Combined [[Concept]] check.',
    'covers: Review',
    '',
    '## mcq',
    'q: Predict [[Concept]] in scenario A.',
    'o:',
    '- [x] Follows the invariant',
    '- [ ] Drops the state update',
    '- [ ] Bypasses the check completely',
    'why: [[Concept]] preserves its invariant.',
    '',
    '## order',
    'q: Order the end-to-end steps.',
    'items:',
    '- Parse input',
    '- Validate rule',
    '- Commit output',
    'why: Validation runs before committing.',
    '',
    '## type',
    'q: Name the core idea.',
    'accept:',
    '- Concept',
    'hint:',
    '- It starts with C.',
    '- One word defined in unit 1.',
    'why: [[Concept]] ties all three units together.',
    '',
  ].join('\n'))

  const withCap = lessons(root, 'build', 'course')
  assert.equal(withCap.code, 0, withCap.out)
  assert.doesNotMatch(withCap.out, /^WARN:/m, withCap.out)
  const checkCap = run(root, CHECK, 'course/index.html')
  assert.equal(checkCap.code, 0, checkCap.out)
  assert.doesNotMatch(checkCap.out, /^WARN:/m, checkCap.out)
})

test('Socratic probe-before-reveal, 2nd-try recovery, 2-option guard, type probe, and Weak review work end-to-end in Chrome', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Socratic Probe',
    logoHtml: 'Socratic <span>Probe</span>',
    heading: 'Probe before reveal',
    subtitle: 'Socratic runtime checks.',
    storageKey: 'socratic-probe-v1',
    homeUrl: '',
    lang: 'javascript',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Routing and files.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Routing | `routes.ts` | |\n| Shell | `ls` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Routing probe',
    'id: u1l1',
    'recap: [[Routes|Route]] live in `src/routes.ts`; `src/server.ts` starts listening.',
    'covers: Routing, Shell',
    'terms:',
    '- Route: A path pattern mapped to a handler.',
    '',
    '## learn: Where routes and files live',
    '<p>Every [[Route]] sits in `src/routes.ts` to map a URL, while `src/server.ts` opens the port and `src/db.ts` runs SQL queries. Use `ls` with `-l` and `-a` to inspect files.</p>',
    '',
    '## mcq',
    'q: Which file declares the [[Route]] table?',
    'o:',
    '- [ ] `src/server.ts`',
    '  > `src/server.ts` only binds the socket. Which file maps paths?',
    '- [x] `src/routes.ts`',
    '- [ ] `src/db.ts`',
    '  > `src/db.ts` runs queries after routing finishes.',
    'why: `src/routes.ts` maps every URL pattern to its handler.',
    '',
    '## mcq',
    'q: Does `src/server.ts` define SQL queries?',
    'o:',
    '- [ ] Yes, queries live beside `listen()`',
    '  > Check where storage calls live: `src/db.ts`, not `src/server.ts`.',
    '- [x] No, database queries live in `src/db.ts`',
    'hint: Separate listening from storage.',
    'why: `src/server.ts` stays focused on startup; `src/db.ts` owns SQL.',
    '',
    '## type',
    'q: List all files, including hidden ones, in long format.',
    'lang: shell',
    'accept:',
    '- ls -la',
    '- ls -al',
    'expect: One command, flags combined.',
    'hint:',
    '- Start with the `ls` command and check both flags.',
    '- Combine `-l` for long format and `-a` for hidden files.',
    'why: `ls -la` lists every entry with permissions and sizes.',
    '',
    '# Fill probe',
    'id: u1l2',
    'recap: `router.get` serves read routes.',
    'covers: Routing',
    '',
    '## learn: GET routes',
    '<p>Use `router.get` for `GET` [[Route]] paths, not `post` or `delete`.</p>',
    '',
    '## fill',
    'q: Serve `GET` requests on the path.',
    'code: const x = router.____(\'/p\', fn)',
    'o:',
    '- [x] get',
    '- [ ] post',
    '  > `post` creates data rather than serving a read.',
    '- [ ] delete',
    '  > `delete` removes a resource rather than reading it.',
    'why: `router.get` registers a `GET` [[Route]].',
    '',
    '## mcq',
    'q: Which method reads a [[Route]] without modifying state?',
    'o:',
    '- [x] `router.get`',
    '- [ ] `router.post`',
    '- [ ] `router.delete`',
    'why: `router.get` handles safe read requests.',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m, built.out)

  const sc = lessons(root, 'selfcheck', 'course')
  assert.equal(sc.code, 0, sc.out)
  assert.match(sc.out, /^Self-check PASS/, sc.out)
  assert.match(sc.out, /Resume OK\./, sc.out)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    // 1. 3-option mcq probe -> 2nd-try recovery; 2-option mcq guard; type authored-hint probe
    const lessonRun = await evalJs(`(() => {
      startLesson('u1l1')
      document.getElementById('cta').click() // -> card 2 (3-opt mcq)
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click()
      const svgRect = document.querySelector('#fb strong svg')?.getBoundingClientRect()
      const probeMcq = {
        phase: L.phase,
        hasProbeClass: document.getElementById('footer').classList.contains('probe'),
        fbHtml: document.getElementById('fb').innerHTML,
        fbText: document.getElementById('fb').textContent,
        skipLabel: document.getElementById('skipbtn').textContent,
        opt0Disabled: document.querySelector('.opt[data-i="0"]').disabled,
        opt0Wrong: document.querySelector('.opt[data-i="0"]').classList.contains('wrong'),
        ctaDisabled: document.getElementById('cta').disabled,
        ctaText: document.getElementById('cta').textContent,
        hasCloseBtn: !!document.getElementById('fb-close'),
        hasRevealBtn: !!document.getElementById('fb-reveal'),
        bulbW: svgRect ? Math.round(svgRect.width) : 0,
        bulbH: svgRect ? Math.round(svgRect.height) : 0,
      }
      document.querySelector('.opt[data-i="1"]').click()
      const ctaPickedText = document.getElementById('cta').textContent
      document.getElementById('cta').click()
      const recoverMcq = {
        phase: L.phase,
        hasOkClass: document.getElementById('footer').classList.contains('ok'),
        fbText: document.getElementById('fb').textContent,
        firstTryHasCard2: L.firstTry.has(1),
        retryQueued: L.queue.some(x => x._i === 1 && x._retry),
        opt0StillWrong: document.querySelector('.opt[data-i="0"]').classList.contains('wrong'),
        opt1Right: document.querySelector('.opt[data-i="1"]').classList.contains('right'),
      }

      document.getElementById('cta').click() // -> card 3 (2-opt mcq)
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click()
      const binaryGuard = {
        phase: L.phase,
        hasNoClass: document.getElementById('footer').classList.contains('no'),
        hasProbeClass: document.getElementById('footer').classList.contains('probe'),
        fbText: document.getElementById('fb').textContent,
      }

      document.getElementById('cta').click() // -> card 4 (type)
      const en = document.getElementById('entry')
      const hintsBefore = document.getElementById('hintleft').textContent
      en.value = 'ls'
      en.dispatchEvent(new Event('input', { bubbles: true }))
      document.getElementById('cta').click()
      const probeType = {
        phase: L.phase,
        hintsAfter: document.getElementById('hintleft').textContent,
        fbText: document.getElementById('fb').textContent,
        boxWrong: document.getElementById('entrybox').classList.contains('wrong'),
        ctaDisabledSame: document.getElementById('cta').disabled,
        ctaText: document.getElementById('cta').textContent,
      }
      en.value = 'ls  '
      en.dispatchEvent(new Event('input', { bubbles: true }))
      const ctaStillDisabledNorm = document.getElementById('cta').disabled
      en.value = 'ls -la'
      en.dispatchEvent(new Event('input', { bubbles: true }))
      const boxClearedOnEdit = !document.getElementById('entrybox').classList.contains('wrong')
      const ctaEnabledEdited = !document.getElementById('cta').disabled
      const ctaTextEdited = document.getElementById('cta').textContent
      document.getElementById('cta').click()
      const recoverType = {
        phase: L.phase,
        fbText: document.getElementById('fb').textContent,
        firstTryHasCard4: L.firstTry.has(3),
      }
      document.getElementById('cta').click() // -> retry of card 3 (2-opt mcq)
      document.querySelector('.opt[data-i="1"]').click()
      document.getElementById('cta').click()
      document.getElementById('cta').click() // finish u1l1
      return { probeMcq, ctaPickedText, recoverMcq, binaryGuard, hintsBefore, probeType, ctaStillDisabledNorm, boxClearedOnEdit, ctaEnabledEdited, ctaTextEdited, recoverType }
    })()`)

    assert.equal(lessonRun.probeMcq.phase, 'probe')
    assert.equal(lessonRun.probeMcq.hasProbeClass, true)
    assert.match(lessonRun.probeMcq.fbText, /Think again/)
    assert.match(lessonRun.probeMcq.fbText, /only binds the socket/)
    assert.doesNotMatch(lessonRun.probeMcq.fbText, /Answer:/)
    assert.equal(lessonRun.probeMcq.skipLabel, 'Show answer')
    assert.equal(lessonRun.probeMcq.opt0Disabled, true)
    assert.equal(lessonRun.probeMcq.opt0Wrong, true)
    assert.equal(lessonRun.probeMcq.ctaDisabled, true)
    assert.equal(lessonRun.probeMcq.ctaText, 'Pick another choice')
    assert.equal(lessonRun.probeMcq.hasCloseBtn, true)
    assert.equal(lessonRun.probeMcq.hasRevealBtn, true)
    assert.ok(lessonRun.probeMcq.bulbW > 0 && lessonRun.probeMcq.bulbW <= 24, `bulbW=${lessonRun.probeMcq.bulbW}`)
    assert.ok(lessonRun.probeMcq.bulbH > 0 && lessonRun.probeMcq.bulbH <= 24, `bulbH=${lessonRun.probeMcq.bulbH}`)
    assert.equal(lessonRun.ctaPickedText, 'Check')

    assert.equal(lessonRun.recoverMcq.phase, 'feedback')
    assert.equal(lessonRun.recoverMcq.hasOkClass, true)
    assert.match(lessonRun.recoverMcq.fbText, /Right on the second try/)
    assert.equal(lessonRun.recoverMcq.firstTryHasCard2, false)
    assert.equal(lessonRun.recoverMcq.retryQueued, false)
    assert.equal(lessonRun.recoverMcq.opt0StillWrong, true)
    assert.equal(lessonRun.recoverMcq.opt1Right, true)

    assert.equal(lessonRun.binaryGuard.phase, 'feedback')
    assert.equal(lessonRun.binaryGuard.hasNoClass, true)
    assert.equal(lessonRun.binaryGuard.hasProbeClass, false)
    assert.match(lessonRun.binaryGuard.fbText, /Check where storage calls live/)
    assert.match(lessonRun.binaryGuard.fbText, /Answer:/)

    assert.equal(lessonRun.hintsBefore, '3')
    assert.equal(lessonRun.probeType.phase, 'probe')
    assert.equal(lessonRun.probeType.hintsAfter, '2')
    assert.match(lessonRun.probeType.fbText, /Start with the ls command/)
    assert.doesNotMatch(lessonRun.probeType.fbText, /Answer:/)
    assert.equal(lessonRun.probeType.boxWrong, true)
    assert.equal(lessonRun.probeType.ctaDisabledSame, true)
    assert.equal(lessonRun.probeType.ctaText, 'Edit answer to retry')
    assert.equal(lessonRun.ctaStillDisabledNorm, true)
    assert.equal(lessonRun.boxClearedOnEdit, true)
    assert.equal(lessonRun.ctaEnabledEdited, true)
    assert.equal(lessonRun.ctaTextEdited, 'Check')
    assert.equal(lessonRun.recoverType.phase, 'feedback')
    assert.match(lessonRun.recoverType.fbText, /Right on the second try/)
    assert.equal(lessonRun.recoverType.firstTryHasCard4, false)

    // 2. Two wrong attempts in probe and Show answer escape hatch on u1l2 fill
    const twoMissAndSkip = await evalJs(`(() => {
      startLesson('u1l2')
      document.getElementById('cta').click() // -> fill card 2
      document.querySelector('.opt[data-i="1"]').click()
      document.getElementById('cta').click() // probe on post
      const afterFirstWrong = { phase: L.phase, fbText: document.getElementById('fb').textContent }
      document.querySelector('.opt[data-i="2"]').click()
      document.getElementById('cta').click() // 2nd wrong on delete -> full feedback
      const afterSecondWrong = {
        phase: L.phase,
        hasNo: document.getElementById('footer').classList.contains('no'),
        fbText: document.getElementById('fb').textContent,
        retryQueued: L.queue.some(x => x._i === 1 && x._retry),
      }
      document.getElementById('cta').click() // -> card 3 mcq
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click() // right
      document.getElementById('cta').click() // -> fill retry
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click()
      document.getElementById('cta').click() // finish u1l2

      startLesson('u1l1')
      document.getElementById('cta').click() // -> card 2 mcq
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click() // enter probe
      document.getElementById('fb-close').click() // dismiss banner
      const afterDismiss = {
        phase: L.phase,
        hasProbe: document.getElementById('footer').classList.contains('probe'),
        fbEmpty: document.getElementById('fb').textContent === '',
        ctaText: document.getElementById('cta').textContent,
      }
      document.getElementById('skipbtn').click() // Show answer escape
      const afterShowAnswer = { phase: L.phase, fbText: document.getElementById('fb').textContent }

      startLesson('u1l1', { restart: true })
      document.getElementById('cta').click()
      document.querySelector('.opt[data-i="0"]').click()
      document.getElementById('cta').click() // enter probe
      document.getElementById('fb-reveal').click() // direct Show answer inside probe banner
      const afterBannerReveal = { phase: L.phase, fbText: document.getElementById('fb').textContent }
      return { afterFirstWrong, afterSecondWrong, afterDismiss, afterShowAnswer, afterBannerReveal }
    })()`)

    assert.equal(twoMissAndSkip.afterFirstWrong.phase, 'probe')
    assert.match(twoMissAndSkip.afterFirstWrong.fbText, /post creates data/)
    assert.equal(twoMissAndSkip.afterSecondWrong.phase, 'feedback')
    assert.equal(twoMissAndSkip.afterSecondWrong.hasNo, true)
    assert.equal(twoMissAndSkip.afterDismiss.phase, 'probe')
    assert.equal(twoMissAndSkip.afterDismiss.hasProbe, false)
    assert.equal(twoMissAndSkip.afterDismiss.fbEmpty, true)
    assert.equal(twoMissAndSkip.afterDismiss.ctaText, 'Pick another choice')
    assert.equal(twoMissAndSkip.afterBannerReveal.phase, 'feedback')
    assert.match(twoMissAndSkip.afterBannerReveal.fbText, /Answer:/)
    assert.match(twoMissAndSkip.afterSecondWrong.fbText, /delete removes a resource/)
    assert.match(twoMissAndSkip.afterSecondWrong.fbText, /Answer: get/)
    assert.equal(twoMissAndSkip.afterSecondWrong.retryQueued, true)
    assert.equal(twoMissAndSkip.afterShowAnswer.phase, 'feedback')
    assert.match(twoMissAndSkip.afterShowAnswer.fbText, /Skipped/)
    assert.match(twoMissAndSkip.afterShowAnswer.fbText, /Answer:/)

    // 3. Review Weak filter lists Box 0 items, fits 360px/400px in light & dark, and clears on clean recall
    for (const vw of [360, 400]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vw, height: 860, deviceScaleFactor: 1, mobile: false })
      for (const dark of [false, true]) {
        const layout = await evalJs(`(() => {
          document.documentElement.classList.toggle('dark', ${dark})
          showHome()
          startReview('weak')
          const pill = document.querySelector('[data-sr-scope="weak"]')
          const rect = pill?.getBoundingClientRect()
          return {
            hasPill: !!pill,
            pillText: pill?.textContent,
            queueLen: L.queue.length,
            allBox0: L.queue.every(c => S.sr[c._srId]?.[0] === 0),
            pillFits: rect ? (rect.left >= 0 && rect.right <= ${vw} + 1) : false,
            sw: document.documentElement.scrollWidth,
          }
        })()`)
        assert.equal(layout.hasPill, true)
        assert.match(layout.pillText.trim(), /^Weak\s+4$/)
        assert.equal(layout.queueLen, 4)
        assert.equal(layout.allBox0, true)
        assert.equal(layout.pillFits, true)
        assert.equal(layout.sw <= vw, true)
      }
    }
    await evalJs('document.documentElement.classList.remove("dark")')

    const reviewOutcome = await evalJs(`(() => {
      startReview('weak')
      const first = L.queue[0]
      let probedRec = null
      if (first.t === 'mcq' && first.wrong) {
        document.querySelector('.opt[data-i="0"]').click()
        document.getElementById('cta').click() // probe
        document.querySelector('.opt[data-i="1"]').click()
        document.getElementById('cta').click() // 2nd try recovery stays Box 0
        probedRec = {
          srBox: S.sr[first._srId][0],
          fbText: document.getElementById('fb').textContent,
          hasRepeat: !!document.getElementById('repeat-lesson'),
        }
        document.getElementById('cta').click()
      }
      // Cleanly answer all remaining items in weak deck
      while (L && L.queue[L.pos]) {
        const cur = L.queue[L.pos]
        if (cur.t === 'mcq' || cur.t === 'fill') document.querySelector('.opt[data-i="' + cur.a + '"]').click()
        else if (cur.t === 'type') {
          const en = document.getElementById('entry')
          en.value = cur.accept[0]
          en.dispatchEvent(new Event('input', { bubbles: true }))
        }
        document.getElementById('cta').click()
        document.getElementById('cta').click()
      }
      // Also promote the probed card cleanly so weak becomes empty
      startReview('weak')
      while (L && L.queue[L.pos]) {
        const cur = L.queue[L.pos]
        if (cur.t === 'mcq' || cur.t === 'fill') document.querySelector('.opt[data-i="' + cur.a + '"]').click()
        else if (cur.t === 'type') {
          const en = document.getElementById('entry')
          en.value = cur.accept[0]
          en.dispatchEvent(new Event('input', { bubbles: true }))
        }
        document.getElementById('cta').click()
        document.getElementById('cta').click()
      }
      startReview('weak')
      const emptyHead = document.querySelector('.done h2')?.textContent
      const emptySub = document.querySelector('.done p')?.textContent
      startReview('due')
      const weakTabHidden = !document.querySelector('[data-sr-scope="weak"]')
      return { probedRec, emptyHead, emptySub, weakTabHidden }
    })()`)

    assert.ok(reviewOutcome.probedRec)
    assert.equal(reviewOutcome.probedRec.srBox, 0)
    assert.match(reviewOutcome.probedRec.fbText, /Reset to Box 0 for review/)
    assert.equal(reviewOutcome.probedRec.hasRepeat, true)
    assert.equal(reviewOutcome.emptyHead, 'No weak questions left')
    assert.match(reviewOutcome.emptySub, /above Box 0/)
    assert.equal(reviewOutcome.weakTabHidden, true)
  })
})

test('quiz_needs_arithmetic_viz and arithmetic_carry_off_column warn on plain-text stacked math and shifted carries, and clear when fixed', () => {
  const root = tmp()
  const makeCourse = (name, lessonMd) => {
    const dir = join(root, name)
    mkdirSync(join(dir, 'lessons'), { recursive: true })
    writeFileSync(join(dir, 'course.json'), JSON.stringify({
      title: 'Quiz Visual Audit',
      logoHtml: 'Quiz <span>Visuals</span>',
      heading: 'Quiz visuals',
      subtitle: 'Stacked math.',
      storageKey: `${name}-v1`,
      homeUrl: '',
      lang: 'text',
      repo: null,
      units: [{ id: 'u1', title: 'Unit 1', blurb: 'Binary math.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
    }))
    writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Binary math | `references/visuals.md` | |\n')
    writeFileSync(join(dir, 'lessons/u1.md'), lessonMd)
    return dir
  }

  makeCourse('bad', [
    '# Stacked addition',
    'id: u1l1',
    'recap: Column addition passes any [[carry]] to the column on its left.',
    'covers: Binary math',
    'terms:',
    '- Carry: Extra digit sent left when a column sum reaches the base.',
    '',
    '## learn: Adding one column',
    '<p>When two bits plus an incoming [[carry]] reach `2` or `3`, send `1` left.</p>',
    '',
    '## mcq',
    'q: Pada satu kolom bersusun, `1 + 1` ditambah [[Carry]] In `1` dari kanan. Berapa nilai Sum dan Carry Out-nya?',
    'o:',
    '- [ ] Sum `0`, Carry Out `1`',
    '- [x] Sum `1`, Carry Out `1`',
    '- [ ] Sum `1`, Carry Out `0`',
    'why: `1 + 1 + 1 = 3` writes Sum `1` and sends [[Carry]] Out `1` left.',
    '',
    '## type',
    'q: What is `1101 + 0111` in binary?',
    'accept:',
    '- 10100',
    'hint:',
    '- Start at the rightmost column and pass each [[carry]] left.',
    '- Remember `1 + 1` in base 2 writes `0` and carries `1`.',
    'why: Adding from right to left gives `10100` after the final [[carry]].',
    '',
    '## mcq',
    'q: Find Carry Out and Sum with [[carry]] in `1`.',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Shifted single-column carry.',
      carries: '1 ',
      operands: ['1', '1'],
      op: '+',
      result: '??',
    }, null, 2),
    '```',
    'o:',
    '- [x] Carry Out `1`, Sum `1`',
    '- [ ] Carry Out `1`, Sum `0`',
    '- [ ] Carry Out `0`, Sum `1`',
    'why: Three ones sum to `1` with [[carry]] `1`.',
    '',
    '## mcq',
    'q: Check the two-digit [[carry]] alignment.',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Over-shifted carry.',
      carries: '1   ',
      operands: ['27', '15'],
      op: '+',
      result: '42',
    }, null, 2),
    '```',
    'o:',
    '- [x] `42` is aligned',
    '- [ ] `32` is aligned',
    '- [ ] `52` is aligned',
    'why: Ones add to `12`, sending [[carry]] `1` to tens.',
    '',
  ].join('\n'))

  const badBuild = lessons(root, 'build', 'bad')
  assert.equal(badBuild.code, 0, badBuild.out)
  assert.match(badBuild.out, /WARN: .*mcq card 2: quiz asks stacked or multi-digit column math in plain text/)
  assert.match(badBuild.out, /WARN: .*type card 3: quiz asks stacked or multi-digit column math in plain text/)
  assert.match(badBuild.out, /WARN: .*mcq card 4: arithmetic: single-column carries is shifted off column 0/)
  assert.match(badBuild.out, /WARN: .*mcq card 5: arithmetic: carries extends more than one column past the operands/)

  const badCheck = run(root, CHECK, 'bad/index.html')
  assert.equal(badCheck.code, 0, badCheck.out)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 2 \(mcq\): quiz asks stacked or multi-digit column math in plain text/)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 3 \(type\): quiz asks stacked or multi-digit column math in plain text/)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 4 \(mcq\): arithmetic: single-column carries is shifted off column 0/)
  assert.match(badCheck.out, /WARN: lesson u1l1 card 5 \(mcq\): arithmetic: carries extends more than one column past the operands/)

  makeCourse('clean', [
    '# Stacked addition',
    'id: u1l1',
    'recap: Column addition passes any [[carry]] to the column on its left.',
    'covers: Binary math',
    'terms:',
    '- Carry: Extra digit sent left when a column sum reaches the base.',
    '',
    '## learn: Adding one column',
    '<p>When two bits plus an incoming [[carry]] reach `2` or `3`, send `1` left.</p>',
    '',
    '## mcq',
    'q: Pada satu kolom bersusun, berapakah Carry Out dan Sum jika [[Carry]] In bernilai `1`?',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Satu kolom dengan Carry In `1`: tentukan Carry Out dan Sum.',
      ariaLabel: 'Penjumlahan bersusun satu kolom 1 ditambah 1 dengan Carry In 1.',
      carries: '1',
      operands: ['1', '1'],
      op: '+',
      result: '??',
    }, null, 2),
    '```',
    'o:',
    '- [ ] Sum `0`, Carry Out `1`',
    '- [x] Sum `1`, Carry Out `1`',
    '- [ ] Sum `1`, Carry Out `0`',
    'why: `1 + 1 + 1 = 3` writes Sum `1` and sends [[Carry]] Out `1` left.',
    '',
    '## type',
    'q: Add `1101 + 0111` in binary using each column [[carry]].',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Add column by column from right to left.',
      ariaLabel: 'Stacked 4-bit binary addition of 1101 plus 0111 with five unknown result digits.',
      operands: ['1101', '0111'],
      op: '+',
      result: '?????',
    }, null, 2),
    '```',
    'accept:',
    '- 10100',
    'hint:',
    '- Start at the rightmost column (`1 + 1 = 10`).',
    '- Keep passing each [[carry]] `1` to the next column left.',
    'why: Carries cascade across every column to produce `10100`.',
    '',
    '## mcq',
    'q: What is the [[carry]] from `7 + 5` in base 10?',
    'o:',
    '- [x] `1`',
    '- [ ] `2`',
    '- [ ] `5`',
    'why: `12` writes `2` and sends `1` ten left as a [[carry]].',
    '',
    '## mcq',
    'q: An overflow log on `2026-01-15` returned `500`; what caused it?',
    'o:',
    '- [x] An unhandled exception on the backend service',
    '- [ ] A malformed URL path from the client request',
    '- [ ] A missing row in the lookup table',
    'why: Status `500` reports an unhandled server failure cleanly separate from [[carry]] math.',
    '',
  ].join('\n'))

  const cleanBuild = lessons(root, 'build', 'clean')
  assert.equal(cleanBuild.code, 0, cleanBuild.out)
  assert.doesNotMatch(cleanBuild.out, /^WARN:/m, cleanBuild.out)

  const cleanCheck = run(root, CHECK, 'clean/index.html')
  assert.equal(cleanCheck.code, 0, cleanCheck.out)
  assert.doesNotMatch(cleanCheck.out, /^WARN:/m, cleanCheck.out)

  const sc = lessons(root, 'selfcheck', 'clean')
  if (CHROME && !sc.out.includes('highlight.js did not load')) {
    assert.equal(sc.code, 0, sc.out)
    assert.match(sc.out, /^Self-check PASS/)
    assert.doesNotMatch(sc.out, /^WARN:/m, sc.out)
  }
})

test('desktop (1280px) and mobile (400px/360px) UI passes icon sizing, probe UX, stacking, accent arrows, and layout checks in light and dark mode', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  await withChrome(TEMPLATE, async ({ send, evalJs }) => {
    const viewports = [
      { name: 'desktop', width: 1280, height: 860, mobile: false },
      { name: 'mobile-400', width: 400, height: 860, mobile: true },
      { name: 'mobile-360', width: 360, height: 640, mobile: true },
    ]
    const auditFn = `(lbl) => {
      const problems = []
      const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight, sw = document.documentElement.scrollWidth
      if (sw > vw + 1) problems.push(lbl + ': horizontal overflow ' + sw + '>' + vw)
      document.querySelectorAll('svg').forEach(svg => {
        if (svg.closest('.viz') || svg.getAttribute('role') === 'img' || (svg.getAttribute('width') === '0' && svg.getAttribute('height') === '0')) return
        const st = getComputedStyle(svg)
        if (st.display === 'none' || st.visibility === 'hidden') return
        const r = svg.getBoundingClientRect()
        if (r.width > 44 || r.height > 44) problems.push(lbl + ': oversized UI SVG ' + Math.round(r.width) + 'x' + Math.round(r.height))
      })
      document.querySelectorAll('.viz svg').forEach((svg, idx) => {
        const sr = svg.getBoundingClientRect()
        if (!sr.width || !sr.height) return
        if (sr.right > vw + 1 || sr.left < -1) problems.push(lbl + ': viz svg overflow')
        svg.querySelectorAll('text').forEach(t => {
          if (getComputedStyle(t).display === 'none') return
          const tr = t.getBoundingClientRect()
          if (!tr.width) return
          if (tr.left < sr.left - 2 || tr.right > sr.right + 2 || tr.top < sr.top - 2 || tr.bottom > sr.bottom + 2) {
            problems.push(lbl + ': svg text clipped (' + t.textContent.trim().slice(0, 20) + ')')
          }
        })
      })
      const ft = document.getElementById('footer') || document.getElementById('fc-footer')
      if (ft) {
        const fr = ft.getBoundingClientRect(), z = Number(getComputedStyle(ft).zIndex)
        if (!Number.isFinite(z) || z <= 0) problems.push(lbl + ': footer z-index=' + getComputedStyle(ft).zIndex)
        if (fr.height > vh * 0.45) problems.push(lbl + ': tall footer ' + Math.round(fr.height) + '/' + vh)
        if (ft.classList.contains('probe')) {
          const svg = document.querySelector('#fb strong svg')
          const cta = document.getElementById('cta')
          if (!svg || svg.getBoundingClientRect().width > 24 || svg.getBoundingClientRect().height > 24) problems.push(lbl + ': bad probe svg size')
          if (!document.getElementById('fb-close') || !document.getElementById('fb-reveal')) problems.push(lbl + ': missing probe controls')
          if (cta?.disabled && cta.textContent.trim() === 'Check') problems.push(lbl + ': unclear probe cta text')
        }
      }
      const pop = document.getElementById('g-pop')
      if (pop && !pop.hidden) {
        const pr = pop.getBoundingClientRect()
        if (pr.left < 0 || pr.right > vw + 1 || pr.top < 0 || pr.bottom > vh + 1) problems.push(lbl + ': popover out of bounds')
      }
      return problems
    }`

    const allProblems = []
    for (const vp of viewports) {
      for (const scheme of ['light', 'dark']) {
        await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile })
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
        await sleep(60)
        const check = lbl => evalJs(`(${auditFn})(${JSON.stringify(`${vp.name}-${scheme}:${lbl}`)})`)

        await evalJs('S = fresh(); save(); renderHome()')
        allProblems.push(...await check('home'))

        await evalJs('openSidebar()')
        await sleep(340)
        allProblems.push(...await check('sidebar'))
        await evalJs('closeSidebar()')

        // u1l2 mcq probe (after 360ms animation settle) + ok
        await evalJs('startLesson("u1l2"); L.pos = 4; renderCard(); document.querySelector(\'.opt[data-i="0"]\').click(); document.getElementById("cta").click()')
        await sleep(360)
        allProblems.push(...await check('mcq-probe'))
        await evalJs('document.getElementById("fb-close").click()')
        allProblems.push(...await check('mcq-probe-dismissed'))
        await evalJs('document.querySelector(\'.opt[data-i="1"]\').click(); document.getElementById("cta").click()')
        await sleep(60)
        allProblems.push(...await check('mcq-ok'))

        // u1l1 learn + popover + type probe
        await evalJs('startLesson("u1l1"); document.querySelector(".g-term").click()')
        await sleep(60)
        allProblems.push(...await check('popover'))
        await evalJs('closePop(); L.pos = 4; renderCard(); (() => { const en = document.getElementById("entry"); en.value = "dir"; en.dispatchEvent(new Event("input")); })(); document.getElementById("cta").click()')
        await sleep(360)
        allProblems.push(...await check('type-probe'))

        // u1l3 all interactive modes & unit-accent arrow
        await evalJs('startLesson("u1l3")')
        const arrowColor = await evalJs('getComputedStyle(document.querySelector("#viz-arrow-uc path")).fill')
        assert.equal(arrowColor, 'rgb(31, 157, 107)', `expected unit accent arrow fill on ${vp.name}-${scheme}, got ${arrowColor}`)
        const len3 = await evalJs('L.queue.length')
        for (let k = 0; k < len3; k++) {
          await evalJs(`L.pos = ${k}; renderCard()`)
          allProblems.push(...await check(`u1l3-${k + 1}`))
        }

        // flashcards + review
        await evalJs('startFlashcards("all")')
        allProblems.push(...await check('fc-front'))
        await evalJs('flipCard()')
        await sleep(360)
        allProblems.push(...await check('fc-back'))

        await evalJs('startReview("all"); (() => { const c = L.queue[0]; if (c.t === "mcq" || c.t === "fill") { document.querySelector(`.opt:not([data-i="${c.a}"])`).click(); document.getElementById("cta").click(); if (L.phase === "probe") document.getElementById("fb-reveal").click(); } })()')
        await sleep(360)
        allProblems.push(...await check('review-fb'))
      }
    }
    assert.deepEqual(allProblems, [])
  })
})

test('ANIM_PRESETS and checkAnimViz validate preset names, required SVG primitives, data-beat integers, glossary entries, and hotspot disallow', () => {
  assert.deepEqual(Object.keys(ANIM_PRESETS).sort(), ['architecture', 'bars', 'cells', 'flow', 'layers', 'line', 'sequence', 'tree'])

  const baseCourse = (cards, glossary = []) => ({
    COURSE: { title: 'Anim Test', logoHtml: 'Anim <span>Test</span>', heading: 'H', subtitle: 'S', storageKey: 'anim-test-v1', lang: 'text' },
    UNITS: [{
      id: 'u1', title: 'Unit', blurb: 'B', color: '#1f9d6b', dark: '#157a52',
      lessons: [{ id: 'u1l1', title: 'Anim', recap: 'Recap.', cards }],
    }],
    GLOSSARY: glossary,
  })
  const baseLearn = body => [
    { t: 'learn', h: 'Visual', body },
    { t: 'learn', h: 'Extra', body: '<p>Step.</p>' },
    { t: 'mcq', q: 'Pick 1', o: ['A', 'B', 'C'], a: 0, why: 'Because A.' },
  ]

  // Valid flow with data-beat in learn + valid layers in glossary
  assert.deepEqual(validateCourse(baseCourse(
    baseLearn('<figure class="viz" data-anim="flow"><svg viewBox="0 0 320 80" role="img" aria-label="Flow"><rect class="box" data-beat="1" x="10" y="10" width="80" height="30"/><path class="edge" data-beat="2" d="M90 25H200"/></svg></figure>'),
    [['Stack', '<figure class="viz" data-anim="layers"><svg viewBox="0 0 320 60" role="img" aria-label="Layers"><rect class="box" x="10" y="10" width="300" height="30"/></svg></figure>']]
  )), [])

  // Unknown preset
  const badPreset = validateCourse(baseCourse(baseLearn('<figure class="viz" data-anim="spiral"><svg viewBox="0 0 320 60" role="img" aria-label="X"><rect class="box" x="10" y="10" width="80" height="30"/></svg></figure>')))
  assert.match(badPreset.map(p => p.msg).join('\n'), /unknown data-anim="spiral"/)

  // Missing class="viz"
  const noClass = validateCourse(baseCourse(baseLearn('<figure data-anim="flow"><svg viewBox="0 0 320 60" role="img" aria-label="X"><path class="edge" d="M10 20H100"/></svg></figure>')))
  assert.match(noClass.map(p => p.msg).join('\n'), /requires class="viz"/)

  // Combined data-anim + data-viz
  const mixed = validateCourse(baseCourse(baseLearn('<figure class="viz viz-ix" data-viz="step" data-anim="flow" data-spec="{&quot;steps&quot;:[{&quot;note&quot;:&quot;a&quot;,&quot;hi&quot;:[&quot;x&quot;]},{&quot;note&quot;:&quot;b&quot;,&quot;hi&quot;:[&quot;x&quot;]}]}"><svg viewBox="0 0 320 60" role="img" aria-label="X"><path class="edge" data-id="x" d="M10 20H100"/></svg></figure>')))
  assert.match(mixed.map(p => p.msg).join('\n'), /do not combine data-anim="flow" with data-viz/)

  // Missing required SVG primitive (bars without .fill, line without .series, flow without .edge)
  const missingFill = validateCourse(baseCourse(baseLearn('<figure class="viz" data-anim="bars"><svg viewBox="0 0 320 60" role="img" aria-label="X"><rect class="box" x="10" y="10" width="80" height="20"/></svg></figure>')))
  assert.match(missingFill.map(p => p.msg).join('\n'), /requires at least one \.fill element/)

  const missingSeries = validateCourse(baseCourse(baseLearn('<figure class="viz" data-anim="line"><svg viewBox="0 0 320 60" role="img" aria-label="X"><path class="axis" d="M10 40H200"/></svg></figure>')))
  assert.match(missingSeries.map(p => p.msg).join('\n'), /requires at least one \.series element/)

  const missingEdge = validateCourse(baseCourse(baseLearn('<figure class="viz" data-anim="flow"><svg viewBox="0 0 320 60" role="img" aria-label="X"><rect class="box" x="10" y="10" width="80" height="20"/></svg></figure>')))
  assert.match(missingEdge.map(p => p.msg).join('\n'), /requires at least one \.edge element/)

  // Bad data-beat in learn + in glossary
  const badBeat = validateCourse(baseCourse(baseLearn('<figure class="viz" data-anim="flow"><svg viewBox="0 0 320 60" role="img" aria-label="X"><path class="edge" data-beat="0" d="M10 20H100"/></svg></figure>')))
  assert.match(badBeat.map(p => p.msg).join('\n'), /data-beat="0".*positive integer/)

  const badGlossary = validateCourse(baseCourse(baseLearn('<p>Ok.</p>'), [['Node', '<figure class="viz" data-anim="bars"><svg viewBox="0 0 320 60" role="img" aria-label="X"></svg></figure>']]))
  assert.match(badGlossary.map(p => p.msg).join('\n'), /GLOSSARY|requires at least one \.fill/)

  // Disallowed on hotspot quiz
  const hot = validateCourse(baseCourse([
    { t: 'learn', h: 'A', body: '<p>One.</p>' },
    { t: 'learn', h: 'B', body: '<p>Two.</p>' },
    { t: 'hotspot', q: 'Tap one.<figure class="viz" data-anim="cells"><svg viewBox="0 0 320 60" role="img" aria-label="Cells"><rect class="box" data-id="a" x="10" y="10" width="40" height="30"/><rect class="box" data-id="b" x="60" y="10" width="40" height="30"/></svg></figure>', targets: ['a: first', 'b: second'], a: [0], hint: 'Pick a.', why: 'a is first.' },
  ]))
  assert.match(hot.map(p => p.msg).join('\n'), /hotspot visuals cannot use data-anim/)
})

test('all 8 animated visual illustration templates in references/visuals.md build, round-trip, selfcheck, replay, trace interactive arrows, and honour reduced motion', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const doc = read(SKILL, 'references/visuals.md')
  const figs = [...doc.matchAll(/```html\n(<figure class="viz" data-anim="([^"]+)">[\s\S]*?<\/figure>)\n```/g)].map(m => ({ preset: m[2], html: m[1] }))
  const foundPresets = figs.map(f => f.preset).sort()
  assert.deepEqual(foundPresets, Object.keys(ANIM_PRESETS).sort(), 'references/visuals.md must contain one animated template per ANIM_PRESETS entry')

  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Visual Templates',
    logoHtml: 'Visual <span>Templates</span>',
    heading: 'All 8 visual templates',
    subtitle: 'Animated illustrations.',
    storageKey: 'visual-templates-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Templates.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Templates | `references/visuals.md` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# First four visuals',
    'id: u1l1',
    'recap: Flow, sequence, architecture, and bar charts replay cleanly.',
    'covers: Templates',
    'terms:',
    '- Sequence diagram: Ordered message timeline showing arrows flowing left to right and back.',
    '',
    '## learn: Template flow',
    '<p>Follow the [[sequence|Sequence diagram]] and branching flow templates.</p>',
    figs[0].html,
    '',
    ...figs.slice(1, 4).flatMap(f => [`## learn: Template ${f.preset}`, f.html, '']),
    '## mcq',
    'q: Which template matches a [[sequence|Sequence diagram]] that animates message arrows between lifelines?',
    'o:',
    '- [x] `sequence`',
    '- [ ] `bars`',
    '- [ ] `layers`',
    'why: `sequence` traces messages from sender lifeline to receiver lifeline.',
    '',
    '# Next four visuals',
    'id: u1l2',
    'recap: Line charts, cells, layers, and trees replay cleanly.',
    'covers: Templates',
    '',
    ...figs.slice(4).flatMap(f => [`## learn: Template ${f.preset}`, f.html, '']),
    '## learn: Arithmetic carry trace',
    '```viz',
    JSON.stringify({
      type: 'arithmetic',
      caption: 'Carry arc animates right to left.',
      ariaLabel: 'Stacked addition 19 plus 4 with carry 1.',
      carries: '1 ',
      operands: ['19', '4'],
      op: '+',
      result: '23',
      steps: [
        { col: 0, note: 'Ones column writes `3` and carries `1`.' },
        { col: 1, note: 'Tens column adds carry `1` and `1` to get `2`.' },
      ],
    }, null, 2),
    '```',
    '',
    '## mcq',
    'q: Which template draws branches from root to leaves?',
    'o:',
    '- [x] `tree`',
    '- [ ] `cells`',
    '- [ ] `line`',
    'why: `tree` traverses nodes wave by wave from root to leaves.',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m, built.out)

  // Lossless init --from round-trip keeps every data-anim & data-beat
  const rtDir = join(root, 'rt')
  assert.equal(lessons(root, 'init', rtDir, '--from', 'course/index.html').code, 0)
  const rtMd = read(rtDir, 'lessons/u1.md')
  for (const p of Object.keys(ANIM_PRESETS)) {
    assert.ok(rtMd.includes(`data-anim="${p}"`), `round-trip kept data-anim="${p}"`)
  }
  assert.ok(rtMd.includes('data-beat="6"'), 'round-trip kept data-beat="6"')

  const sc = lessons(root, 'selfcheck', 'course')
  if (!sc.out.includes('highlight.js did not load')) {
    assert.equal(sc.code, 0, sc.out)
    assert.match(sc.out, /^Self-check PASS/)
    assert.doesNotMatch(sc.out, /^WARN:/m, sc.out)
  }

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    const combos = [
      { width: 1280, height: 860, mobile: false, scheme: 'light', fullSettle: true },
      { width: 1280, height: 860, mobile: false, scheme: 'dark', fullSettle: false },
      { width: 360, height: 640, mobile: true, scheme: 'light', fullSettle: false },
      { width: 360, height: 640, mobile: true, scheme: 'dark', fullSettle: true },
    ]
    for (const cfg of combos) {
      await send('Emulation.setDeviceMetricsOverride', { width: cfg.width, height: cfg.height, deviceScaleFactor: 1, mobile: cfg.mobile })
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: cfg.scheme }, { name: 'prefers-reduced-motion', value: 'no-preference' }] })
      await sleep(40)

      for (const [li, count] of [['u1l1', 4], ['u1l2', 4]]) {
        for (let ci = 0; ci < count; ci++) {
          await evalJs(`startLesson(${JSON.stringify(li)}, { restart: true }); L.pos = ${ci}; renderCard()`)
          await sleep(60)
          const during = await evalJs(`(() => {
            const fig = document.querySelector('.panel figure[data-anim]')
            const btn = fig?.querySelector('.viz-replay'), bsvg = btn?.querySelector('svg')
            const br = bsvg?.getBoundingClientRect()
            if (btn) btn.click()
            if (btn) btn.click()
            const active = !!fig?.querySelector('.viz-fx > *, .is-anim-dim, .is-anim-on') || (document.getAnimations?.().length > 0)
            return { preset: fig?.dataset.anim, state: fig?.dataset.animState, hasBtn: !!btn, svgW: br?.width ?? 0, svgH: br?.height ?? 0, active, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth }
          })()`)
          assert.equal(during.hasBtn, true, `${during.preset} missing Replay button`)
          assert.ok(during.svgW > 0 && during.svgW <= 16 && during.svgH <= 16, `${during.preset} bad Replay SVG size ${during.svgW}x${during.svgH}`)
          assert.equal(during.active, true, `${during.preset} showed no active animation cues`)
          assert.equal(during.overflow, false, `${during.preset} overflowed viewport ${cfg.width}x${cfg.height}`)

          if (cfg.fullSettle) {
            let settled = null
            for (let t = 0; t < 60; t++) {
              await sleep(80)
              settled = await evalJs(`(() => {
                const fig = document.querySelector('.panel figure[data-anim]'), svg = fig?.querySelector('svg')
                const sr = svg.getBoundingClientRect()
                const clipped = [...svg.querySelectorAll('text')].filter(el => {
                  const r = el.getBoundingClientRect()
                  return r.width > 0 && (r.left < sr.left - 2 || r.right > sr.right + 2 || r.top < sr.top - 2 || r.bottom > sr.bottom + 2)
                }).map(el => el.textContent.trim())
                return { state: fig?.dataset.animState, dim: fig?.querySelectorAll('.is-anim-dim').length ?? -1, on: fig?.querySelectorAll('.is-anim-on').length ?? -1, fx: fig?.querySelectorAll('.viz-fx > *').length ?? -1, clipped }
              })()`)
              if (settled.state === 'done') break
            }
            assert.equal(settled.state, 'done', `${during.preset} did not settle to done`)
            assert.equal(settled.dim, 0, `${during.preset} left .is-anim-dim elements after settle`)
            assert.equal(settled.on, 0, `${during.preset} left .is-anim-on elements after settle`)
            assert.equal(settled.fx, 0, `${during.preset} left .viz-fx overlays after settle`)
            assert.deepEqual(settled.clipped, [], `${during.preset} clipped SVG text at ${cfg.width}x${cfg.height}`)
          }
        }
      }
    }

    // Verify interactive arithmetic carry arc tracing & Replay steps button
    const arith = await evalJs(`(() => {
      startLesson('u1l2', { restart: true }); L.pos = 4; renderCard()
      const play = document.querySelector('[data-act="play"]'), next = document.querySelector('[data-act="next"]')
      next.click()
      const endLabel = play.getAttribute('aria-label')
      play.click()
      const replayActiveLabel = play.getAttribute('aria-label')
      const restarted = document.querySelector('.viz-scount').textContent
      const fxCount = document.querySelectorAll('.viz-fx-edge, .viz-fx-dot').length
      return { endLabel, replayActiveLabel, restarted, fxCount }
    })()`)
    assert.equal(arith.endLabel, 'Replay steps')
    assert.equal(arith.replayActiveLabel, 'Pause steps')
    assert.equal(arith.restarted, '1 / 2')
    assert.ok(arith.fxCount > 0, 'arithmetic should trace .arith-arc with .viz-fx')

    // Reduced-motion check: Replay button hidden, full static diagram shown immediately
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
    await sleep(40)
    await evalJs('startLesson("u1l1", { restart: true }); L.pos = 0; renderCard()')
    await sleep(60)
    const rm = await evalJs(`(() => {
      const fig = document.querySelector('.panel figure[data-anim]'), btn = fig?.querySelector('.viz-replay')
      return { state: fig?.dataset.animState, btnDisplay: btn ? getComputedStyle(btn).display : 'missing', dim: fig?.querySelectorAll('.is-anim-dim').length ?? -1, fx: fig?.querySelectorAll('.viz-fx > *').length ?? -1 }
    })()`)
    assert.equal(rm.state, 'reduced')
    assert.equal(rm.btnDisplay, 'none')
    assert.equal(rm.dim, 0)
    assert.equal(rm.fx, 0)
  })

  // Verify directional traceEdge FX & Replay button state on interactive template modes
  await withChrome(TEMPLATE, async ({ send, evalJs }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false })
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    const ix = await evalJs(`(() => {
      startLesson('u1l3', { restart: true }) // step
      const next = document.querySelector('[data-act="next"]'), play = document.querySelector('[data-act="play"]')
      next.click()
      const stepFx = document.querySelectorAll('.viz-fx-edge, .viz-fx-dot').length
      next.click() // last step (3/3)
      const replayLabelAtEnd = play.getAttribute('aria-label')
      play.click() // restarts from step 0 and plays
      const playAfterReplayClick = play.getAttribute('aria-label')
      const restartedStep = document.querySelector('.viz-scount').textContent

      L.pos = 1; renderCard() // inspect
      document.querySelector('[data-id="handlers"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))
      const inspectFx = document.querySelectorAll('.viz-fx-edge, .viz-fx-dot').length

      L.pos = 3; renderCard() // machine
      document.querySelector('[data-ev="fail"]').click()
      const machineHiEdges = document.querySelectorAll('.panel svg .edge.is-hi').length
      const machineFxDots = document.querySelectorAll('.viz-fx-dot').length
      const machineFx = document.querySelectorAll('.viz-fx-edge, .viz-fx-dot').length

      return { stepFx, replayLabelAtEnd, playAfterReplayClick, restartedStep, inspectFx, machineHiEdges, machineFxDots, machineFx }
    })()`)
    assert.ok(ix.stepFx > 0, 'step should trace active edge with .viz-fx')
    assert.equal(ix.replayLabelAtEnd, 'Replay steps')
    assert.equal(ix.playAfterReplayClick, 'Pause steps')
    assert.equal(ix.restartedStep, '1 / 3')
    assert.ok(ix.inspectFx > 0, 'inspect should trace related edge with .viz-fx')
    assert.equal(ix.machineHiEdges, 1, 'machine should highlight only the single fired transition edge')
    assert.equal(ix.machineFxDots, 1, 'machine should trace only the single fired transition dot')
    assert.ok(ix.machineFx > 0, 'machine should trace transition edge with .viz-fx')
  })
})

test('schema rejects bare <svg> outside <figure class="viz"> and ungrouped <rect data-id> targets in hotspot and inspect', () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)
  const cleanHtml = read(dir, 'index.html')
  const cleanMd = read(dir, 'lessons/u1.md')

  const badMdCases = [
    ['learn body', s => s.replace('<div class="tip">A highlighted tip.</div>', '<svg viewBox="0 0 120 40" role="img" aria-label="Bare"><rect class="box" x="10" y="5" width="100" height="30" rx="6"/></svg>'), /wrapped in <figure class="viz">/],
    ['hotspot q', s => s.replace('<figure class="viz"><svg viewBox="0 0 320 76"', '<svg viewBox="0 0 320 76"').replace('</svg></figure>', '</svg>'), /wrapped in <figure class="viz">/],
    ['mcq q', s => s.replace('q: Which [[card]]', 'q: <svg viewBox="0 0 120 40" role="img" aria-label="Bare"><rect class="box" x="10" y="5" width="100" height="30"/></svg> Which [[card]]'), /wrapped in <figure class="viz">/],
    ['terms glossary', s => s.replace("- Card: One screen of a lesson", "- Card: <svg viewBox=\"0 0 120 40\" role=\"img\" aria-label=\"Bare\"><rect class=\"box\" x=\"10\" y=\"5\" width=\"100\" height=\"30\"/></svg> One screen of a lesson"), /wrapped in <figure class="viz">/],
    ['recap', s => s.replace('recap: learn teaches;', 'recap: <svg viewBox="0 0 120 40" role="img" aria-label="Bare"><rect class="box" x="10" y="5" width="100" height="30"/></svg> learn teaches;'), /wrapped in <figure class="viz">/],
    ['flashcards', s => s.replace('- What does `learn` do compared to quiz cards? ::', '- What does `learn` do? <svg viewBox="0 0 120 40" role="img" aria-label="Bare"><rect class="box" x="10" y="5" width="100" height="30"/></svg> ::'), /wrapped in <figure class="viz">/],
    ['ungrouped hotspot', s => s.replace('<g data-id="c0"><rect class="box" x="40" y="8" width="48" height="40"/><text class="mono" x="64" y="28" dy=".35em" text-anchor="middle">\'a\'</text></g>', '<rect class="box" data-id="c0" x="40" y="8" width="48" height="40"/><text class="mono" x="64" y="28" dy=".35em" text-anchor="middle">\'a\'</text>'), /wrap the shape and its <text> in <g data-id="c0">/],
    ['ungrouped inspect', s => s.replace('<g data-id="router"><rect class="box" x="40" y="74" width="100" height="36" rx="8"/><text x="90" y="92" dy=".35em" text-anchor="middle">Router</text></g>', '<rect class="box" data-id="router" x="40" y="74" width="100" height="36" rx="8"/><text x="90" y="92" dy=".35em" text-anchor="middle">Router</text>'), /wrap the shape and its <text> in <g data-id="router">/],
  ]

  for (const [label, mutate, expected] of badMdCases) {
    const mutated = mutate(cleanMd)
    assert.notEqual(mutated, cleanMd, `fixture mutation changed source for ${label}`)
    writeFileSync(join(dir, 'lessons/u1.md'), mutated)
    const r = lessons(root, 'build', 'course')
    assert.equal(r.code, 1, `build must fail for ${label}`)
    assert.match(r.out, expected, `build error for ${label}`)
  }

  writeFileSync(join(root, 'syllabus.md'), read(dir, 'syllabus.md'))
  const barePage = cleanHtml.replace('<figure class=\\"viz\\"><svg viewBox=\\"0 0 320 76\\"', '<svg viewBox=\\"0 0 320 76\\"').replace('</svg></figure>', '</svg>')
  assert.notEqual(barePage, cleanHtml)
  writeFileSync(join(root, 'bare.html'), barePage)
  const bareChk = run(root, CHECK, 'bare.html')
  assert.equal(bareChk.code, 1)
  assert.match(bareChk.out, /wrapped in <figure class="viz">/)

  const ungroupedPage = cleanHtml.replace('<g data-id=\\"c0\\"><rect class=\\"box\\" x=\\"40\\" y=\\"8\\" width=\\"48\\" height=\\"40\\"/><text class=\\"mono\\" x=\\"64\\" y=\\"28\\" dy=\\".35em\\" text-anchor=\\"middle\\">\'a\'</text></g>', '<rect class=\\"box\\" data-id=\\"c0\\" x=\\"40\\" y=\\"8\\" width=\\"48\\" height=\\"40\\"/><text class=\\"mono\\" x=\\"64\\" y=\\"28\\" dy=\\".35em\\" text-anchor=\\"middle\\">\'a\'</text>')
  assert.notEqual(ungroupedPage, cleanHtml)
  writeFileSync(join(root, 'ungrouped.html'), ungroupedPage)
  const ungroupedChk = run(root, CHECK, 'ungrouped.html')
  assert.equal(ungroupedChk.code, 1)
  assert.match(ungroupedChk.out, /wrap the shape and its <text> in <g data-id="c0">/)
})

test('hotspot and inspect register real center label taps and style shape and text states in light and dark mode', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  await withChrome(TEMPLATE, async ({ send, evalJs }) => {
    for (const vp of [{ width: 400, height: 860, mobile: true }, { width: 1280, height: 860, mobile: false }]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile })
      for (const scheme of ['light', 'dark']) {
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
        await sleep(40)

        await evalJs('S = fresh(); startLesson("u1l3", { restart: true }); L.pos = 1; renderCard()')
        const inspectTarget = await evalJs(`(() => {
          const hits = [...document.querySelectorAll('.panel svg .viz-hit')]
          const centers = hits.map(el => {
            const bx = el.querySelector('.box') || el
            const r = bx.getBoundingClientRect()
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2
            const hit = document.elementFromPoint(cx, cy)
            return { id: el.dataset.id, ok: !!hit && (el === hit || el.contains(hit)), cx: Math.round(cx), cy: Math.round(cy) }
          })
          const handlersTxt = document.querySelector('[data-id="handlers"] text').getBoundingClientRect()
          return { centers, hx: Math.round(handlersTxt.left + handlersTxt.width / 2), hy: Math.round(handlersTxt.top + handlersTxt.height / 2) }
        })()`)
        assert.ok(inspectTarget.centers.every(c => c.ok), `inspect center hit blocked at ${vp.width}/${scheme}: ${JSON.stringify(inspectTarget.centers)}`)

        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: inspectTarget.hx, y: inspectTarget.hy, button: 'left', clickCount: 1 })
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: inspectTarget.hx, y: inspectTarget.hy, button: 'left', clickCount: 1 })
        await sleep(260)
        const inspectAfter = await evalJs(`(() => {
          const h = document.querySelector('[data-id="handlers"]')
          const b = document.querySelector('[data-id="browser"]')
          const bt = b.querySelector('text')
          return {
            title: document.querySelector('.viz-note-head b')?.textContent,
            hHi: h.classList.contains('is-hi'),
            bDim: b.classList.contains('is-dim'),
            bOpacity: parseFloat(getComputedStyle(b).opacity),
            btOpacity: parseFloat(getComputedStyle(bt).opacity),
          }
        })()`)
        assert.equal(inspectAfter.title, 'Handlers')
        assert.equal(inspectAfter.hHi, true)
        assert.equal(inspectAfter.bDim, true)
        assert.ok(inspectAfter.bOpacity >= 0.5 && inspectAfter.bOpacity < 0.7, `browser group should dim legibly (~0.58), got ${inspectAfter.bOpacity}`)

        await evalJs('L.pos = 4; renderCard()')
        const hotCenters = await evalJs(`(() => {
          const hits = [...document.querySelectorAll('.panel svg .viz-hit')]
          return hits.map(el => {
            const bx = el.querySelector('.box') || el
            bx.scrollIntoView({ block: 'center', inline: 'center' })
            const r = bx.getBoundingClientRect()
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2
            const hit = document.elementFromPoint(cx, cy)
            return { id: el.dataset.id, ok: !!hit && (el === hit || el.contains(hit)), cx: Math.round(cx), cy: Math.round(cy) }
          })
        })()`)
        assert.equal(hotCenters.length, 5)
        assert.ok(hotCenters.every(c => c.ok), `hotspot center hit blocked at ${vp.width}/${scheme}: ${JSON.stringify(hotCenters)}`)

        await evalJs("document.getElementById('hintbtn').click()")
        await sleep(260)
        const goneState = await evalJs(`(() => {
          const gone = document.querySelector('.panel svg .is-gone')
          return {
            goneId: gone?.dataset.id || '',
            goneOpacity: gone ? parseFloat(getComputedStyle(gone).opacity) : 1,
            goneEvents: gone ? getComputedStyle(gone).pointerEvents : '',
          }
        })()`)
        assert.ok(goneState.goneId, 'hint should dim one distractor target')
        assert.ok(goneState.goneOpacity < 0.5, `gone target opacity=${goneState.goneOpacity}`)
        assert.equal(goneState.goneEvents, 'none')

        const activeWrong = ['c0', 'c3', 'c4'].filter(id => id !== goneState.goneId)
        const [wrongId, neutralId] = activeWrong
        assert.ok(wrongId && neutralId, `expected two active distractors, got ${JSON.stringify(activeWrong)}`)

        const tapTargets = await evalJs(`(() => {
          const svg = document.querySelector('.panel svg')
          svg.scrollIntoView({ block: 'center', inline: 'center' })
          return ${JSON.stringify([wrongId, 'c1'])}.map(id => {
            const el = document.querySelector('.panel svg [data-id="' + id + '"]')
            const r = (el.querySelector('.box') || el).getBoundingClientRect()
            return { id, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }
          })
        })()`)
        for (const t of tapTargets) {
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: t.cx, y: t.cy, button: 'left', clickCount: 1 })
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: t.cx, y: t.cy, button: 'left', clickCount: 1 })
        }
        await sleep(260)

        const selState = await evalJs(`(() => {
          const gw = document.querySelector('[data-id="${wrongId}"]')
          const tw = gw.querySelector('text'), bw = gw.querySelector('.box')
          return {
            isSel: gw.classList.contains('is-sel'),
            boxFill: getComputedStyle(bw).fill,
            fontWeight: Number(getComputedStyle(tw).fontWeight),
          }
        })()`)
        assert.equal(selState.isSel, true)
        assert.notEqual(selState.boxFill, 'rgb(0, 0, 0)')
        assert.ok(selState.fontWeight >= 600, `selected label fontWeight=${selState.fontWeight}`)

        await evalJs(`(() => {
          document.getElementById('cta').click()
          if (L.phase === 'probe') document.getElementById('fb-reveal').click()
        })()`)
        await sleep(260)
        const gradedState = await evalJs(`(() => {
          const gw = document.querySelector('[data-id="${wrongId}"]')
          const g1 = document.querySelector('[data-id="c1"]')
          const g2 = document.querySelector('[data-id="c2"]')
          const gn = document.querySelector('[data-id="${neutralId}"]')
          const rootStyles = getComputedStyle(document.documentElement)
          return {
            wrongTextFill: getComputedStyle(gw.querySelector('text')).fill,
            wrongBoxFill: getComputedStyle(gw.querySelector('.box')).fill,
            rightTextFill: getComputedStyle(g1.querySelector('text')).fill,
            rightBoxFill: getComputedStyle(g1.querySelector('.box')).fill,
            missTextFill: getComputedStyle(g2.querySelector('text')).fill,
            neutralTextFill: getComputedStyle(gn.querySelector('text')).fill,
            okTextToken: rootStyles.getPropertyValue('--ok-text').trim(),
            badTextToken: rootStyles.getPropertyValue('--bad-text').trim(),
          }
        })()`)
        assert.notEqual(gradedState.wrongTextFill, gradedState.wrongBoxFill)
        assert.notEqual(gradedState.rightTextFill, gradedState.rightBoxFill)
        assert.notEqual(gradedState.wrongTextFill, gradedState.neutralTextFill)
        assert.notEqual(gradedState.rightTextFill, gradedState.neutralTextFill)
        assert.notEqual(gradedState.missTextFill, gradedState.neutralTextFill)
      }
    }
  })
})

test('buildMachineSvg self-loops and edge labels stay clear of boxes, edges, and viewBox across 2- to 5-state machines', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Machine Loops',
    logoHtml: 'Machine <span>Loops</span>',
    heading: 'State machine layouts',
    subtitle: 'Self-loops everywhere.',
    storageKey: 'machine-loops-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Machines.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Machines | `template.html` | |\n')
  const machineBlock = spec => ['```viz', JSON.stringify({ type: 'machine', ...spec }, null, 2), '```'].join('\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# State machines with self-loops',
    'id: u1l1',
    'recap: Every state machine [[self-loop]] stays legible without overlapping transitions.',
    'covers: Machines',
    'terms:',
    '- Self-loop: Transition whose source and destination state are the same.',
    '',
    '## learn: Two-state and three-state machines',
    '<p>Even a [[self-loop]] on a bottom state clears incoming transitions.</p>',
    machineBlock({
      caption: '2 states with self-loops.',
      ariaLabel: 'Two-state machine',
      initial: 'a',
      states: [{ id: 'a', label: 'Ready' }, { id: 'b', label: 'Busy' }],
      events: [{ id: 'go', label: 'go()' }, { id: 'tick', label: 'tick()' }, { id: 'done', label: 'done()' }],
      transitions: [
        { from: 'a', event: 'tick', to: 'a' },
        { from: 'a', event: 'go', to: 'b' },
        { from: 'b', event: 'tick', to: 'b' },
        { from: 'b', event: 'done', to: 'a' },
      ],
    }),
    machineBlock({
      caption: '3 states with bottom self-loop.',
      ariaLabel: 'Three-state machine',
      initial: 'a',
      states: [{ id: 'a', label: 'Init' }, { id: 'b', label: 'Check' }, { id: 'c', label: 'Active' }],
      events: [{ id: 'go', label: 'go()' }, { id: 'ping', label: 'ping()' }],
      transitions: [
        { from: 'a', event: 'go', to: 'b' },
        { from: 'a', event: 'ping', to: 'c' },
        { from: 'b', event: 'go', to: 'c' },
        { from: 'c', event: 'ping', to: 'c' },
      ],
    }),
    '',
    '## learn: Four-state machine with bottom-right self-loop',
    '<p>The bottom-right state keeps its [[self-loop]] below the state box.</p>',
    machineBlock({
      caption: '4 states with incoming vertical edge and self-loop on state 2.',
      ariaLabel: 'Four-state machine',
      initial: 's0',
      states: [{ id: 's0', label: 'Idle' }, { id: 's1', label: 'Fetch' }, { id: 's2', label: 'Retry' }, { id: 's3', label: 'Done' }],
      events: [{ id: 'go', label: 'go()' }, { id: 'retry', label: 'retry()' }, { id: 'ok', label: 'ok()' }],
      transitions: [
        { from: 's0', event: 'go', to: 's1' },
        { from: 's1', event: 'go', to: 's0' },
        { from: 's1', event: 'retry', to: 's2' },
        { from: 's2', event: 'retry', to: 's2' },
        { from: 's2', event: 'ok', to: 's3' },
        { from: 's3', event: 'ok', to: 's2' },
        { from: 's3', event: 'go', to: 's0' },
      ],
    }),
    '',
    '## learn: Five-state machine with center and corner self-loops',
    '<p>Center and corner self-loops stay clear of every branch.</p>',
    machineBlock({
      caption: '5 states with center self-loop.',
      ariaLabel: 'Five-state machine',
      initial: 's0',
      states: [{ id: 's0', label: 'Open' }, { id: 's1', label: 'Auth' }, { id: 's2', label: 'Queue' }, { id: 's3', label: 'Run' }, { id: 's4', label: 'Close' }],
      events: [{ id: 'ev1', label: 'step()' }, { id: 'ev2', label: 'hold()' }, { id: 'ev3', label: 'alt()' }],
      transitions: [
        { from: 's0', event: 'hold', to: 's0' },
        { from: 's0', event: 'ev1', to: 's1' },
        { from: 's1', event: 'ev1', to: 's0' },
        { from: 's1', event: 'ev2', to: 's2' },
        { from: 's2', event: 'hold', to: 's2' },
        { from: 's2', event: 'ev3', to: 's3' },
        { from: 's2', event: 'ev1', to: 's4' },
        { from: 's3', event: 'ev1', to: 's4' },
        { from: 's4', event: 'ev1', to: 's3' },
        { from: 's4', event: 'hold', to: 's4' },
      ].map(t => ({ ...t, event: t.event === 'hold' ? 'ev2' : t.event })),
    }),
    '',
    '## mcq',
    'q: Where does a bottom-row [[self-loop]] curve in a 4-state diagram?',
    'o:',
    '- [x] Below the state box',
    '- [ ] Across the center edge',
    '- [ ] Inside the box border',
    'why: Drawing bottom-row self-loops downward keeps incoming edges and labels unobstructed.',
    '',
  ].join('\n'))

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m, built.out)

  const sc = lessons(root, 'selfcheck', 'course')
  assert.equal(sc.code, 0, sc.out)
  assert.match(sc.out, /^Self-check PASS/)
  assert.match(sc.out, /Resume OK\./)
  assert.doesNotMatch(sc.out, /^FAIL:/m)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    const geom = await evalJs(`(() => {
      startLesson('u1l1'); L.pos = 1; renderCard()
      const svg = document.querySelector('.panel svg')
      const s2Box = svg.querySelector('[data-id="s2"] .box').getBBox()
      const texts = [...svg.querySelectorAll('text')].map(t => ({ text: t.textContent, b: t.getBBox() }))
      const selfLbl = texts.find(t => t.text === 'retry' && t.b.y > s2Box.y + s2Box.height)
      const edgeLbl = texts.find(t => t.text === 'retry' && t.b.y < s2Box.y)
      return { hasBelowSelfLoop: !!selfLbl, hasAboveEdge: !!edgeLbl, issues: auditSvgs(document.querySelector('.panel')) }
    })()`)
    assert.equal(geom.hasBelowSelfLoop, true)
    assert.equal(geom.hasAboveEdge, true)
    assert.deepEqual(geom.issues, [])
  })
})

test('selfcheck catches bare <svg>, ungrouped targets, and SVG overflow/overlap across switch tabs, glossary, and flashcards at 400px and 1280px', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Audit Repro',
    logoHtml: 'Audit <span>Repro</span>',
    heading: 'SVG checks',
    subtitle: 'All surfaces.',
    storageKey: 'audit-repro-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Checks.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Checks | `template.html` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Clean baseline',
    'id: u1l1',
    'recap: Diagrams on every surface follow `.viz` rules.',
    'covers: Checks',
    'terms:',
    '- Node: One component box inside a diagram.',
    '  <figure class="viz"><svg viewBox="0 0 320 44" role="img" aria-label="Single node"><g data-id="gnode"><rect class="box" x="100" y="6" width="120" height="32" rx="8"/><text x="160" y="22" dy=".35em" text-anchor="middle">Node</text></g></svg></figure>',
    'flashcards:',
    '- What wraps every diagram? :: <figure class="viz"><svg viewBox="0 0 320 44" role="img" aria-label="Card diagram"><rect class="box" x="100" y="6" width="120" height="32" rx="8"/><text x="160" y="22" dy=".35em" text-anchor="middle">Box</text></svg></figure>',
    '',
    '## learn: Inspect and switch',
    '<p>Inspect each [[node]] and switch tabs.</p>',
    '```viz',
    JSON.stringify({
      type: 'inspect',
      initial: 'a',
      items: {
        a: { title: 'Alpha', detail: 'First node.' },
        b: { title: 'Beta', detail: 'Second node.' },
      },
    }),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Alpha and Beta"><g data-id="a"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Alpha</text></g><g data-id="b"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Beta</text></g></svg>',
    '```',
    '```viz',
    JSON.stringify({
      type: 'switch',
      views: [
        { label: 'Short', note: 'Fits box.', text: { lbl: 'Fit' } },
        { label: 'Wide', note: 'Second view.', text: { lbl: 'Short2' } },
      ],
    }),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Switchable box"><rect class="box" x="120" y="12" width="80" height="36" rx="8"/><text data-id="lbl" x="160" y="30" dy=".35em" text-anchor="middle">Fit</text></svg>',
    '```',
    '',
    '## hotspot',
    'q: Tap the Alpha box.',
    '<figure class="viz"><svg viewBox="0 0 320 60" role="img" aria-label="Alpha or Beta"><g data-id="ha"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Alpha</text></g><g data-id="hb"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Beta</text></g></svg></figure>',
    'targets:',
    '- [x] ha: Alpha',
    '- [ ] hb: Beta',
    'hint: Pick the left box.',
    'why: Alpha sits on the left.',
    '',
    '## mcq',
    'q: Which class styles a [[node]] diagram?',
    'o:',
    '- [x] `.viz`',
    '- [ ] `.card`',
    'hint: Look at the wrapper class.',
    'why: `.viz` scopes every diagram rule.',
    '',
  ].join('\n'))

  assert.equal(lessons(root, 'build', 'course').code, 0)
  const cleanHtml = read(dir, 'index.html')
  const cleanSc = await selfcheck(join(dir, 'index.html'))
  assert.match(cleanSc.report, /^Self-check PASS/, cleanSc.report)
  assert.deepEqual(cleanSc.desktop, [])

  const writeMutated = (name, fn) => {
    const out = fn(cleanHtml)
    assert.notEqual(out, cleanHtml, `mutation changed html for ${name}`)
    const p = join(root, `${name}.html`)
    writeFileSync(p, out)
    return p
  }

  const barePage = writeMutated('bare-svg', h =>
    h.replace('<figure class=\\"viz\\"><svg viewBox=\\"0 0 320 60\\" role=\\"img\\" aria-label=\\"Alpha or Beta\\">', '<svg viewBox=\\"0 0 320 60\\" role=\\"img\\" aria-label=\\"Alpha or Beta\\"><path class=\\"edge\\" d=\\"M120 30H198\\"/>')
      .replace('</svg></figure>', '</svg>')
  )
  const bareRes = await selfcheck(barePage)
  assert.match(bareRes.report, /Self-check FAIL/)
  assert.match(bareRes.report, /not inside <figure class="viz">/)
  assert.match(bareRes.report, /black fill/)
  assert.match(bareRes.report, /non-none fill/)
  assert.ok(bareRes.desktop.some(s => /not inside <figure class="viz">/.test(s)), JSON.stringify(bareRes.desktop))
  assert.ok(bareRes.desktop.some(s => /black fill/.test(s)), JSON.stringify(bareRes.desktop))

  const blockedPage = writeMutated('blocked-hit', h =>
    h.replace('<g data-id=\\"ha\\"><rect class=\\"box\\" x=\\"20\\" y=\\"12\\" width=\\"100\\" height=\\"36\\" rx=\\"8\\"/><text x=\\"70\\" y=\\"30\\" dy=\\".35em\\" text-anchor=\\"middle\\">Alpha</text></g>', '<rect class=\\"box\\" data-id=\\"ha\\" x=\\"20\\" y=\\"12\\" width=\\"100\\" height=\\"36\\" rx=\\"8\\"/><text x=\\"70\\" y=\\"30\\" dy=\\".35em\\" text-anchor=\\"middle\\">Alpha</text>')
  )
  const blockedRes = await selfcheck(blockedPage)
  assert.match(blockedRes.report, /center tap is blocked by text/)
  assert.match(blockedRes.report, /outside <g data-id>/)
  assert.ok(blockedRes.desktop.some(s => /center tap is blocked by text/.test(s)), JSON.stringify(blockedRes.desktop))

  const pointerNonePage = writeMutated('pointer-none-inspect', h =>
    h.replace('<g data-id=\\"a\\"><rect class=\\"box\\" x=\\"20\\" y=\\"12\\" width=\\"100\\" height=\\"36\\" rx=\\"8\\"/><text x=\\"70\\" y=\\"30\\" dy=\\".35em\\" text-anchor=\\"middle\\">Alpha</text></g>', '<rect class=\\"box\\" data-id=\\"a\\" x=\\"20\\" y=\\"12\\" width=\\"100\\" height=\\"36\\" rx=\\"8\\"/><text x=\\"70\\" y=\\"30\\" dy=\\".35em\\" text-anchor=\\"middle\\" pointer-events=\\"none\\">Alpha</text>')
  )
  const pointerNoneRes = await selfcheck(pointerNonePage)
  assert.match(pointerNoneRes.report, /outside <g data-id>/)
  assert.ok(pointerNoneRes.desktop.some(s => /outside <g data-id>/.test(s)), JSON.stringify(pointerNoneRes.desktop))

  const geomPage = writeMutated('geom-bugs', h =>
    h.replace('Short2', 'TextFarWiderThanEightyUnitsBox')
      .replace('x=\\"160\\" y=\\"22\\" dy=\\".35em\\" text-anchor=\\"middle\\">Node</text>', 'x=\\"318\\" y=\\"22\\" dy=\\".35em\\" text-anchor=\\"start\\">ClippedRightEdgeText</text>')
      .replace('Box</text>', 'LineOne</text><text x=\\"160\\" y=\\"23\\" dy=\\".35em\\" text-anchor=\\"middle\\">LineTwo</text>')
  )
  const geomRes = await selfcheck(geomPage)
  assert.match(geomRes.report, /overflows its enclosing \.box/)
  assert.match(geomRes.report, /overflows viewBox/)
  assert.match(geomRes.report, /overlap/)
  assert.ok(geomRes.desktop.some(s => /overflows its enclosing \.box/.test(s)), JSON.stringify(geomRes.desktop))
  assert.ok(geomRes.desktop.some(s => /overflows viewBox/.test(s)), JSON.stringify(geomRes.desktop))
  assert.ok(geomRes.desktop.some(s => /overlap/.test(s)), JSON.stringify(geomRes.desktop))
})

test('every example in references/lessons.md and Step/Inspect templates in references/visuals.md pass selfcheck', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const extractMd = doc => {
    const lines = doc.split('\n'), blocks = []
    for (let i = 0; i < lines.length; i++) {
      const m = /^(`{3,})(\w*)$/.exec(lines[i])
      if (!m) continue
      const end = lines.indexOf(m[1], i + 1)
      blocks.push({ info: m[2], text: lines.slice(i + 1, end).join('\n') })
      i = end
    }
    return blocks
  }
  const lessonsBlocks = extractMd(read(SKILL, 'references/lessons.md'))
  const md = lessonsBlocks.filter(b => b.info === 'md').map(b => b.text)
  const visualsMdBlocks = extractMd(read(SKILL, 'references/visuals.md')).filter(b => b.info === 'md').map(b => b.text)
  const stepAndInspect = ['"type": "step"', '"type": "inspect"', '"kind": "custom"'].map(t => {
    const b = visualsMdBlocks.find(x => x.includes(t))
    assert.ok(b, `missing visuals.md example for ${t}`)
    return b
  })
  const root = tmp(), dir = join(root, 'docs')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  const course = JSON.parse(lessonsBlocks.find(b => b.info === 'json').text)
  gitRepo(join(dir, course.repo), ['src/server.ts'])
  course.units[0].lessons.push('u1l3', 'u1l4')
  writeFileSync(join(dir, 'course.json'), JSON.stringify(course))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| HTTP routing | `src/` | |\n| Request lifecycle | `src/` | |\n| Caching | `src/` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), md.find(t => t.startsWith('# ')))
  const examples = md.filter(t => t.startsWith('## '))
  const half = Math.ceil(examples.length / 2)
  const lesson = (id, cards) => [`# Cards from ${id}`, `id: ${id}`, 'recap: Card examples.', 'covers: Caching', '', ...cards].join('\n')
  writeFileSync(join(dir, 'lessons/u2.md'), [
    lesson('u1l3', [...examples.slice(0, half), `## learn: Visuals step and inspect\n${stepAndInspect.join('\n')}`]),
    lesson('u1l4', examples.slice(half)),
  ].join('\n'))
  const built = lessons(root, 'build', 'docs')
  assert.equal(built.code, 0, built.out)
  const sc = lessons(root, 'selfcheck', 'docs')
  if (!sc.out.includes('highlight.js did not load')) {
    assert.equal(sc.code, 0, sc.out)
    assert.match(sc.out, /^Self-check PASS/)
    assert.match(sc.out, /Resume OK\./)
  }
})

function makePlaygroundCourse(dir, { playgroundsMd, extraLessonBody = '', terms = '- Bit: A single binary digit, either `0` or `1`.' } = {}) {
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Playground Suite',
    logoHtml: 'Playground <span>Suite</span>',
    heading: 'Play and verify',
    subtitle: 'Interactive experiments.',
    storageKey: 'pg-suite-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Foundations', blurb: 'Core concepts.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Core | `template.html` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Foundations',
    'id: u1l1',
    'recap: Every [[bit]] combines in gates or arithmetic.',
    'covers: Core',
    'terms:',
    terms,
    '',
    '## learn: Explore a [[bit]]',
    '<p>Toggle values and verify the outcome.</p>',
    extraLessonBody,
    '',
    '## mcq',
    'q: What values can a [[bit]] hold?',
    'o:',
    '- [x] `0` or `1`',
    '- [ ] `1` or `2`',
    '- [ ] `-1` or `2`',
    'hint: Binary means base 2.',
    'why: Base-2 digits are `0` and `1`.',
    '',
    '## type',
    'q: How many possible states does a single [[bit]] have?',
    'expect: Exact number (one digit)',
    'accept:',
    '- 2',
    '- two',
    'hint:',
    '- Count the digits a single binary digit can hold.',
    '- There are `0` and `1`: two choices in total.',
    'why: A single [[bit]] holds `0` or `1`, so two states.',
    '',
  ].join('\n'))
  if (playgroundsMd !== undefined) writeFileSync(join(dir, 'playgrounds.md'), playgroundsMd)
}

const ALL_KINDS_PLAYGROUNDS_MD = [
  '# Math Lab',
  'id: pg-math',
  'unit: u1',
  'summary: Test custom addition, subtraction, and multiplication.',
  '',
  '```playground',
  JSON.stringify({
    kind: 'arithmetic',
    ops: ['+', '-', '*'],
    bases: [10, 2],
    defaultBase: 10,
    maxDigits: 4,
    initial: { a: '168', b: '57', op: '+', base: 10 },
    presets: [
      { label: 'Carry', a: '168', b: '57', op: '+', base: 10 },
      { label: 'Borrow', a: '52', b: '17', op: '-', base: 10 },
      { label: 'Multiply', a: '23', b: '14', op: '*', base: 10 },
    ],
  }, null, 2),
  '```',
  '',
  '# Half Adder Lab',
  'id: pg-half',
  'unit: u1',
  'summary: Build a half adder producing `SUM` and `CARRY`.',
  '',
  '```playground',
  JSON.stringify({
    kind: 'logic',
    inputs: ['A', 'B'],
    outputs: ['SUM', 'CARRY'],
    gates: ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR'],
    maxGates: 6,
    initial: {
      gates: [{ id: 'g1', type: 'XOR', inputs: ['A', 'B'] }],
      outputs: { SUM: 'g1', CARRY: null },
    },
    goals: [
      {
        id: 'ha',
        label: 'Half adder',
        prompt: 'Produce `SUM` (`A ^ B`) and `CARRY` (`A & B`) from [[bit]] inputs.',
        expr: { SUM: '(A && !B) || (!A && B)', CARRY: 'A && B' },
      },
    ],
  }, null, 2),
  '```',
  '',
  '# Area Lab',
  'id: pg-formula',
  'unit: u1',
  'summary: Pick dimensions and verify the rectangle area.',
  '',
  '```playground',
  JSON.stringify({
    kind: 'formula',
    inputs: [
      { id: 'w', label: 'Width', kind: 'number', min: 10, max: 100, step: 1, value: 12, unit: 'm' },
      { id: 'h', label: 'Height', kind: 'stepper', min: 2, max: 20, step: 1, value: 4, unit: 'm' },
      { id: 'pad', label: 'Border', kind: 'range', min: 0, max: 5, step: 1, value: 1, unit: 'm' },
      { id: 'dbl', label: 'Double', kind: 'toggle', value: false },
    ],
    question: 'Compute effective area: width {w}, height {h}, border {pad}, doubled={dbl}.',
    answer: { expr: '(w + pad) * h * (dbl ? 2 : 1)', format: 'integer', label: 'Area', unit: 'm^2' },
    explain: [
      { label: 'Adjusted width', expr: 'w + pad' },
      { label: 'Result', expr: '(w + pad) * h * (dbl ? 2 : 1)' },
    ],
    presets: [
      { label: 'Standard', values: { w: 12, h: 4, pad: 1, dbl: false } },
    ],
  }, null, 2),
  '```',
  '',
  '# Custom Parity Lab',
  'id: pg-custom',
  'summary: Toggle `A` and verify parity.',
  '',
  '```playground',
  JSON.stringify({ kind: 'custom', ariaLabel: 'Parity checker' }),
  '---',
  '<svg viewBox="0 0 320 52" role="img" aria-label="Parity readout"><rect class="box hi" x="40" y="8" width="240" height="36" rx="8"/><text id="p-txt" x="160" y="26" dy=".35em" text-anchor="middle">val = 2</text></svg>',
  '---',
  'const st = ctx.controls.stepper("Value", { min: 0, max: 8, step: 1, value: 2 }, v => {',
  '  const t = ctx.svg.querySelector("#p-txt");',
  '  if (t) t.textContent = "val = " + v;',
  '});',
  'ctx.controls.button("Check even", () => {',
  '  const v = st.get();',
  '  ctx.setResult({ ok: v % 2 === 0, title: v % 2 === 0 ? "Even!" : "Odd", detail: "Value is " + v + "." });',
  '});',
  'ctx.setNote("<p>Set an even number and check.</p>");',
  '```',
  '',
].join('\n')

test('playgrounds: build, check, init --from round-trip for all 4 kinds and inline viz, omission, and reference example', async () => {
  const root = tmp(), dir = join(root, 'course')
  const inlineViz = [
    '```viz',
    JSON.stringify({
      type: 'playground',
      kind: 'arithmetic',
      ops: ['+'],
      bases: [10],
      maxDigits: 3,
      initial: { a: '19', b: '24', op: '+', base: 10 },
    }),
    '---',
    'Try an inline addition problem inside the learn card.',
    '```',
  ].join('\n')
  makePlaygroundCourse(dir, { playgroundsMd: ALL_KINDS_PLAYGROUNDS_MD, extraLessonBody: inlineViz })

  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  assert.match(built.out, /4 playgrounds/)
  assert.doesNotMatch(built.out, /^WARN:/m, built.out)

  const checked = run(root, CHECK, 'course/index.html')
  assert.equal(checked.code, 0, checked.out)
  assert.match(checked.out, /, 4 playgrounds\n/)

  const orig = pageData(join(dir, 'index.html'))
  assert.equal(orig.PLAYGROUNDS.length, 4)

  const reinit = lessons(root, 'init', 'roundtrip', '--from', 'course/index.html')
  assert.equal(reinit.code, 0, reinit.out)
  assert.ok(existsSync(join(root, 'roundtrip/playgrounds.md')))
  const rebuilt = lessons(root, 'build', 'roundtrip')
  assert.equal(rebuilt.code, 0, rebuilt.out)
  const rt = pageData(join(root, 'roundtrip/index.html'))
  assert.deepEqual(rt.PLAYGROUNDS, orig.PLAYGROUNDS)
  assert.deepEqual(rt.UNITS, orig.UNITS)

  const bareDir = join(root, 'no-pg')
  makePlaygroundCourse(bareDir)
  const bareBuilt = lessons(root, 'build', 'no-pg')
  assert.equal(bareBuilt.code, 0, bareBuilt.out)
  assert.doesNotMatch(bareBuilt.out, /playground/)
  const bareChecked = run(root, CHECK, 'no-pg/index.html')
  assert.equal(bareChecked.code, 0, bareChecked.out)
  assert.doesNotMatch(bareChecked.out, /playground/)
  assert.deepEqual(pageData(join(bareDir, 'index.html')).PLAYGROUNDS ?? [], [])
  if (CHROME) {
    await withChrome(join(bareDir, 'index.html'), async ({ evalJs }) => {
      const emptyPg = await evalJs(`(() => {
        const btn = document.querySelector('[data-nav="playground"]')
        const emptyAttr = btn?.dataset.empty
        btn?.click()
        return { emptyAttr, heading: document.querySelector('.done h2')?.textContent, hasFig: !!document.getElementById('pg-fig') }
      })()`)
      assert.equal(emptyPg.emptyAttr, 'true')
      assert.equal(emptyPg.heading, 'No playgrounds in this course')
      assert.equal(emptyPg.hasFig, false)
    })
  }

  const refDoc = read(SKILL, 'references/lessons.md')
  const blocks = []
  const lines = refDoc.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{4})(\w*)$/.exec(lines[i])
    if (!m) continue
    const end = lines.indexOf(m[1], i + 1)
    blocks.push({ info: m[2], text: lines.slice(i + 1, end).join('\n') })
    i = end
  }
  const refPg = blocks.find(b => b.info === 'md' && b.text.includes('# Addition lab'))?.text
  assert.ok(refPg, 'references/lessons.md contains Addition lab playground example')
  const refDir = join(root, 'ref-pg')
  makePlaygroundCourse(refDir, { playgroundsMd: refPg })
  const refBuilt = lessons(root, 'build', 'ref-pg')
  assert.equal(refBuilt.code, 0, refBuilt.out)
  if (CHROME) {
    const sc = lessons(root, 'selfcheck', 'ref-pg')
    if (!sc.out.includes('highlight.js did not load')) {
      assert.equal(sc.code, 0, sc.out)
      assert.match(sc.out, /^Self-check PASS/)
      assert.match(sc.out, /Resume OK\./)
    }
  }
})

test('playground schema validation rejects malformed specs, cycles, bad vars/terms, and broken scripts', () => {
  const baseData = pageData(TEMPLATE)
  const cloneBase = () => ({
    COURSE: structuredClone(baseData.COURSE),
    UNITS: structuredClone(baseData.UNITS),
    GLOSSARY: structuredClone(baseData.GLOSSARY),
    PLAYGROUNDS: [],
  })
  const checkPg = pg => {
    const d = cloneBase()
    d.PLAYGROUNDS = Array.isArray(pg) ? pg : [pg]
    return validateCourse(d).filter(p => p.playground || p.scope === 'PLAYGROUNDS').map(p => p.msg)
  }

  assert.ok(checkPg({ id: 'x', title: 'Bad kind', summary: 'S', spec: { kind: 'bogus' } }).some(m => /kind must be arithmetic, logic, formula, or custom/.test(m)))
  assert.ok(checkPg({ id: '', title: 'No id', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'] } }).some(m => /missing or invalid id/.test(m)))
  assert.ok(checkPg([
    { id: 'dup', title: 'A', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'] } },
    { id: 'dup', title: 'B', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'] } },
  ]).some(m => /duplicate playground id "dup"/.test(m)))
  assert.ok(checkPg({ id: 'u', title: 'Bad unit', unit: 'u99', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'] } }).some(m => /unit "u99" matches no unit id/.test(m)))
  assert.ok(checkPg({ id: 'tm', title: 'Term', summary: 'Missing <span class="g-term" data-term="MissingTerm">MissingTerm</span> here.', spec: { kind: 'arithmetic', ops: ['+'] } }).some(m => /"MissingTerm"/.test(m)))

  assert.ok(checkPg({ id: 'a1', title: 'Op', summary: 'S', spec: { kind: 'arithmetic', ops: ['/'] } }).some(m => /must be "\+", "-", or "\*"/.test(m)))
  assert.ok(checkPg({ id: 'a2', title: 'Base', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'], bases: [3] } }).some(m => /base 3 must be 2, 8, 10, or 16/.test(m)))
  assert.ok(checkPg({ id: 'a3', title: 'Def', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'], bases: [10], defaultBase: 2 } }).some(m => /defaultBase 2 must be listed in bases/.test(m)))
  assert.ok(checkPg({ id: 'a4', title: 'Digits', summary: 'S', spec: { kind: 'arithmetic', ops: ['+'], bases: [2], initial: { a: '8', b: '1', op: '+', base: 2 } } }).some(m => /initial\.a must be/.test(m)))
  assert.ok(checkPg({ id: 'a5', title: 'Sub', summary: 'S', spec: { kind: 'arithmetic', ops: ['-'], initial: { a: '12', b: '45', op: '-' } } }).some(m => /a >= b/.test(m)))
  assert.ok(checkPg({ id: 'a6', title: 'Svg', summary: 'S', svg: '<svg viewBox="0 0 320 40"></svg>', spec: { kind: 'arithmetic', ops: ['+'] } }).some(m => /remove the inline <svg>/.test(m)))

  const validLogic = () => ({
    kind: 'logic',
    inputs: ['A', 'B'],
    outputs: ['OUT'],
    gates: ['AND', 'NOT'],
    initial: { gates: [{ id: 'g1', type: 'AND', inputs: ['A', 'B'] }], outputs: { OUT: 'g1' } },
    goals: [{ id: 'g', label: 'Goal', prompt: 'Match.', expr: { OUT: 'A && B' } }],
  })
  const lGate = validLogic(); lGate.gates.push('FOO')
  assert.ok(checkPg({ id: 'l1', title: 'L1', summary: 'S', spec: lGate }).some(m => /unknown gate type "FOO"/.test(m)))
  const lCycle = validLogic(); lCycle.initial.gates = [{ id: 'g1', type: 'NOT', inputs: ['g2'] }, { id: 'g2', type: 'NOT', inputs: ['g1'] }]
  assert.ok(checkPg({ id: 'l2', title: 'L2', summary: 'S', spec: lCycle }).some(m => /feedback cycle/.test(m)))
  const lArity = validLogic(); lArity.initial.gates = [{ id: 'g1', type: 'NOT', inputs: ['A', 'B'] }]
  assert.ok(checkPg({ id: 'l3', title: 'L3', summary: 'S', spec: lArity }).some(m => /needs 1 input/.test(m)))
  const lOut = validLogic(); lOut.initial.outputs.OUT = 'g99'
  assert.ok(checkPg({ id: 'l4', title: 'L4', summary: 'S', spec: lOut }).some(m => /"g99" matches no input pin or gate id/.test(m)))
  const lGoalVar = validLogic(); lGoalVar.goals[0].expr.OUT = 'A && C'
  assert.ok(checkPg({ id: 'l5', title: 'L5', summary: 'S', spec: lGoalVar }).some(m => /C/.test(m)))
  const lGoalPrompt = validLogic(); lGoalPrompt.goals[0].prompt = 'Use <span class="g-term" data-term="UnknownTerm">UnknownTerm</span>.'
  assert.ok(checkPg({ id: 'l6', title: 'L6', summary: 'S', spec: lGoalPrompt }).some(m => /"UnknownTerm"/.test(m)))
  const lAllowed = validLogic(); lAllowed.goals[0].allowedGates = ['XOR']
  assert.ok(checkPg({ id: 'l7', title: 'L7', summary: 'S', spec: lAllowed }).some(m => /allowedGates "XOR" is not in gates/.test(m)))

  const validFormula = () => ({
    kind: 'formula',
    inputs: [{ id: 'x', label: 'X', kind: 'stepper', min: 1, max: 10, value: 3 }],
    question: 'Double {x}',
    answer: { expr: 'x * 2', format: 'integer' },
  })
  const fQ = validFormula(); fQ.question = 'Double {nope}'
  assert.ok(checkPg({ id: 'f1', title: 'F1', summary: 'S', spec: fQ }).some(m => /"\{nope\}" matches no input id/.test(m)))
  const fE = validFormula(); fE.answer.expr = 'y * 2'
  assert.ok(checkPg({ id: 'f2', title: 'F2', summary: 'S', spec: fE }).some(m => /y/.test(m)))
  const fP = validFormula(); fP.presets = [{ label: 'High', values: { x: 99 } }]
  assert.ok(checkPg({ id: 'f3', title: 'F3', summary: 'S', spec: fP }).some(m => /outside 1\.\.10/.test(m)))

  assert.ok(checkPg({ id: 'c1', title: 'C1', summary: 'S', spec: { kind: 'custom', script: 'if (' } }).some(m => /script syntax error/.test(m)))
  assert.ok(checkPg({ id: 'c2', title: 'C2', summary: 'S', spec: { kind: 'custom', script: '' } }).some(m => /requires a non-empty script/.test(m)))
  assert.ok(checkPg({ id: 'c3', title: 'C3', summary: 'S', svg: '<svg viewBox="0 0 320 40"><rect x="1" y="1" width="10" height="10"/></svg>', spec: { kind: 'custom', script: 'ctx.setResult({ok:true})' } }).some(m => /role="img"|box/.test(m)))

  const root = tmp(), dir = join(root, 'bad-pg')
  makePlaygroundCourse(dir, { playgroundsMd: '# Broken\nid: pg-bad\nsummary: Missing [[MissingTerm]]\n\n```playground\n{ "kind": "unknown" }\n```\n' })
  const r = lessons(root, 'check', 'bad-pg')
  assert.equal(r.code, 1)
  assert.match(r.out, /kind must be arithmetic, logic, formula, or custom/)
  assert.match(r.out, /unknown glossary term "MissingTerm"/)
})

test('arithmetic playground in Chrome: custom problem, carry diagnostic, solution reveal, binary mode, borrow, multiplication, Random, and invalid digits', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const root = tmp(), dir = join(root, 'course')
  makePlaygroundCourse(dir, { playgroundsMd: ALL_KINDS_PLAYGROUNDS_MD })
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    const out = await evalJs(`(() => {
      document.querySelector('[data-nav="playground"]').click()
      const openedState = !!history.state?.playground && !!document.getElementById('pg-fig')
      document.getElementById('pg-quit').click()
      return { openedState }
    })()`)
    assert.equal(out.openedState, true)
    await sleep(80)
    const homeAfterQuit = await evalJs(`({
      backHome: document.querySelector('[data-nav="learn"]')?.getAttribute('aria-current') === 'page',
      hasDone: Object.keys(S.done).length === 0,
    })`)
    assert.equal(homeAfterQuit.backHome, true)
    assert.equal(homeAfterQuit.hasDone, true)

    await evalJs("document.querySelector('[data-nav=\"playground\"]').click()")

    const setInput = (sel, val) => `(() => {
      const el = document.querySelector(${JSON.stringify(sel)})
      el.value = ${JSON.stringify(val)}
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })()`

    await evalJs(setInput('[data-pg-a]', '168'))
    await evalJs(setInput('[data-pg-b]', '57'))
    const stackedText = await evalJs("document.querySelector('#pg-fig svg').textContent")
    assert.match(stackedText, /168/)
    assert.match(stackedText, /57/)
    assert.match(stackedText, /\?/)

    await evalJs(setInput('[data-pg-ans]', '215'))
    await evalJs("document.querySelector('[data-pg-act=\"check\"]').click()")
    const wrongVerdict = await evalJs(`({
      cls: document.querySelector('.pg-verdict').className,
      txt: document.querySelector('.pg-verdict').textContent,
    })`)
    assert.match(wrongVerdict.cls, /is-no/)
    assert.match(wrongVerdict.txt, /carry|tens/i)

    await evalJs("document.querySelector('[data-pg-act=\"reveal\"]').click()")
    const revealedSvg = await evalJs("document.querySelector('#pg-fig svg').textContent")
    assert.match(revealedSvg, /225/)
    assert.match(revealedSvg, /1/)

    await evalJs(setInput('[data-pg-ans]', '225'))
    await evalJs("document.querySelector('[data-pg-act=\"check\"]').click()")
    assert.match(await evalJs("document.querySelector('.pg-verdict').className"), /is-ok/)

    await evalJs("document.querySelector('[data-pg-base=\"2\"]').click()")
    await evalJs(setInput('[data-pg-a]', '1011'))
    await evalJs(setInput('[data-pg-b]', '0110'))
    await evalJs(setInput('[data-pg-ans]', '10001'))
    await evalJs("document.querySelector('[data-pg-act=\"check\"]').click()")
    const binOk = await evalJs(`({
      cls: document.querySelector('.pg-verdict').className,
      txt: document.querySelector('.pg-verdict').textContent,
    })`)
    assert.match(binOk.cls, /is-ok/)
    assert.match(binOk.txt, /17/)

    await evalJs(setInput('[data-pg-a]', '2'))
    await evalJs("document.querySelector('[data-pg-act=\"check\"]').click()")
    assert.match(await evalJs("document.querySelector('.pg-verdict').className"), /is-warn/)

    await evalJs("document.querySelector('[data-pg-base=\"10\"]').click()")
    await evalJs("document.querySelector('[data-pg-op=\"-\"]').click()")
    await evalJs(setInput('[data-pg-a]', '52'))
    await evalJs(setInput('[data-pg-b]', '17'))
    await evalJs(setInput('[data-pg-ans]', '35'))
    await evalJs("document.querySelector('[data-pg-act=\"check\"]').click()")
    assert.match(await evalJs("document.querySelector('.pg-verdict').className"), /is-ok/)
    assert.match(await evalJs("document.querySelector('#pg-fig svg').textContent"), /35/)

    await evalJs("document.querySelector('[data-pg-op=\"*\"]').click()")
    await evalJs(setInput('[data-pg-a]', '23'))
    await evalJs(setInput('[data-pg-b]', '14'))
    await evalJs(setInput('[data-pg-ans]', '322'))
    await evalJs("document.querySelector('[data-pg-act=\"check\"]').click()")
    const mulSvg = await evalJs("document.querySelector('#pg-fig svg').textContent")
    assert.match(await evalJs("document.querySelector('.pg-verdict').className"), /is-ok/)
    assert.match(mulSvg, /92/)
    assert.match(mulSvg, /322/)

    await evalJs("document.querySelector('[data-pg-act=\"random\"]').click()")
    const afterRand = await evalJs(`({
      a: document.querySelector('[data-pg-a]').value,
      b: document.querySelector('[data-pg-b]').value,
      verdictHidden: document.querySelector('.pg-verdict').hidden,
    })`)
    assert.match(afterRand.a, /^\d+$/)
    assert.match(afterRand.b, /^\d+$/)
    assert.equal(afterRand.verdictHidden, true)

    for (const width of [360, 400, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 860, deviceScaleFactor: 1, mobile: false })
      for (const theme of ['light', 'dark']) {
        const res = await evalJs(`(() => {
          document.documentElement.dataset.theme = ${JSON.stringify(theme)}
          document.documentElement.classList.toggle('dark', ${JSON.stringify(theme === 'dark')})
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            svgIssues: auditSvgs(document.querySelector('#pg-fig')),
          }
        })()`)
        assert.ok(res.scrollWidth <= res.innerWidth, `overflow at ${width}px ${theme}: ${res.scrollWidth} > ${res.innerWidth}`)
        assert.deepEqual(res.svgIssues, [], `SVG issues at ${width}px ${theme}`)
      }
    }
  })
})

test('logic gate playground in Chrome: wire gates, prevent cycles, verify goals, test counterexamples, and verify multi-output Half Adder', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  await withChrome(TEMPLATE, async ({ send, evalJs }) => {
    const setSel = (sel, val) => `(() => {
      const s = document.querySelector(${JSON.stringify(sel)})
      s.value = ${JSON.stringify(val)}
      s.dispatchEvent(new Event('change', { bubbles: true }))
    })()`

    await evalJs("startPlayground('pg-logic')")
    await evalJs("document.querySelector('[data-lg-act=\"clear\"]').click()")
    await evalJs("document.querySelector('[data-lg-add=\"AND\"]').click()")
    await evalJs("document.querySelector('[data-lg-add=\"NOT\"]').click()")
    await evalJs(setSel('[data-lg-out-src="OUT"]', 'g2'))

    await evalJs("document.querySelector('[data-lg-pick=\"g1\"]').click()")
    const g1Opts = await evalJs("[...document.querySelectorAll('[data-lg-pin=\"0\"] option')].map(o => o.value)")
    assert.ok(!g1Opts.includes('g1'), 'cycle prevention excludes self')
    assert.ok(!g1Opts.includes('g2'), 'cycle prevention excludes downstream gate g2')

    const readOut = () => evalJs(`({
      badge: document.querySelector('[data-lg-out-badge="OUT"]').textContent,
      eq: document.querySelector('.viz-out').textContent,
      nowRow: document.querySelector('.pg-tt-tbl tbody tr.is-now').textContent,
      hiWires: document.querySelectorAll('.lg-wire.is-hi').length,
      aPressed: document.querySelector('[data-lg-toggle="A"]').getAttribute('aria-pressed'),
      bPressed: document.querySelector('[data-lg-toggle="B"]').getAttribute('aria-pressed'),
    })`)

    let s00 = await readOut()
    assert.equal(s00.badge, 'OUT: 1')
    assert.ok(s00.hiWires > 0)

    await evalJs("document.querySelector('.lg-in[data-lg-in=\"A\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))")
    await evalJs("document.querySelector('[data-lg-toggle=\"B\"]').click()")
    const s11 = await readOut()
    assert.equal(s11.aPressed, 'true')
    assert.equal(s11.bPressed, 'true')
    assert.equal(s11.badge, 'OUT: 0')
    assert.match(s11.eq, /¬\(A · B\)/)

    await evalJs("document.querySelector('[data-lg-goal=\"1\"]').click()")
    await evalJs("document.querySelector('[data-pg-act=\"verify\"]').click()")
    assert.match(await evalJs("document.querySelector('.pg-verdict').className"), /is-ok/)
    assert.match(await evalJs("document.querySelector('.pg-verdict').textContent"), /Verified \(4\/4 rows\)/)

    await evalJs(setSel('[data-lg-out-src="OUT"]', 'g1'))
    await evalJs("document.querySelector('[data-pg-act=\"verify\"]').click()")
    const failInfo = await evalJs(`({
      cls: document.querySelector('.pg-verdict').className,
      txt: document.querySelector('.pg-verdict').textContent,
    })`)
    assert.match(failInfo.cls, /is-no/)
    assert.match(failInfo.txt, /Fails at/)
    await evalJs("document.querySelector('[data-lg-act=\"counterexample\"]').click()")
    const ceState = await readOut()
    assert.equal(ceState.aPressed, 'false')
    assert.equal(ceState.bPressed, 'false')

    for (const width of [360, 400, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 860, deviceScaleFactor: 1, mobile: false })
      for (const theme of ['light', 'dark']) {
        const res = await evalJs(`(() => {
          document.documentElement.dataset.theme = ${JSON.stringify(theme)}
          document.documentElement.classList.toggle('dark', ${JSON.stringify(theme === 'dark')})
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            svgIssues: auditSvgs(document.querySelector('#pg-fig')),
          }
        })()`)
        assert.ok(res.scrollWidth <= res.innerWidth, `logic overflow at ${width}px ${theme}: ${res.scrollWidth} > ${res.innerWidth}`)
        assert.deepEqual(res.svgIssues, [], `logic SVG issues at ${width}px ${theme}`)
      }
    }
  })

  const root = tmp(), dir = join(root, 'half')
  makePlaygroundCourse(dir, { playgroundsMd: ALL_KINDS_PLAYGROUNDS_MD })
  assert.equal(lessons(root, 'build', 'half').code, 0)
  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    await evalJs("startPlayground('pg-half')")
    await evalJs("document.querySelector('[data-lg-add=\"AND\"]').click()")
    await evalJs(`(() => {
      const s = document.querySelector('[data-lg-out-src="CARRY"]')
      s.value = 'g2'
      s.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await evalJs("document.querySelector('[data-pg-act=\"verify\"]').click()")
    const ha = await evalJs(`({
      cls: document.querySelector('.pg-verdict').className,
      txt: document.querySelector('.pg-verdict').textContent,
    })`)
    assert.match(ha.cls, /is-ok/)
    assert.match(ha.txt, /Verified \(4\/4 rows\)/)
  })
})

test('formula, custom, inline viz Enter guard, and full selfcheck pass with all playground kinds', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const root = tmp(), dir = join(root, 'course')
  const inlineViz = [
    '```viz',
    JSON.stringify({
      type: 'playground',
      kind: 'arithmetic',
      ops: ['+'],
      bases: [10],
      maxDigits: 3,
      initial: { a: '19', b: '24', op: '+', base: 10 },
    }),
    '---',
    'Try an inline addition problem inside the learn card.',
    '```',
  ].join('\n')
  makePlaygroundCourse(dir, { playgroundsMd: ALL_KINDS_PLAYGROUNDS_MD, extraLessonBody: inlineViz })
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    await evalJs("startPlayground('pg-formula')")
    const typingCheck = await evalJs(`(() => {
      const numInp = document.querySelector('#pg-fig input[type="number"]')
      numInp.value = '1'
      numInp.dispatchEvent(new Event('input', { bubbles: true }))
      const midVal = numInp.value
      numInp.value = '15'
      numInp.dispatchEvent(new Event('input', { bubbles: true }))
      return { midVal, qText: document.querySelector('.pg-qbox').textContent }
    })()`)
    assert.equal(typingCheck.midVal, '1', 'mid-typing "1" is not overwritten to min "10"')
    assert.match(typingCheck.qText, /15m/)

    await evalJs(`(() => {
      const ans = document.querySelector('#pg-fig [data-pg-ans]')
      ans.value = '999'
      ans.dispatchEvent(new Event('input', { bubbles: true }))
      document.querySelector('#pg-fig [data-pg-act="check"]').click()
    })()`)
    assert.match(await evalJs("document.querySelector('#pg-fig .pg-verdict').className"), /is-no/)
    await evalJs("document.querySelector('#pg-fig [data-pg-act=\"reveal\"]').click()")
    assert.match(await evalJs("document.querySelector('#pg-fig .pg-steps').textContent"), /Adjusted width/)

    await evalJs(`(() => {
      const ans = document.querySelector('#pg-fig [data-pg-ans]')
      ans.value = '64'
      ans.dispatchEvent(new Event('input', { bubbles: true }))
      document.querySelector('#pg-fig [data-pg-act="check"]').click()
    })()`)
    assert.match(await evalJs("document.querySelector('#pg-fig .pg-verdict').className"), /is-ok/)

    await evalJs("document.querySelector('[data-pg-tab=\"3\"]').click()")
    await evalJs("Array.from(document.querySelectorAll('#pg-fig button')).find(b => b.textContent === 'Check even').click()")
    const customRes = await evalJs(`({
      cls: document.querySelector('#pg-fig .pg-verdict').className,
      txt: document.querySelector('#pg-fig .pg-verdict').textContent,
    })`)
    assert.match(customRes.cls, /is-ok/)
    assert.match(customRes.txt, /Even!/)

    await evalJs("leavePlayground()")
    await sleep(80)
    const inlineCheck = await evalJs(`(() => {
      startLesson('u1l1')
      const posBefore = L.pos
      const inp = document.querySelector('.panel .pg-shell [data-pg-ans]')
      inp.focus()
      inp.value = '43'
      inp.dispatchEvent(new Event('input', { bubbles: true }))
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      return {
        posBefore,
        posAfter: L.pos,
        verdictCls: document.querySelector('.panel .pg-shell .pg-verdict').className,
        svgText: document.querySelector('.panel .pg-shell svg').textContent,
      }
    })()`)
    assert.equal(inlineCheck.posBefore, 0)
    assert.equal(inlineCheck.posAfter, 0, 'pressing Enter inside inline playground must not advance learn card')
    assert.match(inlineCheck.verdictCls, /is-ok/)
    assert.match(inlineCheck.svgText, /43/)
  })

  const sc = lessons(root, 'selfcheck', 'course')
  if (sc.out.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.equal(sc.code, 0, sc.out)
  assert.match(sc.out, /^Self-check PASS/, sc.out)
  assert.match(sc.out, /Resume OK\./, sc.out)
  assert.doesNotMatch(sc.out, /^WARN:/m, sc.out)

  const tmplRoot = tmp()
  assert.equal(lessons(tmplRoot, 'init', 'tmpl').code, 0)
  assert.equal(lessons(tmplRoot, 'build', 'tmpl').code, 0)
  const tmplSc = await selfcheck(join(tmplRoot, 'tmpl/index.html'))
  if (!tmplSc.report.includes('highlight.js did not load')) {
    assert.match(tmplSc.report, /^Self-check PASS/, tmplSc.report)
    assert.deepEqual(tmplSc.desktop, [])
  }
})

test('built index.html embeds offline <script data-ui-sdk>, exposes window.agent with data-agent-confirm safety over file://, and fits CODE_COLUMNS.pre at 400px', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const { root, dir } = freshCourse()
  const codeLine = 'x'.repeat(CODE_COLUMNS.pre)
  const u1Path = join(dir, 'lessons/u1.md')
  writeFileSync(u1Path, readFileSync(u1Path, 'utf8') + `\n## learn: Column fit\n<p>Check 41-column code width.</p>\n\n\`\`\`text\n${codeLine}\n\`\`\`\n`)
  assert.equal(lessons(root, 'build', 'course').code, 0)

  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  assert.match(html, /<script data-ui-sdk>/)
  assert.doesNotMatch(html, /https:\/\/ui-sdk\.dev|unpkg\.com\/@ui-sdk|esm\.sh\/@ui-sdk|cdn\.jsdelivr\.net\/npm\/@ui-sdk/)

  await withChrome(join(dir, 'index.html'), async ({ send, evalJs }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 1, mobile: false })
    const offlineState = await evalJs(`(() => {
      const res = performance.getEntriesByType('resource').map(e => e.name)
      const uiSdkNet = res.filter(n => n.includes('ui-sdk'))
      const snap = window.agent?.snapshot?.() || []
      const tags = ['ui-dialog', 'ui-drawer', 'ui-progress', 'ui-tooltip'].map(t => !!customElements.get(t))
      return {
        proto: location.protocol,
        uiSdkNet,
        hasRuntime: !!window.__CFL_UISDK__,
        hasAgent: !!window.agent,
        tagsAllDefined: tags.every(Boolean),
        snapCount: snap.length,
        scrollWidth: document.documentElement.scrollWidth,
      }
    })()`)
    assert.equal(offlineState.proto, 'file:')
    assert.deepEqual(offlineState.uiSdkNet, [])
    assert.equal(offlineState.hasRuntime, true)
    assert.equal(offlineState.hasAgent, true)
    assert.equal(offlineState.tagsAllDefined, true)
    assert.ok(offlineState.snapCount > 0)
    assert.ok(offlineState.scrollWidth <= 400)

    const colCheck = await evalJs(`(() => {
      const target = ALL.find(l => l.cards.some(c => c.h === 'Column fit'))
      startLesson(target.id)
      L.pos = L.queue.findIndex(c => c.h === 'Column fit')
      renderCard()
      const pre = [...document.querySelectorAll('.panel pre')].find(p => p.textContent.includes(${JSON.stringify(codeLine)}))
      return pre ? { sw: pre.scrollWidth, cw: pre.clientWidth } : null
    })()`)
    assert.ok(colCheck)
    assert.ok(colCheck.sw <= colCheck.cw + 1, `41-col pre overflowed: ${colCheck.sw} > ${colCheck.cw}`)

    const guardCheck = await evalJs(`(async () => {
      window.__resetFired = false
      openConfirm({
        title: 'Reset progress?',
        desc: 'Deletes progress.',
        confirmLabel: 'Reset progress',
        onConfirm: () => { window.__resetFired = true },
      })
      const dlg = window.agent.snapshot().find(c => c.component === 'dialog' && c.open)
      const res = dlg ? await window.agent.act({ steps: [{ ref: dlg.ref, action: 'press', args: ['Reset progress'] }] }) : { ok: false, error: { message: 'no dialog' } }
      document.getElementById('cfl-dlg-cancel')?.click()
      return { hasDlg: !!dlg, actOk: res.ok, err: res.error?.message || '', fired: window.__resetFired }
    })()`)
    assert.equal(guardCheck.hasDlg, true)
    assert.equal(guardCheck.actOk, false)
    assert.match(guardCheck.err, /Reset progress|person|refused/i)
    assert.equal(guardCheck.fired, false)
  })
})

function makeBilingualCourse(dir, { enUi, idUi, extraLocales = [] } = {}) {
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  mkdirSync(join(dir, 'locales/id/lessons'), { recursive: true })
  const locales = [
    { code: 'en', label: 'English', short: 'EN' },
    { code: 'id', label: 'Bahasa Indonesia', short: 'ID' },
    ...extraLocales,
  ]
  const i18n = { defaultLocale: 'en', locales, ...(enUi ? { ui: enUi } : {}) }
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Binary Basics',
    logoHtml: 'Binary <span>Basics</span>',
    heading: 'Binary numbers',
    subtitle: 'Bits, carries, and stacked addition.',
    storageKey: 'binary-basics-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n,
    units: [{ id: 'u1', title: 'Core Bits', blurb: 'How bits add up.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Binary math | `template.html` | |\n')
  writeFileSync(join(dir, 'lessons/u1.md'), [
    '# Bits and carries',
    'id: u1l1',
    'recap: Every [[bit]] holds `0` or `1`, and `1 + 1` sends a [[carry]] left.',
    'covers: Binary math',
    'terms:',
    '- Bit: A single binary digit, either `0` or `1`.',
    '- Carry: Overflow digit sent one column to the left.',
    'flashcards:',
    '- What values can a bit hold? :: Either `0` or `1`.',
    '- When does binary addition create a carry? :: When a column sums to `2` or more.',
    '',
    '## learn: How a [[bit]] and [[carry]] flow',
    '<p>Watch a [[bit]] enter the adder and pass a [[carry]] to the output.</p>',
    '```viz',
    JSON.stringify({
      type: 'step',
      caption: 'Input feeds adder and output.',
      steps: [
        { hi: ['in'], note: 'Start with a [[bit]] at input.' },
        { hi: ['out'], note: 'Send the [[carry]] to output.' },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Input to output flow"><g data-id="in"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Input</text></g><path class="edge" d="M120 30H198"/><g data-id="out"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Output</text></g></svg>',
    '```',
    '',
    '## mcq',
    'q: What is `1 + 1` in base 2?',
    'o:',
    '- [x] `10` (write `0`, carry `1`)',
    '- [ ] `11` (write `1`, carry `1`)',
    '  > `11` equals three in base 2, not two.',
    '- [ ] `01` (write `1`, carry `0`)',
    'hint: Two in binary uses the twos place and leaves zero in the ones place.',
    'why: `1 + 1 = 2`, which writes `0` and sends a [[carry]] of `1` left.',
    '',
    '## hotspot',
    'q: Tap the block that receives the [[carry]] result.',
    '<figure class="viz"><svg viewBox="0 0 320 60" role="img" aria-label="Input and Output blocks"><g data-id="in"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Input</text></g><path class="edge" d="M120 30H198"/><g data-id="out"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Output</text></g></svg></figure>',
    'targets:',
    '- [ ] in: Input',
    '- [x] out: Output',
    'hint: Follow the arrow from left to right.',
    'why: Output receives the result on the right.',
    '',
    '## order',
    'q: Order the steps of adding one binary column.',
    'items:',
    '- Add the two input digits',
    '- Record the remainder digit',
    '- Pass any overflow left',
    'hint: Start by combining the column digits.',
    'why: Sum first, write the remainder, then pass the [[carry]] left.',
    '',
    '## type',
    'q: How many values can one [[bit]] store?',
    'expect: One number or word.',
    'accept:',
    '- 2',
    '- two',
    'hint:',
    '- Count the digits in base 2.',
    '- Only `0` and `1` exist.',
    'why: A single [[bit]] stores `0` or `1`, so two values.',
    '',
  ].join('\n'))
  writeFileSync(join(dir, 'playgrounds.md'), [
    '# Binary Addition Lab',
    'id: pg-add',
    'unit: u1',
    'summary: Practice base-2 and base-10 addition with a [[carry]].',
    '',
    '```playground',
    JSON.stringify({
      kind: 'arithmetic',
      ops: ['+'],
      bases: [2, 10],
      defaultBase: 2,
      maxDigits: 4,
      initial: { a: '1011', b: '0110', op: '+', base: 2 },
      presets: [
        { label: 'Carry chain', a: '1011', b: '0110', op: '+', base: 2 },
      ],
    }, null, 2),
    '```',
    '',
  ].join('\n'))

  writeFileSync(join(dir, 'locales/id/course.json'), JSON.stringify({
    title: 'Dasar Biner',
    logoHtml: 'Dasar <span>Biner</span>',
    heading: 'Bilangan biner',
    subtitle: 'Bit, simpanan, dan penjumlahan bersusun.',
    units: {
      u1: { title: 'Dasar Bit', blurb: 'Cara bit dijumlahkan.' },
    },
    ...(idUi ? { ui: idUi } : {}),
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'locales/id/lessons/u1.md'), [
    '# Bit dan simpanan',
    'id: u1l1',
    'recap: Setiap [[bit]] bernilai `0` atau `1`, dan `1 + 1` mengirim [[simpanan]] ke kiri.',
    'terms:',
    '- Bit: Satu digit biner, bernilai `0` atau `1`.',
    '- Simpanan: Digit luapan yang dikirim satu kolom ke kiri.',
    'flashcards:',
    '- Apa saja nilai sebuah bit? :: Hanya `0` atau `1`.',
    '- Kapan penjumlahan biner menghasilkan simpanan? :: Saat jumlah kolom bernilai `2` atau lebih.',
    '',
    '## learn: Alur [[bit]] dan [[simpanan]]',
    '<p>Amati [[bit]] masuk ke penjumlah lalu meneruskan [[simpanan]] ke keluaran.</p>',
    '```viz',
    JSON.stringify({
      type: 'step',
      caption: 'Masukan mengalir menuju keluaran.',
      steps: [
        { hi: ['in'], note: 'Mulai dari [[bit]] pada masukan.' },
        { hi: ['out'], note: 'Kirim [[simpanan]] menuju keluaran.' },
      ],
    }, null, 2),
    '---',
    '<svg viewBox="0 0 320 60" role="img" aria-label="Alur masukan ke keluaran"><g data-id="in"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Masukan</text></g><path class="edge" d="M120 30H198"/><g data-id="out"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Keluaran</text></g></svg>',
    '```',
    '',
    '## mcq',
    'q: Berapa hasil `1 + 1` dalam basis 2?',
    'o:',
    '- [x] `10` (tulis `0`, simpanan `1`)',
    '- [ ] `11` (tulis `1`, simpanan `1`)',
    '  > `11` bernilai tiga dalam basis 2, bukan dua.',
    '- [ ] `01` (tulis `1`, simpanan `0`)',
    'hint: Angka dua dalam biner mengisi posisi dua dan menyisakan nol di satuan.',
    'why: `1 + 1 = 2`, sehingga tulis `0` dan kirim [[simpanan]] `1` ke kiri.',
    '',
    '## hotspot',
    'q: Ketuk blok yang menerima hasil [[simpanan]].',
    '<figure class="viz"><svg viewBox="0 0 320 60" role="img" aria-label="Blok Masukan dan Keluaran"><g data-id="in"><rect class="box" x="20" y="12" width="100" height="36" rx="8"/><text x="70" y="30" dy=".35em" text-anchor="middle">Masukan</text></g><path class="edge" d="M120 30H198"/><g data-id="out"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Keluaran</text></g></svg></figure>',
    'targets:',
    '- [ ] in: Masukan',
    '- [x] out: Keluaran',
    'hint: Ikuti arah panah dari kiri ke kanan.',
    'why: Keluaran menerima hasil di sisi kanan.',
    '',
    '## order',
    'q: Urutkan langkah menjumlahkan satu kolom biner.',
    'items:',
    '- Jumlahkan kedua digit masukan',
    '- Tulis digit sisa di kolom ini',
    '- Kirim luapan ke kolom kiri',
    'hint: Mulai dengan menggabungkan digit pada kolom tersebut.',
    'why: Jumlahkan dulu, tulis sisanya, lalu kirim [[simpanan]] ke kiri.',
    '',
    '## type',
    'q: Berapa banyak nilai yang bisa disimpan satu [[bit]]?',
    'expect: Satu angka atau kata.',
    'accept:',
    '- 2',
    '- dua',
    'hint:',
    '- Hitung jumlah digit pada basis 2.',
    '- Hanya ada `0` dan `1`.',
    'why: Satu [[bit]] menyimpan `0` atau `1`, jadi dua nilai.',
    '',
  ].join('\n'))
  writeFileSync(join(dir, 'locales/id/playgrounds.md'), [
    '# Lab Penjumlahan Biner',
    'id: pg-add',
    'unit: u1',
    'summary: Latih penjumlahan basis 2 dan basis 10 dengan [[simpanan]].',
    '',
    '```playground',
    JSON.stringify({
      kind: 'arithmetic',
      ops: ['+'],
      bases: [2, 10],
      defaultBase: 2,
      maxDigits: 4,
      initial: { a: '1011', b: '0110', op: '+', base: 2 },
      presets: [
        { label: 'Rantai simpanan', a: '1011', b: '0110', op: '+', base: 2 },
      ],
    }, null, 2),
    '```',
    '',
  ].join('\n'))
}

test('i18n registry invariants: UI_ID parity, template.html UI_DEFAULT sync, formatUiMessage, normalizeI18nConfig, and resolveUiPack', () => {
  const enKeys = Object.keys(UI_EN).sort()
  const idKeys = Object.keys(UI_ID).sort()
  assert.deepEqual(idKeys, enKeys)
  for (const k of enKeys) {
    assert.deepEqual(
      extractPlaceholders(UI_ID[k]),
      extractPlaceholders(UI_EN[k]),
      `placeholder parity mismatch for UI key "${k}"`,
    )
  }

  const tmpl = readFileSync(TEMPLATE, 'utf8')
  const uiBlock = tmpl.match(/\/\* ===== UI DEFAULT ===== \*\/([\s\S]*?)\/\* ===== END UI DEFAULT ===== \*\//)?.[1]
  assert.ok(uiBlock, 'template.html embeds UI DEFAULT block')
  const embeddedUi = new Function(`${uiBlock}; return UI_DEFAULT`)()
  assert.deepEqual(embeddedUi, UI_EN)

  assert.equal(formatUiMessage(UI_EN, UI_EN, 'en', 'home.lessonCount', { n: 1 }), '1 lesson')
  assert.equal(formatUiMessage(UI_EN, UI_EN, 'en', 'home.lessonCount', { n: 0 }), '0 lessons')
  assert.equal(formatUiMessage(UI_EN, UI_EN, 'en', 'home.lessonCount', { n: 4 }), '4 lessons')
  assert.equal(formatUiMessage(UI_ID, UI_EN, 'id', 'home.lessonCount', { n: 1 }), '1 pelajaran')
  assert.equal(formatUiMessage(UI_ID, UI_EN, 'id', 'home.lessonCount', { n: 5 }), '5 pelajaran')
  const withZero = { 'test.items': { zero: 'No items', one: '{n} item', other: '{n} items' } }
  assert.equal(formatUiMessage(withZero, UI_EN, 'en', 'test.items', { n: 0 }), 'No items')
  assert.equal(formatUiMessage(withZero, UI_EN, 'en', 'test.items', { n: 1 }), '1 item')
  assert.equal(formatUiMessage(withZero, UI_EN, 'en', 'test.items', { n: 3 }), '3 items')
  assert.equal(formatUiMessage(UI_ID, UI_EN, 'id', 'lesson.srNextReview', { n: 3, box: 2 }), 'Ulasan berikutnya dalam 3 hari (Kotak 2).')
  assert.equal(formatUiMessage({}, UI_EN, 'en', 'shell.glossary'), 'Glossary')
  assert.equal(formatUiMessage({}, {}, 'en', 'missing.key'), 'missing.key')

  assert.deepEqual(normalizeI18nConfig(undefined), { config: null, problems: [] })
  const norm = normalizeI18nConfig({
    defaultLocale: 'EN',
    locales: [
      { code: 'EN', label: 'English' },
      { code: 'id-ID', label: 'Bahasa Indonesia', short: 'idn' },
      { code: 'ar', label: 'العربية' },
    ],
  })
  assert.deepEqual(norm.problems, [])
  assert.deepEqual(norm.config, {
    defaultLocale: 'en',
    locales: [
      { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
      { code: 'id-id', label: 'Bahasa Indonesia', short: 'IDN', dir: 'ltr' },
      { code: 'ar', label: 'العربية', short: 'AR', dir: 'rtl' },
    ],
  })

  const badCfg = normalizeI18nConfig({
    defaultLocale: 'fr',
    extraTop: true,
    locales: [
      { code: 'bad_code!', label: 'Bad', extraField: 1 },
      { code: 'en', label: 'English', short: 'TOOLONG', dir: 'sideways' },
      { code: 'EN', label: 'Duplicate' },
    ],
  })
  assert.ok(badCfg.problems.some(p => /unknown i18n field "extraTop"/.test(p)))
  assert.ok(badCfg.problems.some(p => /unknown field "extraField"/.test(p)))
  assert.ok(badCfg.problems.some(p => /valid BCP 47/.test(p)))
  assert.ok(badCfg.problems.some(p => /short must be a 1–4 character/.test(p)))
  assert.ok(badCfg.problems.some(p => /dir must be "ltr" or "rtl"/.test(p)))
  assert.ok(badCfg.problems.some(p => /"en" is duplicated/.test(p)))
  assert.ok(badCfg.problems.some(p => /defaultLocale "fr" is not listed/.test(p)))

  assert.deepEqual(resolveUiPack('en').problems, [])
  assert.deepEqual(resolveUiPack('id').problems, [])
  const regional = resolveUiPack('id-ID', { 'shell.glossary': 'Daftar Istilah' })
  assert.deepEqual(regional.problems, [])
  assert.equal(regional.ui['shell.glossary'], 'Daftar Istilah')
  assert.equal(regional.ui['nav.learn'], UI_ID['nav.learn'])

  const badOverrides = resolveUiPack('id', {
    'no.such.key': 'x',
    'home.lessonsDone': 'Only {done} here',
    'home.unitCount': { one: '{n} unit', bogus: '{n} units' },
  })
  assert.ok(badOverrides.problems.some(p => /unknown UI key "no\.such\.key"/.test(p)))
  assert.ok(badOverrides.problems.some(p => /home\.lessonsDone.*placeholders.*do not match/.test(p)))
  assert.ok(badOverrides.problems.some(p => /home\.unitCount.*\.bogus is not a valid plural category/.test(p)))
  assert.ok(badOverrides.problems.some(p => /home\.unitCount.*must include a non-empty "other" form/.test(p)))

  for (const code of ['fr', 'ja']) {
    const missing = resolveUiPack(code, { 'shell.glossary': 'Lexique' })
    assert.ok(missing.problems.some(p => new RegExp(`locale "${code}" has no built-in UI pack.*missing ${enKeys.length - 1}`).test(p)))
  }
  const fullFr = Object.fromEntries(enKeys.map(k => [k, UI_EN[k]]))
  assert.deepEqual(resolveUiPack('fr', fullFr).problems, [])
})

test('i18n CLI workflows: single-language omission, i18n-init, monolingual non-English, bilingual check/build/idempotency, and 3-locale courses', () => {
  // Single-language course without i18n omits const I18N and keeps <html lang="en">
  const single = freshCourse()
  assert.equal(lessons(single.root, 'build', 'course').code, 0)
  const singleHtml = read(single.dir, 'index.html')
  assert.match(singleHtml, /<html lang="en">/)
  assert.doesNotMatch(singleHtml, /\bconst I18N\b/)
  assert.equal(pageData(join(single.dir, 'index.html')).I18N, null)

  // i18n-init scaffolds built-in id (without covers:) and custom ja (with full ui map), refuses overwrite
  const root = tmp(), dir = join(root, 'course')
  makePlaygroundCourse(dir, { playgroundsMd: ALL_KINDS_PLAYGROUNDS_MD })
  const initId = lessons(root, 'i18n-init', 'course', 'id', '--label', 'Bahasa Indonesia')
  assert.equal(initId.code, 0, initId.out)
  assert.match(initId.out, /OK: scaffolded locale "id".*plus playgrounds\.md/)
  const rootCfg = JSON.parse(read(dir, 'course.json'))
  assert.equal(rootCfg.i18n.defaultLocale, 'en')
  assert.deepEqual(rootCfg.i18n.locales.map(l => [l.code, l.label, l.short]), [
    ['en', 'English', 'EN'],
    ['id', 'Bahasa Indonesia', 'ID'],
  ])
  const idCfg = JSON.parse(read(dir, 'locales/id/course.json'))
  assert.equal(idCfg.ui, undefined)
  assert.ok(idCfg.units.u1.title)
  assert.ok(existsSync(join(dir, 'locales/id/playgrounds.md')))
  assert.doesNotMatch(read(dir, 'locales/id/lessons/u1.md'), /^covers:/m)

  const rerunId = lessons(root, 'i18n-init', 'course', 'id')
  assert.equal(rerunId.code, 1)
  assert.match(rerunId.out, /i18n-init would replace/)

  const initDef = lessons(root, 'i18n-init', 'course', 'en')
  assert.equal(initDef.code, 1)
  assert.match(initDef.out, /already the default locale/)

  const initJa = lessons(root, 'i18n-init', 'course', 'ja', '--label', '日本語', '--short', 'JA')
  assert.equal(initJa.code, 0, initJa.out)
  assert.match(initJa.out, /no built-in UI pack; translate the "ui" keys/)
  const jaCfg = JSON.parse(read(dir, 'locales/ja/course.json'))
  assert.deepEqual(Object.keys(jaCfg.ui).sort(), Object.keys(UI_EN).sort())

  // Upgrading a non-English root course via --default id scaffolds locales/en/ cleanly
  const idRootCourse = freshCourse()
  const initEnFromId = lessons(idRootCourse.root, 'i18n-init', 'course', 'en', '--default', 'id')
  assert.equal(initEnFromId.code, 0, initEnFromId.out)
  const idRootCfg = JSON.parse(read(idRootCourse.dir, 'course.json'))
  assert.equal(idRootCfg.i18n.defaultLocale, 'id')
  assert.deepEqual(idRootCfg.i18n.locales.map(l => [l.code, l.label, l.short]), [
    ['id', 'Bahasa Indonesia', 'ID'],
    ['en', 'English', 'EN'],
  ])
  assert.ok(existsSync(join(idRootCourse.dir, 'locales/en/course.json')))
  assert.equal(lessons(idRootCourse.root, 'build', 'course').code, 0)

  // Monolingual non-English course (defaultLocale: "id", single locale, no locales/ folder)
  const monoDir = join(root, 'mono-id')
  mkdirSync(join(monoDir, 'lessons'), { recursive: true })
  writeFileSync(join(monoDir, 'course.json'), JSON.stringify({
    title: 'Dasar Biner',
    logoHtml: 'Dasar <span>Biner</span>',
    heading: 'Bilangan biner',
    subtitle: 'Belajar bit dalam Bahasa Indonesia.',
    storageKey: 'mono-id-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n: {
      defaultLocale: 'id',
      locales: [{ code: 'id', label: 'Bahasa Indonesia', short: 'ID' }],
    },
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Dasar bit.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }, null, 2) + '\n')
  writeFileSync(join(monoDir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Biner | `template.html` | |\n')
  writeFileSync(join(monoDir, 'lessons/u1.md'), [
    '# Mengenal bit',
    'id: u1l1',
    'recap: Satu [[bit]] bernilai `0` atau `1`.',
    'covers: Biner',
    'terms:',
    '- Bit: Satu digit biner bernilai `0` atau `1`.',
    '',
    '## learn: Apa itu [[bit]]?',
    '<p>Setiap [[bit]] hanya memiliki dua keadaan: `0` dan `1`.</p>',
    '',
    '## mcq',
    'q: Nilai apa yang dapat disimpan oleh satu [[bit]]?',
    'o:',
    '- [x] `0` atau `1`',
    '- [ ] `1` atau `2`',
    '- [ ] `2` atau `3`',
    'hint: Biner berarti basis dua.',
    'why: Digit basis dua hanyalah `0` dan `1`.',
    '',
    '## learn: Ringkasan',
    '<p>Semua data digital tersusun dari [[bit]].</p>',
    '',
  ].join('\n'))
  const monoBuild = lessons(root, 'build', 'mono-id')
  assert.equal(monoBuild.code, 0, monoBuild.out)
  const monoHtml = read(monoDir, 'index.html')
  assert.match(monoHtml, /<html lang="id" dir="ltr">/)
  const monoData = pageData(join(monoDir, 'index.html'))
  assert.equal(monoData.I18N.defaultLocale, 'id')
  assert.deepEqual(monoData.I18N.ui.id, UI_ID)
  assert.deepEqual(monoData.I18N.content, {})
  assert.equal(run(root, CHECK, 'mono-id/index.html').code, 0)

  // Bilingual en + id course: check, check --locale, unit --locale, idempotent build, check.mjs
  const biDir = join(root, 'bi')
  makeBilingualCourse(biDir)
  assert.equal(lessons(root, 'check', 'bi').code, 0)
  const chkId = lessons(root, 'check', 'bi', '--locale', 'id')
  assert.equal(chkId.code, 0, chkId.out)
  assert.match(chkId.out, /OK: 1 lessons, 5 cards \(locale id\)/)
  const chkUnitId = lessons(root, 'check', 'bi', 'u1', '--locale', 'id')
  assert.equal(chkUnitId.code, 0, chkUnitId.out)
  assert.match(chkUnitId.out, /OK: 1 lessons, 5 cards \(locale id; u1\)/)
  const badLoc = lessons(root, 'check', 'bi', '--locale', 'zz')
  assert.equal(badLoc.code, 1)
  assert.match(badLoc.out, /unknown locale "zz"/)

  const biBuild1 = lessons(root, 'build', 'bi')
  assert.equal(biBuild1.code, 0, biBuild1.out)
  assert.match(biBuild1.out, /2 locales \(en, id\)/)
  assert.doesNotMatch(biBuild1.out, /^WARN:/m)
  const biHtml1 = read(biDir, 'index.html')
  const biSyl1 = read(biDir, 'syllabus.md')
  assert.equal(lessons(root, 'build', 'bi').code, 0)
  assert.equal(read(biDir, 'index.html'), biHtml1)
  assert.equal(read(biDir, 'syllabus.md'), biSyl1)
  const biCheck = run(root, CHECK, 'bi/index.html')
  assert.equal(biCheck.code, 0, biCheck.out)
  assert.match(biCheck.out, /2 locales \(en, id\)/)

  // 3-locale course: en + id + custom fr with full UI dictionary
  const triDir = join(root, 'tri')
  makeBilingualCourse(triDir, {
    extraLocales: [{ code: 'fr', label: 'Français', short: 'FR' }],
  })
  mkdirSync(join(triDir, 'locales/fr/lessons'), { recursive: true })
  const frUi = Object.fromEntries(Object.entries(UI_EN).map(([k, v]) => [k, v]))
  frUi['shell.glossary'] = 'Glossaire'
  frUi['nav.learn'] = 'Apprendre'
  writeFileSync(join(triDir, 'locales/fr/course.json'), JSON.stringify({
    title: 'Bases Binaires',
    logoHtml: 'Bases <span>Binaires</span>',
    heading: 'Nombres binaires',
    subtitle: 'Bits, retenues et additions posées.',
    units: { u1: { title: 'Bits de base', blurb: 'Comment additionner des bits.' } },
    ui: frUi,
  }, null, 2) + '\n')
  writeFileSync(join(triDir, 'locales/fr/lessons/u1.md'), read(triDir, 'lessons/u1.md').replace(/^covers:.*\n/m, ''))
  writeFileSync(join(triDir, 'locales/fr/playgrounds.md'), read(triDir, 'playgrounds.md'))
  const triBuild = lessons(root, 'build', 'tri')
  assert.equal(triBuild.code, 0, triBuild.out)
  assert.match(triBuild.out, /3 locales \(en, id, fr\)/)
  const triData = pageData(join(triDir, 'index.html'))
  assert.deepEqual(triData.I18N.locales.map(l => l.code), ['en', 'id', 'fr'])
  assert.equal(triData.I18N.ui.fr['shell.glossary'], 'Glossaire')
  const triCheck = run(root, CHECK, 'tri/index.html')
  assert.equal(triCheck.code, 0, triCheck.out)
  assert.match(triCheck.out, /3 locales \(en, id, fr\)/)
})

const i18nParityBroken = [
  ['locales/<defaultLocale>/ directory present', dir => {
    mkdirSync(join(dir, 'locales/en'), { recursive: true })
    return /default locale "en" lives at the course root/
  }],
  ['forbidden storageKey in locales/id/course.json', dir => {
    const f = join(dir, 'locales/id/course.json')
    const j = JSON.parse(read(f))
    j.storageKey = 'other-v1'
    writeFileSync(f, JSON.stringify(j, null, 2))
    return /"storageKey" belongs only in root course\.json/
  }],
  ['forbidden lang in locales/id/course.json', dir => {
    const f = join(dir, 'locales/id/course.json')
    const j = JSON.parse(read(f))
    j.lang = 'js'
    writeFileSync(f, JSON.stringify(j, null, 2))
    return /"lang" belongs only in root course\.json/
  }],
  ['forbidden unit color in locales/id/course.json', dir => {
    const f = join(dir, 'locales/id/course.json')
    const j = JSON.parse(read(f))
    j.units.u1.color = '#000000'
    writeFileSync(f, JSON.stringify(j, null, 2))
    return /units\["u1"\]\.color belongs only in root course\.json/
  }],
  ['forbidden unit lessons in locales/id/course.json', dir => {
    const f = join(dir, 'locales/id/course.json')
    const j = JSON.parse(read(f))
    j.units.u1.lessons = ['u1l1']
    writeFileSync(f, JSON.stringify(j, null, 2))
    return /units\["u1"\]\.lessons belongs only in root course\.json/
  }],
  ['covers: line inside secondary locale lesson', dir => {
    edit(join(dir, 'locales/id/lessons/u1.md'), 'id: u1l1\n', 'id: u1l1\ncovers: Binary math\n')
    return /secondary locale lessons must not set covers:/
  }],
  ['missing locales/id/playgrounds.md when root has playgrounds.md', dir => {
    rmSync(join(dir, 'locales/id/playgrounds.md'))
    return /missing; root has playgrounds\.md/
  }],
  ['card count mismatch', dir => {
    const f = join(dir, 'locales/id/lessons/u1.md')
    writeFileSync(f, read(f).replace(/\n## type[\s\S]*$/, '\n'))
    return /has 4 card\(s\), but default locale has 5/
  }],
  ['card type mismatch', dir => {
    const f = join(dir, 'locales/id/lessons/u1.md')
    writeFileSync(f, read(f).replace(/\n## order[\s\S]*?\n## type/, '\n## learn: Catatan\n<p>Ringkasan.</p>\n\n## type'))
    return /card type "learn" does not match default locale "order"/
  }],
  ['mcq option count mismatch', dir => {
    edit(
      join(dir, 'locales/id/lessons/u1.md'),
      '- [ ] `01` (tulis `1`, simpanan `0`)',
      '- [ ] `01` (tulis `1`, simpanan `0`)\n- [ ] `00` (tulis `0`, simpanan `0`)',
    )
    return /has 4 option\(s\), but default locale has 3/
  }],
  ['mcq correct index a mismatch', dir => {
    edit(
      join(dir, 'locales/id/lessons/u1.md'),
      '- [x] `10` (tulis `0`, simpanan `1`)\n- [ ] `11` (tulis `1`, simpanan `1`)\n  > `11` bernilai tiga dalam basis 2, bukan dua.\n- [ ] `01` (tulis `1`, simpanan `0`)',
      '- [ ] `10` (tulis `0`, simpanan `1`)\n- [ ] `11` (tulis `1`, simpanan `1`)\n  > `11` bernilai tiga dalam basis 2, bukan dua.\n- [x] `01` (tulis `1`, simpanan `0`)',
    )
    return /correct option index a=2 does not match default locale a=0/
  }],
  ['mcq wrong diagnostic key mismatch', dir => {
    edit(
      join(dir, 'locales/id/lessons/u1.md'),
      '- [ ] `11` (tulis `1`, simpanan `1`)\n  > `11` bernilai tiga dalam basis 2, bukan dua.\n- [ ] `01` (tulis `1`, simpanan `0`)',
      '- [ ] `11` (tulis `1`, simpanan `1`)\n- [ ] `01` (tulis `1`, simpanan `0`)\n  > `01` bernilai satu dalam basis 2, bukan dua.',
    )
    return /wrong diagnostic indices \[2\] do not match default locale \[1\]/
  }],
  ['hint count mismatch', dir => {
    edit(join(dir, 'locales/id/lessons/u1.md'), '\n- Hanya ada `0` dan `1`.', '')
    return /has 1 authored hint\(s\), but default locale has 2/
  }],
  ['terms count mismatch', dir => {
    edit(join(dir, 'locales/id/lessons/u1.md'), '\n- Simpanan: Digit luapan yang dikirim satu kolom ke kiri.', '')
    return /has 1 glossary term\(s\), but default locale lesson "u1l1" has 2/
  }],
  ['flashcards count mismatch', dir => {
    edit(join(dir, 'locales/id/lessons/u1.md'), '\n- Kapan penjumlahan biner menghasilkan simpanan? :: Saat jumlah kolom bernilai `2` atau lebih.', '')
    return /has 1 flashcard\(s\), but default locale has 2/
  }],
  ['hotspot target data-id mismatch', dir => {
    const f = join(dir, 'locales/id/lessons/u1.md')
    edit(f, '<g data-id="out"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Keluaran</text></g></svg></figure>', '<g data-id="hasil"><rect class="box" x="200" y="12" width="100" height="36" rx="8"/><text x="250" y="30" dy=".35em" text-anchor="middle">Keluaran</text></g></svg></figure>')
    edit(f, '- [x] out: Keluaran', '- [x] hasil: Keluaran')
    return /hotspot target ids \[in, hasil\] do not match default locale \[in, out\]/
  }],
  ['viz type sequence mismatch', dir => {
    const f = join(dir, 'locales/id/lessons/u1.md')
    const inspectSpec = JSON.stringify({
      type: 'inspect',
      caption: 'Ketuk blok untuk melihat.',
      items: {
        in: { title: 'Masukan', body: 'Menerima [[bit]].' },
        out: { title: 'Keluaran', body: 'Menerima [[simpanan]].' },
      },
    }, null, 2)
    writeFileSync(f, read(f).replace(/```viz\n[\s\S]*?\n---/, `\`\`\`viz\n${inspectSpec}\n---`))
    return /interactive visuals in body \(inspect\) do not match default locale \(step\)/
  }],
  ['playground spec.kind mismatch', dir => {
    writeFileSync(join(dir, 'locales/id/playgrounds.md'), [
      '# Lab Rumus',
      'id: pg-add',
      'unit: u1',
      'summary: Coba rumus sederhana.',
      '',
      '```playground',
      JSON.stringify({
        kind: 'formula',
        inputs: [{ id: 'x', label: 'X', kind: 'stepper', min: 1, max: 5, value: 2 }],
        question: 'Gandakan {x}',
        answer: { expr: 'x * 2', format: 'integer' },
      }, null, 2),
      '```',
      '',
    ].join('\n'))
    return /kind "formula" does not match default locale "arithmetic"/
  }],
  ['playground structural spec mismatch', dir => {
    edit(join(dir, 'locales/id/playgrounds.md'), '"ops": [\n    "+"', '"ops": [\n    "+",\n    "-"')
    return /structural spec does not match default locale/
  }],
  ['non-built-in locale missing required ui keys', dir => {
    const f = join(dir, 'course.json')
    const j = JSON.parse(read(f))
    j.i18n.locales.push({ code: 'fr', label: 'Français', short: 'FR' })
    writeFileSync(f, JSON.stringify(j, null, 2))
    mkdirSync(join(dir, 'locales/fr/lessons'), { recursive: true })
    writeFileSync(join(dir, 'locales/fr/course.json'), JSON.stringify({
      title: 'Bases Binaires',
      logoHtml: 'Bases <span>Binaires</span>',
      heading: 'Nombres binaires',
      subtitle: 'Bits et retenues.',
      units: { u1: { title: 'Bits', blurb: 'Bases.' } },
      ui: { 'shell.glossary': 'Glossaire' },
    }, null, 2))
    writeFileSync(join(dir, 'locales/fr/lessons/u1.md'), read(dir, 'lessons/u1.md').replace(/^covers:.*\n/m, ''))
    writeFileSync(join(dir, 'locales/fr/playgrounds.md'), read(dir, 'playgrounds.md'))
    return /locale "fr" has no built-in UI pack.*missing/
  }],
]

for (const [name, mutate] of i18nParityBroken) {
  test(`i18n build rejects ${name}`, () => {
    const root = tmp(), dir = join(root, 'course')
    makeBilingualCourse(dir)
    const pattern = mutate(dir)
    const r = lessons(root, 'build', 'course')
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, pattern, r.out)
    assert.equal(existsSync(join(dir, 'index.html')), false)
  })
}

test('init --from losslessly round-trips multi-locale built HTML including playgrounds, flashcards, terms, and custom ui overrides', () => {
  const root = tmp(), dir = join(root, 'course')
  makeBilingualCourse(dir, {
    enUi: { 'home.tagStart': 'Begin' },
    idUi: { 'home.tagStart': 'Ayo mulai' },
  })
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const reinit = lessons(root, 'init', 'reimported', '--from', 'page.html')
  assert.equal(reinit.code, 0, reinit.out)
  assert.match(reinit.out, /\+ locales: id/)

  const reRootCfg = JSON.parse(read(root, 'reimported/course.json'))
  assert.deepEqual(reRootCfg.i18n.ui, { 'home.tagStart': 'Begin' })
  const reIdCfg = JSON.parse(read(root, 'reimported/locales/id/course.json'))
  assert.deepEqual(reIdCfg.ui, { 'home.tagStart': 'Ayo mulai' })
  assert.ok(existsSync(join(root, 'reimported/locales/id/playgrounds.md')))

  const rebuilt = lessons(root, 'build', 'reimported')
  assert.equal(rebuilt.code, 0, rebuilt.out)
  const want = pageData(join(dir, 'index.html'))
  const got = pageData(join(root, 'reimported/index.html'))
  assert.deepEqual(got.COURSE, want.COURSE)
  assert.deepEqual(got.UNITS, want.UNITS)
  assert.deepEqual(got.GLOSSARY, want.GLOSSARY)
  assert.deepEqual(got.PLAYGROUNDS, want.PLAYGROUNDS)
  assert.deepEqual(got.I18N, want.I18N)
})

test('i18n selfcheck and live CDP language switching pass on bilingual en+id and monolingual Indonesian courses', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const root = tmp(), biDir = join(root, 'bi')
  makeBilingualCourse(biDir)
  assert.equal(lessons(root, 'build', 'bi').code, 0)

  const biSc = lessons(root, 'selfcheck', 'bi')
  if (biSc.out.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.equal(biSc.code, 0, biSc.out)
  assert.match(biSc.out, /^Self-check PASS/, biSc.out)
  assert.match(biSc.out, /Resume OK\./, biSc.out)
  assert.doesNotMatch(biSc.out, /^WARN:/m, biSc.out)

  await withChrome(join(biDir, 'index.html'), async ({ evalJs }) => {
    const live = await evalJs(`(() => {
      startLesson('u1l1')
      document.getElementById('cta').click()
      const enPos = L.pos
      const enQ = document.querySelector('.panel h3')?.textContent || ''
      document.getElementById('lang-toggle')?.click()
      const idLang = document.documentElement.lang
      const idPos = L.pos
      const idQ = document.querySelector('.panel h3')?.textContent || ''
      const idBtn = document.getElementById('lang-toggle')?.textContent?.trim() || ''
      return { enPos, enQ, idLang, idPos, idQ, idBtn }
    })()`)
    assert.equal(live.enPos, 1)
    assert.match(live.enQ, /base 2/)
    assert.equal(live.idLang, 'id')
    assert.equal(live.idPos, 1)
    assert.match(live.idQ, /basis 2/)
    assert.equal(live.idBtn, 'ID')
  })

  const idDir = join(root, 'id-only')
  mkdirSync(join(idDir, 'lessons'), { recursive: true })
  writeFileSync(join(idDir, 'course.json'), JSON.stringify({
    title: 'Dasar Biner',
    logoHtml: 'Dasar <span>Biner</span>',
    heading: 'Bilangan biner',
    subtitle: 'Belajar bit dalam Bahasa Indonesia.',
    storageKey: 'id-only-selfcheck-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n: {
      defaultLocale: 'id',
      locales: [{ code: 'id', label: 'Bahasa Indonesia', short: 'ID' }],
    },
    units: [{ id: 'u1', title: 'Dasar Bit', blurb: 'Cara bit bekerja.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }, null, 2) + '\n')
  writeFileSync(join(idDir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Biner | `template.html` | |\n')
  writeFileSync(join(idDir, 'lessons/u1.md'), [
    '# Bit dan simpanan',
    'id: u1l1',
    'recap: Setiap [[bit]] bernilai `0` atau `1`, dan `1 + 1` mengirim [[simpanan]] ke kiri.',
    'covers: Biner',
    'terms:',
    '- Bit: Satu digit biner, bernilai `0` atau `1`.',
    '- Simpanan: Digit luapan yang dikirim satu kolom ke kiri.',
    'flashcards:',
    '- Apa saja nilai sebuah bit? :: Hanya `0` atau `1`.',
    '- Kapan penjumlahan biner menghasilkan simpanan? :: Saat jumlah kolom bernilai `2` atau lebih.',
    '',
    '## learn: Alur [[bit]] dan [[simpanan]]',
    '<p>Setiap [[bit]] bernilai `0` atau `1` dan dapat meneruskan [[simpanan]].</p>',
    '',
    '## mcq',
    'q: Berapa hasil `1 + 1` dalam basis 2?',
    'o:',
    '- [x] `10` (tulis `0`, simpanan `1`)',
    '- [ ] `11` (tulis `1`, simpanan `1`)',
    '  > `11` bernilai tiga dalam basis 2, bukan dua.',
    '- [ ] `01` (tulis `1`, simpanan `0`)',
    'hint: Angka dua dalam biner mengisi posisi dua.',
    'why: `1 + 1 = 2`, sehingga tulis `0` dan kirim [[simpanan]] `1` ke kiri.',
    '',
    '## type',
    'q: Berapa banyak nilai yang bisa disimpan satu [[bit]]?',
    'expect: Satu angka atau kata.',
    'accept:',
    '- 2',
    '- dua',
    'hint:',
    '- Hitung jumlah digit pada basis 2.',
    '- Hanya ada `0` dan `1`.',
    'why: Satu [[bit]] menyimpan `0` atau `1`, jadi dua nilai.',
    '',
  ].join('\n'))
  assert.equal(lessons(root, 'build', 'id-only').code, 0)

  const idSc = lessons(root, 'selfcheck', 'id-only')
  if (idSc.out.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.equal(idSc.code, 0, idSc.out)
  assert.match(idSc.out, /^Self-check PASS/, idSc.out)
  assert.match(idSc.out, /Lanjutkan dari bagian terakhir/, idSc.out)
  assert.match(idSc.out, /Kartu 2 dari 3/, idSc.out)
  assert.match(idSc.out, /Resume OK\./, idSc.out)
  assert.doesNotMatch(idSc.out, /^WARN:/m, idSc.out)
})

test('built index.html offline Basecoat fallback provides tokens, component styles, and non-serif font when network is blocked over file://', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async () => {
  const { root, dir } = freshCourse()
  assert.equal(lessons(root, 'build', 'course').code, 0)

  await withChrome(join(dir, 'index.html'), async ({ evalJs }) => {
    const light = await evalJs(`(() => {
      const rootCs = getComputedStyle(document.documentElement)
      const bodyCs = getComputedStyle(document.body)
      const btn = document.querySelector('.btn[data-variant="outline"]')
      const btnCs = btn ? getComputedStyle(btn) : null
      return {
        bgVar: rootCs.getPropertyValue('--background').trim(),
        bodyFont: bodyCs.fontFamily,
        btnDisplay: btnCs?.display,
        btnBorder: btnCs?.borderTopStyle,
      }
    })()`)
    assert.ok(light.bgVar.length > 0, 'expected --background token defined offline')
    assert.match(light.bodyFont, /system-ui|sans-serif/i)
    assert.doesNotMatch(light.bodyFont, /^"?Times/i)
    assert.ok(['inline-flex', 'flex'].includes(light.btnDisplay), `expected flex button display offline, got ${light.btnDisplay}`)
    assert.equal(light.btnBorder, 'solid')

    const darkBg = await evalJs(`(() => {
      applyTheme('dark')
      return getComputedStyle(document.documentElement).getPropertyValue('--background').trim()
    })()`)
    assert.notEqual(darkBg, light.bgVar)
  }, { blockedUrls: ['https://*/*', 'http://*/*'] })
})

test('lessons.mjs and schema validate 4-bit param toggles, {expr} templates, toggle labels, and compile inline code/terms in formula and logic playgrounds across locales', () => {
  const root = tmp(), dir = join(root, 'logic-bi')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  mkdirSync(join(dir, 'locales/en/lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Logika Digital',
    logoHtml: 'Logika <span>Digital</span>',
    heading: 'Bit, pencacah, dan gerbang',
    subtitle: 'Kursus logika digital dwibahasa.',
    storageKey: 'digital-logic-bi-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n: {
      defaultLocale: 'id',
      locales: [
        { code: 'id', label: 'Bahasa Indonesia', short: 'ID' },
        { code: 'en', label: 'English', short: 'EN' },
      ],
    },
    units: [{ id: 'u1', title: 'Bit dan Gerbang', blurb: 'Dasar biner.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Biner | `template.html` | |\n| Pencacah | `references/visuals.md` | |\n')

  const nibbleSvg = '<svg viewBox="0 0 320 56" role="img" aria-label="Empat sakelar bit"><g data-id="g3"><rect class="box" x="16" y="10" width="60" height="36" rx="6"/><text data-id="t3" class="mono" x="46" y="28" dy=".35em" text-anchor="middle">1</text></g><g data-id="g2"><rect class="box" x="92" y="10" width="60" height="36" rx="6"/><text data-id="t2" class="mono" x="122" y="28" dy=".35em" text-anchor="middle">0</text></g><g data-id="g1"><rect class="box" x="168" y="10" width="60" height="36" rx="6"/><text data-id="t1" class="mono" x="198" y="28" dy=".35em" text-anchor="middle">1</text></g><g data-id="g0"><rect class="box" x="244" y="10" width="60" height="36" rx="6"/><text data-id="t0" class="mono" x="274" y="28" dy=".35em" text-anchor="middle">0</text></g></svg>'

  const makeUnitMd = ({ isId }) => [
    isId ? '# Bobot bit biner' : '# Binary bit weights',
    'id: u1l1',
    isId ? 'recap: Empat [[bit]] membentuk [[pencacah]] kecil.' : 'recap: Four [[bit]] switches form a small [[counter]].',
    ...(isId ? ['covers: Biner'] : []),
    'terms:',
    isId ? '- Bit: Satu digit biner bernilai `0` atau `1`.' : '- Bit: A single binary digit holding `0` or `1`.',
    isId ? '- Pencacah: Rangkaian yang melangkah melewati `MOD-N` seperti `MOD-16`.' : '- Counter: A circuit stepping through `MOD-N` states such as `MOD-16`.',
    '',
    isId ? '## learn: Sakelar empat [[bit]]' : '## learn: Four [[bit]] switches',
    isId ? '<p>Ubah keempat [[bit]] dan periksa nilai [[pencacah]].</p>' : '<p>Flip all four [[bit]] switches and inspect the [[counter]] value.</p>',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      caption: isId ? ' Empat sakelar [[bit]] dengan bobot `8-4-2-1`.' : 'Four [[bit]] switches weighted `8-4-2-1`.',
      controls: [
        { id: 'b3', label: 'MSB (8)', kind: 'toggle', value: 1 },
        { id: 'b2', label: 'Bit 2 (4)', kind: 'toggle', value: 0 },
        { id: 'b1', label: 'Bit 1 (2)', kind: 'toggle', value: 1, format: 'bit' },
        { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 0, format: 'bit', onLabel: isId ? '1 (tinggi)' : '1 (high)', offLabel: isId ? '0 (rendah)' : '0 (low)' },
      ],
      bindings: [
        { target: 'g3', hi: 'b3' }, { target: 't3', text: 'b3' },
        { target: 'g2', hi: 'b2' }, { target: 't2', text: 'b2' },
        { target: 'g1', hi: 'b1' }, { target: 't1', text: 'b1' },
        { target: 'g0', hi: 'b0' }, { target: 't0', text: 'b0' },
      ],
      output: isId
        ? 'Biner: {b3}{b2}{b1}{b0} = Desimal {b3 * 8 + b2 * 4 + b1 * 2 + b0}'
        : 'Binary: {b3}{b2}{b1}{b0} = Decimal {b3 * 8 + b2 * 4 + b1 * 2 + b0}',
    }, null, 2),
    '---',
    nibbleSvg,
    '```',
    '',
    '## challenge',
    isId ? 'q: Atur keempat [[bit]] agar bernilai desimal `14`.' : 'q: Set the four [[bit]] switches to decimal `14`.',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      controls: [
        { id: 'b3', label: 'MSB (8)', kind: 'toggle', value: 0 },
        { id: 'b2', label: 'Bit 2 (4)', kind: 'toggle', value: 0 },
        { id: 'b1', label: 'Bit 1 (2)', kind: 'toggle', value: 1 },
        { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'g3', hi: 'b3' }, { target: 't3', text: 'b3' },
        { target: 'g2', hi: 'b2' }, { target: 't2', text: 'b2' },
        { target: 'g1', hi: 'b1' }, { target: 't1', text: 'b1' },
        { target: 'g0', hi: 'b0' }, { target: 't0', text: 'b0' },
      ],
      output: '{b3}{b2}{b1}{b0} = {b3 * 8 + b2 * 4 + b1 * 2 + b0}',
    }, null, 2),
    '---',
    nibbleSvg,
    '```',
    'goal: b3 == 1 && b2 == 1 && b1 == 1 && b0 == 0',
    'solution: b3=1, b2=1, b1=1, b0=0',
    isId ? 'why: `8 + 4 + 2 = 14` membutuhkan tiga [[bit]] teratas aktif.' : 'why: `8 + 4 + 2 = 14` turns on the top three [[bit]] positions.',
    '',
    '## blanks',
    isId ? 'q: Lengkapi aturan [[pencacah]] dan [[bit]].' : 'q: Complete the [[counter]] and [[bit]] rule.',
    'lang: text',
    isId
      ? 'code: Rangkaian memakai ____ serta ____ untuk menggeser data.'
      : 'code: The circuit uses ____ and ____ to shift data.',
    'answers:',
    isId ? '- komplemen dua penuh' : '- signed two complement',
    isId ? '- register geser kiri' : '- left shift register',
    isId ? 'why: Setiap [[pencacah]] memperbarui nilai [[bit]] secara berurutan.' : 'why: Every [[counter]] updates its [[bit]] positions in order.',
    '',
    isId ? '# Lab pencacah sebaris' : '# Inline counter lab',
    'id: u1l2',
    isId ? 'recap: [[Pencacah]] `MOD-N` membungkus kembali ke `0`.' : 'recap: A `MOD-N` [[counter]] wraps back to `0`.',
    ...(isId ? ['covers: Pencacah'] : []),
    '',
    isId ? '## learn: Eksperimen [[pencacah]]' : '## learn: [[Counter]] experiment',
    isId ? '<p>Uji [[pencacah]] `MOD-{2 ** n}` langsung di dalam kartu.</p>' : '<p>Test a `MOD-{2 ** n}` [[counter]] inside the card.</p>',
    '```viz',
    JSON.stringify({
      type: 'playground',
      kind: 'formula',
      caption: isId ? 'Hitung batas [[pencacah]].' : 'Compute the [[counter]] ceiling.',
      inputs: [
        { id: 'n', label: isId ? 'Lebar bit' : 'Bit width', kind: 'stepper', min: 2, max: 6, value: 4 },
        { id: 'en', label: isId ? 'Aktifkan' : 'Enable', kind: 'toggle', value: true },
      ],
      question: isId
        ? 'Berapa keadaan maksimum [[pencacah]] `MOD-{2 ** n}` untuk {n} [[bit]] saat {en}?'
        : 'What is the maximum state of a `MOD-{2 ** n}` [[counter]] with {n} [[bit]] lines while {en}?',
      answer: { expr: '(2 ** n) - 1', format: 'integer', label: isId ? 'Maksimum' : 'Maximum' },
    }, null, 2),
    '```',
    '',
    '## mcq',
    isId ? 'q: Berapa jumlah keadaan pada [[pencacah]] `4`-[[bit]]?' : 'q: How many states does a `4`-[[bit]] [[counter]] cycle through?',
    'o:',
    isId ? '- [ ] `8` keadaan berurutan' : '- [ ] `8` sequential states',
    isId ? '- [x] `16` keadaan berurutan' : '- [x] `16` sequential states',
    isId ? '- [ ] `15` keadaan berurutan' : '- [ ] `15` sequential states',
    isId ? 'why: Empat [[bit]] memberikan `2^4 = 16` keadaan pada [[pencacah]].' : 'why: Four [[bit]] wires yield `2^4 = 16` states in the [[counter]].',
    '',
    '## type',
    isId ? 'q: Berapa keadaan tertinggi pada [[pencacah]] `MOD-16`?' : 'q: What is the highest state value in a `MOD-16` [[counter]]?',
    isId ? 'expect: Satu bilangan bulat.' : 'expect: One integer.',
    'accept:',
    '- 15',
    'hint:',
    isId ? '- Mulai dari `0` pada setiap [[bit]].' : '- Start counting from `0` across every [[bit]].',
    isId ? '- Kurangi satu dari `16`.' : '- Subtract one from `16`.',
    isId ? 'why: Karena dimulai dari `0`, [[pencacah]] `MOD-16` berhenti di `15`.' : 'why: Starting at `0` means a `MOD-16` [[counter]] peaks at `15`.',
    '',
  ].join('\n')

  const makePgMd = ({ isId }) => [
    isId ? '# Lab Gerbang Logika' : '# Logic Gate Lab',
    'id: pg-gates',
    'unit: u1',
    isId ? 'summary: Rakit gerbang [[bit]] dengan `XOR`.' : 'summary: Wire [[bit]] gates with `XOR`.',
    '',
    '```playground',
    JSON.stringify({
      kind: 'logic',
      inputs: ['A', 'B'],
      outputs: ['Y'],
      gates: ['XOR', 'AND'],
      maxGates: 3,
      initial: { gates: [{ id: 'g1', type: 'XOR', inputs: ['A', 'B'] }], outputs: { Y: 'g1' } },
      goals: [
        {
          id: 'xor-bit',
          label: 'XOR',
          prompt: isId
            ? 'Keluarkan [[bit]] `1` hanya saat `A` dan `B` berbeda.'
            : 'Output [[bit]] `1` only when `A` and `B` differ.',
          expr: { Y: '(A && !B) || (!A && B)' },
        },
      ],
    }, null, 2),
    '```',
    '',
    isId ? '# Lab Rumus Pencacah' : '# Counter Formula Lab',
    'id: pg-mod',
    'unit: u1',
    isId ? 'summary: Hitung batas [[pencacah]] `MOD-N`.' : 'summary: Compute `MOD-N` [[counter]] limits.',
    '',
    '```playground',
    JSON.stringify({
      kind: 'formula',
      inputs: [
        { id: 'n', label: isId ? 'Bit' : 'Bits', kind: 'stepper', min: 2, max: 6, value: 3 },
        { id: 'dir', label: isId ? 'Naik' : 'Up', kind: 'toggle', value: true },
      ],
      question: isId
        ? 'Pada [[pencacah]] `MOD-{2 ** n}` ({dir}), berapa nilai tertingginya?'
        : 'In a `MOD-{2 ** n}` [[counter]] ({dir}), what is the peak state?',
      answer: { expr: '(2 ** n) - 1', format: 'integer', label: 'Peak' },
    }, null, 2),
    '```',
    '',
  ].join('\n')

  writeFileSync(join(dir, 'lessons/u1.md'), makeUnitMd({ isId: true }))
  writeFileSync(join(dir, 'locales/en/lessons/u1.md'), makeUnitMd({ isId: false }))
  writeFileSync(join(dir, 'locales/en/course.json'), JSON.stringify({
    title: 'Digital Logic',
    logoHtml: 'Digital <span>Logic</span>',
    heading: 'Bits, counters, and gates',
    subtitle: 'Bilingual digital logic course.',
    units: { u1: { title: 'Bits and Gates', blurb: 'Binary basics.' } },
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'playgrounds.md'), makePgMd({ isId: true }))
  writeFileSync(join(dir, 'locales/en/playgrounds.md'), makePgMd({ isId: false }))

  const built = lessons(root, 'build', 'logic-bi')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /^WARN:/m, built.out)

  const data = pageData(join(dir, 'index.html'))
  assert.match(data.PLAYGROUNDS[0].spec.goals[0].prompt, /<span class="g-term" data-term="bit">bit<\/span>.*<code>1<\/code>/)
  assert.match(data.PLAYGROUNDS[1].spec.question, /<span class="g-term" data-term="pencacah">pencacah<\/span>.*<code>MOD-\{2 \*\* n\}<\/code>/)
  assert.match(data.I18N.content.en.playgrounds[0].spec.goals[0].prompt, /<span class="g-term" data-term="bit">bit<\/span>.*<code>1<\/code>/)
  assert.match(data.I18N.content.en.playgrounds[1].spec.question, /<code>MOD-\{2 \*\* n\}<\/code>.*<span class="g-term" data-term="counter">counter<\/span>/)

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const reinit = lessons(root, 'init', 'roundtrip', '--from', 'page.html')
  assert.equal(reinit.code, 0, reinit.out)
  assert.equal(lessons(root, 'build', 'roundtrip').code, 0)

  const badProblems = validateCourse({
    COURSE: data.COURSE,
    GLOSSARY: data.GLOSSARY,
    UNITS: [{
      ...data.UNITS[0],
      lessons: [{
        id: 'u1l1',
        title: 'Bad',
        recap: 'Recap.',
        cards: [
          {
            t: 'learn',
            h: 'Bad param',
            body: `<p>Lead.</p><figure class="viz viz-ix" data-viz="param" data-spec="${JSON.stringify({
              kind: 'cells',
              ariaLabel: 'Cells',
              items: ['a', 'b'],
              highlight: 'i < 1',
              controls: [{ id: 'b0', label: 'B0', kind: 'toggle', value: 1, format: 'hex', onLabel: '' }],
              output: 'bad={missingVar + 1}',
            }).replace(/"/g, '&quot;')}"></figure>`,
          },
          { t: 'mcq', q: 'Q?', o: ['A', 'B'], a: 0, hint: 'H.', why: 'W.' },
          { t: 'learn', h: 'End', body: '<p>End.</p>' },
        ],
      }],
    }],
    PLAYGROUNDS: [{
      id: 'pg-bad',
      title: 'Bad formula',
      summary: 'S.',
      spec: {
        kind: 'formula',
        inputs: [{ id: 'n', label: 'n', kind: 'stepper', min: 1, max: 4, value: 2 }],
        question: 'Compute {2 ** missingN}.',
        answer: { expr: '2 ** n' },
      },
    }],
  })
  const msgs = badProblems.map(p => p.msg).join('\n')
  assert.match(msgs, /format must be "bit"/)
  assert.match(msgs, /onLabel must be a non-empty string/)
  assert.match(msgs, /output placeholder "\{missingVar \+ 1\}".*unknown variable "missingVar"/)
  assert.match(msgs, /question placeholder "\{2 \*\* missingN\}".*unknown variable "missingN"/)
})

test('selfcheck passes bilingual 4-bit toggle + cloze FLIP course at 400px and fails on leaked placeholders, booleans, markdown, or JS primitives in any locale', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const root = tmp(), dir = join(root, 'sc-bi')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  mkdirSync(join(dir, 'locales/en/lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Logika Digital',
    logoHtml: 'Logika <span>Digital</span>',
    heading: 'Bit dan pencacah',
    subtitle: 'Uji keterbacaan DOM lintas bahasa.',
    storageKey: 'sc-readability-bi-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n: {
      defaultLocale: 'id',
      locales: [
        { code: 'id', label: 'Bahasa Indonesia', short: 'ID' },
        { code: 'en', label: 'English', short: 'EN' },
      ],
    },
    units: [{ id: 'u1', title: 'Bit', blurb: 'Sakelar.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1', 'u1l2'] }],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Biner | `template.html` | |\n| Pencacah | `references/visuals.md` | |\n')

  const nibbleSvg = '<svg viewBox="0 0 320 56" role="img" aria-label="Empat sakelar bit"><g data-id="g3"><rect class="box" x="16" y="10" width="60" height="36" rx="6"/><text data-id="t3" class="mono" x="46" y="28" dy=".35em" text-anchor="middle">1</text></g><g data-id="g2"><rect class="box" x="92" y="10" width="60" height="36" rx="6"/><text data-id="t2" class="mono" x="122" y="28" dy=".35em" text-anchor="middle">0</text></g><g data-id="g1"><rect class="box" x="168" y="10" width="60" height="36" rx="6"/><text data-id="t1" class="mono" x="198" y="28" dy=".35em" text-anchor="middle">1</text></g><g data-id="g0"><rect class="box" x="244" y="10" width="60" height="36" rx="6"/><text data-id="t0" class="mono" x="274" y="28" dy=".35em" text-anchor="middle">0</text></g></svg>'

  const unitMd = isId => [
    isId ? '# Sakelar biner' : '# Binary switches',
    'id: u1l1',
    isId ? 'recap: Empat [[bit]] mewakili `0` sampai `15`.' : 'recap: Four [[bit]] switches represent `0` through `15`.',
    ...(isId ? ['covers: Biner'] : []),
    'terms:',
    isId ? '- Bit: Digit biner `0` atau `1`.' : '- Bit: Binary digit `0` or `1`.',
    isId ? '- Pencacah: Rangkaian `MOD-N`.' : '- Counter: A `MOD-N` circuit.',
    '',
    isId ? '## learn: Tiga sakelar [[bit]]' : '## learn: Three [[bit]] switches',
    isId ? '<p>Ubah ketiga [[bit]] di bawah.</p>' : '<p>Toggle the three [[bit]] switches below.</p>',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      controls: [
        { id: 'b2', label: 'Bit 2 (4)', kind: 'toggle', value: 1 },
        { id: 'b1', label: 'Bit 1 (2)', kind: 'toggle', value: 0 },
        { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 1 },
      ],
      bindings: [
        { target: 'g2', hi: 'b2' }, { target: 't2', text: 'b2' },
        { target: 'g1', hi: 'b1' }, { target: 't1', text: 'b1' },
        { target: 'g0', hi: 'b0' }, { target: 't0', text: 'b0' },
      ],
      output: isId
        ? 'Biner: {b2}{b1}{b0} = Desimal {b2 * 4 + b1 * 2 + b0}'
        : 'Binary: {b2}{b1}{b0} = Decimal {b2 * 4 + b1 * 2 + b0}',
    }, null, 2),
    '---',
    nibbleSvg,
    '```',
    '',
    '## challenge',
    isId ? 'q: Aktifkan [[bit]] hingga bernilai `6`.' : 'q: Set the [[bit]] switches to `6`.',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      controls: [
        { id: 'b2', label: 'Bit 2 (4)', kind: 'toggle', value: 0 },
        { id: 'b1', label: 'Bit 1 (2)', kind: 'toggle', value: 0 },
        { id: 'en', label: isId ? 'Gerbang' : 'Gate', kind: 'toggle', value: false },
      ],
      bindings: [
        { target: 'g3', hi: 'en' }, { target: 't3', text: 'en' },
        { target: 'g2', hi: 'b2' }, { target: 't2', text: 'b2' },
        { target: 'g1', hi: 'b1' }, { target: 't1', text: 'b1' },
      ],
      output: '{en}: {b2 * 4 + b1 * 2}',
    }, null, 2),
    '---',
    nibbleSvg,
    '```',
    'goal: en == 1 && b2 == 1 && b1 == 1',
    'solution: en=true, b2=1, b1=1',
    isId ? 'why: `4 + 2 = 6` saat [[bit]] aktif.' : 'why: `4 + 2 = 6` when both [[bit]] lines are active.',
    '',
    '## blanks',
    isId ? 'q: Lengkapi kalimat [[pencacah]] dan [[bit]].' : 'q: Complete the [[counter]] and [[bit]] sentence.',
    'lang: text',
    isId
      ? 'code: Sistem menyimpan satu ____ di dalam ____ utama.'
      : 'code: The system stores one ____ inside the main ____.',
    'answers:',
    '- bit',
    isId ? '- pembagi frekuensi detak sinkron' : '- synchronous clock divider stage',
    isId ? 'why: Keduanya menyusun [[pencacah]] berbasis [[bit]].' : 'why: Both build a [[bit]]-level [[counter]].',
    '',
    isId ? '# Pencacah modulo' : '# Modulo counter',
    'id: u1l2',
    isId ? 'recap: [[Pencacah]] kembali ke `0`.' : 'recap: A [[counter]] wraps to `0`.',
    ...(isId ? ['covers: Pencacah'] : []),
    '',
    isId ? '## learn: Batas [[pencacah]]' : '## learn: [[Counter]] ceiling',
    isId ? '<p>Setiap [[pencacah]] menggandakan keadaan tiap tambahan [[bit]].</p>' : '<p>Each extra [[bit]] doubles the [[counter]] states.</p>',
    '',
    '## mcq',
    isId ? 'q: Berapa batas [[pencacah]] `3`-[[bit]]?' : 'q: What is the state count of a `3`-[[bit]] [[counter]]?',
    'o:',
    isId ? '- [x] `8` keadaan' : '- [x] `8` states',
    isId ? '- [ ] `6` keadaan' : '- [ ] `6` states',
    isId ? 'hint: Hitung `2 * 2 * 2` untuk tiga [[bit]].' : 'hint: Multiply `2 * 2 * 2` for three [[bit]] lines.',
    isId ? 'why: Tiga [[bit]] menghasilkan `8` keadaan pada [[pencacah]].' : 'why: Three [[bit]] wires give `8` [[counter]] states.',
    '',
    '## type',
    isId ? 'q: Nilai tertinggi [[pencacah]] `MOD-8`?' : 'q: Peak value of a `MOD-8` [[counter]]?',
    isId ? 'expect: Satu angka.' : 'expect: One integer.',
    'accept:',
    '- 7',
    'hint:',
    isId ? '- Hitung dari `0` pada [[bit]].' : '- Count from `0` across [[bit]] states.',
    isId ? '- Satu di bawah `8`.' : '- One below `8`.',
    isId ? 'why: `MOD-8` memakai [[bit]] untuk `0` sampai `7` pada [[pencacah]].' : 'why: `MOD-8` uses [[bit]] states `0` through `7` on the [[counter]].',
    '',
  ].join('\n')

  const pgMd = isId => [
    isId ? '# Lab Pertama' : '# First Lab',
    'id: pg-1',
    'unit: u1',
    isId ? 'summary: Penjumlahan [[bit]].' : 'summary: [[Bit]] addition.',
    '',
    '```playground',
    JSON.stringify({ kind: 'arithmetic', ops: ['+'], bases: [2], defaultBase: 2, maxDigits: 4, initial: { a: '1010', b: '0011', op: '+', base: 2 } }, null, 2),
    '```',
    '',
    isId ? '# Lab Pencacah Kedua' : '# Second Counter Lab',
    'id: pg-2',
    'unit: u1',
    isId ? 'summary: Rumus [[pencacah]].' : 'summary: [[Counter]] formula.',
    '',
    '```playground',
    JSON.stringify({
      kind: 'formula',
      inputs: [
        { id: 'n', label: 'n', kind: 'stepper', min: 2, max: 5, value: 4 },
        { id: 'up', label: isId ? 'Naik' : 'Up', kind: 'toggle', value: true },
      ],
      question: isId
        ? 'Batas [[pencacah]] `MOD-{2 ** n}` ({up}) adalah:'
        : 'The `MOD-{2 ** n}` [[counter]] ({up}) ceiling is:',
      answer: { expr: '(2 ** n) - 1', format: 'integer' },
    }, null, 2),
    '```',
    '',
  ].join('\n')

  writeFileSync(join(dir, 'lessons/u1.md'), unitMd(true))
  writeFileSync(join(dir, 'locales/en/lessons/u1.md'), unitMd(false))
  writeFileSync(join(dir, 'locales/en/course.json'), JSON.stringify({
    title: 'Digital Logic',
    logoHtml: 'Digital <span>Logic</span>',
    heading: 'Bits and counters',
    subtitle: 'Cross-locale DOM readability check.',
    units: { u1: { title: 'Bits', blurb: 'Switches.' } },
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'playgrounds.md'), pgMd(true))
  writeFileSync(join(dir, 'locales/en/playgrounds.md'), pgMd(false))

  assert.equal(lessons(root, 'build', 'sc-bi').code, 0)
  const cleanHtml = read(dir, 'index.html')
  const cleanRes = await selfcheck(join(dir, 'index.html'))
  if (cleanRes.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(cleanRes.report, /^Self-check PASS\b/, cleanRes.report)
  assert.deepEqual(cleanRes.desktop, [])

  const cases = [
    [
      'secondary-locale lesson 2 raw markdown leak',
      cleanHtml.replace('doubles the <span class=\\"g-term\\"', '[[Bit]] and `rawTick` doubles the <span class=\\"g-term\\"'),
      /raw markdown syntax[\s\S]*u1l2 card 1 \(learn\) \[en\]/,
    ],
    [
      'secondary-locale playground 2 unexpanded placeholder leak',
      cleanHtml.replace('ceiling is:', 'ceiling {unexpanded_expr} is:'),
      /unexpanded template placeholder "\{unexpanded_expr\}"[\s\S]*playground pg-2 \[en\]/,
    ],
    [
      'concatenated boolean leak',
      cleanHtml.replace('Ubah ketiga', 'Status truefalsetruefalse pada ketiga'),
      /concatenated boolean "truefalsetruefalse"/i,
    ],
    [
      'unlocalized JS boolean leak in Indonesian visual output',
      cleanHtml.replace('Biner: {b2}{b1}{b0}', 'Status sakelar: true'),
      /unlocalized JS boolean "true"/,
    ],
    [
      'JS primitive NaN and object leak',
      cleanHtml.replace('Ubah ketiga', 'Hasil NaN dan [object Object] pada ketiga'),
      /leaked JS value "(?:NaN|\[object Object\])"/,
    ],
  ]

  for (const [label, mutatedHtml, pattern] of cases) {
    assert.notEqual(mutatedHtml, cleanHtml, `${label} replacement must modify HTML`)
    const p = join(root, `${label.replace(/\W+/g, '-')}.html`)
    writeFileSync(p, mutatedHtml)
    const r = await selfcheck(p)
    assert.match(r.report, /^Self-check FAIL:/, `${label} should fail selfcheck:\n${r.report}`)
    assert.match(r.report, pattern, `${label} should cite offending location/token:\n${r.report}`)
  }
})

test('selfcheck fails on low-resting-opacity SVG text and inert custom param controls, and passes when inputs mirror live inside neutral-resting SVGs', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const root = tmp(), dir = join(root, 'gate-clarity')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Gate Clarity',
    logoHtml: 'Gate <span>Clarity</span>',
    heading: 'Combinational gate circuits',
    subtitle: 'Visual clarity selfcheck.',
    storageKey: 'gate-clarity-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Gates', blurb: 'Live inputs and crisp resting boxes.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Combinational gates | `references/visuals.md` | |\n')

  const writeLesson = ({ mirrorInputs, ghostOpacity }) => {
    const svg = mirrorInputs
      ? `<svg viewBox="0 0 380 156" role="img" aria-label="Combinational gate circuit driving AND, NOT, and OR"><g data-id="pin-a"><rect class="box" x="8" y="8" width="54" height="26" rx="6"/><text data-id="txt-a" class="mono" x="35" y="21" dy=".35em" text-anchor="middle">A = 1</text></g><g data-id="pin-b"><rect class="box" x="8" y="60" width="54" height="26" rx="6"/><text data-id="txt-b" class="mono" x="35" y="73" dy=".35em" text-anchor="middle">B = 0</text></g><g data-id="pin-c"><rect class="box" x="8" y="112" width="54" height="26" rx="6"/><text data-id="txt-c" class="mono" x="35" y="125" dy=".35em" text-anchor="middle">C = 1</text></g><path class="edge" data-id="w-a" d="M62 21H88V34H112"/><path class="edge" data-id="w-b" d="M62 73H88V50H112"/><path class="edge" data-id="w-c" d="M62 125H112"/><g data-id="g-and"${ghostOpacity ? ' style="opacity:0.26"' : ''}><rect class="box" x="114" y="24" width="98" height="36" rx="8"/><text data-id="txt-and" class="mono" x="163" y="42" dy=".35em" text-anchor="middle">AND (1, 0)</text></g><g data-id="g-not"><rect class="box" x="114" y="107" width="98" height="36" rx="8"/><text data-id="txt-not" class="mono" x="163" y="125" dy=".35em" text-anchor="middle">NOT (1)</text></g><path class="edge" data-id="w-p" d="M212 42H238V74H262"/><path class="edge" data-id="w-q" d="M212 125H238V90H262"/><g data-id="g-or"><rect class="box" x="264" y="64" width="106" height="36" rx="8"/><text data-id="txt-or" class="mono" x="317" y="82" dy=".35em" text-anchor="middle">OR -&gt; Y = 0</text></g></svg>`
      : `<svg viewBox="0 0 360 124" role="img" aria-label="Combinational gate circuit without input pins"><g data-id="g-and"${ghostOpacity ? ' style="opacity:0.26"' : ''}><rect class="box" x="20" y="12" width="112" height="34" rx="8"/><text x="76" y="29" dy=".35em" text-anchor="middle">AND (A, B)</text></g><g data-id="g-not"><rect class="box" x="20" y="72" width="112" height="34" rx="8"/><text x="76" y="89" dy=".35em" text-anchor="middle">NOT (C)</text></g><path class="edge" data-id="w-p" d="M132 29H180V51H208"/><path class="edge" data-id="w-q" d="M132 89H180V67H208"/><g data-id="g-or"><rect class="box" x="210" y="42" width="116" height="34" rx="8"/><text data-id="txt-or" x="268" y="59" dy=".35em" text-anchor="middle">OR -&gt; Y = 0</text></g></svg>`

    const bindings = mirrorInputs
      ? [
          { target: 'pin-a', hi: 'A' },
          { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" },
          { target: 'w-a', hi: 'A' },
          { target: 'pin-b', hi: 'B' },
          { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" },
          { target: 'w-b', hi: 'B' },
          { target: 'pin-c', hi: 'C' },
          { target: 'txt-c', text: "C ? 'C = 1' : 'C = 0'" },
          { target: 'w-c', hi: 'C' },
          { target: 'g-and', hi: 'A && B' },
          { target: 'txt-and', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
          { target: 'w-p', hi: 'A && B' },
          { target: 'g-not', hi: '!C' },
          { target: 'txt-not', text: "C ? 'NOT (1)' : 'NOT (0)'" },
          { target: 'w-q', hi: '!C' },
          { target: 'g-or', hi: '(A && B) || !C' },
          { target: 'txt-or', text: "(A && B) || !C ? 'OR -> Y = 1' : 'OR -> Y = 0'" },
        ]
      : [
          { target: 'g-and', hi: 'A && B' },
          { target: 'w-p', hi: 'A && B' },
          { target: 'g-not', hi: '!C' },
          { target: 'w-q', hi: '!C' },
          { target: 'g-or', hi: '(A && B) || !C' },
          { target: 'txt-or', text: "(A && B) || !C ? 'OR -> Y = 1' : 'OR -> Y = 0'" },
        ]

    writeFileSync(join(dir, 'lessons/u1.md'), [
      '# Two-stage gate network',
      'id: u1l1',
      'recap: A [[logic gate]] network combines `AND`, `NOT`, and `OR` stages.',
      'covers: Combinational gates',
      'terms:',
      '- Logic gate: A circuit stage computing one Boolean output from binary inputs.',
      '',
      '## learn: Trace three inputs through [[logic gate]] stages',
      '<p>Toggle each input to watch signal levels propagate through every [[logic gate]].</p>',
      '```viz',
      JSON.stringify({
        type: 'param',
        kind: 'custom',
        caption: 'Toggle `A`, `B`, and `C`.',
        controls: [
          { id: 'A', label: 'A', kind: 'toggle', value: 1 },
          { id: 'B', label: 'B', kind: 'toggle', value: 0 },
          { id: 'C', label: 'C', kind: 'toggle', value: 1 },
        ],
        bindings,
        output: 'P = {A && B ? 1 : 0}, Q = {!C ? 1 : 0}, Y = {(A && B) || !C ? 1 : 0}',
      }, null, 2),
      '---',
      svg,
      '```',
      '',
      '## mcq',
      'q: Which input assignment forces `AND (A, B)` to output `1`?',
      'o:',
      '- [ ] `A = 1` and `B = 0`',
      '- [x] `A = 1` and `B = 1`',
      '- [ ] `A = 0` and `B = 1`',
      'why: An `AND` [[logic gate]] outputs `1` only when both inputs carry `1`.',
      '',
      '## type',
      'q: When `A = 1`, `B = 0`, and `C = 1`, what output `Y` does this [[logic gate]] network produce?',
      'expect: A single binary digit.',
      'accept:',
      '- 0',
      'hint:',
      '- Evaluate `P = A AND B` and `Q = NOT C` first.',
      '- Combine `P` and `Q` through the final `OR` stage.',
      'why: `1 AND 0 = 0` and `NOT 1 = 0`, so the final [[logic gate]] computes `0 OR 0 = 0`.',
      '',
    ].join('\n'))
  }

  writeLesson({ mirrorInputs: false, ghostOpacity: true })
  const built1 = lessons(root, 'build', 'gate-clarity')
  assert.equal(built1.code, 0, built1.out)
  const brokenRes = await selfcheck(join(dir, 'index.html'))
  if (brokenRes.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(brokenRes.report, /^Self-check FAIL:/, brokenRes.report)
  assert.match(brokenRes.report, /AND \(A, B\).*opacity/i, brokenRes.report)
  assert.match(brokenRes.report, /param control "A"/i, brokenRes.report)
  assert.ok(brokenRes.desktop.some(m => /AND \(A, B\).*opacity/i.test(m)), JSON.stringify(brokenRes.desktop))
  assert.ok(brokenRes.desktop.some(m => /param control "A"/i.test(m)), JSON.stringify(brokenRes.desktop))

  writeLesson({ mirrorInputs: true, ghostOpacity: false })
  const built2 = lessons(root, 'build', 'gate-clarity')
  assert.equal(built2.code, 0, built2.out)
  const cleanRes = await selfcheck(join(dir, 'index.html'))
  assert.match(cleanRes.report, /^Self-check PASS\b/, cleanRes.report)
  assert.deepEqual(cleanRes.desktop, [])
})

test('directed flow attributes (data-flow and edge flow) validate in schema, round-trip through init --from, pass selfcheck, and sync viz.resetView i18n', async t => {
  assert.equal(UI_EN['viz.resetView'], 'Reset view')
  assert.equal(UI_ID['viz.resetView'], 'Reset posisi')
  assert.match(readFileSync(TEMPLATE, 'utf8'), /"viz\.resetView"\s*:\s*"Reset view"/)

  const root = tmp()
  const dir = join(root, 'directed-flow')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Directed Flow',
    logoHtml: 'Directed <span>Flow</span>',
    heading: 'Signal pipelines',
    subtitle: 'Left-to-right and top-to-bottom stages.',
    storageKey: 'directed-flow-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Pipelines.', color: '#0d7f7a', dark: '#2eb5ae', lessons: ['u1l1'] }],
  }, null, 2))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Signal pipelines | `src/pipe.ts` | u1l1 |\n')

  const writeFlowLesson = flowAttr => {
    writeFileSync(join(dir, 'lessons/u1.md'), [
      '# Signal pipelines',
      'id: u1l1',
      'recap: Every [[pipeline stage]] forwards values from source to output.',
      'covers: Signal pipelines',
      'terms:',
      '- Pipeline stage: One processing block connected in causal flow order.',
      '',
      '## learn: Left-to-right and top-to-bottom [[pipeline stage]] diagrams',
      '<p>Follow each [[pipeline stage]] from input on the left to output on the right.</p>',
      `<figure class="viz" data-flow><svg viewBox="0 0 320 60" role="img" aria-label="Left to right pipeline"><rect class="box" x="10" y="12" width="84" height="36" rx="8"/><text x="52" y="30" dy=".35em" text-anchor="middle">Input</text><path class="edge" d="M94 30H120"/><rect class="box hi" x="122" y="12" width="84" height="36" rx="8"/><text x="164" y="30" dy=".35em" text-anchor="middle">Stage</text><path class="edge flow" d="M206 30H232"/><rect class="box" x="234" y="12" width="76" height="36" rx="8"/><text x="272" y="30" dy=".35em" text-anchor="middle">Output</text></svg></figure>`,
      `<figure class="viz"><svg ${flowAttr} viewBox="0 0 320 112" role="img" aria-label="Top to bottom pipeline"><rect class="box" x="110" y="8" width="100" height="30" rx="8"/><text x="160" y="23" dy=".35em" text-anchor="middle">Source</text><path class="edge" d="M160 38V68"/><rect class="box hi" x="110" y="70" width="100" height="30" rx="8"/><text x="160" y="85" dy=".35em" text-anchor="middle">Sink</text><path class="edge back" d="M110 85H72V23H108"/></svg></figure>`,
      '',
      '## mcq',
      'q: Where do inputs sit in a left-to-right [[pipeline stage]] diagram?',
      'o:',
      '- [x] On the left side feeding intermediate stages',
      '- [ ] On the right side after the output block',
      '- [ ] Floating disconnected from every stage arrow',
      'why: Left-to-right flow places inputs on the left and routes arrows forward to outputs on the right.',
      '',
      '## type',
      'q: Which arrow class marks a return loop leading to an earlier [[pipeline stage]]?',
      'expect: One or two class tokens.',
      'accept:',
      '- back',
      '- edge back',
      'hint:',
      '- Forward flow uses solid or marching directional `.edge` paths.',
      '- Return paths add a four-letter modifier class.',
      'why: Reserve `edge back` for return loops.',
      '',
    ].join('\n'))
  }

  writeFlowLesson('data-flow="diagonal"')
  const badBuild = lessons(root, 'build', 'directed-flow')
  assert.notEqual(badBuild.code, 0)
  assert.match(badBuild.out, /data-flow/i)

  writeFlowLesson('data-flow=')
  const emptyUnquoted = lessons(root, 'build', 'directed-flow')
  assert.notEqual(emptyUnquoted.code, 0)
  assert.match(emptyUnquoted.out, /data-flow/i)

  writeFlowLesson('data-flow="tb" aria-note="mentions data-flow=diagonal in quoted text"')
  const okBuild = lessons(root, 'build', 'directed-flow')
  assert.equal(okBuild.code, 0, okBuild.out)

  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const imported = lessons(root, 'init', 'roundtrip', '--from', 'page.html')
  assert.equal(imported.code, 0, imported.out)
  const importedMd = read(root, 'roundtrip/lessons/u1.md')
  assert.match(importedMd, /data-flow/)
  assert.match(importedMd, /class="edge flow"/)
  assert.equal(lessons(root, 'build', 'roundtrip').code, 0)

  if (!CHROME) return t.skip('no Chrome found; set CHROME_PATH')
  const sc = await selfcheck(join(dir, 'index.html'))
  if (sc.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(sc.report, /^Self-check PASS\b/, sc.report)
  assert.deepEqual(sc.desktop, [])
})

test('selfcheck fails with box-too-close on cramped connected SVG nodes and passes once nodes have >= 20-28 units clearance', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const root = tmp()
  const dir = join(root, 'node-spacing')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Node Spacing',
    logoHtml: 'Node <span>Spacing</span>',
    heading: 'Diagram breathing room',
    subtitle: 'Minimum clearance between connected nodes.',
    storageKey: 'node-spacing-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [{ id: 'u1', title: 'Unit 1', blurb: 'Clearance.', color: '#0d7f7a', dark: '#2eb5ae', lessons: ['u1l1'] }],
  }, null, 2))
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Diagram clearance | `src/gates.ts` | u1l1 |\n')

  const writeSpacingLesson = spacious => {
    const svg = spacious
      ? `<svg viewBox="0 0 380 96" role="img" aria-label="Two input pins A and B driving an AND gate to output Y"><g data-id="pin-a"><rect class="box" x="10" y="8" width="66" height="28" rx="6"/><text data-id="txt-a" class="mono" x="43" y="22" dy=".35em" text-anchor="middle">A = 1</text></g><g data-id="pin-b"><rect class="box" x="10" y="60" width="66" height="28" rx="6"/><text data-id="txt-b" class="mono" x="43" y="74" dy=".35em" text-anchor="middle">B = 0</text></g><path class="edge" data-id="w-a" d="M76 22H98V38H122"/><path class="edge" data-id="w-b" d="M76 74H98V58H122"/><g data-id="gate"><rect class="box" x="124" y="28" width="112" height="40" rx="8"/><text data-id="txt-gate" class="mono" x="180" y="48" dy=".35em" text-anchor="middle">AND (1, 0)</text></g><path class="edge" data-id="w-y" d="M236 48H282"/><g data-id="out-y"><rect class="box" x="284" y="34" width="84" height="28" rx="6"/><text data-id="txt-y" class="mono" x="326" y="48" dy=".35em" text-anchor="middle">Y = 0</text></g></svg>`
      : `<svg viewBox="0 0 320 76" role="img" aria-label="Two cramped input pins driving an AND gate"><g data-id="pin-a"><rect class="box" x="8" y="8" width="58" height="26" rx="6"/><text data-id="txt-a" class="mono" x="37" y="21" dy=".35em" text-anchor="middle">A = 1</text></g><g data-id="pin-b"><rect class="box" x="8" y="42" width="58" height="26" rx="6"/><text data-id="txt-b" class="mono" x="37" y="55" dy=".35em" text-anchor="middle">B = 0</text></g><path class="edge" data-id="w-a" d="M66 21H104"/><path class="edge" data-id="w-b" d="M66 55H104"/><g data-id="gate"><rect class="box" x="106" y="19" width="104" height="38" rx="8"/><text data-id="txt-gate" class="mono" x="158" y="38" dy=".35em" text-anchor="middle">AND (1, 0)</text></g><path class="edge" data-id="w-y" d="M210 38H248"/><g data-id="out-y"><rect class="box" x="250" y="25" width="62" height="26" rx="6"/><text data-id="txt-y" class="mono" x="281" y="38" dy=".35em" text-anchor="middle">Y = 0</text></g></svg>`

    writeFileSync(join(dir, 'lessons/u1.md'), [
      '# Gate diagram spacing',
      'id: u1l1',
      'recap: Every [[gate pin]] keeps clear visual separation from neighbouring stages.',
      'covers: Diagram clearance',
      'terms:',
      '- Gate pin: An input or output terminal feeding a Boolean stage.',
      '',
      '## learn: Trace two [[gate pin]] signals into `AND`',
      '<p>Flip each [[gate pin]] toggle to drive `Y`.</p>',
      '```viz',
      JSON.stringify({
        type: 'param',
        kind: 'custom',
        caption: 'Toggle `A` and `B`.',
        controls: [
          { id: 'A', label: 'A', kind: 'toggle', value: 1 },
          { id: 'B', label: 'B', kind: 'toggle', value: 0 },
        ],
        bindings: [
          { target: 'pin-a', hi: 'A' },
          { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" },
          { target: 'w-a', hi: 'A' },
          { target: 'pin-b', hi: 'B' },
          { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" },
          { target: 'w-b', hi: 'B' },
          { target: 'gate', hi: 'A && B' },
          { target: 'txt-gate', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
          { target: 'w-y', hi: 'A && B' },
          { target: 'out-y', hi: 'A && B' },
          { target: 'txt-y', text: "A && B ? 'Y = 1' : 'Y = 0'" },
        ],
        output: 'A = {A}, B = {B} -> Y = {A && B ? 1 : 0}',
      }, null, 2),
      '---',
      svg,
      '```',
      '',
      '## mcq',
      'q: Which [[gate pin]] assignment produces `Y = 1`?',
      'o:',
      '- [x] `A = 1` and `B = 1`',
      '- [ ] `A = 1` and `B = 0`',
      '- [ ] `A = 0` and `B = 1`',
      'why: Both [[gate pin]] inputs must carry `1` for `AND` to output `1`.',
      '',
      '## type',
      'q: When `A = 1` and `B = 0`, what binary digit leaves the `AND` [[gate pin]] output?',
      'expect: A single binary digit.',
      'accept:',
      '- 0',
      'hint:',
      '- Check whether both inputs carry `1`.',
      '- One `0` forces `AND` low.',
      'why: `1 AND 0` evaluates to `0` at the output [[gate pin]].',
      '',
    ].join('\n'))
  }

  writeSpacingLesson(false)
  assert.equal(lessons(root, 'build', 'node-spacing').code, 0)
  const crampedRes = await selfcheck(join(dir, 'index.html'))
  if (crampedRes.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(crampedRes.report, /^Self-check FAIL:/, crampedRes.report)
  assert.match(crampedRes.report, /box-too-close/, crampedRes.report)
  assert.ok(crampedRes.desktop.some(m => m.includes('box-too-close')), JSON.stringify(crampedRes.desktop))

  writeSpacingLesson(true)
  assert.equal(lessons(root, 'build', 'node-spacing').code, 0)
  const cleanRes = await selfcheck(join(dir, 'index.html'))
  assert.match(cleanRes.report, /^Self-check PASS\b/, cleanRes.report)
  assert.deepEqual(cleanRes.desktop, [])
})

test('viz-cards HTML stages compile, round-trip through init --from, validate schema/i18n parity, and pass 400px/1280px selfcheck', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  const cardsStage = isId => `<div class="viz-cards">
  <div class="viz-card" data-id="c3"><span class="viz-card-k">${isId ? 'Bobot 8' : 'MSB (8)'}</span><span class="viz-card-v mono" data-id="v3">1</span><small>2^3</small></div>
  <div class="viz-card" data-id="c2"><span class="viz-card-k">${isId ? 'Bobot 4' : 'Weight 4'}</span><span class="viz-card-v mono" data-id="v2">0</span><small>2^2</small></div>
  <div class="viz-card" data-id="c1"><span class="viz-card-k">${isId ? 'Bobot 2' : 'Weight 2'}</span><span class="viz-card-v mono" data-id="v1">1</span><small>2^1</small></div>
  <div class="viz-card" data-id="c0"><span class="viz-card-k">${isId ? 'Bobot 1' : 'LSB (1)'}</span><span class="viz-card-v mono" data-id="v0">0</span><small>2^0</small></div>
</div>`

  const badTargetSpan = validateLesson({
    id: 'l1',
    title: 'Cards',
    recap: 'Recap.',
    cards: [
      { t: 'learn', h: 'One', body: '<p>Intro.</p>' },
      { t: 'learn', h: 'Two', body: '<p>More.</p>' },
      {
        t: 'hotspot',
        q: '<p>Tap one.</p><figure class="viz"><div class="viz-cards"><div class="viz-card" data-id="c1"><span class="viz-card-v" data-id="inner">A</span></div><div class="viz-card" data-id="c2"><span class="viz-card-v">B</span></div></div></figure>',
        targets: ['inner: Inner span', 'c2: Card B'],
        a: [1],
        hint: 'Pick B.',
        why: 'Targets must be .viz-card items.',
      },
    ],
  })
  assert.match(badTargetSpan.map(p => p.msg).join('\n'), /viz-card/)

  const badAnimOnCards = validateLesson({
    id: 'l1',
    title: 'Cards',
    recap: 'Recap.',
    cards: [
      { t: 'learn', h: 'Anim', body: '<figure class="viz" data-anim="cells"><div class="viz-cards"><div class="viz-card">1</div></div></figure>' },
      { t: 'learn', h: 'Two', body: '<p>More.</p>' },
      { t: 'mcq', q: 'Pick?', o: ['A', 'B', 'C'], a: 0, why: 'A.' },
    ],
  })
  assert.match(badAnimOnCards.map(p => p.msg).join('\n'), /requires an inline <svg>/)

  const parityProblems = validateLessonParity(
    {
      id: 'l1',
      cards: [{ t: 'learn', h: 'A', body: '<figure class="viz viz-ix" data-viz="switch" data-spec="{&quot;views&quot;:[{&quot;label&quot;:&quot;One&quot;,&quot;note&quot;:&quot;1&quot;,&quot;hi&quot;:[&quot;c1&quot;]},{&quot;label&quot;:&quot;Two&quot;,&quot;note&quot;:&quot;2&quot;,&quot;hi&quot;:[&quot;c2&quot;]}]}"><div class="viz-cards"><div class="viz-card" data-id="c1">1</div><div class="viz-card" data-id="c2">2</div></div></figure>' }],
    },
    {
      id: 'l1',
      cards: [{ t: 'learn', h: 'A', body: '<figure class="viz viz-ix" data-viz="switch" data-spec="{&quot;views&quot;:[{&quot;label&quot;:&quot;Satu&quot;,&quot;note&quot;:&quot;1&quot;,&quot;hi&quot;:[&quot;c1&quot;]},{&quot;label&quot;:&quot;Dua&quot;,&quot;note&quot;:&quot;2&quot;,&quot;hi&quot;:[&quot;c2&quot;]}]}"><svg viewBox="0 0 320 60" role="img" aria-label="Dua"><g data-id="c1"><rect class="box" x="10" y="10" width="80" height="32"/></g><g data-id="c2"><rect class="box" x="120" y="10" width="80" height="32"/></g></svg></figure>' }],
    },
    'id',
  )
  assert.match(parityProblems.map(p => p.msg).join('\n'), /structure does not match default locale/)

  const root = tmp(), dir = join(root, 'cards-course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  mkdirSync(join(dir, 'locales/id/lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Place Weights',
    logoHtml: 'Place <span>Weights</span>',
    heading: 'Un-wired bit cards',
    subtitle: 'Responsive CSS-wrapping .viz-cards stages.',
    storageKey: 'viz-cards-stage-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n: {
      defaultLocale: 'en',
      locales: [
        { code: 'en', label: 'English', short: 'EN' },
        { code: 'id', label: 'Bahasa Indonesia', short: 'ID' },
      ],
    },
    units: [{ id: 'u1', title: 'Bits', blurb: 'Weights.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'locales/id/course.json'), JSON.stringify({
    title: 'Bobot Bit',
    logoHtml: 'Bobot <span>Bit</span>',
    heading: 'Kartu bit fleksibel',
    subtitle: 'Tahap HTML .viz-cards responsif.',
    units: { u1: { title: 'Bit', blurb: 'Bobot.' } },
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| Bit cards | `references/visuals.md` | |\n')

  const makeUnitMd = isId => [
    isId ? '# Kartu bobot bit' : '# Bit weight cards',
    'id: u1l1',
    isId ? 'recap: Empat kartu [[nibble]] membungkus rapi.' : 'recap: Four [[nibble]] cards wrap cleanly.',
    ...(isId ? [] : ['covers: Bit cards']),
    'terms:',
    isId ? '- Nibble: Empat digit biner dalam satu kelompok.' : '- Nibble: A group of four binary digits.',
    '',
    isId ? '## learn: Sakelar [[nibble]] langsung' : '## learn: Live [[nibble]] switches',
    isId ? '<p>Ubah keempat sakelar [[nibble]] di bawah.</p>' : '<p>Toggle the four [[nibble]] switches below.</p>',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      controls: [
        { id: 'b3', label: isId ? 'Bobot 8' : 'MSB (8)', kind: 'toggle', value: 1 },
        { id: 'b2', label: isId ? 'Bobot 4' : 'Weight 4', kind: 'toggle', value: 0 },
        { id: 'b1', label: isId ? 'Bobot 2' : 'Weight 2', kind: 'toggle', value: 1 },
        { id: 'b0', label: isId ? 'Bobot 1' : 'LSB (1)', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'c3', hi: 'b3' }, { target: 'v3', text: 'b3' },
        { target: 'c2', hi: 'b2' }, { target: 'v2', text: 'b2' },
        { target: 'c1', hi: 'b1' }, { target: 'v1', text: 'b1' },
        { target: 'c0', hi: 'b0' }, { target: 'v0', text: 'b0' },
      ],
      output: isId ? 'Nilai = {b3 * 8 + b2 * 4 + b1 * 2 + b0}' : 'Value = {b3 * 8 + b2 * 4 + b1 * 2 + b0}',
    }, null, 2),
    '---',
    cardsStage(isId),
    '```',
    '',
    isId ? '## learn: Periksa dan bandingkan [[nibble]]' : '## learn: Inspect and switch [[nibble]] modes',
    isId ? '<p>Ketuk kartu [[nibble]] atau ganti tab tanda.</p>' : '<p>Tap any [[nibble]] card or switch sign modes.</p>',
    '```viz',
    JSON.stringify({
      type: 'inspect',
      initial: 'c3',
      items: {
        c3: { title: isId ? 'Bit paling kiri' : 'Most significant bit', detail: isId ? 'Bernilai `8` pada [[nibble]].' : 'Carries `8` in a [[nibble]].', related: ['c2'] },
        c0: { title: isId ? 'Bit paling kanan' : 'Least significant bit', detail: isId ? 'Bernilai `1` pada [[nibble]].' : 'Carries `1` in a [[nibble]].' },
      },
    }, null, 2),
    '---',
    cardsStage(isId),
    '```',
    '```viz',
    JSON.stringify({
      type: 'switch',
      views: [
        { label: isId ? 'Tak bertanda' : 'Unsigned', note: isId ? 'MSB menambah `+8`.' : 'MSB adds `+8`.', hi: ['c3'], text: { v3: '+8' } },
        { label: isId ? 'Komplemen 2' : 'Signed', note: isId ? 'MSB mengurangi `-8`.' : 'MSB subtracts `-8`.', hi: ['c3'], text: { v3: '-8' } },
      ],
    }, null, 2),
    '---',
    cardsStage(isId),
    '```',
    '',
    '## hotspot',
    isId
      ? 'q: Pilih kartu [[nibble]] yang mewakili `2^2`.\n<figure class="viz">' + cardsStage(true).replace(/\n/g, '') + '</figure>'
      : 'q: Pick the [[nibble]] card representing `2^2`.\n<figure class="viz">' + cardsStage(false).replace(/\n/g, '') + '</figure>',
    'targets:',
    isId ? '- [ ] c3: Bobot 8' : '- [ ] c3: MSB (8)',
    isId ? '- [x] c2: Bobot 4' : '- [x] c2: Weight 4',
    isId ? '- [ ] c1: Bobot 2' : '- [ ] c1: Weight 2',
    isId ? '- [ ] c0: Bobot 1' : '- [ ] c0: LSB (1)',
    isId ? 'why: `2^2 = 4` berada pada kartu kedua dalam [[nibble]].' : 'why: `2^2 = 4` sits on the second card in the [[nibble]].',
    '',
  ].join('\n')

  writeFileSync(join(dir, 'lessons/u1.md'), makeUnitMd(false))
  writeFileSync(join(dir, 'locales/id/lessons/u1.md'), makeUnitMd(true))

  const built = lessons(root, 'build', 'cards-course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /WARN:/, built.out)

  const sc = await selfcheck(join(dir, 'index.html'))
  if (sc.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(sc.report, /^Self-check PASS\b/, sc.report)
  assert.deepEqual(sc.desktop, [])

  const reinit = join(root, 'reimported')
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const imported = lessons(root, 'init', 'reimported', '--from', join(dir, 'index.html'))
  assert.equal(imported.code, 0, imported.out)
  assert.match(read(reinit, 'lessons/u1.md'), /class="viz-cards"/)
  const rebuilt = lessons(root, 'build', 'reimported')
  assert.equal(rebuilt.code, 0, rebuilt.out)
})

test('lesson-order glossary audit catches forward [[Term]] links, future-unit quiz acronyms and code tokens, and preserves adjacent HTML tag boundaries', () => {
  const root = tmp(), dir = join(root, 'order-course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Logic Order',
    logoHtml: 'Logic <span>Order</span>',
    heading: 'Combinational before sequential',
    subtitle: 'Strict lesson-order derivation check.',
    storageKey: 'logic-order-test-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    units: [
      { id: 'u1', title: 'Gates', blurb: 'Combinational logic.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] },
      { id: 'u2', title: 'Clocks', blurb: 'Sequential storage.', color: '#2563eb', dark: '#1d4ed8', lessons: ['u2l1'] },
    ],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), [
    '| Area | Sources | Lessons |',
    '|---|---|---|',
    '| Combinational gates | `gates-spec` | |',
    '| Sequential clocks | `clocks-spec` | |',
    '',
  ].join('\n'))

  const gateCardsHtml = '<figure class="viz"><div class="viz-cards"><div class="viz-card"><span class="viz-card-v">AND</span><small class="mono">Y = A · B</small></div><div class="viz-card"><span class="viz-card-v">OR</span><small class="mono">Y = A + B</small></div></div></figure>'

  const makeU1 = ({ leaky }) => [
    '# Basic gates',
    'id: u1l1',
    'recap: Each [[Gate]] computes its output directly from present inputs.',
    'covers: Combinational gates',
    'terms:',
    '- Gate: Combinational circuit computing one output bit from current inputs.',
    '',
    '## learn: Comparing [[Gate]] rules',
    leaky
      ? '<p>An `AND` [[Gate]] requires all inputs high, an `OR` [[Gate]] accepts any high input, and later units chain them into [[flip-flops|Flip-flop]].</p>'
      : '<p>An `AND` [[Gate]] requires all inputs high, while an `OR` [[Gate]] outputs high whenever any input is high.</p>',
    '```viz',
    JSON.stringify({
      type: 'switch',
      views: [
        { label: 'AND rule', note: 'Both inputs high produces `1`.', hi: ['c-and'] },
        { label: 'OR rule', note: 'Any high input produces `1`.', hi: ['c-or'] },
      ],
    }, null, 2),
    '---',
    '<div class="viz-cards"><div class="viz-card" data-id="c-and"><span class="viz-card-k">All inputs</span><span class="viz-card-v">AND gate</span></div><div class="viz-card" data-id="c-or"><span class="viz-card-k">Any input</span><span class="viz-card-v">OR gate</span></div></div>',
    '```',
    '',
    '## mcq',
    leaky
      ? `q: Which [[Gate]] card below pulses on CLK inside \`clock_divider\`?\n${gateCardsHtml}`
      : `q: Which [[Gate]] rule requires every input wire to hold \`1\`?\n${gateCardsHtml}`,
    'o:',
    '- [x] `AND` outputs high only when all inputs hold high',
    '- [ ] `OR` outputs high whenever at least one input holds high',
    'hint: Inspect both boolean equations shown on the cards.',
    'why: `AND` multiplies its inputs so every input on the [[Gate]] must be `1`.',
    '',
    '## type',
    'q: What digit does an `AND` [[Gate]] output when inputs are `1` and `1`?',
    'expect: One binary digit.',
    'accept:',
    '- 1',
    'hint:',
    '- Both input wires hold high.',
    '- Multiply one by one.',
    leaky
      ? 'why: A [[Gate]] computes `1` immediately without waiting like a [[Latch]].'
      : 'why: A [[Gate]] computes `1` immediately when both inputs are `1`.',
    '',
  ].join('\n')

  writeFileSync(join(dir, 'lessons/u2.md'), [
    '# Clocked storage',
    'id: u2l1',
    'recap: A [[Flip-flop]] samples on CLK edges to drive a [[Divider]], unlike a level [[Latch]].',
    'covers: Sequential clocks',
    'terms:',
    '- Flip-flop: Edge-triggered storage element updated on CLK transitions.',
    '- Latch: Level-sensitive storage element transparent while enabled.',
    '- Divider: Frequency stage built from `clock_divider` flip-flops.',
    '',
    '## learn: From [[Latch]] to [[Flip-flop]] and [[Divider]]',
    '<p>A [[Latch]] follows its input while enabled, whereas a [[Flip-flop]] samples on a `CLK` edge inside a `clock_divider` [[Divider]] stage.</p>',
    '',
    '## mcq',
    'q: When does a [[Flip-flop]] inside a `clock_divider` [[Divider]] capture a new bit?',
    'o:',
    '- [x] On the active `CLK` transition edge rather than steady levels',
    '- [ ] Throughout the entire high level like a transparent latch',
    'hint: Compare edge sampling on a [[Flip-flop]] against a [[Latch]].',
    'why: Edge triggering lets a [[Flip-flop]] step a [[Divider]] once per `CLK` pulse.',
    '',
    '## type',
    'q: How many stable bit states can one [[Flip-flop]] hold between `CLK` edges?',
    'expect: Whole count of states.',
    'accept:',
    '- 2',
    'hint:',
    '- A binary cell stores zero or one.',
    '- Count both binary digits.',
    'why: One [[Flip-flop]] stores `0` or `1`, giving `2` stable states.',
    '',
  ].join('\n'))

  writeFileSync(join(dir, 'lessons/u1.md'), makeU1({ leaky: true }))
  const leaky = lessons(root, 'build', 'order-course')
  assert.equal(leaky.code, 0, leaky.out)
  assert.doesNotMatch(leaky.out, /acronym "(?:ANDY|ORY|BORY)"/, leaky.out)
  assert.match(leaky.out, /WARN:.*lessons\/u1\.md:.*acronym "CLK" appears in quiz without appearing in a prior learn card or terms:/, leaky.out)
  assert.match(leaky.out, /WARN:.*lessons\/u1\.md:.*code term "clock_divider" appears in quiz without appearing in a prior learn card or terms:/, leaky.out)
  assert.match(leaky.out, /WARN:.*lessons\/u1\.md:.*learn card 1:.*glossary term "Flip-flop" is used before lesson u2l1 defines it/, leaky.out)
  assert.match(leaky.out, /WARN:.*lessons\/u1\.md:.*type card 3:.*glossary term "Latch" is used before lesson u2l1 defines it/, leaky.out)

  const leakyData = pageData(join(dir, 'index.html'))
  const directCov = analyzeGlossaryCoverage({
    ...leakyData,
    TERM_LESSONS: { gate: 'u1l1', 'flip-flop': 'u2l1', latch: 'u2l1', divider: 'u2l1' },
  })
  assert.ok(directCov.warnings.some(w => w.kind === 'forward_term_link' && w.lesson === 'u1l1' && w.find === 'Flip-flop'))
  assert.ok(directCov.warnings.some(w => w.kind === 'forward_term_link' && w.lesson === 'u1l1' && w.find === 'Latch'))
  assert.ok(directCov.warnings.some(w => w.kind === 'unexplained_acronym' && w.lesson === 'u1l1' && w.find === 'CLK'))
  assert.ok(directCov.warnings.some(w => w.kind === 'unexplained_code_term' && w.lesson === 'u1l1' && w.find === 'clock_divider'))

  writeFileSync(join(dir, 'lessons/u1.md'), makeU1({ leaky: false }))
  const clean = lessons(root, 'build', 'order-course')
  assert.equal(clean.code, 0, clean.out)
  assert.doesNotMatch(clean.out, /WARN:/, clean.out)
  const checked = run(root, CHECK, join(dir, 'index.html'))
  assert.equal(checked.code, 0, checked.out)
  assert.doesNotMatch(checked.out, /WARN:/, checked.out)
})

test('param guided tour validates schema, compiles inline markdown/glossary links, enforces i18n parity, forbids challenge tours, round-trips init --from, and passes selfcheck', { skip: !CHROME && 'no Chrome found; set CHROME_PATH' }, async t => {
  assert.equal(UI_EN['viz.tourAuto'], 'Auto · {n} / {total}')
  assert.equal(UI_EN['viz.tourPaused'], 'Paused · {n} / {total}')
  assert.equal(UI_EN['viz.tourManual'], 'Your controls')
  assert.equal(UI_EN['viz.tourPlay'], 'Play guided tour')
  assert.equal(UI_EN['viz.tourPause'], 'Pause guided tour')
  assert.ok(typeof UI_EN['viz.tourManualNote'] === 'string' && UI_EN['viz.tourManualNote'].length > 10)
  assert.equal(UI_ID['viz.tourAuto'], 'Otomatis · {n} / {total}')
  assert.equal(UI_ID['viz.tourPaused'], 'Dijeda · {n} / {total}')
  assert.equal(UI_ID['viz.tourManual'], 'Kontrolmu')
  assert.equal(UI_ID['viz.tourPlay'], 'Putar tur otomatis')
  assert.equal(UI_ID['viz.tourPause'], 'Jeda tur otomatis')
  assert.equal(UI_ID['viz.tourManualNote'], 'Ubah kontrol di bawah sesukamu, atau ketuk tombol putar untuk melihat tur otomatis.')

  const andSvg = [
    '<svg viewBox="0 0 380 96" role="img" aria-label="Two input pins A and B driving an AND gate to output Y">',
    '  <g data-id="pin-a"><rect class="box" x="10" y="8" width="66" height="28" rx="6"/><text data-id="txt-a" class="mono" x="43" y="22" dy=".35em" text-anchor="middle">A = 0</text></g>',
    '  <g data-id="pin-b"><rect class="box" x="10" y="60" width="66" height="28" rx="6"/><text data-id="txt-b" class="mono" x="43" y="74" dy=".35em" text-anchor="middle">B = 0</text></g>',
    '  <path class="edge" data-id="w-a" d="M76 22H98V38H122"/>',
    '  <path class="edge" data-id="w-b" d="M76 74H98V58H122"/>',
    '  <g data-id="gate"><rect class="box" x="124" y="28" width="112" height="40" rx="8"/><text data-id="txt-gate" class="mono" x="180" y="48" dy=".35em" text-anchor="middle">AND (0, 0)</text></g>',
    '  <path class="edge" data-id="w-y" d="M236 48H282"/>',
    '  <g data-id="out-y"><rect class="box" x="284" y="34" width="84" height="28" rx="6"/><text data-id="txt-y" class="mono" x="326" y="48" dy=".35em" text-anchor="middle">Y = 0</text></g>',
    '</svg>',
  ].join('\n')

  const encodeAttr = obj => JSON.stringify(obj).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const baseParam = {
    kind: 'custom',
    controls: [
      { id: 'A', label: 'A', kind: 'toggle', value: 0 },
      { id: 'B', label: 'B', kind: 'toggle', value: 0 },
      { id: 'n', label: 'n', kind: 'stepper', min: 1, max: 4, value: 1 },
    ],
    bindings: [
      { target: 'pin-a', hi: 'A' }, { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" },
      { target: 'pin-b', hi: 'B' }, { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" },
      { target: 'gate', hi: 'A && B' }, { target: 'txt-gate', text: "n > 0 ? 'AND' : 'OFF'" },
    ],
  }

  const badSpecs = [
    { ...baseParam, autoplay: 2000 },
    { ...baseParam, tour: [{ set: { A: 1 }, note: 'Only one.' }] },
    {
      ...baseParam,
      autoplay: 500,
      hero: 5,
      manualNote: 'Bad {unknownVar}',
      tour: [
        { set: {}, title: '', note: '' },
        { set: { Z: 1, A: 2, n: 9 }, note: 'Out of range.', focus: ['missing-id'] },
      ],
    },
    {
      kind: 'bars',
      max: 10,
      bars: [{ label: 'b1', expr: 'n' }, { label: 'b2', expr: 'n * 2' }],
      controls: [{ id: 'n', label: 'n', kind: 'stepper', min: 1, max: 4, value: 1 }],
      tour: [
        { set: { n: 1 }, note: 'One.', focus: ['b1'] },
        { set: { n: 2 }, note: 'Two.' },
      ],
    },
  ]
  const badLessonProblems = validateLesson({
    id: 'u1l1',
    title: 'Bad tours',
    recap: 'Recap.',
    cards: [
      {
        t: 'learn',
        h: 'Tour checks',
        body: badSpecs.map((sp, idx) => `<figure class="viz viz-ix" data-viz="param" data-spec="${encodeAttr(sp)}">${idx < 3 ? andSvg : ''}<figcaption>Cap</figcaption></figure>`).join('\n'),
      },
      {
        t: 'challenge',
        q: `<p>Drive Y high.</p><figure class="viz viz-ix" data-viz="param" data-spec="${encodeAttr({
          ...baseParam,
          tour: [
            { set: { A: 0, B: 0 }, note: 'Off.' },
            { set: { A: 1, B: 1 }, note: 'On.' },
          ],
        })}">${andSvg}</figure>`,
        goal: 'A == 1 && B == 1',
        solution: 'A=1, B=1',
        why: 'Both inputs high.',
      },
      {
        t: 'mcq',
        q: 'Pick the right choice.',
        o: ['First choice', 'Second choice'],
        a: 0,
        hint: 'First.',
        why: 'First.',
      },
    ],
  })
  const badMsgs = badLessonProblems.map(p => p.msg).join('\n')
  assert.match(badMsgs, /autoplay requires tour/)
  assert.match(badMsgs, /tour needs 2–8 entries/)
  assert.match(badMsgs, /autoplay must be a boolean or duration 1200–6000 ms/)
  assert.match(badMsgs, /hero must be an integer 0–1/)
  assert.match(badMsgs, /manualNote placeholder "\{unknownVar\}".*unknown variable "unknownVar"/)
  assert.match(badMsgs, /tour 1 needs a non-empty set object/)
  assert.match(badMsgs, /tour 1 title must be a non-empty string/)
  assert.match(badMsgs, /tour 1 needs a note/)
  assert.match(badMsgs, /tour 2 set references unknown control "Z"/)
  assert.match(badMsgs, /tour 2 toggle "A" value must be boolean or 0\/1/)
  assert.match(badMsgs, /tour 2 control "n" value must be between 1 and 4/)
  assert.match(badMsgs, /tour 2 focus references data-id "missing-id"/)
  assert.match(badMsgs, /focus is only valid when kind is "custom"/)
  assert.match(badMsgs, /tour and autoplay are only valid on learn cards and glossary entries, not challenge/)

  const makeLearnCardWithTour = count => ({
    t: 'learn',
    h: 'Parity check',
    body: `<figure class="viz viz-ix" data-viz="param" data-spec="${encodeAttr({
      ...baseParam,
      tour: Array.from({ length: count }, (_, k) => ({ set: { A: k % 2 }, note: `Step ${k + 1}.` })),
    })}">${andSvg}</figure>`,
  })
  const parityProblems = validateLessonParity(
    { id: 'u1l1', title: 'EN', recap: 'R', cards: [makeLearnCardWithTour(3)] },
    { id: 'u1l1', title: 'ID', recap: 'R', cards: [makeLearnCardWithTour(2)] },
    'id'
  )
  assert.match(parityProblems.map(p => p.msg).join('\n'), /interactive visual #1 \(param\) in body structure does not match default locale/)

  const root = tmp(), dir = join(root, 'tour-course')
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  mkdirSync(join(dir, 'locales/id/lessons'), { recursive: true })
  writeFileSync(join(dir, 'course.json'), JSON.stringify({
    title: 'Guided Gates',
    logoHtml: 'Guided <span>Gates</span>',
    heading: 'Autoplay learn tours',
    subtitle: 'Guided switch tours with instant manual takeover.',
    storageKey: 'guided-gates-tour-v1',
    homeUrl: '',
    lang: 'text',
    repo: null,
    i18n: {
      defaultLocale: 'en',
      locales: [
        { code: 'en', label: 'English', short: 'EN' },
        { code: 'id', label: 'Bahasa Indonesia', short: 'ID' },
      ],
    },
    units: [{ id: 'u1', title: 'Gates', blurb: 'AND switches.', color: '#1f9d6b', dark: '#157a52', lessons: ['u1l1'] }],
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'locales/id/course.json'), JSON.stringify({
    title: 'Gerbang Terpandu',
    logoHtml: 'Gerbang <span>Terpandu</span>',
    heading: 'Tur otomatis diagram',
    subtitle: 'Tur sakelar terpandu dengan kendali langsung.',
    units: { u1: { title: 'Gerbang', blurb: 'Sakelar AND.' } },
  }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), '| Area | Sources | Lessons |\n|---|---|---|\n| AND gate | `and-spec` | |\n')

  const makeUnitMd = isId => [
    isId ? '# Gerbang AND' : '# The AND gate',
    'id: u1l1',
    isId ? 'recap: [[Gerbang]] `AND` menghasilkan `1` hanya saat kedua input bernilai `1`.' : 'recap: An `AND` [[Gate]] outputs `1` only when both inputs hold `1`.',
    ...(isId ? [] : ['covers: AND gate']),
    'terms:',
    isId
      ? '- Gerbang: Rangkaian kombinasi yang menghitung satu bit output dari input saat ini.'
      : '- Gate: Combinational circuit computing one output bit from current inputs.',
    '',
    isId ? '## learn: Menelusuri [[Gerbang]] `AND`' : '## learn: Exploring the `AND` [[Gate]]',
    isId
      ? '<p>Amati tur [[Gerbang]] `AND` di bawah, atau ubah sakelar `A` dan `B` kapan saja.</p>'
      : '<p>Watch the `AND` [[Gate]] tour below, or flip `A` and `B` at any moment.</p>',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      caption: isId ? 'Sakelar `A` dan `B` menggerakkan `Y`.' : 'Switches `A` and `B` drive `Y`.',
      autoplay: 1800,
      hero: 2,
      manualNote: isId
        ? 'Input `A = {A}`, `B = {B}` menghasilkan `Y = {A && B ? 1 : 0}` pada [[Gerbang]].'
        : 'Inputs `A = {A}`, `B = {B}` produce `Y = {A && B ? 1 : 0}` on the [[Gate]].',
      controls: [
        { id: 'A', label: 'A', kind: 'toggle', value: 0 },
        { id: 'B', label: 'B', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'pin-a', hi: 'A' }, { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" }, { target: 'w-a', hi: 'A' },
        { target: 'pin-b', hi: 'B' }, { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" }, { target: 'w-b', hi: 'B' },
        { target: 'gate', hi: 'A && B' },
        { target: 'txt-gate', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
        { target: 'w-y', hi: 'A && B' }, { target: 'out-y', hi: 'A && B' },
        { target: 'txt-y', text: "A && B ? 'Y = 1' : 'Y = 0'" },
      ],
      tour: [
        {
          set: { A: 0, B: 0 },
          title: isId ? 'Kedua input `0`' : 'Both inputs `0`',
          note: isId ? 'Saat `A = 0` dan `B = 0`, [[Gerbang]] tetap menghasilkan `Y = 0`.' : 'With `A = 0` and `B = 0`, the [[Gate]] holds `Y = 0`.',
          focus: ['pin-a', 'pin-b'],
        },
        {
          set: { A: 1, B: 0 },
          title: isId ? 'Satu input aktif' : 'One input high',
          note: isId ? 'Mengubah `A = 1` saja belum cukup karena `B = 0` menahan [[Gerbang]].' : 'Setting `A = 1` alone keeps `Y = 0` because `B = 0` blocks the [[Gate]].',
          focus: ['pin-a', 'gate'],
        },
        {
          set: { A: 1, B: 1 },
          title: isId ? 'Output aktif' : 'Output high',
          note: isId ? 'Kedua input `1` menyalakan [[Gerbang]] sehingga `Y = 1`.' : 'Both inputs at `1` satisfy the [[Gate]] and drive `Y = 1`.',
          focus: ['gate', 'out-y'],
        },
      ],
      output: 'A = {A}, B = {B} -> Y = {A && B ? 1 : 0}',
    }, null, 2),
    '---',
    andSvg,
    '```',
    '',
    '## mcq',
    isId ? 'q: Kapan [[Gerbang]] `AND` menghasilkan `Y = 1`?' : 'q: When does an `AND` [[Gate]] output `Y = 1`?',
    'o:',
    isId ? '- [x] Hanya saat `A = 1` dan `B = 1` bersamaan' : '- [x] Only when both `A = 1` and `B = 1` hold high',
    isId ? '- [ ] Setiap kali salah satu input bernilai `1`' : '- [ ] Whenever at least one input wire holds `1`',
    isId ? 'hint: Periksa kombinasi terakhir pada tur.' : 'hint: Check the third tour combination.',
    isId ? 'why: [[Gerbang]] `AND` mewajibkan semua input bernilai `1`.' : 'why: An `AND` [[Gate]] requires every input to be `1`.',
    '',
    '## challenge',
    isId ? 'q: Nyalakan output `Y = 1` pada [[Gerbang]] `AND`.' : 'q: Drive `Y = 1` on the `AND` [[Gate]].',
    '```viz',
    JSON.stringify({
      type: 'param',
      kind: 'custom',
      controls: [
        { id: 'A', label: 'A', kind: 'toggle', value: 0 },
        { id: 'B', label: 'B', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'pin-a', hi: 'A' }, { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" }, { target: 'w-a', hi: 'A' },
        { target: 'pin-b', hi: 'B' }, { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" }, { target: 'w-b', hi: 'B' },
        { target: 'gate', hi: 'A && B' },
        { target: 'txt-gate', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
        { target: 'w-y', hi: 'A && B' }, { target: 'out-y', hi: 'A && B' },
        { target: 'txt-y', text: "A && B ? 'Y = 1' : 'Y = 0'" },
      ],
      output: 'Y = {A && B ? 1 : 0}',
    }, null, 2),
    '---',
    andSvg,
    '```',
    'goal: A == 1 && B == 1',
    'solution: A=1, B=1',
    isId ? 'why: Kedua input `1` mengaktifkan [[Gerbang]].' : 'why: Both inputs at `1` activate the [[Gate]].',
    '',
  ].join('\n')

  writeFileSync(join(dir, 'lessons/u1.md'), makeUnitMd(false))
  writeFileSync(join(dir, 'locales/id/lessons/u1.md'), makeUnitMd(true))

  const built = lessons(root, 'build', 'tour-course')
  assert.equal(built.code, 0, built.out)
  assert.doesNotMatch(built.out, /WARN:/, built.out)

  const sc = await selfcheck(join(dir, 'index.html'))
  if (sc.report.includes('highlight.js did not load')) return t.skip('highlight.js could not load from its CDN')
  assert.match(sc.report, /^Self-check PASS\b/, sc.report)
  assert.deepEqual(sc.desktop, [])

  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const imported = lessons(root, 'init', 'tour-reimported', '--from', join(dir, 'index.html'))
  assert.equal(imported.code, 0, imported.out)
  const reMd = read(root, 'tour-reimported/lessons/u1.md')
  assert.match(reMd, /"tour": \[/)
  assert.match(reMd, /\[\[Gate\]\]/)
  const rebuilt = lessons(root, 'build', 'tour-reimported')
  assert.equal(rebuilt.code, 0, rebuilt.out)
})

test('match cards: parsing pairs/extra with inline :: in backticks, schema errors, glossary coverage, init --from round-trip, and i18n parity', () => {
  // 1. UI keys exist in EN & ID with expected placeholders
  for (const key of [
    'lesson.kickerMatch',
    'lesson.matchExpectExact',
    'lesson.matchExpectSpare',
    'lesson.matchLeftColAria',
    'lesson.matchRightColAria',
    'lesson.matchPicked',
    'lesson.matchPaired',
    'lesson.matchUnpaired',
    'lesson.matchItemPairedAria',
    'lesson.matchItemLockedAria',
    'lesson.revealCorrectMatches',
  ]) {
    assert.ok(Object.prototype.hasOwnProperty.call(UI_EN, key), `UI_EN missing ${key}`)
    assert.ok(Object.prototype.hasOwnProperty.call(UI_ID, key), `UI_ID missing ${key}`)
  }
  assert.equal(
    formatUiMessage(UI_EN, UI_EN, 'en', 'lesson.matchExpectSpare', { count: 3, n: 1 }),
    'Match all 3 items; 1 item on the other side is spare. Tap a paired card to unpair it.',
  )
  assert.equal(
    formatUiMessage(UI_EN, UI_EN, 'en', 'lesson.matchExpectSpare', { count: 3, n: 2 }),
    'Match all 3 items; 2 items on the other side are spare. Tap a paired card to unpair it.',
  )
  assert.equal(
    formatUiMessage(UI_ID, UI_EN, 'id', 'lesson.matchExpectSpare', { count: 3, n: 2 }),
    'Pasangkan semua 3 item; ada 2 item pengecoh di sisi lain. Ketuk kartu terpasang untuk melepasnya.',
  )

  // 2. Build a course containing match cards (exact pairs, pairs + extra, inline `a :: b` and HTML entities), then round-trip via init --from
  const { root, dir } = freshCourse()
  writeFileSync(join(dir, 'lessons/u1l9.md'), [
    '# Matching syntax',
    'recap: Pair each [[Operator]] with its role.',
    'covers: Card types',
    'terms:',
    '- Operator: A token that binds or transforms values.',
    '',
    '## learn: Path and type operators',
    '<p>Each [[Operator]] has a fixed job: `a :: b` names a scope path, `a -&gt; b` maps a function type, and `a =&gt; b` opens a fat arrow.</p>',
    '',
    '## match',
    'q: Match each [[Operator]] token to its meaning.',
    'pairs:',
    '- `a :: b` :: Scope path lookup',
    '- `a -> b` :: Function return type',
    '- `a => b` :: Arrow function body',
    'hint: Start with the double-colon scope operator.',
    'why: `a :: b` resolves paths, `a -> b` annotates return types, and `a => b` defines an arrow body.',
    '',
    '## match',
    'q: Pair each method with its HTTP role.',
    'pairs:',
    '- `GET` :: Read a resource without side effects',
    '- `POST` :: Create a new resource &amp; return it',
    '- `DELETE` :: Remove an existing resource',
    'extra:',
    '- Open a raw TCP socket',
    '- Compile &lt;style&gt; rules',
    'why: `GET` reads, `POST` creates, and `DELETE` removes resources; the spare cards are not HTTP methods.',
    '',
  ].join('\n'))
  edit(join(dir, 'course.json'), '"u1l4"', '"u1l4", "u1l9"')
  const built = lessons(root, 'build', 'course')
  assert.equal(built.code, 0, built.out)
  const { UNITS } = pageData(join(dir, 'index.html'))
  const lesson = UNITS[0].lessons.find(l => l.id === 'u1l9')
  const [, exactMatch, spareMatch] = lesson.cards
  assert.equal(exactMatch.t, 'match')
  assert.deepEqual(exactMatch.pairs, [
    ['<code>a :: b</code>', 'Scope path lookup'],
    ['<code>a -&gt; b</code>', 'Function return type'],
    ['<code>a =&gt; b</code>', 'Arrow function body'],
  ])
  assert.equal(exactMatch.extra, undefined)
  assert.equal(spareMatch.t, 'match')
  assert.deepEqual(spareMatch.pairs, [
    ['<code>GET</code>', 'Read a resource without side effects'],
    ['<code>POST</code>', 'Create a new resource &amp; return it'],
    ['<code>DELETE</code>', 'Remove an existing resource'],
  ])
  assert.deepEqual(spareMatch.extra, [
    'Open a raw TCP socket',
    'Compile &lt;style&gt; rules',
  ])
  assert.equal(run(root, CHECK, 'course/index.html').code, 0)

  // Lossless init --from round-trip
  copyFileSync(join(dir, 'index.html'), join(root, 'page.html'))
  copyFileSync(join(dir, 'syllabus.md'), join(root, 'syllabus.md'))
  const reinit = lessons(root, 'init', 'again', '--from', 'page.html')
  assert.equal(reinit.code, 0, reinit.out)
  const importedMd = read(root, 'again/lessons/u1.md')
  assert.match(importedMd, /## match/)
  assert.match(importedMd, /- `a :: b` :: Scope path lookup/)
  assert.match(importedMd, /extra:\n- Open a raw TCP socket/)
  assert.doesNotMatch(importedMd, /```raw/)
  const rebuilt = lessons(root, 'build', 'again')
  assert.equal(rebuilt.code, 0, rebuilt.out)
  assert.deepEqual(pageData(join(root, 'again/index.html')).UNITS, UNITS)

  // 3. Schema validation errors via validateLesson
  const baseLearn = { t: 'learn', h: 'Intro', body: '<p>Intro.</p>' }
  const validMatch = {
    t: 'match',
    q: 'Pair items.',
    pairs: [['A', '1'], ['B', '2'], ['C', '3']],
    why: 'Because.',
  }
  const checkErrs = card => validateLesson({
    id: 'u1l1',
    title: 'Match checks',
    recap: 'Recap.',
    cards: [baseLearn, card, validMatch],
  }, { glossary: { set: new Set(['card']), names: ['Card'] } }).map(p => `${p.field ?? '?'}: ${p.msg}`).join('\n')

  assert.match(checkErrs({ ...validMatch, pairs: [['A', '1'], ['B', '2']] }), /pairs: pairs needs 3–6 left :: right pairs/)
  assert.match(checkErrs({ ...validMatch, pairs: [['A', '1'], ['B', '2'], ['C', '3'], ['D', '4'], ['E', '5'], ['F', '6'], ['G', '7']] }), /pairs: pairs needs 3–6 left :: right pairs/)
  assert.match(checkErrs({ ...validMatch, pairs: [['<code>GET</code>', '1'], ['get', '2'], ['POST', '3']] }), /pairs: duplicate left item "get" in pairs/)
  assert.match(checkErrs({ ...validMatch, pairs: [['A', 'Read'], ['B', '<b>read</b>'], ['C', 'Write']] }), /pairs: duplicate right item "read" in pairs/)
  assert.match(checkErrs({ ...validMatch, extra: ['2'] }), /extra: duplicate right item "2" in extra/)
  assert.match(checkErrs({ ...validMatch, extra: ['Spare', 'spare'] }), /extra: duplicate right item "spare" in extra/)
  assert.match(checkErrs({ ...validMatch, pairs: [['<span class="g-term" data-term="Card">Card</span>', '1'], ['B', '2'], ['C', '3']] }), /pairs: glossary link \[\[Card\]\] cannot go inside a match card \(items are buttons\)/)
  assert.match(checkErrs({ ...validMatch, extra: ['<span class="g-term" data-term="Card">Card</span>'] }), /extra: glossary link \[\[Card\]\] cannot go inside a match card \(items are buttons\)/)
  assert.match(checkErrs({ ...validMatch, pairs: [['<pre><code>x</code></pre>', '1'], ['B', '2'], ['C', '3']] }), /pairs: pairs items cannot contain block markup/)
  assert.match(checkErrs({ ...validMatch, pairs: [['A', '<figure class="viz"><svg viewBox="0 0 10 10" role="img" aria-label="x"></svg></figure>'], ['B', '2'], ['C', '3']] }), /pairs: pairs items cannot contain block markup/)
  assert.match(checkErrs({ ...validMatch, extra: ['<pre><code>x</code></pre>'] }), /extra: extra items cannot contain block markup/)
  assert.match(checkErrs({ ...validMatch, extra: ['<table><tr><td>x</td></tr></table>'] }), /extra: extra items cannot contain block markup/)

  // Markdown parser rejection of [[Term]] inside pairs: and extra:, and malformed pair lines
  const badCourse = freshCourse()
  const badFile = join(badCourse.dir, 'lessons/u1l9.md')
  edit(join(badCourse.dir, 'course.json'), '"u1l4"', '"u1l4", "u1l9"')
  writeFileSync(badFile, [
    '# Bad match', 'recap: Recap.', 'covers: Card types', '',
    '## learn: Intro', '<p>Intro.</p>', '',
    '## match', 'q: Pair them.', 'pairs:',
    '- [[Card]] :: One screen',
    '- B :: Two',
    '- C :: Three',
    'extra:',
    '- [[Card]] spare',
    'why: Done.', '',
    '## match', 'q: Missing sep.', 'pairs:',
    '- No separator here',
    '- B :: ',
    '- C :: Three',
    'why: Done.', '',
  ].join('\n'))
  const badCheck = lessons(badCourse.root, 'check', 'course', 'u1l9')
  assert.equal(badCheck.code, 1)
  assert.match(badCheck.out, /glossary links \[\[…\]\] cannot go inside pairs:/)
  assert.match(badCheck.out, /glossary link \[\[Card\]\] cannot go inside a match card \(items are buttons\)/)
  assert.match(badCheck.out, /a match pair is "- <left> :: <right>"/)
  assert.match(badCheck.out, /a match pair needs both sides: "- <left> :: <right>"/)

  // 4. Glossary coverage: audit code terms/acronyms inside pairs without flagging unlinked_in_quiz on pairs/extra
  const cov = analyzeGlossaryCoverage({
    UNITS: [{
      id: 'u1',
      lessons: [{
        id: 'u1l1',
        title: 'Match coverage',
        recap: 'Recap <span class="g-term" data-term="Token">Token</span>.',
        cards: [
          { t: 'learn', h: 'Intro', body: '<p>A <span class="g-term" data-term="Token">Token</span> carries metadata.</p>' },
          {
            t: 'match',
            q: 'Match each <span class="g-term" data-term="Token">Token</span> helper.',
            pairs: [
              ['Token helper', 'Runs <code>secret_parser</code>'],
              ['<code>JWT</code> check', 'Verifies signature'],
              ['Plain item', 'No code here'],
            ],
            extra: ['Token distractor'],
            why: 'Each <span class="g-term" data-term="Token">Token</span> helper has one job.',
          },
          validMatch,
        ],
      }],
    }],
    GLOSSARY: [['Token', 'A signed payload.']],
  })
  assert.ok(cov.warnings.some(w => w.kind === 'unexplained_code_term' && w.find === 'secret_parser'), JSON.stringify(cov.warnings))
  assert.ok(cov.warnings.some(w => w.kind === 'unexplained_acronym' && w.find === 'JWT'), JSON.stringify(cov.warnings))
  assert.ok(!cov.warnings.some(w => w.kind === 'unlinked_in_quiz'), JSON.stringify(cov.warnings))

  // 5. i18n parity checks
  const defLesson = {
    id: 'u1l1',
    title: 'EN',
    recap: 'Recap.',
    cards: [
      baseLearn,
      { t: 'match', q: 'Pair.', pairs: [['A', '1'], ['B', '2'], ['C', '3']], extra: ['4'], why: 'Why.' },
      validMatch,
    ],
  }
  const okLocLesson = {
    id: 'u1l1',
    title: 'ID',
    recap: 'Ringkasan.',
    cards: [
      { t: 'learn', h: 'Pengantar', body: '<p>Pengantar.</p>' },
      { t: 'match', q: 'Pasangkan.', pairs: [['A', 'Satu'], ['B', 'Dua'], ['C', 'Tiga']], extra: ['Empat'], why: 'Alasan.' },
      { t: 'match', q: 'Pasangkan lagi.', pairs: [['X', '1'], ['Y', '2'], ['Z', '3']], why: 'Alasan.' },
    ],
  }
  assert.deepEqual(validateLessonParity(defLesson, okLocLesson, 'id'), [])

  const badPairsParity = validateLessonParity(defLesson, {
    ...okLocLesson,
    cards: [
      okLocLesson.cards[0],
      { ...okLocLesson.cards[1], pairs: [['A', 'Satu'], ['B', 'Dua'], ['C', 'Tiga'], ['D', 'Empat']] },
      okLocLesson.cards[2],
    ],
  }, 'id')
  assert.equal(badPairsParity.length, 1)
  assert.equal(badPairsParity[0].field, 'pairs')
  assert.match(badPairsParity[0].msg, /has 4 pair\(s\), but default locale has 3/)

  const badExtraParity = validateLessonParity(defLesson, {
    ...okLocLesson,
    cards: [
      okLocLesson.cards[0],
      { ...okLocLesson.cards[1], extra: ['Empat', 'Lima'] },
      okLocLesson.cards[2],
    ],
  }, 'id')
  assert.equal(badExtraParity.length, 1)
  assert.equal(badExtraParity[0].field, 'extra')
  assert.match(badExtraParity[0].msg, /has 2 extra item\(s\), but default locale has 1/)
})
