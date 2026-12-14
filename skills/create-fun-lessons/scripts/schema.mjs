// The course schema, shared by check.mjs (a built page) and lessons.mjs (a
// course folder). CARD_TYPES is the one statement of each card type's fields:
// the validator checks cards against it and the lesson-file parser reads field
// names and kinds from it, so the two cannot disagree.
//
// Problems are plain objects; each boundary formats them for its own source:
//   { scope, msg }                       COURSE, UNITS, GLOSSARY[i]
//   { unit, msg }                        unit index, 0-based
//   { lesson, card?, field?, find?, msg } lesson id, card index 0-based, field name,
//                                        find = the offending code line's text
//   { syllabus: { line?, n?, area? }, msg }
// A problem from shownProblems also has shown: true; lessons.mjs reports those
// from the lesson source, where it knows the line.

import { normalizeI18nConfig, resolveUiPack } from './i18n.mjs'

// highlight.js languages in its main build; any other needs its
// languages/<name>.min.js script tag in the page.
export const BUNDLED = 'bash c cpp csharp css diff go graphql ini java javascript json kotlin less lua makefile markdown objectivec perl php php-template plaintext python python-repl r ruby rust scss shell sql swift typescript vbnet wasm xml yaml js jsx ts tsx sh zsh html svg py rb rs kt yml golang console'.split(' ')

// Characters of Geist Mono that fit one code line at a 400px viewport, measured
// in a browser: a <pre> (13.5px, 8.1px a character) fits 41 (36 at 360px).
export const CODE_COLUMNS = { pre: 41 }

// Field kinds: html (the engine inserts it as markup), plain (the engine
// escapes it), lang, index (set by the [x] option). `list`: 'list' is an array,
// 'choices' an array whose [x] item sets `a`, 'maybe' a string or an array.
// `shows(c)` names the code surface a plain field appears in ('pre'), or null
// where the engine wraps it.
const html = o => ({ kind: 'html', ...o })
const plain = o => ({ kind: 'plain', ...o })
const q = html({ required: true })
const why = html({ required: true })
const hint = html({ list: 'maybe' })
// Only a type card's own hints narrow an open answer; the automatic help adds no idea.
const hints = html({ list: 'maybe', min: 2, about: 'hints as a list, gentle to specific: the idea first, then where to look or how the answer is built' })
const lang = { kind: 'lang' }
const a = { kind: 'index' }
const wrong = { kind: 'wrong' }
const fewOptions = c => Array.isArray(c.o) && c.o.length < 3
const str = v => typeof v === 'string' && v.trim().length > 0

export const CARD_TYPES = {
  learn: {
    heading: 'h', rest: 'body',
    fields: { h: html({ required: true }), body: html({ required: true }) },
  },
  mcq: {
    fields: { q, o: html({ list: 'choices', min: 2, about: 'options' }), a, wrong, hint, why },
    needsHint: fewOptions,
  },
  fill: {
    fields: { q, lang, code: plain({ required: true, about: 'with exactly one ____', shows: () => 'pre' }), o: plain({ list: 'choices', min: 2, about: 'options' }), a, wrong, hint, why },
    needsHint: fewOptions,
    check(c, err) { if (str(c.code) && c.code.split('____').length !== 2) err('code must contain exactly one ____', 'code') },
  },
  blanks: {
    fields: { q, lang, code: plain({ required: true, about: 'the line or sentence, with ____ for each blank', shows: c => c.lang === 'text' ? null : 'pre' }), answers: plain({ list: 'list', required: true, about: 'chip texts, one per blank in order' }), extra: plain({ list: 'list', about: 'spare chip texts' }), hint, why },
    check(c, err) {
      if (!str(c.code) || !Array.isArray(c.answers)) return
      const blanks = c.code.split('____').length - 1
      if (blanks < 2) err(`code has ${blanks} blank(s); a blanks card needs 2+ (use fill for one)`, 'code')
      if (c.answers.length !== blanks) err(`code has ${blanks} blank(s) but answers has ${c.answers.length}; give one answer per ____, in order`, 'answers')
    },
  },
  order: {
    fields: { q, items: plain({ list: 'list', required: true, min: 3, about: 'entries, in correct order' }), hint, why },
    check(c, err) { if (Array.isArray(c.items) && new Set(c.items).size !== c.items.length) err('items must be distinct', 'items') },
  },
  match: {
    fields: {
      q,
      pairs: { kind: 'pairs', min: 3, max: 6, about: 'left :: right pairs' },
      extra: html({ list: 'list', about: 'spare right-side distractor items' }),
      hint,
      why,
    },
    check(c, err) {
      const BLOCK_RE = /<(?:pre|figure|svg|table)\b/i
      const leftSeen = new Set(), rightSeen = new Set()
      if (Array.isArray(c.pairs)) {
        for (const p of c.pairs) {
          if (!Array.isArray(p) || p.length !== 2) continue
          const [l, r] = p
          if (typeof l === 'string') {
            if (BLOCK_RE.test(l)) err('pairs items cannot contain block markup (<pre>, <figure>, <svg>, or <table>)', 'pairs')
            const leftText = plainHtml(l), normL = leftText.toLowerCase()
            if (normL) {
              if (leftSeen.has(normL)) err(`duplicate left item "${leftText}" in pairs`, 'pairs', leftText)
              else leftSeen.add(normL)
            }
          }
          if (typeof r === 'string') {
            if (BLOCK_RE.test(r)) err('pairs items cannot contain block markup (<pre>, <figure>, <svg>, or <table>)', 'pairs')
            const rightText = plainHtml(r), normR = rightText.toLowerCase()
            if (normR) {
              if (rightSeen.has(normR)) err(`duplicate right item "${rightText}" in pairs`, 'pairs', rightText)
              else rightSeen.add(normR)
            }
          }
        }
      }
      if (Array.isArray(c.extra)) {
        for (const e of c.extra) {
          if (typeof e !== 'string') continue
          if (BLOCK_RE.test(e)) err('extra items cannot contain block markup (<pre>, <figure>, <svg>, or <table>)', 'extra')
          const extraText = plainHtml(e), normE = extraText.toLowerCase()
          if (normE) {
            if (rightSeen.has(normE)) err(`duplicate right item "${extraText}" in extra`, 'extra', extraText)
            else rightSeen.add(normE)
          }
        }
      }
    },
  },
  type: {
    fields: { q, lang, code: plain({ shows: () => 'pre' }), accept: plain({ list: 'list', required: true, min: 1, about: 'answers' }), expect: html(), hint: hints, why },
    check(c, err) {
      if (!Array.isArray(c.accept) || !c.accept.length) return
      const regex = x => typeof x === 'string' && x.match(/^\/(.*)\/([a-z]*)$/s)
      if (regex(c.accept[0])) err('accept[0] must be a literal; it is shown as the answer', 'accept')
      for (const x of c.accept) {
        const m = regex(x)
        if (m) try { new RegExp(m[1], m[2]) } catch (e) { err(`bad regex ${x}: ${e.message}`, 'accept') }
      }
      if (typeof c.expect !== 'string') return
      const squash = s => s.replace(/\s+/g, ' ').trim().toLowerCase()
      const shown = squash(decode(c.expect.replace(/<[^>]*>/g, '')))
      const leak = c.accept.find(x => typeof x === 'string' && !regex(x) && squash(x).length >= 3 && shown.includes(squash(x)))
      if (leak) err(`expect shows "${leak}", an answer accept takes, so the learner reads the answer before typing it; describe its form and what the match ignores instead, such as "One command, flags in any order." or "A method name, without the parentheses."`, 'expect')
    },
  },
  hotspot: {
    fields: { q, targets: plain({ list: 'multi', min: 2, about: 'SVG targets (- [x] id: label or - [ ] id: label)' }), a, expect: html(), hint, why },
    needsHint: c => Array.isArray(c.targets) && Array.isArray(c.a) && (c.targets.length - c.a.length) < 2,
    check(c, err) {
      if (!str(c.q) || !Array.isArray(c.targets)) return
      if (/<figure\b[^>]*\bdata-anim\b/i.test(c.q)) err('hotspot visuals cannot use data-anim; targets must stay immediately clickable and neutral', 'q')
      const svg = c.q.match(/<svg\b[\s\S]*?<\/svg>/i)?.[0]
      const hasCards = !svg && VIZ_CARDS_RE.test(c.q)
      if (!svg && !hasCards) return err('q must contain an <svg> diagram or .viz-cards stage with data-id targets', 'q')
      const stageSrc = svg || c.q
      const stageName = hasCards ? '.viz-cards' : '<svg>'
      const ids = extractSvgIds(stageSrc), cardIds = hasCards ? extractVizCardIds(c.q) : null, seen = new Set()
      c.targets.forEach(raw => {
        const { id } = parseTarget(raw)
        if (!id) return err('each target needs a data-id', 'targets')
        if (seen.has(id)) err(`duplicate target id "${id}"`, 'targets')
        else seen.add(id)
        if (!ids.has(id)) err(`target "${id}" matches no data-id in q's ${stageName}`, 'targets')
        else if (cardIds && !cardIds.has(id)) err(`target "${id}" must be on a .viz-card[data-id="${id}"] element in q's .viz-cards`, 'targets')
      })
      if (svg) checkInteractiveSvgTargets(svg, seen, err, 'q')
      if (Array.isArray(c.a) && c.a.length >= c.targets.length) err('mark at least one wrong target [ ] so there is a choice', 'targets')
    },
  },
  challenge: {
    fields: { q, goal: plain({ required: true, about: 'expression that becomes true when the visual matches the goal' }), solution: plain({ required: true, about: 'control values (e.g. start=2, end=4) or event sequence (e.g. fail -> cooldown)' }), expect: html(), hint, why },
    needsHint: c => challengeStepCount(c) < 2,
    check(c, err) {
      if (!str(c.q) || !str(c.goal) || !str(c.solution)) return
      const figs = extractVizFigures(c.q).filter(f => f.type === 'param' || f.type === 'machine')
      if (!figs.length) return err('q must contain a param or machine interactive visual (```viz)', 'q')
      if (figs.length > 1) return err('q can contain at most one param or machine challenge visual', 'q')
      let spec
      try { spec = decodeSpec(figs[0].specAttr ?? '') } catch { return }
      simulateChallenge(figs[0].type, spec, c.goal, c.solution, err)
    },
  },
}

export function validateCourse({ COURSE, UNITS, GLOSSARY, PLAYGROUNDS }, { languages = [] } = {}) {
  const problems = []
  const scope = (s, msg) => problems.push({ scope: s, msg })
  for (const k of ['title', 'logoHtml', 'heading', 'subtitle', 'storageKey'])
    if (!str(COURSE?.[k])) scope('COURSE', `missing ${k}`)
  if (COURSE?.storageKey?.startsWith?.('create-fun-lessons-sample')) scope('COURSE', 'storageKey still the template sample; give the course its own key')
  if (!str(COURSE?.lang)) scope('COURSE', "missing lang: the highlight.js language for code (e.g. 'typescript'), or 'text' for a course without code")
  else if (COURSE.lang !== 'text' && !loaded(COURSE.lang, languages)) scope('COURSE', `lang "${COURSE.lang}" is not a highlight.js language this page loads`)
  if (!Array.isArray(UNITS) || !UNITS.length) scope('UNITS', 'empty')
  if (!Array.isArray(GLOSSARY)) scope('GLOSSARY', 'must be an array of [term, meaning]')
  else GLOSSARY.forEach((g, i) => {
    if (!Array.isArray(g) || g.length !== 2 || !str(g[0]) || !str(g[1])) return scope(`GLOSSARY[${i}]`, 'must be [term, meaning]')
    for (const s of g) {
      for (const p of shownProblems(s)) problems.push({ scope: `GLOSSARY[${i}]`, msg: p.msg, shown: true })
      checkTermLinks(s, { forbidden: 'a glossary entry', err: msg => problems.push({ scope: `GLOSSARY[${i}]`, msg, shown: true }) })
    }
    const def = g[1]
    checkSvg(def, msg => scope(`GLOSSARY[${i}]`, msg))
    checkAnimViz(def, msg => scope(`GLOSSARY[${i}]`, msg))
    checkViz(def, (msg, find, shown) => problems.push({ scope: `GLOSSARY[${i}]`, find, msg, ...(shown && { shown }) }), languages, null, { forbidTermLinks: 'a glossary entry' })
    for (const m of def.matchAll(/<pre><code(?: class="language-([^"]+)")?/g)) {
      const l = m[1]
      if (l !== undefined && !['text', 'code', 'shell'].includes(l) && !loaded(l, languages))
        scope(`GLOSSARY[${i}]`, `lang "${l}" is not a highlight.js language this page loads; use text, code, shell, a bundled name, or add it to course.json's languages`)
    }
    for (const m of def.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/g))
      checkWidth(decode(m[1].replace(/<span class="hl">/g, HL).replace(/<[^>]*>/g, '')), 'pre', 0, (msg, find) => problems.push({ scope: `GLOSSARY[${i}]`, find, msg }))
  })

  const glossary = buildGlossaryIndex(GLOSSARY)
  const ids = new Set()
  for (const [ui, u] of (Array.isArray(UNITS) ? UNITS : []).entries()) {
    const seen = (id, p) => { if (str(id)) { if (ids.has(id)) problems.push({ ...p, msg: `duplicate id "${id}"` }); ids.add(id) } }
    seen(u?.id, { unit: ui })
    for (const l of Array.isArray(u?.lessons) ? u.lessons : []) seen(l?.id, { lesson: l?.id ?? '?' })
    problems.push(...validateUnit(u, ui, { languages, glossary }))
  }
  problems.push(...validatePlaygrounds(PLAYGROUNDS, { units: UNITS, glossary, languages }))
  return problems
}

export function validateUnit(u, ui, { languages = [], glossary } = {}) {
  const problems = []
  const err = msg => problems.push({ unit: ui, msg })
  if (!str(u?.id)) err('missing id')
  for (const k of ['title', 'blurb']) if (!str(u?.[k])) err(`missing ${k}`)
  for (const k of ['color', 'dark']) if (!/^#[0-9a-f]{6}$/i.test(u?.[k] ?? '')) err(`${k} must be #rrggbb`)
  if (!Array.isArray(u?.lessons) || !u.lessons.length) { err('no lessons'); return problems }
  for (const l of u.lessons) problems.push(...validateLesson(l, { languages, glossary }))
  return problems
}

export function validateLesson(l, { languages = [], glossary } = {}) {
  const problems = []
  const lesson = l?.id ?? '?'
  const err = msg => problems.push({ lesson, msg })
  if (!str(l?.id)) err('missing id')
  for (const k of ['title', 'recap']) if (!str(l?.[k])) err(`missing ${k}`)
  if (typeof l?.recap === 'string') {
    for (const p of shownProblems(l.recap)) problems.push({ lesson, field: 'recap', msg: p.msg, shown: true })
    checkTermLinks(l.recap, { glossary, err: (msg, find) => problems.push({ lesson, field: 'recap', find, msg }) })
    checkSvg(l.recap, msg => problems.push({ lesson, field: 'recap', msg }))
  }
  if (l?.flashcards !== undefined) {
    if (!Array.isArray(l.flashcards) || !l.flashcards.length) {
      problems.push({ lesson, field: 'flashcards', msg: 'flashcards must be a non-empty list of [front, back] pairs' })
    } else {
      const seenFronts = new Set()
      l.flashcards.forEach((fc, i) => {
        if (!Array.isArray(fc) || fc.length !== 2 || !str(fc[0]) || !str(fc[1])) {
          problems.push({ lesson, field: 'flashcards', msg: `flashcard ${i + 1} must be [front, back] non-empty strings` })
          return
        }
        for (const s of fc) {
          for (const p of shownProblems(s)) problems.push({ lesson, field: 'flashcards', msg: p.msg, shown: true })
          checkTermLinks(s, {
            forbidden: 'a flashcard (cards flip on tap)',
            err: (msg, find) => problems.push({ lesson, field: 'flashcards', find, msg }),
          })
          checkSvg(s, msg => problems.push({ lesson, field: 'flashcards', msg }))
        }
        const frontText = plainHtml(fc[0]), normFront = frontText.toLowerCase()
        if (seenFronts.has(normFront)) problems.push({ lesson, field: 'flashcards', find: frontText, msg: `duplicate flashcard front "${frontText}" in this lesson` })
        else seenFronts.add(normFront)
      })
    }
  }
  if (!Array.isArray(l?.cards) || !l.cards.length) { err('no cards'); return problems }
  const n = l.cards.length
  if (n < 3 || n > 6) err(`the lesson has ${n} card${n === 1 ? '' : 's'}; a lesson holds 3–6, so ${n > 6 ? 'split it into two lessons, or move a card to the lesson before or after it' : 'add a card, or move one here from the lesson before or after it'}`)
  if (!l.cards.some(c => c?.t !== 'learn')) err('needs at least one quiz card (any type but learn)')
  l.cards.forEach((c, card) => validateCard(c ?? {}, (msg, field, find, shown) => problems.push({ lesson, card, t: c?.t, field, find, msg, ...(shown && { shown }) }), languages, glossary))
  return problems
}

function validateCard(c, err, languages, glossary) {
  const type = CARD_TYPES[c.t]
  if (!type) return err(`unknown card type "${c.t}"; use one of ${Object.keys(CARD_TYPES).join(', ')}`)
  const checkLang = (l, field) => {
    if (l === undefined || ['text', 'code', 'shell'].includes(l)) return
    if (typeof l !== 'string' || !loaded(l, languages)) err(`lang "${l}" is not a highlight.js language this page loads; use text, code, shell, a bundled name, or add it to course.json's languages`, field)
  }
  const checkHtmlField = (item, name, forbidden) => {
    for (const p of shownProblems(item, 'html')) err(p.msg, name, undefined, true)
    checkTermLinks(item, { glossary, forbidden, err: (msg, find) => err(msg, name, find) })
    checkSvg(item, msg => err(msg, name))
    checkAnimViz(item, msg => err(msg, name))
    checkViz(item, (msg, find, shown) => err(msg, name, find, shown), languages, glossary, { cardType: c.t })
    for (const m of item.matchAll(/<pre><code(?: class="language-([^"]+)")?/g)) checkLang(m[1], name)
    for (const m of item.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/g))
      checkWidth(decode(m[1].replace(/<span class="hl">/g, HL).replace(/<[^>]*>/g, '')), 'pre', 0, (msg, find) => err(msg, name, find))
  }
  for (const [name, f] of Object.entries(type.fields)) {
    const v = c[name]
    if (f.kind === 'lang') checkLang(v, name)
    if (f.kind === 'wrong') {
      if (v === undefined) continue
      if (!isObj(v) || !Object.keys(v).length) { err(`${name} must be a non-empty object mapping wrong option index to HTML`, name); continue }
      const optLen = Array.isArray(c.o) ? c.o.length : 0
      for (const [k, msg] of Object.entries(v)) {
        if (!/^(?:0|[1-9]\d*)$/.test(k) || Number(k) >= optLen) err(`wrong option index "${k}" is not an index into o`, name)
        else if (Number(k) === c.a) err(`wrong["${k}"] targets the right option; diagnostics belong only on wrong options`, name)
        if (!str(msg)) err(`wrong["${k}"] must be a non-empty HTML string`, name)
        else checkHtmlField(msg, name)
      }
      continue
    }
    if (f.kind === 'pairs') {
      const count = f.max ? `${f.min}–${f.max}` : `${f.min}+`
      if (v === undefined) { err(`${name} needs ${count} ${f.about}`, name); continue }
      if (!Array.isArray(v)) { err(`${name} must be a list of ${f.about}`, name); continue }
      if (v.length < (f.min ?? 0) || v.length > (f.max ?? Infinity)) { err(`${name} needs ${count} ${f.about}`, name); continue }
      for (const p of v) {
        if (!Array.isArray(p) || p.length !== 2 || !str(p[0]) || !str(p[1])) {
          err(`each ${name} entry must be [left, right] non-empty strings`, name)
          continue
        }
        checkHtmlField(p[0], name, 'a match card (items are buttons)')
        checkHtmlField(p[1], name, 'a match card (items are buttons)')
      }
      continue
    }
    if (f.kind !== 'html' && f.kind !== 'plain') continue
    const count = f.max ? `${f.min}–${f.max}` : `${f.min}+`
    if (f.list === 'list' || f.list === 'choices' || f.list === 'multi') {
      if (v === undefined) { if (f.required || f.min) err(f.min ? `${name} needs ${count} ${f.about}` : `missing ${name} (${f.about})`, name); continue }
      if (!Array.isArray(v) || !v.every(str)) { err(`${name} must be a list of ${f.about}`, name); continue }
      if (v.length < (f.min ?? 0) || v.length > (f.max ?? Infinity)) { err(`${name} needs ${count} ${f.about}`, name); continue }
      if (f.list === 'choices' && (!Number.isInteger(c.a) || c.a < 0 || c.a >= v.length)) err(`a=${c.a} is not an index into ${name}`, name)
      if (f.list === 'multi' && (!Array.isArray(c.a) || !c.a.length || new Set(c.a).size !== c.a.length || !c.a.every(i => Number.isInteger(i) && i >= 0 && i < v.length)))
        err(`a=${JSON.stringify(c.a)} must list one or more distinct indexes into ${name}`, name)
    } else if (f.list === 'maybe') {
      if (v !== undefined && !(str(v) || (Array.isArray(v) && v.length && v.every(str)))) { err(`${name} must be a string or an array of strings`, name); continue }
      if ([].concat(v ?? []).length < (f.min ?? 0)) { err(`${name} needs ${count} ${f.about}`, name); continue }
    } else if (v === undefined) {
      if (f.required) err(`missing ${name}${f.about ? ` (${f.about})` : ''}`, name)
      continue
    } else if (typeof v !== 'string' || (f.kind === 'html' && !str(v)) || (f.required && !str(v))) {
      err(f.required ? `missing ${name}${f.about ? ` (${f.about})` : ''}` : `${name} must be a ${f.kind === 'html' ? 'non-empty ' : ''}string`, name); continue
    }
    for (const item of [].concat(v ?? [])) {
      if (typeof item !== 'string') continue
      if (f.kind === 'html') {
        const forbidden = c.t === 'mcq' && name === 'o'
          ? 'an mcq option (options are buttons)'
          : c.t === 'match' && name === 'extra'
            ? 'a match card (items are buttons)'
            : undefined
        checkHtmlField(item, name, forbidden)
      } else {
        for (const p of shownProblems(item, f.kind)) err(p.msg, name, undefined, true)
        if (f.shows?.(c)) checkWidth(item, f.shows(c), blankColumns(c, name), (msg, find) => err(msg, name, find))
      }
    }
  }
  if (!c.hint && type.needsHint?.(c)) err('needs a hint (no automatic hint for this card)', 'hint')
  type.check?.(c, err)
}

const loaded = (name, languages) => BUNDLED.includes(name) || languages.includes(name)

const plainHtml = s => decode(String(s ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

function buildGlossaryIndex(GLOSSARY) {
  const set = new Set(), names = []
  if (!Array.isArray(GLOSSARY)) return { set, names }
  for (const g of GLOSSARY) {
    if (!Array.isArray(g) || g.length !== 2 || typeof g[0] !== 'string') continue
    const name = plainHtml(g[0])
    if (!name) continue
    const low = name.toLowerCase()
    if (!set.has(low)) { set.add(low); names.push(name) }
  }
  return { set, names }
}

const TERM_SKIP_TAGS = new Set(['pre', 'code', 'svg', 'button', 'a', 'script', 'style'])
function checkTermLinks(html, { glossary, forbidden, err }) {
  if (typeof html !== 'string' || !/g-term|data-term/i.test(html)) return
  const stack = []
  for (const [tag] of html.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    if (tag.startsWith('<!--') || tag.startsWith('<!')) continue
    const closeM = /^<\/([a-z][\w-]*)/i.exec(tag)
    if (closeM) {
      const idx = stack.lastIndexOf(closeM[1].toLowerCase())
      if (idx >= 0) stack.splice(idx, 1)
      continue
    }
    const openM = /^<([a-z][\w-]*)\b/i.exec(tag)
    if (!openM) continue
    const name = openM[1].toLowerCase()
    const selfClose = /\/\s*>$/.test(tag)
    const clsM = name === 'span' && /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    const isTermSpan = !!(clsM && (clsM[1] ?? clsM[2]).split(/\s+/).includes('g-term'))
    if (isTermSpan) {
      const termM = /\bdata-term\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
      const term = termM ? decode(termM[1] ?? termM[2]).trim() : ''
      if (!term) err('glossary link is missing data-term; write [[Term]] or [[display|Term]]')
      else if (forbidden) err(`glossary link [[${term}]] cannot go inside ${forbidden}; write plain text here`, term)
      else if (stack.length) err(`glossary link [[${term}]] cannot go inside <${stack.at(-1)}>; use it in plain prose instead`, term)
      else if (glossary && !glossary.set.has(term.toLowerCase())) {
        err(glossary.names.length
          ? `unknown glossary term "${term}"; add it to a lesson's terms: or use "${closest(term, glossary.names)}"`
          : `unknown glossary term "${term}"; no lesson defines any terms: yet`, term)
      }
    }
    if (!selfClose && TERM_SKIP_TAGS.has(name)) stack.push(name)
  }
}

const svgAttr = (tag, name) => {
  const attrs = tag.replace(/^<\s*[a-z][\w-]*/i, '')
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs)
  return m ? (m[1] ?? m[2]) : null
}
const svgNum = (tag, name) => {
  const v = svgAttr(tag, name)
  if (v === null || !v.trim()) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const FLOW_DIRS = new Set(['', 'true', '1', 'lr', 'tb'])
function checkDataFlow(tag, err) {
  const attrs = tag.replace(/^<\s*[a-z][\w-]*/i, '').replace(/\/?\s*>$/, '')
  for (const m of attrs.matchAll(/([^\s=/>"']+)(?:(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>"']*)))?/g)) {
    if (m[1].toLowerCase() !== 'data-flow') continue
    if (!m[2]) continue
    const quoted = m[3] ?? m[4]
    if (quoted !== undefined) {
      if (!FLOW_DIRS.has(quoted.trim().toLowerCase())) {
        err(`invalid data-flow="${quoted}"; use data-flow, data-flow="lr", or data-flow="tb"`)
      }
      continue
    }
    const raw = m[5] ?? ''
    if (!raw || !FLOW_DIRS.has(raw.trim().toLowerCase())) {
      err(`invalid data-flow="${raw}"; use data-flow, data-flow="lr", or data-flow="tb"`)
    }
  }
}

const VIZ_CARDS_RE = /<div\b[^>]*\bclass\s*=\s*(?:"[^"]*\bviz-cards\b[^"]*"|'[^']*\bviz-cards\b[^']*')/i

function extractVizCardIds(html) {
  const ids = new Set()
  if (typeof html !== 'string') return ids
  for (const [tag] of html.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    if (tag.startsWith('</') || tag.startsWith('<!')) continue
    const cls = (svgAttr(tag, 'class') ?? '').split(/\s+/).filter(Boolean)
    if (!cls.includes('viz-card')) continue
    const id = svgAttr(tag, 'data-id')
    if (id) ids.add(id)
  }
  return ids
}

// Visuals are inline SVG or .viz-cards inside <figure class="viz"> that scale to a phone and carry a text alternative.
function checkSvg(html, err) {
  if (typeof html !== 'string' || (!/<svg\b/i.test(html) && !VIZ_CARDS_RE.test(html))) return
  const figureStack = []
  for (const [tag] of html.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    if (tag.startsWith('<!--') || tag.startsWith('<!')) continue
    const closeM = /^<\/([a-z][\w-]*)/i.exec(tag)
    if (closeM) {
      if (closeM[1].toLowerCase() === 'figure') figureStack.pop()
      continue
    }
    const openM = /^<([a-z][\w-]*)\b/i.exec(tag)
    if (!openM) continue
    checkDataFlow(tag, err)
    const name = openM[1].toLowerCase()
    if (name === 'figure') {
      if (!/\/\s*>$/.test(tag)) {
        const classes = (svgAttr(tag, 'class') ?? '').split(/\s+/).filter(Boolean)
        figureStack.push({ isViz: classes.includes('viz'), hasAnim: /\bdata-anim\b/i.test(tag) })
      }
      continue
    }
    if (name === 'div') {
      const classes = (svgAttr(tag, 'class') ?? '').split(/\s+/).filter(Boolean)
      if (classes.includes('viz-cards') && !figureStack.some(f => f.isViz)) {
        err('a .viz-cards stage must be wrapped in <figure class="viz">…</figure> (see references/visuals.md)')
      }
      continue
    }
    if (name !== 'svg') continue
    if (!figureStack.some(f => f.isViz) && !figureStack.some(f => f.hasAnim)) {
      err('an <svg> must be wrapped in <figure class="viz">…</figure> so diagram styles and theme colours apply (see references/visuals.md)')
    }
    if (!/\sviewBox="\s*-?[\d.]+(?:[\s,]+-?[\d.]+){3}\s*"/.test(tag)) err('an <svg> needs a viewBox so it scales to the card (see references/visuals.md)')
    if (!/\srole="img"/.test(tag) || !/\saria-label="[^"]+"/.test(tag)) err('an <svg> needs role="img" and an aria-label describing what it shows')
    if (/\swidth="\d/.test(tag)) err('an <svg> takes its width from the card; drop the width attribute')
  }
}

// Interactive targets with labels inside a <rect> must group shape and <text> in <g data-id="...">
// so pointer hits on the label register and state classes style both together.
function checkInteractiveSvgTargets(svg, targetIds, err, field) {
  if (typeof svg !== 'string' || !targetIds.size) return
  const groupStack = [], rects = [], texts = []
  for (const [tag] of svg.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    if (tag.startsWith('<!--') || tag.startsWith('<!')) continue
    const closeM = /^<\/([a-z][\w-]*)/i.exec(tag)
    if (closeM) {
      if (closeM[1].toLowerCase() === 'g') groupStack.pop()
      continue
    }
    const openM = /^<([a-z][\w-]*)\b/i.exec(tag)
    if (!openM) continue
    const name = openM[1].toLowerCase()
    const id = svgAttr(tag, 'data-id')
    if (name === 'g') {
      if (!/\/\s*>$/.test(tag)) groupStack.push({ isTarget: !!(id && targetIds.has(id)) })
      continue
    }
    if (groupStack.some(g => g.isTarget)) continue
    if (svgAttr(tag, 'transform') !== null) continue
    if (name === 'rect' && id && targetIds.has(id)) {
      const x = svgNum(tag, 'x'), y = svgNum(tag, 'y'), width = svgNum(tag, 'width'), height = svgNum(tag, 'height')
      if (x !== null && y !== null && width !== null && height !== null && width > 0 && height > 0) {
        rects.push({ id, x, y, width, height })
      }
    } else if (name === 'text' && (!id || !targetIds.has(id))) {
      const x = svgNum(tag, 'x'), y = svgNum(tag, 'y')
      if (x !== null && y !== null) texts.push({ x, y })
    }
  }
  const reported = new Set()
  for (const r of rects) {
    if (reported.has(r.id)) continue
    if (texts.some(t => t.x >= r.x && t.x <= r.x + r.width && t.y >= r.y && t.y <= r.y + r.height)) {
      reported.add(r.id)
      err(`target "${r.id}" puts data-id on <rect> while a label <text> sits outside it; wrap the shape and its <text> in <g data-id="${r.id}"> so clicks on the label register and state styles apply to both`, field)
    }
  }
}

const isObj = v => v && typeof v === 'object' && !Array.isArray(v)
const num = v => typeof v === 'number' && Number.isFinite(v)
const IDENT = /^[A-Za-z_]\w*$/
const STATE_ID = /^[A-Za-z_][\w-]*$/
const VIZ_TYPES = new Set(['step', 'inspect', 'switch', 'param', 'machine', 'arithmetic', 'widget', 'playground'])
const PARAM_KINDS = new Set(['cells', 'bars', 'line', 'custom'])
export const LOGIC_GATES = {
  AND:  { arity: 2, label: 'AND',  fn: (a, b) => (a && b ? 1 : 0) },
  OR:   { arity: 2, label: 'OR',   fn: (a, b) => (a || b ? 1 : 0) },
  NOT:  { arity: 1, label: 'NOT',  fn: a => (a ? 0 : 1) },
  NAND: { arity: 2, label: 'NAND', fn: (a, b) => (a && b ? 0 : 1) },
  NOR:  { arity: 2, label: 'NOR',  fn: (a, b) => (a || b ? 0 : 1) },
  XOR:  { arity: 2, label: 'XOR',  fn: (a, b) => ((a ? 1 : 0) !== (b ? 1 : 0) ? 1 : 0) },
  XNOR: { arity: 2, label: 'XNOR', fn: (a, b) => ((a ? 1 : 0) === (b ? 1 : 0) ? 1 : 0) },
  BUF:  { arity: 1, label: 'BUF',  fn: a => (a ? 1 : 0) },
}
export const PLAYGROUND_KINDS = new Set(['arithmetic', 'logic', 'formula', 'custom'])
export const ANIM_PRESETS = {
  flow:         { needs: 'edge',   desc: 'step-by-step control flow along edges' },
  sequence:     { needs: 'edge',   desc: 'chronological message travel between lifelines' },
  architecture: { needs: 'edge',   desc: 'tier-by-tier request propagation across services' },
  bars:         { needs: 'fill',   desc: 'staggered bar growth from the axis' },
  line:         { needs: 'series', desc: 'left-to-right series draw with focal marker' },
  cells:        { needs: 'box',    desc: 'pointer drop and highlighted slice sweep' },
  layers:       { needs: 'box',    desc: 'top-to-bottom layer stack cascade' },
  tree:         { needs: 'edge',   desc: 'root-to-leaf branch traversal' },
}

function checkAnimViz(html, err) {
  if (typeof html !== 'string' || !/\bdata-anim\b/i.test(html)) return
  for (const m of html.matchAll(/<figure\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/figure>/gi)) {
    const attrs = m[1], inner = m[2]
    const animM = /\bdata-anim\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs)
    if (!animM) continue
    const preset = (animM[1] ?? animM[2] ?? '').trim()
    const clsM = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs)
    const classes = (clsM?.[1] ?? clsM?.[2] ?? '').split(/\s+/).filter(Boolean)
    if (!classes.includes('viz')) {
      err(`animated visual figure requires class="viz" alongside data-anim="${preset}"`)
    }
    if (/\bdata-viz\s*=/i.test(attrs)) {
      err(`do not combine data-anim="${preset}" with data-viz; interactive visuals manage their own playback`)
    }
    const meta = ANIM_PRESETS[preset]
    if (!meta) {
      err(`unknown data-anim="${preset}"; use one of ${Object.keys(ANIM_PRESETS).join(', ')}`)
      continue
    }
    const svg = inner.match(/<svg\b[\s\S]*?<\/svg>/i)?.[0]
    if (!svg) {
      err(`animated visual (${preset}) requires an inline <svg>`)
      continue
    }
    const hasClassRe = new RegExp(`\\bclass\\s*=\\s*(?:"[^"]*\\b${meta.needs}\\b[^"]*"|'[^']*\\b${meta.needs}\\b[^']*')`, 'i')
    if (!hasClassRe.test(svg)) {
      err(`animated visual (${preset}) requires at least one .${meta.needs} element inside <svg>`)
    }
    for (const bm of svg.matchAll(/\bdata-beat\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const beat = (bm[1] ?? bm[2] ?? '').trim()
      if (!/^[1-9]\d*$/.test(beat)) {
        err(`data-beat="${beat}" in animated visual (${preset}) must be a positive integer ("1", "2", ...)`)
      }
    }
  }
}

// Parse an arithmetic row into right-aligned column cells (index 0 = rightmost / LSB),
// stripping only leading spaces/empty cells so trailing shifts stay intact.
function parseArithRow(raw) {
  let arr
  if (typeof raw === 'string') arr = [...raw].map(c => (c === ' ' ? '' : c))
  else if (Array.isArray(raw) && raw.every(x => typeof x === 'string')) arr = raw.map(x => x.trim())
  else return null
  while (arr.length && arr[0] === '') arr.shift()
  return arr.length ? arr.reverse() : null
}

export function encodeSpec(obj) {
  return JSON.stringify(obj)
    .replace(/&/g, '\\u0026')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/"/g, '&quot;')
}

export function decodeSpec(attr) {
  const json = attr.replace(/&(quot|apos|lt|gt|amp);/gi, (_, e) => ({
    quot: '"', apos: "'", lt: '<', gt: '>', amp: '&',
  }[e.toLowerCase()]))
  return JSON.parse(json)
}

export function extractSvgIds(svg) {
  const ids = new Set()
  if (typeof svg !== 'string') return ids
  for (const m of svg.matchAll(/\bdata-id\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) ids.add(m[1] ?? m[2])
  return ids
}

export function extractVizFigures(html) {
  const out = []
  if (typeof html !== 'string') return out
  for (const m of html.matchAll(/<figure\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/figure>/gi)) {
    const attrs = m[1], inner = m[2]
    const vizM = /\bdata-viz=(?:"([^"]*)"|'([^']*)')/i.exec(attrs)
    if (!vizM) continue
    const specM = /\bdata-spec=(?:"([^"]*)"|'([^']*)')/i.exec(attrs)
    const widthM = /\bstyle=(?:"[^"]*--w\s*:\s*(\d+)px[^"]*"|'[^']*--w\s*:\s*(\d+)px[^']*')/i.exec(attrs)
    const capM = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(inner)
    const stage = inner.replace(/<figcaption\b[^>]*>[\s\S]*?<\/figcaption>/gi, '').trim()
    const svg = stage.match(/<svg\b[\s\S]*?<\/svg>/i)?.[0] ?? null
    const hasCards = !svg && VIZ_CARDS_RE.test(stage)
    out.push({
      full: m[0], index: m.index, attrs, inner, stage,
      type: vizM[1] ?? vizM[2],
      specAttr: specM ? (specM[1] ?? specM[2]) : null,
      width: widthM ? Number(widthM[1] ?? widthM[2]) : null,
      svg, hasCards, caption: capM ? capM[1] : null,
    })
  }
  return out
}

// Shared traversal of HTML-bearing strings inside an interactive viz spec.
export function mapVizHtml(type, spec, fn) {
  if (!isObj(spec)) return
  if (type === 'step' && Array.isArray(spec.steps)) {
    spec.steps.forEach((st, i) => { if (isObj(st) && typeof st.note === 'string') st.note = fn(st.note, `steps[${i}].note`) })
  } else if (type === 'arithmetic' && Array.isArray(spec.steps)) {
    spec.steps.forEach((st, i) => { if (isObj(st) && typeof st.note === 'string') st.note = fn(st.note, `steps[${i}].note`) })
  } else if (type === 'inspect' && isObj(spec.items)) {
    for (const [k, item] of Object.entries(spec.items)) {
      if (!isObj(item)) continue
      if (typeof item.title === 'string') item.title = fn(item.title, `items.${k}.title`)
      if (typeof item.detail === 'string') item.detail = fn(item.detail, `items.${k}.detail`)
    }
  } else if (type === 'switch' && Array.isArray(spec.views)) {
    spec.views.forEach((v, i) => { if (isObj(v) && typeof v.note === 'string') v.note = fn(v.note, `views[${i}].note`) })
  } else if (type === 'param') {
    if (Array.isArray(spec.tour)) {
      spec.tour.forEach((st, i) => {
        if (!isObj(st)) return
        if (typeof st.title === 'string') st.title = fn(st.title, `tour[${i}].title`)
        if (typeof st.note === 'string') st.note = fn(st.note, `tour[${i}].note`)
      })
    }
    if (typeof spec.manualNote === 'string') spec.manualNote = fn(spec.manualNote, 'manualNote')
  } else if (type === 'machine') {
    if (Array.isArray(spec.states)) spec.states.forEach((s, i) => { if (isObj(s) && typeof s.note === 'string') s.note = fn(s.note, `states[${i}].note`) })
    if (Array.isArray(spec.transitions)) spec.transitions.forEach((t, i) => { if (isObj(t) && typeof t.note === 'string') t.note = fn(t.note, `transitions[${i}].note`) })
    if (isObj(spec.blocked)) for (const [k, msg] of Object.entries(spec.blocked)) if (typeof msg === 'string') spec.blocked[k] = fn(msg, `blocked.${k}`)
  } else if (type === 'playground') {
    mapPlaygroundHtml(spec, fn)
  }
}

export function mapPlaygroundHtml(spec, fn) {
  if (!isObj(spec)) return
  if (spec.kind === 'logic' && Array.isArray(spec.goals)) {
    spec.goals.forEach((g, i) => { if (isObj(g) && typeof g.prompt === 'string') g.prompt = fn(g.prompt, `goals[${i}].prompt`) })
  } else if (spec.kind === 'formula' && typeof spec.question === 'string') {
    spec.question = fn(spec.question, 'question')
  }
}

// Pure expression parser and evaluator (no eval / Function) shared with the player.
const EXPR_FNS = {
  min: { min: 1, max: 8, fn: (...a) => Math.min(...a) },
  max: { min: 1, max: 8, fn: (...a) => Math.max(...a) },
  abs: { min: 1, max: 1, fn: x => Math.abs(x) },
  floor: { min: 1, max: 1, fn: x => Math.floor(x) },
  ceil: { min: 1, max: 1, fn: x => Math.ceil(x) },
  round: { min: 1, max: 1, fn: x => Math.round(x) },
  pow: { min: 2, max: 2, fn: (a, b) => Math.pow(a, b) },
  sqrt: { min: 1, max: 1, fn: x => Math.sqrt(x) },
  log2: { min: 1, max: 1, fn: x => Math.log2(x) },
  clamp: { min: 3, max: 3, fn: (x, lo, hi) => Math.min(hi, Math.max(lo, x)) },
}

function tokenizeExpr(src) {
  const tokens = []
  let i = 0
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue }
    const three = src.slice(i, i + 3)
    if (three === '===' || three === '!==') { tokens.push({ t: three.slice(0, 2) }); i += 3; continue }
    const two = src.slice(i, i + 2)
    if (['**', '<=', '>=', '==', '!=', '&&', '||'].includes(two)) { tokens.push({ t: two }); i += 2; continue }
    if ('+-*/%<>!?:(),'.includes(src[i])) { tokens.push({ t: src[i] }); i++; continue }
    if (src[i] === '"' || src[i] === "'") {
      const q = src[i++]; let s = ''
      while (i < src.length && src[i] !== q) {
        if (src[i] === '\\') {
          i++
          if (i >= src.length) throw new Error('unterminated string literal')
          s += ({ n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"' }[src[i]] ?? src[i])
          i++
        } else s += src[i++]
      }
      if (src[i] !== q) throw new Error('unterminated string literal')
      i++; tokens.push({ t: 'str', v: s }); continue
    }
    const nm = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(src.slice(i))
    if (nm) { tokens.push({ t: 'num', v: Number(nm[0]) }); i += nm[0].length; continue }
    const id = /^[A-Za-z_]\w*/.exec(src.slice(i))
    if (id) {
      const w = id[0]
      if (w === 'true' || w === 'false') tokens.push({ t: 'bool', v: w === 'true' })
      else tokens.push({ t: 'id', v: w })
      i += w.length; continue
    }
    throw new Error(`unexpected character "${src[i]}"`)
  }
  return tokens
}

export function parseExpr(src) {
  if (typeof src !== 'string' || !src.trim()) throw new Error('expression is empty')
  const tok = tokenizeExpr(src)
  let p = 0
  const peek = () => tok[p]
  const eat = t => { if (tok[p]?.t === t) return tok[p++] }
  const expect = t => { const x = eat(t); if (!x) throw new Error(`expected "${t}"`); return x }

  const parseTernary = () => {
    const cond = parseOr()
    if (!eat('?')) return cond
    const then = parseTernary()
    expect(':')
    return { op: '?:', c: cond, a: then, b: parseTernary() }
  }
  const left = (ops, next) => () => {
    let node = next()
    while (peek() && ops.includes(peek().t)) node = { op: tok[p++].t, a: node, b: next() }
    return node
  }
  const parsePrimary = () => {
    const cur = peek()
    if (!cur) throw new Error('unexpected end of expression')
    if (cur.t === 'num' || cur.t === 'str' || cur.t === 'bool') { p++; return { op: 'lit', v: cur.v } }
    if (cur.t === 'id') {
      p++
      if (eat('(')) {
        const args = []
        if (!eat(')')) {
          do { args.push(parseTernary()) } while (eat(','))
          expect(')')
        }
        return { op: 'call', name: cur.v, args }
      }
      return { op: 'var', name: cur.v }
    }
    if (eat('(')) { const inner = parseTernary(); expect(')'); return inner }
    throw new Error(`unexpected token "${cur.v ?? cur.t}"`)
  }
  const parsePow = () => {
    const base = parsePrimary()
    if (eat('**')) return { op: '**', a: base, b: parseUnary() }
    return base
  }
  const parseUnary = () => {
    if (eat('-')) return { op: 'neg', a: parseUnary() }
    if (eat('+')) return { op: 'pos', a: parseUnary() }
    if (eat('!')) return { op: '!', a: parseUnary() }
    return parsePow()
  }
  const parseMul = left(['*', '/', '%'], parseUnary)
  const parseAdd = left(['+', '-'], parseMul)
  const parseRel = left(['<', '<=', '>', '>='], parseAdd)
  const parseEq = left(['==', '!='], parseRel)
  const parseAnd = left(['&&'], parseEq)
  const parseOr = left(['||'], parseAnd)

  const ast = parseTernary()
  if (p < tok.length) throw new Error(`unexpected token "${tok[p].v ?? tok[p].t}"`)
  return ast
}

function runAst(node, env) {
  switch (node.op) {
    case 'lit': return node.v
    case 'var': return env[node.name]
    case 'neg': return -Number(runAst(node.a, env))
    case 'pos': return Number(runAst(node.a, env))
    case '!': return !runAst(node.a, env)
    case '?:': return runAst(node.c, env) ? runAst(node.a, env) : runAst(node.b, env)
    case '&&': return runAst(node.a, env) && runAst(node.b, env)
    case '||': return runAst(node.a, env) || runAst(node.b, env)
    case 'call': {
      const def = EXPR_FNS[node.name]
      if (!def) throw new Error(`unknown function "${node.name}"`)
      return def.fn(...node.args.map(a => runAst(a, env)))
    }
    case '+': { const a = runAst(node.a, env), b = runAst(node.b, env); return (typeof a === 'string' || typeof b === 'string') ? String(a) + String(b) : Number(a) + Number(b) }
    case '-': return Number(runAst(node.a, env)) - Number(runAst(node.b, env))
    case '*': return Number(runAst(node.a, env)) * Number(runAst(node.b, env))
    case '/': return Number(runAst(node.a, env)) / Number(runAst(node.b, env))
    case '%': return Number(runAst(node.a, env)) % Number(runAst(node.b, env))
    case '**': return Math.pow(Number(runAst(node.a, env)), Number(runAst(node.b, env)))
    case '==': return runAst(node.a, env) == runAst(node.b, env)
    case '!=': return runAst(node.a, env) != runAst(node.b, env)
    case '<': return runAst(node.a, env) < runAst(node.b, env)
    case '<=': return runAst(node.a, env) <= runAst(node.b, env)
    case '>': return runAst(node.a, env) > runAst(node.b, env)
    case '>=': return runAst(node.a, env) >= runAst(node.b, env)
  }
}

export function evalExpr(srcOrAst, env = {}) {
  const ast = typeof srcOrAst === 'string' ? parseExpr(srcOrAst) : srcOrAst
  return runAst(ast, env)
}

export function validateExpr(src, allowedVars) {
  let ast
  try { ast = parseExpr(src) }
  catch (e) { return { ok: false, error: e.message } }
  const allowed = allowedVars instanceof Set ? allowedVars : new Set(allowedVars)
  const walk = node => {
    if (!node || typeof node !== 'object') return null
    if (node.op === 'var' && !allowed.has(node.name)) return `unknown variable "${node.name}"`
    if (node.op === 'call') {
      const def = EXPR_FNS[node.name]
      if (!def) return `unknown function "${node.name}"`
      if (node.args.length < def.min || node.args.length > def.max) return `${node.name}() takes ${def.min === def.max ? def.min : `${def.min}–${def.max}`} argument(s)`
      for (const arg of node.args) { const e = walk(arg); if (e) return e }
      return null
    }
    return walk(node.c) || walk(node.a) || walk(node.b)
  }
  const error = walk(ast)
  return error ? { ok: false, error } : { ok: true, ast }
}

export function parseTarget(raw) {
  const s = String(raw).trim(), at = s.indexOf(': ')
  if (at < 0) return { id: s, label: s }
  return { id: s.slice(0, at).trim(), label: s.slice(at + 2).trim() || s.slice(0, at).trim() }
}

export function parseParamSolution(raw) {
  const parts = String(raw).split(',').map(s => s.trim()).filter(Boolean)
  if (!parts.length) throw new Error('solution must list at least one control assignment (e.g. start=2, end=4)')
  const out = {}
  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq < 1) throw new Error(`bad assignment "${part}"; write id=value`)
    const id = part.slice(0, eq).trim(), valStr = part.slice(eq + 1).trim()
    if (!valStr) throw new Error(`missing value for "${id}"`)
    if (id in out) throw new Error(`control "${id}" is set twice in solution`)
    if (valStr === 'true') out[id] = 1
    else if (valStr === 'false') out[id] = 0
    else {
      const n = Number(valStr)
      if (!Number.isFinite(n)) throw new Error(`value "${valStr}" for "${id}" must be a number or true/false`)
      out[id] = n
    }
  }
  return out
}

export function parseMachineSolution(raw) {
  const parts = String(raw).split('->').map(s => s.trim())
  if (!parts.length || parts.some(p => !p)) throw new Error('solution must list events separated by -> (e.g. fail -> cooldown)')
  return parts
}

function paramInitEnv(spec) {
  const env = {}
  for (const c of spec?.controls ?? []) env[c.id] = c.kind === 'toggle' ? (c.value ? 1 : 0) : c.value
  return env
}

function challengeStepCount(c) {
  if (!str(c?.q) || !str(c?.solution)) return 0
  const fig = extractVizFigures(c.q).find(f => f.type === 'param' || f.type === 'machine')
  if (!fig) return 0
  if (fig.type === 'machine') {
    try { return parseMachineSolution(c.solution).length } catch { return 0 }
  }
  let spec, parsed
  try { spec = decodeSpec(fig.specAttr ?? ''); parsed = parseParamSolution(c.solution) } catch { return 0 }
  const init = paramInitEnv(spec)
  return Object.entries(parsed).filter(([id, val]) => init[id] !== val).length
}

function simulateChallenge(type, spec, goal, solution, err) {
  if (!isObj(spec)) return
  if (type === 'param') {
    if (!Array.isArray(spec.controls)) return
    const byId = new Map(spec.controls.map(c => [c.id, c]))
    const g = validateExpr(goal, byId.keys())
    if (!g.ok) return err(`goal: ${g.error}`, 'goal')
    const init = paramInitEnv(spec)
    if (evalExpr(g.ast, init)) err('goal is already true in the initial state; start at least one control away from the answer', 'goal')
    let parsed
    try { parsed = parseParamSolution(solution) } catch (e) { return err(e.message, 'solution') }
    const env = { ...init }
    for (const [id, val] of Object.entries(parsed)) {
      const ctrl = byId.get(id)
      if (!ctrl) return err(`solution sets unknown control "${id}"`, 'solution')
      if (ctrl.kind === 'toggle') {
        if (val !== 0 && val !== 1) return err(`toggle "${id}" takes true/false or 0/1`, 'solution')
      } else {
        if (val < ctrl.min || val > ctrl.max) return err(`value ${val} for "${id}" is outside ${ctrl.min}..${ctrl.max}`, 'solution')
        const step = ctrl.step ?? 1
        const ticks = (val - ctrl.min) / step
        if (Math.abs(ticks - Math.round(ticks)) > 1e-6) return err(`value ${val} for "${id}" is not reachable with step ${step} from ${ctrl.min}`, 'solution')
      }
      env[id] = val
    }
    if (!evalExpr(g.ast, env)) err('goal is not satisfied after applying solution', 'solution')
    return
  }
  const g = validateExpr(goal, ['state', 'steps', 'lastEvent'])
  if (!g.ok) return err(`goal: ${g.error}`, 'goal')
  if (evalExpr(g.ast, { state: spec.initial, steps: 0, lastEvent: '' }))
    err('goal is already true in the initial state; start in another state', 'goal')
  let events
  try { events = parseMachineSolution(solution) } catch (e) { return err(e.message, 'solution') }
  const evIds = new Set((spec.events ?? []).map(e => e.id))
  const trans = new Map((spec.transitions ?? []).map(t => [`${t.from}:${t.event}`, t]))
  let state = spec.initial, steps = 0, lastEvent = ''
  for (const ev of events) {
    if (!evIds.has(ev)) return err(`solution names unknown event "${ev}"`, 'solution')
    const t = trans.get(`${state}:${ev}`)
    if (!t) return err(`solution fires "${ev}" in state "${state}", which has no transition`, 'solution')
    state = t.to; steps++; lastEvent = ev
  }
  if (!evalExpr(g.ast, { state, steps, lastEvent })) err('goal is not satisfied after running solution', 'solution')
}

function checkToggleOpts(c, pfx, label, err) {
  if (c.kind === 'toggle') {
    if (c.format !== undefined && c.format !== 'bit') err(`${pfx}: toggle "${c.id}" format must be "bit"`)
    if (c.onLabel !== undefined && !str(c.onLabel)) err(`${pfx}: toggle "${c.id}" onLabel must be a non-empty string`)
    if (c.offLabel !== undefined && !str(c.offLabel)) err(`${pfx}: toggle "${c.id}" offLabel must be a non-empty string`)
  } else {
    for (const k of ['format', 'onLabel', 'offLabel']) {
      if (c[k] !== undefined) err(`${pfx}: ${label} "${c.id}" ${k} is only valid on toggle controls`)
    }
  }
}

function checkTemplateExprs(tpl, allowedVars, pfx, fieldName, err, { matchInputIdMsg = false } = {}) {
  for (const m of String(tpl).matchAll(/\{([^}\n]+)\}/g)) {
    if (/<\/?[a-z][\w-]*\b[^>]*>/i.test(m[1])) continue
    const raw = decode(m[1]).trim()
    if (!raw || raw.includes(';')) continue
    if (matchInputIdMsg && IDENT.test(raw) && !allowedVars.has(raw)) {
      err(`${pfx}: ${fieldName} placeholder "{${raw}}" matches no input id`)
      continue
    }
    const r = validateExpr(raw, allowedVars)
    if (!r.ok) err(`${pfx}: ${fieldName} placeholder "{${raw}}": ${r.error}`)
  }
}

function checkViz(html, err, languages, glossary, { forbidTermLinks, cardType } = {}) {
  for (const fig of extractVizFigures(html)) {
    const pfx = `interactive visual (${fig.type})`
    if (!VIZ_TYPES.has(fig.type)) { err(`unknown interactive visual type "${fig.type}"`); continue }
    if (fig.specAttr === null) { err(`${pfx} is missing data-spec`); continue }
    let spec
    try { spec = decodeSpec(fig.specAttr) } catch (e) { err(`${pfx} has invalid JSON in data-spec: ${e.message}`); continue }
    if (!isObj(spec)) { err(`${pfx} data-spec must be a JSON object`); continue }
    mapVizHtml(fig.type, spec, val => {
      for (const p of shownProblems(val, 'html')) err(p.msg, undefined, true)
      checkTermLinks(val, { glossary, forbidden: forbidTermLinks, err: (msg, find) => err(msg, find) })
      return val
    })
    const stageSrc = fig.svg || (fig.hasCards ? fig.stage : null)
    const stageName = fig.hasCards ? '.viz-cards' : '<svg>'
    const stageIds = extractSvgIds(stageSrc)
    const cardIds = fig.hasCards ? extractVizCardIds(fig.stage) : null
    const needIds = (list, label) => {
      if (list === undefined) return
      if (!Array.isArray(list) || !list.every(s => typeof s === 'string')) return err(`${pfx}: ${label} must be a list of data-id strings`)
      for (const id of list) if (!stageIds.has(id)) err(`${pfx}: ${label} references data-id "${id}" not found in ${stageName}`)
    }
    const checkVizLang = l => {
      if (l === undefined || ['text', 'code', 'shell'].includes(l)) return
      if (typeof l !== 'string' || !loaded(l, languages)) err(`${pfx}: lang "${l}" is not a highlight.js language this page loads`)
    }

    if (fig.type === 'step') {
      if (!stageSrc) { err(`${pfx} requires an <svg> diagram or .viz-cards stage`); continue }
      if (!Array.isArray(spec.steps) || spec.steps.length < 2) { err(`${pfx}: steps needs 2+ entries`); continue }
      let lines = 0
      if (spec.code !== undefined) {
        if (!str(spec.code)) err(`${pfx}: code must be a non-empty string`)
        else {
          checkVizLang(spec.lang)
          checkWidth(spec.code, 'pre', 0, (msg, find) => err(msg, find))
          lines = spec.code.split('\n').length
        }
      }
      spec.steps.forEach((st, i) => {
        if (!isObj(st)) return err(`${pfx}: step ${i + 1} must be an object`)
        if (!str(st.note)) err(`${pfx}: step ${i + 1} needs a note`)
        needIds(st.hi, `step ${i + 1} hi`)
        needIds(st.done, `step ${i + 1} done`)
        needIds(st.dim, `step ${i + 1} dim`)
        if (st.text !== undefined) {
          if (!isObj(st.text)) err(`${pfx}: step ${i + 1} text must be an object`)
          else for (const [k, v] of Object.entries(st.text)) {
            if (!stageIds.has(k)) err(`${pfx}: step ${i + 1} text references data-id "${k}" not found in ${stageName}`)
            if (typeof v !== 'string' && typeof v !== 'number') err(`${pfx}: step ${i + 1} text.${k} must be a string or number`)
          }
        }
        if (st.lines !== undefined) {
          if (!lines) err(`${pfx}: step ${i + 1} names lines without code`)
          else if (!Array.isArray(st.lines) || !st.lines.every(n => Number.isInteger(n) && n >= 1 && n <= lines))
            err(`${pfx}: step ${i + 1} lines must be line numbers 1–${lines}`)
        }
      })
    } else if (fig.type === 'inspect') {
      if (!stageSrc) { err(`${pfx} requires an <svg> diagram or .viz-cards stage`); continue }
      if (!isObj(spec.items) || Object.keys(spec.items).length < 2) { err(`${pfx}: items needs 2+ data-id entries`); continue }
      for (const [id, item] of Object.entries(spec.items)) {
        if (!stageIds.has(id)) err(`${pfx}: item "${id}" matches no data-id in ${stageName}`)
        else if (cardIds && !cardIds.has(id)) err(`${pfx}: item "${id}" must match a .viz-card[data-id="${id}"] element in .viz-cards`)
        if (!isObj(item)) { err(`${pfx}: item "${id}" must be an object`); continue }
        if (!str(item.title)) err(`${pfx}: item "${id}" needs a title`)
        if (!str(item.detail)) err(`${pfx}: item "${id}" needs a detail`)
        if (item.where !== undefined && !str(item.where)) err(`${pfx}: item "${id}" where must be a non-empty string`)
        needIds(item.edges, `item "${id}" edges`)
        needIds(item.related, `item "${id}" related`)
      }
      if (fig.svg) checkInteractiveSvgTargets(fig.svg, new Set(Object.keys(spec.items)), msg => err(`${pfx}: ${msg}`))
      if (spec.initial !== undefined && !(spec.initial in spec.items)) err(`${pfx}: initial "${spec.initial}" is not in items`)
    } else if (fig.type === 'switch') {
      if (!stageSrc) { err(`${pfx} requires an <svg> diagram or .viz-cards stage`); continue }
      if (!Array.isArray(spec.views) || spec.views.length < 2 || spec.views.length > 4) { err(`${pfx}: views needs 2–4 entries`); continue }
      spec.views.forEach((v, i) => {
        if (!isObj(v)) return err(`${pfx}: view ${i + 1} must be an object`)
        if (!str(v.label)) err(`${pfx}: view ${i + 1} needs a label`)
        if (!str(v.note)) err(`${pfx}: view ${i + 1} needs a note`)
        needIds(v.hi, `view ${i + 1} hi`)
        needIds(v.dim, `view ${i + 1} dim`)
        needIds(v.show, `view ${i + 1} show`)
        needIds(v.hide, `view ${i + 1} hide`)
        if (v.text !== undefined) {
          if (!isObj(v.text)) err(`${pfx}: view ${i + 1} text must be an object`)
          else for (const [k, tv] of Object.entries(v.text)) {
            if (!stageIds.has(k)) err(`${pfx}: view ${i + 1} text references data-id "${k}" not found in ${stageName}`)
            if (typeof tv !== 'string' && typeof tv !== 'number') err(`${pfx}: view ${i + 1} text.${k} must be a string or number`)
          }
        }
        if (v.attrs !== undefined) {
          if (!isObj(v.attrs)) err(`${pfx}: view ${i + 1} attrs must be an object`)
          else for (const [k, av] of Object.entries(v.attrs)) {
            if (!stageIds.has(k)) err(`${pfx}: view ${i + 1} attrs references data-id "${k}" not found in ${stageName}`)
            if (!isObj(av)) err(`${pfx}: view ${i + 1} attrs.${k} must be an object`)
          }
        }
      })
    } else if (fig.type === 'param') {
      if (!PARAM_KINDS.has(spec.kind)) { err(`${pfx}: kind must be cells, bars, line, or custom`); continue }
      if (!Array.isArray(spec.controls) || spec.controls.length < 1 || spec.controls.length > 4) { err(`${pfx}: controls needs 1–4 entries`); continue }
      const ctrlVars = new Set(), ctrlById = new Map()
      const reserved = new Set(spec.kind === 'cells' ? ['i', 'len'] : spec.kind === 'line' ? ['i', 'x', 'n'] : [])
      spec.controls.forEach((c, i) => {
        if (!isObj(c)) return err(`${pfx}: control ${i + 1} must be an object`)
        if (typeof c.id !== 'string' || !IDENT.test(c.id)) err(`${pfx}: control ${i + 1} id must be an identifier`)
        else if (reserved.has(c.id)) err(`${pfx}: control id "${c.id}" is reserved in kind "${spec.kind}"`)
        else if (ctrlVars.has(c.id)) err(`${pfx}: duplicate control id "${c.id}"`)
        else { ctrlVars.add(c.id); ctrlById.set(c.id, c) }
        if (!str(c.label)) err(`${pfx}: control ${i + 1} needs a label`)
        if (!['stepper', 'range', 'toggle'].includes(c.kind)) err(`${pfx}: control "${c.id ?? i + 1}" kind must be stepper, range, or toggle`)
        else if (c.kind === 'toggle') {
          if (typeof c.value !== 'boolean' && c.value !== 0 && c.value !== 1) err(`${pfx}: toggle "${c.id}" value must be boolean or 0/1`)
          checkToggleOpts(c, pfx, 'control', err)
        } else {
          checkToggleOpts(c, pfx, 'control', err)
          if (!num(c.min) || !num(c.max) || c.min >= c.max) err(`${pfx}: control "${c.id}" needs numeric min < max`)
          if (!num(c.value) || c.value < c.min || c.value > c.max) err(`${pfx}: control "${c.id}" value must be between min and max`)
          if (c.step !== undefined && (!num(c.step) || c.step <= 0)) err(`${pfx}: control "${c.id}" step must be a positive number`)
        }
      })
      const checkExprField = (expr, vars, label) => {
        if (!str(expr)) return err(`${pfx}: ${label} is required`)
        const r = validateExpr(expr, vars)
        if (!r.ok) err(`${pfx}: ${label}: ${r.error}`)
      }
      const outVars = spec.kind === 'cells'
        ? new Set([...ctrlVars, 'selected', 'count', 'len'])
        : spec.kind === 'bars'
          ? new Set([...ctrlVars, 'sum', 'max', 'min'])
          : spec.kind === 'line'
            ? new Set([...ctrlVars, 'max', 'last', 'n'])
            : ctrlVars
      if (spec.output !== undefined) {
        if (typeof spec.output !== 'string') err(`${pfx}: output must be a string`)
        else checkTemplateExprs(spec.output, outVars, pfx, 'output', err)
      }
      const hasTourOpts = spec.tour !== undefined || spec.autoplay !== undefined || spec.hero !== undefined || spec.manualNote !== undefined
      if (cardType && cardType !== 'learn' && hasTourOpts) {
        err(`${pfx}: tour and autoplay are only valid on learn cards and glossary entries, not ${cardType} quiz cards`)
      } else if (spec.tour === undefined) {
        for (const k of ['autoplay', 'hero', 'manualNote']) {
          if (spec[k] !== undefined) err(`${pfx}: ${k} requires tour`)
        }
      } else {
        if (!Array.isArray(spec.tour) || spec.tour.length < 2 || spec.tour.length > 8) {
          err(`${pfx}: tour needs 2–8 entries`)
        } else {
          spec.tour.forEach((st, i) => {
            const tp = `${pfx}: tour ${i + 1}`
            if (!isObj(st)) return err(`${tp} must be an object`)
            if (!isObj(st.set) || !Object.keys(st.set).length) err(`${tp} needs a non-empty set object`)
            else {
              for (const [k, v] of Object.entries(st.set)) {
                const ctrl = ctrlById.get(k)
                if (!ctrl) { err(`${tp} set references unknown control "${k}"`); continue }
                if (!['stepper', 'range', 'toggle'].includes(ctrl.kind)) continue
                if (ctrl.kind === 'toggle') {
                  if (typeof v !== 'boolean' && v !== 0 && v !== 1) err(`${tp} toggle "${k}" value must be boolean or 0/1`)
                } else if (!num(v) || (num(ctrl.min) && v < ctrl.min) || (num(ctrl.max) && v > ctrl.max)) {
                  err(`${tp} control "${k}" value must be between ${ctrl.min} and ${ctrl.max}`)
                }
              }
            }
            if (st.title !== undefined && !str(st.title)) err(`${tp} title must be a non-empty string`)
            if (!str(st.note)) err(`${tp} needs a note`)
            if (st.focus !== undefined) {
              if (spec.kind !== 'custom') err(`${tp} focus is only valid when kind is "custom"`)
              else if (!Array.isArray(st.focus) || !st.focus.length || !st.focus.every(str)) err(`${tp} focus must be a non-empty list of data-id strings`)
              else for (const id of st.focus) if (!stageIds.has(id)) err(`${tp} focus references data-id "${id}" not found in ${stageName}`)
            }
          })
        }
        if (spec.autoplay !== undefined && typeof spec.autoplay !== 'boolean' && (!num(spec.autoplay) || spec.autoplay < 1200 || spec.autoplay > 6000)) {
          err(`${pfx}: autoplay must be a boolean or duration 1200–6000 ms`)
        }
        if (spec.hero !== undefined && Array.isArray(spec.tour) && spec.tour.length >= 2) {
          if (!Number.isInteger(spec.hero) || spec.hero < 0 || spec.hero >= spec.tour.length) {
            err(`${pfx}: hero must be an integer 0–${spec.tour.length - 1}`)
          }
        }
        if (spec.manualNote !== undefined) {
          if (!str(spec.manualNote)) err(`${pfx}: manualNote must be a non-empty string`)
          else checkTemplateExprs(spec.manualNote, outVars, pfx, 'manualNote', err)
        }
      }
      if (spec.kind === 'cells') {
        if (!Array.isArray(spec.items) || spec.items.length < 2 || spec.items.length > 6 || !spec.items.every(x => typeof x === 'string'))
          err(`${pfx}: cells needs 2–6 items`)
        const cellVars = new Set([...ctrlVars, 'i', 'len'])
        checkExprField(spec.highlight, cellVars, 'highlight')
        if (spec.pointers !== undefined) {
          if (!Array.isArray(spec.pointers)) err(`${pfx}: pointers must be a list`)
          else spec.pointers.forEach((pt, i) => {
            if (!isObj(pt) || !str(pt.label)) return err(`${pfx}: pointer ${i + 1} needs a label`)
            checkExprField(pt.at, new Set([...ctrlVars, 'len']), `pointer ${i + 1} at`)
          })
        }
      } else if (spec.kind === 'bars') {
        if (!Array.isArray(spec.bars) || spec.bars.length < 2 || spec.bars.length > 8) err(`${pfx}: bars needs 2–8 entries`)
        else spec.bars.forEach((b, i) => {
          if (!isObj(b) || !str(b.label)) return err(`${pfx}: bar ${i + 1} needs a label`)
          checkExprField(b.expr, ctrlVars, `bar ${i + 1} expr`)
          if (b.hi !== undefined) checkExprField(b.hi, ctrlVars, `bar ${i + 1} hi`)
        })
        if (spec.max !== undefined && spec.max !== 'auto' && (!num(spec.max) || spec.max <= 0)) err(`${pfx}: max must be a positive number or "auto"`)
      } else if (spec.kind === 'line') {
        const hasLabels = Array.isArray(spec.xLabels) && spec.xLabels.length >= 3 && spec.xLabels.length <= 12 && spec.xLabels.every(str)
        const hasPoints = Number.isInteger(spec.points) && spec.points >= 3 && spec.points <= 12
        if (!hasLabels && !hasPoints) err(`${pfx}: line needs xLabels (3–12 strings) or points (3–12)`)
        if (!num(spec.max) || spec.max <= 0) err(`${pfx}: line needs a positive numeric max`)
        checkExprField(spec.yExpr, new Set([...ctrlVars, 'i', 'x', 'n']), 'yExpr')
        if (spec.mark !== undefined) checkExprField(spec.mark, new Set([...ctrlVars, 'n']), 'mark')
      } else if (spec.kind === 'custom') {
        if (!stageSrc) err(`${pfx}: kind "custom" requires an <svg> diagram or .viz-cards stage`)
        else if (!Array.isArray(spec.bindings) || !spec.bindings.length) err(`${pfx}: custom needs 1+ bindings`)
        else spec.bindings.forEach((b, i) => {
          if (!isObj(b) || !str(b.target)) return err(`${pfx}: binding ${i + 1} needs a target`)
          if (!stageIds.has(b.target)) err(`${pfx}: binding target "${b.target}" matches no data-id in ${stageName}`)
          for (const k of ['hi', 'dim', 'show', 'text']) if (b[k] !== undefined) checkExprField(b[k], ctrlVars, `binding ${i + 1} ${k}`)
          if (b.attrs !== undefined) {
            if (!isObj(b.attrs)) err(`${pfx}: binding ${i + 1} attrs must be an object`)
            else for (const [ak, av] of Object.entries(b.attrs)) checkExprField(av, ctrlVars, `binding ${i + 1} attrs.${ak}`)
          }
        })
      }
      if (!stageSrc && !str(fig.caption) && !str(spec.ariaLabel)) err(`${pfx} without inline <svg> needs a caption or ariaLabel`)
    } else if (fig.type === 'machine') {
      if (!Array.isArray(spec.states) || spec.states.length < 2 || spec.states.length > 5) { err(`${pfx}: states needs 2–5 entries`); continue }
      if (!Array.isArray(spec.events) || spec.events.length < 1 || spec.events.length > 4) { err(`${pfx}: events needs 1–4 entries`); continue }
      const stateIds = new Set(), eventIds = new Set()
      spec.states.forEach((s, i) => {
        if (!isObj(s) || typeof s.id !== 'string' || !STATE_ID.test(s.id) || !str(s.label)) return err(`${pfx}: state ${i + 1} needs id and label`)
        if (stateIds.has(s.id)) err(`${pfx}: duplicate state id "${s.id}"`)
        else stateIds.add(s.id)
      })
      spec.events.forEach((e, i) => {
        if (!isObj(e) || typeof e.id !== 'string' || !STATE_ID.test(e.id) || !str(e.label)) return err(`${pfx}: event ${i + 1} needs id and label`)
        if (eventIds.has(e.id)) err(`${pfx}: duplicate event id "${e.id}"`)
        else eventIds.add(e.id)
      })
      if (!stateIds.has(spec.initial)) err(`${pfx}: initial "${spec.initial}" must match a state id`)
      if (!Array.isArray(spec.transitions) || !spec.transitions.length) err(`${pfx}: transitions needs 1+ entries`)
      else {
        const pairs = new Set()
        spec.transitions.forEach((t, i) => {
          if (!isObj(t)) return err(`${pfx}: transition ${i + 1} must be an object`)
          if (!stateIds.has(t.from)) err(`${pfx}: transition ${i + 1} from "${t.from}" is not a state id`)
          if (!stateIds.has(t.to)) err(`${pfx}: transition ${i + 1} to "${t.to}" is not a state id`)
          if (!eventIds.has(t.event)) err(`${pfx}: transition ${i + 1} event "${t.event}" is not an event id`)
          const key = `${t.from}:${t.event}`
          if (pairs.has(key)) err(`${pfx}: duplicate transition for "${key}"`)
          else pairs.add(key)
          if (t.edge !== undefined && fig.svg && !stageIds.has(t.edge)) err(`${pfx}: transition ${i + 1} edge "${t.edge}" matches no data-id in <svg>`)
        })
      }
      if (fig.svg) for (const id of stateIds) if (!stageIds.has(id)) err(`${pfx}: state "${id}" matches no data-id in <svg>`)
      if (!fig.svg && !str(fig.caption) && !str(spec.ariaLabel)) err(`${pfx} without inline <svg> needs a caption or ariaLabel`)
      if (spec.blocked !== undefined) {
        if (!isObj(spec.blocked)) err(`${pfx}: blocked must be an object`)
        else for (const [k, msg] of Object.entries(spec.blocked)) {
          const [s, e, ...extra] = k.split(':')
          if (extra.length || !stateIds.has(s) || !eventIds.has(e)) err(`${pfx}: blocked key "${k}" must be <stateId>:<eventId>`)
          if (!str(msg)) err(`${pfx}: blocked["${k}"] must be a non-empty string`)
        }
      }
    } else if (fig.type === 'arithmetic') {
      if (fig.svg || fig.hasCards) { err(`${pfx}: builds its own <svg>; remove the inline <svg> section`); continue }
      if (!str(fig.caption) && !str(spec.ariaLabel)) err(`${pfx} without inline <svg> needs a caption or ariaLabel`)
      let rawPanels
      if (spec.panels !== undefined) {
        if (spec.operands !== undefined) err(`${pfx}: do not mix top-level operands with panels`)
        if (!Array.isArray(spec.panels) || spec.panels.length < 1 || spec.panels.length > 2) {
          err(`${pfx}: panels needs 1–2 entries`)
          continue
        }
        rawPanels = spec.panels
      } else {
        rawPanels = [spec]
      }
      const maxColsAllowed = rawPanels.length > 1 ? 10 : 16
      const panelMeta = []
      rawPanels.forEach((p, pi) => {
        const pp = spec.panels !== undefined ? `${pfx}: panel ${pi + 1}: ` : `${pfx}: `
        if (!isObj(p)) {
          err(`${pp}must be an object`)
          panelMeta.push({ cols: 0, partialsCount: 0, hasCarry: false })
          return
        }
        if (p.title !== undefined && !str(p.title)) err(`${pp}title must be a non-empty string`)
        if (!str(p.op) || p.op.trim().length > 4) err(`${pp}op must be a 1–4 character operator string (e.g. "+", "−", "×")`)
        let opRows = []
        if (!Array.isArray(p.operands) || p.operands.length < 2 || p.operands.length > 4) {
          err(`${pp}operands needs 2–4 rows`)
        } else {
          opRows = p.operands.map((r, ri) => {
            const pr = parseArithRow(r)
            if (!pr) err(`${pp}operand ${ri + 1} must be a non-empty string or list of strings`)
            return pr
          }).filter(Boolean)
        }
        if (p.carries !== undefined && p.borrows !== undefined) err(`${pp}use carries or borrows, not both`)
        let carryRow = null
        for (const key of ['carries', 'borrows']) {
          if (p[key] !== undefined) {
            const pr = parseArithRow(p[key])
            if (!pr) err(`${pp}${key} must be a non-empty string or list of strings`)
            else carryRow = pr
          }
        }
        let partRows = []
        if (p.partials !== undefined) {
          if (!Array.isArray(p.partials) || p.partials.length < 1 || p.partials.length > 4) {
            err(`${pp}partials needs 1–4 rows`)
          } else {
            partRows = p.partials.map((r, ri) => {
              const pr = parseArithRow(r)
              if (!pr) err(`${pp}partial ${ri + 1} must be a non-empty string or list of strings`)
              return pr
            }).filter(Boolean)
          }
        }
        if (p.partialOp !== undefined && (!str(p.partialOp) || p.partialOp.trim().length > 4)) {
          err(`${pp}partialOp must be a 1–4 character operator string`)
        }
        let resRow = null
        if (p.result !== undefined) {
          resRow = parseArithRow(p.result)
          if (!resRow) err(`${pp}result must be a non-empty string or list of strings`)
        }
        let placesRow = null
        if (p.places !== undefined) {
          if (!Array.isArray(p.places) || !p.places.length || !p.places.every(x => typeof x === 'string') || !(placesRow = parseArithRow(p.places))) {
            err(`${pp}places must be a non-empty list of strings`)
          }
        }
        if (p.rowLabels !== undefined && (!Array.isArray(p.rowLabels) || !p.rowLabels.every(x => typeof x === 'string') || p.rowLabels.length > (Array.isArray(p.operands) ? p.operands.length : 0))) {
          err(`${pp}rowLabels must be a list of strings (at most one per operand)`)
        }
        if (p.partialLabels !== undefined && (!Array.isArray(p.partials) || !Array.isArray(p.partialLabels) || !p.partialLabels.every(x => typeof x === 'string') || p.partialLabels.length > p.partials.length)) {
          err(`${pp}partialLabels must be a list of strings (at most one per partial)`)
        }
        if (p.resultLabel !== undefined && (p.result === undefined || !str(p.resultLabel))) {
          err(`${pp}resultLabel requires result and a non-empty string`)
        }
        const allRows = [...opRows, ...(carryRow ? [carryRow] : []), ...partRows, ...(resRow ? [resRow] : []), ...(placesRow ? [placesRow] : [])]
        const cols = allRows.length ? Math.max(...allRows.map(r => r.length)) : 0
        if (cols > maxColsAllowed) err(`${pp}has ${cols} columns; at most ${maxColsAllowed} fit ${rawPanels.length > 1 ? 'per side-by-side panel' : 'on a phone'}`)
        const checkColList = (list, name) => {
          if (list === undefined) return
          if (!Array.isArray(list) || !list.every(c => Number.isInteger(c) && c >= 0 && c < cols)) {
            err(`${pp}${name} must list 0-based column indices (0 = rightmost) below ${cols}`)
          }
        }
        checkColList(p.hi, 'hi')
        checkColList(p.crossed, 'crossed')
        if (p.drop !== undefined && p.result === undefined) err(`${pp}drop requires result`)
        checkColList(p.drop, 'drop')
        panelMeta.push({ cols, partialsCount: Array.isArray(p.partials) ? p.partials.length : 0, hasCarry: carryRow !== null })
      })
      if (spec.steps !== undefined) {
        if (!Array.isArray(spec.steps) || spec.steps.length < 2) {
          err(`${pfx}: steps needs 2+ entries`)
        } else {
          const maxColsAll = panelMeta.length ? Math.max(...panelMeta.map(m => m.cols)) : 0
          spec.steps.forEach((st, i) => {
            const sp = `${pfx}: step ${i + 1}`
            if (!isObj(st)) return err(`${sp} must be an object`)
            if (!str(st.note)) err(`${sp} needs a note`)
            let targetPanel = null
            if (st.panel !== undefined) {
              if (!Number.isInteger(st.panel) || st.panel < 0 || st.panel >= panelMeta.length) {
                err(`${sp} panel must be 0${panelMeta.length > 1 ? `–${panelMeta.length - 1}` : ''}`)
              } else {
                targetPanel = st.panel
              }
              if (st.cols !== undefined) err(`${sp}: do not combine panel with cols`)
            }
            if (st.cols !== undefined) {
              if (st.col !== undefined) err(`${sp}: do not combine col with cols`)
              if (!Array.isArray(st.cols) || st.cols.length !== panelMeta.length) {
                err(`${sp} cols must list one column index (or null) per panel`)
              } else {
                st.cols.forEach((c, pi) => {
                  if (c !== null && (!Number.isInteger(c) || c < 0 || c >= panelMeta[pi].cols)) {
                    err(`${sp} cols[${pi}] must be null or a 0-based column index below ${panelMeta[pi].cols}`)
                  }
                })
              }
            }
            const boundCols = targetPanel !== null ? panelMeta[targetPanel].cols : maxColsAll
            if (st.col !== undefined && (!Number.isInteger(st.col) || st.col < 0 || (boundCols > 0 && st.col >= boundCols))) {
              err(`${sp} col must be a 0-based column index${boundCols > 0 ? ` below ${boundCols}` : ''}`)
            }
            if (st.carry !== undefined) {
              const okIdx = v => Number.isInteger(v) && v >= 0 && (boundCols === 0 || v < boundCols)
              if (typeof st.carry !== 'boolean' && !okIdx(st.carry) && !(Array.isArray(st.carry) && st.carry.every(okIdx))) {
                err(`${sp} carry must be boolean or 0-based column index/list below ${boundCols}`)
              }
            }
            if (st.partial !== undefined) {
              const targets = targetPanel !== null ? [panelMeta[targetPanel]] : panelMeta
              const maxP = Math.max(0, ...targets.map(m => m.partialsCount))
              if (!maxP) err(`${sp} names partial on a panel without partials`)
              else if (!Number.isInteger(st.partial) || st.partial < 0 || st.partial >= maxP) {
                err(`${sp} partial must be an integer 0–${maxP - 1}`)
              }
            }
            if (st.row !== undefined && !['operands', 'result', 'all'].includes(st.row)) {
              err(`${sp} row must be "operands", "result", or "all"`)
            }
          })
        }
      }
    } else if (fig.type === 'widget') {
      if (!str(spec.script)) err(`${pfx}: requires a non-empty script`)
      else try { new Function('ctx', spec.script) } catch (e) { err(`${pfx}: script syntax error: ${e.message}`) }
      if (!stageSrc && !str(fig.caption) && !str(spec.ariaLabel)) err(`${pfx} without inline <svg> needs a caption or ariaLabel`)
    } else if (fig.type === 'playground') {
      validatePlaygroundSpec(spec, { svg: fig.svg, caption: fig.caption, glossary, forbidTermLinks, pfx, err })
    }
  }
}

const PG_ARITH_BASE_RE = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^[0-9]+$/, 16: /^[0-9a-fA-F]+$/ }
const normPgArithOp = o => (o === '−' ? '-' : o === '×' ? '*' : o)
function parsePgBaseBigInt(s, base, maxDigits) {
  if (typeof s !== 'string' || s.length < 1 || s.length > maxDigits) return null
  const re = PG_ARITH_BASE_RE[base]
  if (!re || !re.test(s)) return null
  return BigInt(base === 2 ? `0b${s}` : base === 8 ? `0o${s}` : base === 16 ? `0x${s}` : s)
}

function hasLogicCycle(gates) {
  const byId = new Map(gates.map(g => [g.id, g]))
  const state = new Map()
  const visit = id => {
    const st = state.get(id) ?? 0
    if (st === 1) return true
    if (st === 2) return false
    state.set(id, 1)
    const g = byId.get(id)
    if (g && Array.isArray(g.inputs)) {
      for (const src of g.inputs) if (typeof src === 'string' && byId.has(src) && visit(src)) return true
    }
    state.set(id, 2)
    return false
  }
  for (const g of gates) if (visit(g.id)) return true
  return false
}

export function validatePlaygroundSpec(spec, { svg = null, caption = null, glossary, forbidTermLinks, pfx = 'playground', err }) {
  if (!isObj(spec)) { err(`${pfx}: spec must be a JSON object`); return }
  if (typeof spec.kind !== 'string' || !PLAYGROUND_KINDS.has(spec.kind)) {
    err(`${pfx}: kind must be arithmetic, logic, formula, or custom`)
    return
  }
  mapPlaygroundHtml(spec, val => {
    for (const p of shownProblems(val, 'html')) err(p.msg, undefined, true)
    checkTermLinks(val, { glossary, forbidden: forbidTermLinks, err: (msg, find) => err(msg, find) })
    checkSvg(val, msg => err(msg))
    return val
  })

  if (spec.kind === 'arithmetic') {
    if (svg) err(`${pfx}: builds its own <svg>; remove the inline <svg> section`)
    const normOps = []
    if (!Array.isArray(spec.ops) || spec.ops.length < 1 || spec.ops.length > 3) {
      err(`${pfx}: ops needs 1–3 entries ("+", "-", or "*")`)
    } else {
      const seen = new Set()
      spec.ops.forEach((raw, i) => {
        if (typeof raw !== 'string') return err(`${pfx}: ops[${i}] must be a string`)
        const op = normPgArithOp(raw.trim())
        if (!['+', '-', '*'].includes(op)) return err(`${pfx}: ops[${i}] "${raw}" must be "+", "-", or "*"`)
        if (seen.has(op)) return err(`${pfx}: duplicate operator "${op}" in ops`)
        seen.add(op); normOps.push(op)
      })
    }
    let bases = [10]
    if (spec.bases !== undefined) {
      if (!Array.isArray(spec.bases) || spec.bases.length < 1 || spec.bases.length > 4) {
        err(`${pfx}: bases needs 1–4 entries from [2, 8, 10, 16]`)
      } else {
        const seenB = new Set(), validB = []
        for (const b of spec.bases) {
          if (![2, 8, 10, 16].includes(b)) err(`${pfx}: base ${b} must be 2, 8, 10, or 16`)
          else if (seenB.has(b)) err(`${pfx}: duplicate base ${b} in bases`)
          else { seenB.add(b); validB.push(b) }
        }
        if (validB.length) bases = validB
      }
    }
    const defBase = spec.defaultBase ?? bases[0]
    if (spec.defaultBase !== undefined && !bases.includes(spec.defaultBase)) {
      err(`${pfx}: defaultBase ${spec.defaultBase} must be listed in bases`)
    }
    const maxDigits = spec.maxDigits ?? 4
    if (!Number.isInteger(maxDigits) || maxDigits < 1 || maxDigits > 8) {
      err(`${pfx}: maxDigits must be an integer 1–8`)
    }
    if (spec.allowNegative !== undefined && typeof spec.allowNegative !== 'boolean') {
      err(`${pfx}: allowNegative must be boolean`)
    }
    if (spec.showWork !== undefined && typeof spec.showWork !== 'boolean') {
      err(`${pfx}: showWork must be boolean`)
    }
    const checkArithCase = (entry, label) => {
      if (!isObj(entry)) return err(`${pfx}: ${label} must be an object`)
      const b = entry.base ?? defBase
      if (!bases.includes(b)) err(`${pfx}: ${label}.base ${b} is not in bases`)
      const op = normPgArithOp(typeof entry.op === 'string' ? entry.op.trim() : (normOps[0] ?? '+'))
      if (normOps.length && !normOps.includes(op)) err(`${pfx}: ${label}.op "${op}" is not in ops`)
      const okDigits = Number.isInteger(maxDigits) && maxDigits >= 1 && maxDigits <= 8 ? maxDigits : 4
      const aVal = bases.includes(b) ? parsePgBaseBigInt(entry.a, b, okDigits) : null
      const bVal = bases.includes(b) ? parsePgBaseBigInt(entry.b, b, okDigits) : null
      if (bases.includes(b) && aVal === null) err(`${pfx}: ${label}.a must be 1–${okDigits} base-${b} digits`)
      if (bases.includes(b) && bVal === null) err(`${pfx}: ${label}.b must be 1–${okDigits} base-${b} digits`)
      if (aVal !== null && bVal !== null && op === '-' && !spec.allowNegative && aVal < bVal) {
        err(`${pfx}: ${label} subtraction needs a >= b when allowNegative is false`)
      }
    }
    if (spec.initial !== undefined) checkArithCase(spec.initial, 'initial')
    if (spec.presets !== undefined) {
      if (!Array.isArray(spec.presets) || spec.presets.length > 6) err(`${pfx}: presets needs 0–6 entries`)
      else spec.presets.forEach((pr, i) => {
        if (!str(pr?.label)) err(`${pfx}: preset ${i + 1} needs a label`)
        checkArithCase(pr, `presets[${i}]`)
      })
    }
    return
  }

  if (spec.kind === 'logic') {
    if (svg) err(`${pfx}: builds its own <svg>; remove the inline <svg> section`)
    const inputSet = new Set(), outputSet = new Set(), gateSet = new Set()
    if (!Array.isArray(spec.inputs) || spec.inputs.length < 1 || spec.inputs.length > 4) {
      err(`${pfx}: inputs needs 1–4 pin names`)
    } else {
      spec.inputs.forEach((pin, i) => {
        if (typeof pin !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,5}$/.test(pin)) err(`${pfx}: input ${i + 1} "${pin}" must be 1–6 identifier chars starting with a letter`)
        else if (inputSet.has(pin)) err(`${pfx}: duplicate input "${pin}"`)
        else inputSet.add(pin)
      })
    }
    if (!Array.isArray(spec.outputs) || spec.outputs.length < 1 || spec.outputs.length > 3) {
      err(`${pfx}: outputs needs 1–3 pin names`)
    } else {
      spec.outputs.forEach((pin, i) => {
        if (typeof pin !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,7}$/.test(pin)) err(`${pfx}: output ${i + 1} "${pin}" must be 1–8 identifier chars starting with a letter`)
        else if (inputSet.has(pin)) err(`${pfx}: output "${pin}" conflicts with an input pin of the same name`)
        else if (outputSet.has(pin)) err(`${pfx}: duplicate output "${pin}"`)
        else outputSet.add(pin)
      })
    }
    if (!Array.isArray(spec.gates) || spec.gates.length < 1 || spec.gates.length > 8) {
      err(`${pfx}: gates needs 1–8 gate types`)
    } else {
      spec.gates.forEach(gt => {
        if (typeof gt !== 'string' || !(gt in LOGIC_GATES)) err(`${pfx}: unknown gate type "${gt}"; use ${Object.keys(LOGIC_GATES).join(', ')}`)
        else if (gateSet.has(gt)) err(`${pfx}: duplicate gate type "${gt}"`)
        else gateSet.add(gt)
      })
    }
    const maxGates = spec.maxGates ?? 6
    if (!Number.isInteger(maxGates) || maxGates < 1 || maxGates > 8) err(`${pfx}: maxGates must be an integer 1–8`)
    const initGateIds = new Set()
    if (spec.initial !== undefined) {
      if (!isObj(spec.initial)) err(`${pfx}: initial must be an object`)
      else {
        const initGates = []
        if (spec.initial.gates !== undefined) {
          if (!Array.isArray(spec.initial.gates)) err(`${pfx}: initial.gates must be a list`)
          else {
            if (Number.isInteger(maxGates) && spec.initial.gates.length > maxGates) err(`${pfx}: initial.gates exceeds maxGates (${maxGates})`)
            spec.initial.gates.forEach((g, i) => {
              if (!isObj(g)) return err(`${pfx}: initial.gates[${i}] must be an object`)
              if (typeof g.id !== 'string' || !STATE_ID.test(g.id)) err(`${pfx}: initial.gates[${i}].id must be an identifier`)
              else if (inputSet.has(g.id) || outputSet.has(g.id)) err(`${pfx}: initial.gates[${i}].id "${g.id}" conflicts with an input or output pin`)
              else if (initGateIds.has(g.id)) err(`${pfx}: duplicate gate id "${g.id}" in initial.gates`)
              else { initGateIds.add(g.id); initGates.push(g) }
            })
            initGates.forEach((g, i) => {
              if (typeof g.type !== 'string' || !(g.type in LOGIC_GATES)) { err(`${pfx}: initial.gates[${i}] unknown type "${g.type}"`); return }
              if (gateSet.size && !gateSet.has(g.type)) err(`${pfx}: initial.gates[${i}] uses "${g.type}" which is not in gates`)
              const need = LOGIC_GATES[g.type].arity
              if (!Array.isArray(g.inputs) || g.inputs.length !== need) err(`${pfx}: initial.gates[${i}] (${g.type}) needs ${need} input(s)`)
              else g.inputs.forEach((src, pi) => {
                if (src !== null && (typeof src !== 'string' || (!inputSet.has(src) && !initGateIds.has(src)))) {
                  err(`${pfx}: initial.gates[${i}].inputs[${pi}] "${src}" matches no input pin or gate id`)
                }
              })
            })
            if (initGates.length && hasLogicCycle(initGates)) err(`${pfx}: initial.gates contains a feedback cycle`)
          }
        }
        if (spec.initial.outputs !== undefined) {
          if (!isObj(spec.initial.outputs)) err(`${pfx}: initial.outputs must be an object`)
          else for (const [k, v] of Object.entries(spec.initial.outputs)) {
            if (!outputSet.has(k)) err(`${pfx}: initial.outputs names unknown output "${k}"`)
            if (v !== null && (typeof v !== 'string' || (!inputSet.has(v) && !initGateIds.has(v)))) {
              err(`${pfx}: initial.outputs["${k}"] "${v}" matches no input pin or gate id`)
            }
          }
        }
        if (spec.initial.values !== undefined) {
          if (!isObj(spec.initial.values)) err(`${pfx}: initial.values must be an object`)
          else for (const [k, v] of Object.entries(spec.initial.values)) {
            if (!inputSet.has(k)) err(`${pfx}: initial.values names unknown input "${k}"`)
            if (v !== 0 && v !== 1 && typeof v !== 'boolean') err(`${pfx}: initial.values["${k}"] must be 0, 1, or boolean`)
          }
        }
      }
    }
    if (spec.goals !== undefined) {
      if (!Array.isArray(spec.goals) || spec.goals.length > 6) err(`${pfx}: goals needs 0–6 entries`)
      else {
        const goalIds = new Set()
        spec.goals.forEach((g, i) => {
          const gp = `${pfx}: goal ${i + 1}`
          if (!isObj(g)) return err(`${gp} must be an object`)
          if (typeof g.id !== 'string' || !STATE_ID.test(g.id)) err(`${gp} needs an identifier id`)
          else if (goalIds.has(g.id)) err(`${gp} duplicate id "${g.id}"`)
          else goalIds.add(g.id)
          if (!str(g.label)) err(`${gp} needs a label`)
          if (!str(g.prompt)) err(`${gp} needs a prompt`)
          if (!isObj(g.expr) || !Object.keys(g.expr).length) err(`${gp} needs expr mapping output names to boolean expressions`)
          else for (const [outPin, ex] of Object.entries(g.expr)) {
            if (!outputSet.has(outPin)) err(`${gp} expr names unknown output "${outPin}"`)
            if (!str(ex)) err(`${gp} expr["${outPin}"] must be a non-empty expression`)
            else {
              const r = validateExpr(ex, inputSet)
              if (!r.ok) err(`${gp} expr["${outPin}"]: ${r.error}`)
            }
          }
          if (g.maxGates !== undefined && (!Number.isInteger(g.maxGates) || g.maxGates < 1 || (Number.isInteger(maxGates) && g.maxGates > maxGates))) {
            err(`${gp} maxGates must be an integer 1–${Number.isInteger(maxGates) ? maxGates : 8}`)
          }
          if (g.allowedGates !== undefined) {
            if (!Array.isArray(g.allowedGates) || !g.allowedGates.length || !g.allowedGates.every(x => typeof x === 'string')) {
              err(`${gp} allowedGates must be a non-empty list of gate types`)
            } else {
              const seenAG = new Set()
              for (const ag of g.allowedGates) {
                if (!gateSet.has(ag)) err(`${gp} allowedGates "${ag}" is not in gates`)
                else if (seenAG.has(ag)) err(`${gp} duplicate "${ag}" in allowedGates`)
                seenAG.add(ag)
              }
            }
          }
        })
      }
    }
    return
  }

  if (spec.kind === 'formula') {
    if (svg) checkSvg(`<figure class="viz">${svg}</figure>`, msg => err(`${pfx}: ${msg}`))
    const byId = new Map(), initEnv = {}
    let inputsOk = true
    if (!Array.isArray(spec.inputs) || spec.inputs.length < 1 || spec.inputs.length > 4) {
      err(`${pfx}: inputs needs 1–4 entries`); inputsOk = false
    } else {
      spec.inputs.forEach((c, i) => {
        if (!isObj(c)) { err(`${pfx}: input ${i + 1} must be an object`); inputsOk = false; return }
        if (typeof c.id !== 'string' || !IDENT.test(c.id)) { err(`${pfx}: input ${i + 1} id must be an identifier`); inputsOk = false }
        else if (byId.has(c.id)) { err(`${pfx}: duplicate input id "${c.id}"`); inputsOk = false }
        else byId.set(c.id, c)
        if (!str(c.label)) err(`${pfx}: input ${i + 1} needs a label`)
        if (!['number', 'stepper', 'range', 'toggle', 'select'].includes(c.kind)) {
          err(`${pfx}: input "${c.id ?? i + 1}" kind must be number, stepper, range, toggle, or select`); inputsOk = false
        } else if (c.kind === 'toggle') {
          if (typeof c.value !== 'boolean' && c.value !== 0 && c.value !== 1) { err(`${pfx}: toggle "${c.id}" value must be boolean or 0/1`); inputsOk = false }
          else initEnv[c.id] = c.value ? 1 : 0
          checkToggleOpts(c, pfx, 'input', err)
        } else if (c.kind === 'select') {
          checkToggleOpts(c, pfx, 'input', err)
          if (!Array.isArray(c.options) || c.options.length < 2 || c.options.length > 8) { err(`${pfx}: select "${c.id}" needs 2–8 options`); inputsOk = false }
          else {
            c.options.forEach((o, oi) => {
              if (!isObj(o) || !str(o.label) || (!num(o.value) && !str(o.value))) { err(`${pfx}: select "${c.id}" option ${oi + 1} needs label and value`); inputsOk = false }
            })
            if (!c.options.some(o => o?.value === c.value)) { err(`${pfx}: select "${c.id}" value must match one of its options`); inputsOk = false }
            else initEnv[c.id] = c.value
          }
        } else {
          checkToggleOpts(c, pfx, 'input', err)
          if (!num(c.min) || !num(c.max) || c.min >= c.max) { err(`${pfx}: input "${c.id}" needs numeric min < max`); inputsOk = false }
          if (!num(c.value) || c.value < c.min || c.value > c.max) { err(`${pfx}: input "${c.id}" value must be between min and max`); inputsOk = false }
          if (c.step !== undefined && (!num(c.step) || c.step <= 0)) err(`${pfx}: input "${c.id}" step must be a positive number`)
          initEnv[c.id] = c.value
        }
      })
    }
    const inputIds = new Set(byId.keys())
    if (!str(spec.question)) err(`${pfx}: question is required`)
    else checkTemplateExprs(spec.question, inputIds, pfx, 'question', err, { matchInputIdMsg: true })
    if (!isObj(spec.answer)) err(`${pfx}: answer object is required`)
    else {
      if (spec.answer.format !== undefined && !['number', 'integer', 'percent', 'string'].includes(spec.answer.format)) {
        err(`${pfx}: answer.format must be number, integer, percent, or string`)
      }
      if (spec.answer.tolerance !== undefined && (!num(spec.answer.tolerance) || spec.answer.tolerance < 0)) {
        err(`${pfx}: answer.tolerance must be a non-negative number`)
      }
      if (!str(spec.answer.expr)) err(`${pfx}: answer.expr is required`)
      else {
        const r = validateExpr(spec.answer.expr, inputIds)
        if (!r.ok) err(`${pfx}: answer.expr: ${r.error}`)
        else if (inputsOk && Object.keys(initEnv).length === inputIds.size) {
          const val = evalExpr(r.ast, initEnv)
          if (spec.answer.format === 'string') {
            if (!str(val)) err(`${pfx}: answer.expr must evaluate to a non-empty string on initial inputs`)
          } else if (typeof val !== 'number' || !Number.isFinite(val)) {
            err(`${pfx}: answer.expr must evaluate to a finite number on initial inputs`)
          }
        }
      }
    }
    if (spec.explain !== undefined) {
      if (!Array.isArray(spec.explain) || spec.explain.length < 1 || spec.explain.length > 6) err(`${pfx}: explain needs 1–6 entries`)
      else spec.explain.forEach((st, i) => {
        if (!isObj(st) || !str(st.label) || !str(st.expr)) return err(`${pfx}: explain[${i}] needs label and expr`)
        const r = validateExpr(st.expr, inputIds)
        if (!r.ok) err(`${pfx}: explain[${i}].expr: ${r.error}`)
        else if (inputsOk && Object.keys(initEnv).length === inputIds.size) {
          try { if (evalExpr(r.ast, initEnv) === undefined) err(`${pfx}: explain[${i}].expr evaluated to undefined`) }
          catch (e) { err(`${pfx}: explain[${i}].expr: ${e.message}`) }
        }
      })
    }
    if (spec.presets !== undefined) {
      if (!Array.isArray(spec.presets) || spec.presets.length > 6) err(`${pfx}: presets needs 0–6 entries`)
      else spec.presets.forEach((pr, i) => {
        if (!isObj(pr) || !str(pr.label) || !isObj(pr.values)) return err(`${pfx}: preset ${i + 1} needs label and values`)
        for (const [k, v] of Object.entries(pr.values)) {
          const ctrl = byId.get(k)
          if (!ctrl) { err(`${pfx}: preset ${i + 1} sets unknown input "${k}"`); continue }
          if (ctrl.kind === 'toggle') {
            if (typeof v !== 'boolean' && v !== 0 && v !== 1) err(`${pfx}: preset ${i + 1} toggle "${k}" takes boolean or 0/1`)
          } else if (ctrl.kind === 'select') {
            if (!Array.isArray(ctrl.options) || !ctrl.options.some(o => o?.value === v)) err(`${pfx}: preset ${i + 1} "${k}" matches no option value`)
          } else {
            if (!num(v) || v < ctrl.min || v > ctrl.max) err(`${pfx}: preset ${i + 1} "${k}" (${v}) is outside ${ctrl.min}..${ctrl.max}`)
          }
        }
      })
    }
    return
  }

  if (!str(spec.script)) err(`${pfx}: custom playground requires a non-empty script`)
  else try { new Function('ctx', spec.script) } catch (e) { err(`${pfx}: script syntax error: ${e.message}`) }
  if (svg) checkSvg(`<figure class="viz">${svg}</figure>`, msg => err(`${pfx}: ${msg}`))
  if (!svg && !str(caption) && !str(spec.ariaLabel)) err(`${pfx} without inline <svg> needs a caption or ariaLabel`)
}

export function validatePlaygrounds(PLAYGROUNDS, { units = [], glossary, languages = [] } = {}) {
  if (PLAYGROUNDS === undefined) return []
  const problems = []
  if (!Array.isArray(PLAYGROUNDS)) {
    problems.push({ scope: 'PLAYGROUNDS', msg: 'must be an array' })
    return problems
  }
  const ids = new Set()
  const unitIds = new Set((Array.isArray(units) ? units : []).map(u => u?.id).filter(Boolean))
  PLAYGROUNDS.forEach((pg, i) => {
    const pgId = str(pg?.id) ? pg.id : `#${i + 1}`
    const err = (msg, field, find, shown) => problems.push({ playground: pgId, field, find, msg, ...(shown && { shown }) })
    if (!isObj(pg)) { err('playground must be an object'); return }
    if (!str(pg.id) || !/^\w[\w.-]*$/.test(pg.id)) err('missing or invalid id; use letters, digits, _, . and -', 'id')
    else if (ids.has(pg.id)) err(`duplicate playground id "${pg.id}"`, 'id')
    else ids.add(pg.id)
    if (!str(pg.title)) err('missing title', 'title')
    else {
      for (const p of shownProblems(pg.title, 'html')) err(p.msg, 'title', undefined, true)
      checkTermLinks(pg.title, { forbidden: 'a playground title', err: (msg, find) => err(msg, 'title', find) })
    }
    if (!str(pg.summary)) err('missing summary', 'summary')
    else {
      for (const p of shownProblems(pg.summary, 'html')) err(p.msg, 'summary', undefined, true)
      checkTermLinks(pg.summary, { glossary, err: (msg, find) => err(msg, 'summary', find) })
      checkSvg(pg.summary, msg => err(msg, 'summary'))
      checkAnimViz(pg.summary, msg => err(msg, 'summary'))
      for (const m of pg.summary.matchAll(/<pre><code(?: class="language-([^"]+)")?/g)) {
        const l = m[1]
        if (l !== undefined && !['text', 'code', 'shell'].includes(l) && !loaded(l, languages))
          err(`lang "${l}" is not a highlight.js language this page loads`, 'summary')
      }
      for (const m of pg.summary.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/g))
        checkWidth(decode(m[1].replace(/<span class="hl">/g, HL).replace(/<[^>]*>/g, '')), 'pre', 0, (msg, find) => err(msg, 'summary', find))
    }
    if (pg.unit !== undefined && (!str(pg.unit) || !unitIds.has(pg.unit))) {
      err(`unit "${pg.unit}" matches no unit id in course.json`, 'unit')
    }
    if (pg.svg !== undefined && typeof pg.svg !== 'string') err('svg must be a string', 'spec')
    validatePlaygroundSpec(pg.spec, {
      svg: typeof pg.svg === 'string' ? pg.svg : null,
      caption: pg.summary,
      glossary,
      pfx: 'playground',
      err: (msg, find, shown) => err(msg, 'spec', find, shown),
    })
  })
  return problems
}

// A highlighted span's padding takes about one more column.
const HL = '\u0001'
// A fill or blanks slot is at least 9 columns wide (measured 8.6 and 6.9),
// and grows to the chip placed in it.
function blankColumns(c, field) {
  if (field !== 'code' || (c.t !== 'fill' && c.t !== 'blanks')) return 0
  const chips = c.t === 'fill' ? c.o : [...(c.answers ?? []), ...(c.extra ?? [])]
  return Math.max(9, ...[].concat(chips ?? []).map(x => String(x).length + 2))
}
function checkWidth(text, surface, blankCols, err) {
  const cols = CODE_COLUMNS[surface]
  for (const line of text.split('\n')) {
    let shown = line
    if (blankCols) shown = shown.split('____').join('x'.repeat(blankCols))
    shown = shown.replace(/[^\t]*\t/g, s => s.slice(0, -1).padEnd(Math.ceil(s.length / 8) * 8))
    const width = [...shown].length
    if (width <= cols) continue
    const plain = line.replaceAll(HL, ''), trimmed = plain.trim()
    const start = trimmed.length > 28 ? `${trimmed.slice(0, 28)}…` : trimmed
    const blank = blankCols && line.includes('____') ? `, counting each ____ as ${blankCols}, the width of its longest chip` : ''
    const fix = blank ? 'so shorten the longest chip or break the line'
      : /\s/.test(trimmed) ? 'so break it over lines'
      : 'and it has no space, so break it after a "(" or before a ".", or shorten it; a long URL reads fine in the text, which wraps'
    err(`code line "${start}" is ${width} columns${blank}; ${cols} fit a code box on a phone without sideways scrolling, ${fix}`, plain)
  }
}
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
// A number past the last code point is no character, so it stays as written.
export function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)
    return n <= 0x10ffff ? String.fromCodePoint(n) : m
  })
}

// What the learner would see that no author means, on the 0-based line of
// the value it is on: a raw «…» marker, or an entity escaped twice outside a
// code box (HTML code in a box shows entities on purpose). A plain field
// (kind 'plain') is shown as written, so only the markers apply.
export function shownProblems(value, kind = 'html') {
  const out = []
  const add = (line, msg) => { if (!out.some(p => p.line === line && p.msg === msg)) out.push({ line, msg }) }
  const re = kind === 'html' ? /<pre\b|<\/pre>|[«»]|&amp;(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/gi : /[«»]/g
  let pre = 0, line = 0, last = 0
  for (const m of value.matchAll(re)) {
    for (let i = last; i < m.index; i++) if (value[i] === '\n') line++
    last = m.index
    const s = m[0]
    if (s[0] === '<') pre = Math.max(0, pre + (s[1] === '/' ? -1 : 1))
    else if (s === '«' || s === '»') add(line, kind === 'html'
      ? 'the learner sees raw «…» markers: they highlight code only inside a ``` fence (in a page\'s HTML, <span class="hl">…</span>), and a highlight needs both « and », which may be lines apart; for a guillemet write &laquo; or &raquo;'
      : 'the learner sees raw «…» markers: this field is shown exactly as written, so they highlight nothing here')
    else if (!pre) add(line, `the learner sees the text "&${m[1]};", an entity escaped twice: inside backticks write the character or its entity, and in HTML the entity once; to show the entity's text on purpose write &#38;${m[1]};`)
  }
  return out
}

// syllabus.md: a markdown table | Area | Sources | Lessons |, one row per part
// of the subject. The first table line is the header, and the table ends at
// the first line after it that is not a table line, so later tables are notes.
// As in Markdown, \| in a cell is a literal pipe; `cells` keeps it escaped so
// a row written back stays one row.
export function parseSyllabus(text) {
  const rows = [], problems = []
  let header = false, ended = false, n = 0
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (ended) return
    if (!line.startsWith('|')) { ended = header; return }
    if (!header) { header = true; return }
    if (/^\|[\s:|-]+\|$/.test(line)) return
    const cells = line.replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim())
    const unpipe = c => c.replace(/\\\|/g, '|')
    const at = { line: i + 1, n: ++n, area: unpipe(cells[0]) || '?' }
    if (cells.length < 3 || !cells[0] || !cells[1]) return problems.push({ syllabus: at, msg: 'needs Area, Sources and Lessons cells' })
    const skip = /^skip:/i.test(cells[2])
    rows.push({ ...at, cells, sources: unpipe(cells[1]), lessons: unpipe(cells[2]), skip })
    if (skip && !cells[2].slice(5).trim()) problems.push({ syllabus: at, msg: 'skip needs a reason' })
  })
  if (!rows.length) problems.push({ syllabus: {}, msg: 'has no table rows' })
  return { rows, problems }
}

// A built page's syllabus: each row's Lessons cell lists existing lesson ids or
// reads skip: <reason>, and every lesson sits in some row.
export function checkSyllabus(text, lessonIds) {
  const { rows, problems } = parseSyllabus(text)
  const ids = new Set(lessonIds)
  for (const r of rows) {
    if (r.skip) continue
    const listed = r.lessons.split(/[\s,]+/).filter(Boolean)
    if (!listed.length) problems.push({ syllabus: r, msg: 'lists no lessons; add lesson ids or skip: <reason>' })
    for (const id of listed) if (!ids.has(id)) problems.push({ syllabus: r, msg: `lesson "${id}" does not exist` })
  }
  // A skip row's reason is prose; a lesson id in it maps nothing.
  const taught = new Set(rows.filter(r => !r.skip).flatMap(r => r.lessons.split(/[\s,]+/)))
  for (const id of ids) if (!taught.has(id)) problems.push({ syllabus: {}, msg: `lesson "${id}" is in no row; map it to the area it teaches` })
  return { rows, problems }
}

// A course folder's syllabus: each lesson's `covers` names syllabus Areas
// (case-insensitive), and with `full`, every row that is not skip: has a lesson.
// Returns the lesson ids for each row, in the order the lessons are given.
export function checkCovers(rows, lessons, { full = true } = {}) {
  const problems = []
  const key = s => s.trim().toLowerCase().replace(/\s*,\s*/g, ', ')
  const byArea = new Map()
  for (const r of rows) {
    if (byArea.has(key(r.area))) problems.push({ syllabus: r, msg: `Area "${r.area}" is also row ${byArea.get(key(r.area)).n}; give each row its own Area name` })
    else byArea.set(key(r.area), r)
  }
  const ids = new Map(rows.map(r => [r, []]))
  for (const l of lessons) {
    if (!l.covers?.length) problems.push({ lesson: l.id, field: 'covers', msg: 'covers names no syllabus Area; add covers: <Area>, <Area>' })
    const names = l.covers ?? []
    for (let i = 0; i < names.length; i++) {
      let name = names[i]
      // `covers: Build, lint and CI` splits at its comma; rejoin pieces that name one Area.
      for (let j = i + 1; !byArea.has(key(name)) && j < names.length; j++) {
        const joined = names.slice(i, j + 1).join(', ')
        if (byArea.has(key(joined))) { name = joined; i = j }
      }
      const r = byArea.get(key(name))
      if (!r) problems.push({ lesson: l.id, field: 'covers', msg: `covers "${name}" matches no syllabus Area; the closest is "${closest(name, rows.map(r => r.area))}"` })
      else if (r.skip) problems.push({ lesson: l.id, field: 'covers', msg: `covers "${name}", a skip row of syllabus.md (${r.lessons}); teach it, or drop it from covers` })
      else if (!ids.get(r).includes(l.id)) ids.get(r).push(l.id)
    }
  }
  if (full) for (const r of rows) if (!r.skip && !ids.get(r).length) problems.push({ syllabus: r, msg: `no lesson covers "${r.area}"; name it in a lesson's covers, or set its Lessons cell to skip: <reason>` })
  return { problems, ids }
}

// GitHub shows a CONTRIBUTING file at the root, in docs/ or in .github/ as the
// repo's contributing guide.
const GUIDE = /^(?:(?:docs|\.github)\/)?contributing(?:\.\w+)?$/i

// Every tracked top-level directory must appear in some Sources cell, and the
// contributing guide, if any, in the Sources of a row that is not skip:.
export function checkRepoCoverage(rows, files, name) {
  // A Sources path starts at the repo root (`source/core/Ky.ts`) or at its
  // parent, under the repo folder's name (`ky/source/core/Ky.ts`).
  const named = rs => rs.flatMap(r => r.sources.split(/[\s,`'"()]+/)).map(p => p.replace(/^\.\//, '')).filter(Boolean)
    .flatMap(p => name && p.startsWith(`${name}/`) ? [p, p.slice(name.length + 1)] : [p])
  const paths = named(rows), taught = named(rows.filter(r => !r.skip))
  const dirs = [...new Set(files.filter(f => f.includes('/')).map(f => f.split('/')[0]))]
  const problems = dirs.filter(d => !paths.some(p => p === d || p.startsWith(`${d}/`)))
    .map(d => ({ syllabus: {}, msg: `top-level directory "${d}/" of the repo "${name}" appears in no Sources cell; name it in a row's Sources (a skip row counts)` }))
  const guides = files.filter(f => GUIDE.test(f))
  if (guides.length && !guides.some(g => taught.includes(g))) problems.push({ syllabus: {}, msg: `the contributing guide "${guides.join('" or "')}" of the repo "${name}" appears in no Sources cell of a row a lesson covers; a learner who will contribute must read it, so name it in such a row` })
  return problems
}

function closest(word, options) {
  const dist = (s, t) => {
    let prev = Array.from({ length: t.length + 1 }, (_, j) => j)
    for (let i = 1; i <= s.length; i++) {
      const cur = [i]
      for (let j = 1; j <= t.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1))
      prev = cur
    }
    return prev[t.length]
  }
  const w = word.toLowerCase()
  return options.reduce((best, o) => dist(w, o.toLowerCase()) < dist(w, best.toLowerCase()) ? o : best, options[0] ?? '')
}

const SKIP_ACRONYMS = new Set([
  'OK', 'ID', 'VS', 'EG', 'IE', 'AM', 'PM', 'US', 'UK', 'TV',
  'NO', 'YES', 'ALL', 'ANY', 'THE', 'FOR', 'YOU', 'ARE', 'ONE', 'TWO',
  'NEW', 'OLD', 'END', 'TIP', 'NOTE', 'WARN', 'FAIL', 'PASS', 'TRUE', 'FALSE',
  'NULL', 'NONE', 'TODO', 'UNIT', 'CARD', 'STEP', 'PREV', 'NEXT', 'SKIP', 'HINT',
  'BACK', 'DONE', 'PLAY', 'STOP', 'OPEN', 'EDIT', 'SAVE', 'LOAD', 'COPY', 'PASTE',
  'RESET', 'START', 'CHECK', 'CLOSE', 'ERROR', 'RETRY', 'WRONG', 'RIGHT',
])
const SKIP_CODE_WORDS = new Set([
  'true', 'false', 'null', 'undefined', 'nan', 'text', 'code', 'shell',
  'return', 'const', 'let', 'var', 'function', 'async', 'await', 'import', 'export', 'from', 'class', 'new', 'this',
  'if', 'else', 'for', 'while',
])

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const isAcronymToken = w => /^[A-Z][A-Z0-9_-]{1,9}$/.test(w) && (w.match(/[A-Z]/g)?.length ?? 0) >= 2 && !SKIP_ACRONYMS.has(w)
const expandedInline = (text, acr) => new RegExp(`(?:[A-Za-z][A-Za-z'-]*\\s+){1,6}\\(${escRe(acr)}\\)|\\b${escRe(acr)}\\s*\\([^)]{4,}\\)`).test(text)

function termPattern(term) {
  if (typeof term !== 'string' || term.length < 2 || !/[a-z0-9]/i.test(term)) return null
  const allCaps = term === term.toUpperCase() && /[A-Z]/.test(term)
  return new RegExp(`(^|[^a-z0-9_])(${escRe(term)})(?=$|[^a-z0-9_])`, allCaps ? 'g' : 'gi')
}

function matchesTerm(text, term) {
  const re = termPattern(term)
  return re ? re.test(text) : false
}

function stripHtmlTags(html, tags) {
  let s = String(html ?? '')
  for (const tag of tags) s = s.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi'), ' ')
  return s
}

const stripTermSpans = html => String(html ?? '').replace(/<span\b(?:[^>"']|"[^"]*"|'[^']*')*\bclass\s*=\s*(?:"[^"]*\bg-term\b[^"]*"|'[^']*\bg-term\b[^']*')(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/span>/gi, ' ')
const plainUnlinkedProse = html => plainHtml(stripTermSpans(stripHtmlTags(html, ['pre', 'code', 'svg', 'button', 'a', 'script', 'style'])))

function extractSvgPlain(html) {
  const parts = []
  for (const [svg] of String(html ?? '').matchAll(/<svg\b[\s\S]*?<\/svg>/gi)) {
    const aria = /\baria-label\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(svg)
    if (aria) parts.push(decode(aria[1] ?? aria[2]))
    parts.push(plainHtml(svg))
  }
  return parts.join(' ')
}

function extractVizPlain(html) {
  const parts = []
  for (const [, attrs, inner] of String(html ?? '').matchAll(/<figure\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/figure>/gi)) {
    if (/\bdata-viz\s*=/i.test(attrs)) continue
    if (VIZ_CARDS_RE.test(inner)) parts.push(plainHtml(inner))
  }
  for (const fig of extractVizFigures(html)) {
    if (fig.hasCards) parts.push(plainHtml(fig.stage))
    if (fig.caption) parts.push(plainHtml(fig.caption))
    if (!fig.specAttr) continue
    let spec
    try { spec = decodeSpec(fig.specAttr) } catch { continue }
    if (!isObj(spec)) continue
    mapVizHtml(fig.type, spec, s => { parts.push(plainHtml(s)); return s })
    for (const k of ['ariaLabel', 'code', 'output', 'title', 'markLabel', 'resultLabel']) {
      if (typeof spec[k] === 'string') parts.push(spec[k])
    }
    for (const k of ['controls', 'items', 'pointers', 'bars', 'xLabels', 'states', 'events', 'operands', 'places', 'rowLabels', 'partialLabels']) {
      if (Array.isArray(spec[k])) parts.push(JSON.stringify(spec[k]))
    }
    if (Array.isArray(spec.panels)) parts.push(JSON.stringify(spec.panels))
  }
  return parts.join(' ')
}

function hasLongProseStaticViz(body) {
  if (typeof body !== 'string' || /<figure\b[^>]*\bdata-viz\s*=/i.test(body)) return false
  let multiPartStatic = false
  for (const [, attrs, inner] of body.matchAll(/<figure\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/figure>/gi)) {
    if (/\bdata-viz\s*=/i.test(attrs)) continue
    if (!/\bclass\s*=\s*(?:"[^"]*\bviz\b[^"]*"|'[^']*\bviz\b[^']*')/i.test(attrs)) continue
    const svgM = /<svg\b[\s\S]*?<\/svg>/i.exec(inner)
    const cards = (inner.match(/\bviz-card\b/gi) ?? []).length
    if (cards >= 3) { multiPartStatic = true; break }
    if (!svgM) continue
    const shapes = (svgM[0].match(/<(?:rect|circle|ellipse|polygon|path)\b/gi) ?? []).length
    const texts = (svgM[0].match(/<text\b/gi) ?? []).length
    if (shapes >= 3 && texts >= 3) { multiPartStatic = true; break }
  }
  if (!multiPartStatic) return false
  const outsideHtml = stripHtmlTags(body, ['figure', 'pre', 'table', 'svg'])
  const proseBlocks = (outsideHtml.match(/<(?:p|ul|ol)\b|<div\b[^>]*\bclass\s*=\s*(?:"[^"]*\btip\b[^"]*"|'[^']*\btip\b[^']*')/gi) ?? []).length
  const outsideWords = plainHtml(outsideHtml).split(/\s+/).filter(Boolean).length
  return (proseBlocks >= 2 && outsideWords >= 28) || outsideWords >= 45
}

const MCQ_META_OPT_RE = /^(?:(?:all|none|both|neither)\s+of\s+(?:the\s+(?:above|below|options|choices)|these|them)|(?:all|none)\s+(?:the\s+)?above|both\s+[a-d]\s+and\s+[a-d]|none\s+apply|semua\s+(?:jawaban\s+)?benar|tidak\s+ada\s+(?:jawaban\s+)?yang\s+benar)\.?$/i
const MCQ_JUSTIFY_RE = /\b(?:because|so that|which ensures|in order to|karena)\b/i

function checkMcqDistractors(c) {
  if (c?.t !== 'mcq' || !Array.isArray(c.o) || !Number.isInteger(c.a) || c.a < 0 || c.a >= c.o.length) return []
  const out = []
  const plainOpts = c.o.map(o => typeof o === 'string' ? plainHtml(o).replace(/\s+/g, ' ').trim() : '')
  for (const text of plainOpts) {
    if (text && MCQ_META_OPT_RE.test(text)) {
      out.push({
        field: 'o',
        find: text,
        kind: 'mcq_weak_option',
        msg: `mcq option "${text}" is a meta giveaway; replace it with a concrete, plausible distractor`,
      })
    }
  }
  const right = plainOpts[c.a]
  const wrongs = plainOpts.filter((_, i) => i !== c.a)
  if (!right || !wrongs.length) return out
  const rightWords = right.split(/\s+/).filter(Boolean).length
  const maxWrongLen = Math.max(...wrongs.map(w => w.length))
  if (rightWords >= 6 && right.length >= 45 && right.length >= maxWrongLen * 1.8 && right.length - maxWrongLen >= 24) {
    out.push({
      field: 'o',
      find: '- [x]',
      kind: 'mcq_obvious_answer',
      msg: `correct mcq option (${right.length} chars) is much longer than every distractor (max ${maxWrongLen} chars); match specificity and length across options so the right answer is not obvious`,
    })
  } else if (
    rightWords >= 6 &&
    right.length >= maxWrongLen + 12 &&
    MCQ_JUSTIFY_RE.test(right) &&
    wrongs.every(w => !MCQ_JUSTIFY_RE.test(w))
  ) {
    out.push({
      field: 'o',
      find: '- [x]',
      kind: 'mcq_obvious_answer',
      msg: 'only the correct mcq option justifies itself inline; move the reason to why: and match phrasing across options so the right answer is not obvious',
    })
  }
  return out
}

const QUIZ_MEDIA_RE = /<(?:figure|svg|table|pre|img|video|audio)\b/i
const ARITH_OP_SEP = String.raw`(?:\s*(?:\+|−|×|\*)\s*|\s+-\s+)`
const MULTI_BIT_BIN_MATH_RE = new RegExp(`\\b(?:0b)?[01]{3,}${ARITH_OP_SEP}(?:0b)?[01]{3,}\\b`, 'i')
const ANY_NUM_MATH_RE = new RegExp(`\\b\\d+${ARITH_OP_SEP}\\d+\\b`)
const MULTI_DIGIT_MATH_RE = new RegExp(`\\b\\d{2,}${ARITH_OP_SEP}\\d{2,}\\b`)
const STACKED_MATH_CUE_RE = /\b(?:stacked|column-by-column|carry[\s-]?in|borrow[\s-]?in|(?:2's|two's)\s+complement|bersusun|kolom|komplemen\s+dua)\b/i
const CARRY_BORROW_CUE_RE = /\b(?:carr(?:y|ies|ying)|borrow(?:s|ing)?|overflow|pinjam|simpan)\b/i

function quizNeedsArithmeticViz(c) {
  if (!c || c.t === 'learn' || typeof c.q !== 'string') return false
  if (QUIZ_MEDIA_RE.test(c.q)) return false
  if (typeof c.code === 'string' && c.code.trim()) return false
  const qPlain = plainHtml(c.q)
  if (MULTI_BIT_BIN_MATH_RE.test(qPlain)) return true
  if (ANY_NUM_MATH_RE.test(qPlain) && STACKED_MATH_CUE_RE.test(qPlain)) return true
  if (MULTI_DIGIT_MATH_RE.test(qPlain) && CARRY_BORROW_CUE_RE.test(qPlain)) return true
  return false
}

function checkArithmeticCarryAlignment(html) {
  const out = []
  for (const fig of extractVizFigures(html)) {
    if (fig.type !== 'arithmetic' || !fig.specAttr) continue
    let spec
    try { spec = decodeSpec(fig.specAttr) } catch { continue }
    if (!isObj(spec)) continue
    const panels = Array.isArray(spec.panels) ? spec.panels : [spec]
    panels.forEach((p, pi) => {
      if (!isObj(p) || p.carries === undefined || !Array.isArray(p.operands)) return
      const opRows = p.operands.map(parseArithRow).filter(Boolean)
      const opCols = opRows.length ? Math.max(...opRows.map(r => r.length)) : 0
      const carryRow = parseArithRow(p.carries)
      if (!opCols || !carryRow) return
      const pfx = Array.isArray(spec.panels) ? `arithmetic panel ${pi + 1}: ` : 'arithmetic: '
      if (opCols === 1 && !carryRow[0] && carryRow.some(Boolean)) {
        out.push({
          kind: 'arithmetic_carry_off_column',
          msg: `${pfx}single-column carries is shifted off column 0; omit trailing spaces (use "1", not "1 ") to place Carry In on column 0`,
        })
      } else if (carryRow.some((ch, idx) => ch && idx > opCols)) {
        out.push({
          kind: 'arithmetic_carry_off_column',
          msg: `${pfx}carries extends more than one column past the operands; check trailing spaces in carries`,
        })
      }
    })
  }
  return out
}

function extractTermLinks(html) {
  const out = []
  const scan = s => {
    for (const [tag] of String(s ?? '').matchAll(/<span\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
      const clsM = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
      if (!clsM || !(clsM[1] ?? clsM[2]).split(/\s+/).includes('g-term')) continue
      const termM = /\bdata-term\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
      const term = termM ? decode(termM[1] ?? termM[2]).trim().toLowerCase() : ''
      if (term) out.push(term)
    }
  }
  scan(html)
  for (const fig of extractVizFigures(html)) {
    if (!fig.specAttr) continue
    let spec
    try { spec = decodeSpec(fig.specAttr) } catch { continue }
    if (isObj(spec)) mapVizHtml(fig.type, spec, s => { scan(s); return s })
  }
  return out
}

function extractAcronyms(text) {
  const seen = new Set()
  for (const m of String(text ?? '').matchAll(/\b([A-Z][A-Z0-9_-]{1,9})\b/g)) {
    if (isAcronymToken(m[1])) seen.add(m[1])
  }
  return [...seen]
}

function extractCodeTerms(html) {
  const stripped = stripHtmlTags(html, ['pre', 'svg', 'figcaption'])
  const out = []
  for (const m of stripped.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/gi)) {
    const tok = decode(m[1].replace(/<[^>]*>/g, '')).trim().replace(/\(\)$/, '')
    if (tok.length < 3 || !/[A-Za-z]/.test(tok)) continue
    if (!/^(?:--?[A-Za-z][\w-]*|[A-Za-z_][\w./-]*)$/.test(tok)) continue
    const low = tok.toLowerCase()
    if (SKIP_CODE_WORDS.has(low) || /^v\d+$/i.test(tok) || /^[a-z]\d+$/i.test(tok) || /^0[bxo][0-9a-f_]+$/i.test(tok)) continue
    out.push(tok)
  }
  return out
}

// Audit glossary link usage and check whether concepts, acronyms, and code terms
// appearing in quizzes were introduced in a prior learn card or defined in terms:.
export function analyzeGlossaryCoverage({ UNITS, GLOSSARY, PLAYGROUNDS = [], TERM_LESSONS = null }) {
  const orderedLessons = (Array.isArray(UNITS) ? UNITS : [])
    .flatMap(u => Array.isArray(u?.lessons) ? u.lessons : [])
    .filter(l => isObj(l))
  const lessonIndexById = new Map()
  orderedLessons.forEach((l, idx) => {
    if (typeof l.id === 'string' && l.id && !lessonIndexById.has(l.id)) lessonIndexById.set(l.id, idx)
  })
  const termOriginId = new Map()
  if (TERM_LESSONS instanceof Map) {
    for (const [k, id] of TERM_LESSONS.entries()) {
      const low = plainHtml(String(k)).toLowerCase()
      if (low && typeof id === 'string' && !termOriginId.has(low)) termOriginId.set(low, id)
    }
  } else if (isObj(TERM_LESSONS)) {
    for (const [k, id] of Object.entries(TERM_LESSONS)) {
      const low = plainHtml(String(k)).toLowerCase()
      if (low && typeof id === 'string' && !termOriginId.has(low)) termOriginId.set(low, id)
    }
  }
  for (const l of orderedLessons) {
    if (!Array.isArray(l.terms) || typeof l.id !== 'string') continue
    for (const t of l.terms) {
      if (Array.isArray(t) && typeof t[0] === 'string') {
        const low = plainHtml(t[0]).toLowerCase()
        if (low && !termOriginId.has(low)) termOriginId.set(low, l.id)
      }
    }
  }

  const entries = [], byLow = new Map()
  if (Array.isArray(GLOSSARY)) {
    for (const g of GLOSSARY) {
      if (!Array.isArray(g) || g.length !== 2 || typeof g[0] !== 'string') continue
      const term = plainHtml(g[0]), low = term.toLowerCase()
      if (!term || byLow.has(low)) continue
      const defPlain = typeof g[1] === 'string'
        ? `${plainHtml(stripHtmlTags(g[1], ['svg']))} ${extractSvgPlain(g[1])} ${extractVizPlain(g[1])}`.trim()
        : ''
      const definedLessonId = termOriginId.get(low) ?? null
      const definedLessonIdx = definedLessonId !== null && lessonIndexById.has(definedLessonId)
        ? lessonIndexById.get(definedLessonId)
        : null
      const entry = {
        term,
        low,
        defPlain,
        definedLessonId,
        definedLessonIdx,
        linkedCount: 0,
        linkedInLearn: 0,
        firstLearnPos: null,
        firstLearnWhere: null,
        firstQuizPos: null,
        firstQuizWhere: null,
      }
      byLow.set(low, entry)
      entries.push(entry)
    }
  }

  const entriesByLen = [...entries].sort((a, b) => b.term.length - a.term.length)
  const warnings = [], warnedAcronyms = new Set(), warnedCodeTerms = new Set(), warnedForwardLinks = new Set()
  const taughtAcronyms = new Set(), taughtGlossaryAcronyms = new Set(), activatedGlossaryTerms = new Set()
  let taughtLearnCorpus = '', taughtGlossaryCorpus = '', pos = 0, flashcards = 0, lessonCount = 0, unlinkedQuizMentions = 0

  const activateGlossaryEntry = entry => {
    if (activatedGlossaryTerms.has(entry.low)) return
    activatedGlossaryTerms.add(entry.low)
    taughtGlossaryCorpus += ` ${entry.term.toLowerCase()} ${entry.defPlain.toLowerCase()}`
    for (const acr of [...extractAcronyms(entry.term), ...extractAcronyms(entry.defPlain)]) {
      taughtGlossaryAcronyms.add(acr)
    }
  }

  const isForwardTerm = (entry, lessonIdx) => entry.definedLessonIdx !== null && lessonIdx < entry.definedLessonIdx

  const recordForwardLink = ({ entry, lessonId, lessonIdx, card, t, field }) => {
    if (!isForwardTerm(entry, lessonIdx)) return false
    const key = `${lessonId}:${card ?? 'recap'}:${entry.low}`
    if (!warnedForwardLinks.has(key)) {
      warnedForwardLinks.add(key)
      warnings.push({
        lesson: lessonId,
        ...(card !== undefined && { card, t }),
        field,
        find: entry.term,
        kind: 'forward_term_link',
        msg: `glossary term "${entry.term}" is used before lesson ${entry.definedLessonId} defines it; define and teach it here first or remove the forward reference`,
      })
    }
    return true
  }

  if (Array.isArray(GLOSSARY)) {
    for (const g of GLOSSARY) {
      if (Array.isArray(g) && typeof g[1] === 'string') {
        for (const w of checkArithmeticCarryAlignment(g[1])) warnings.push({ scope: 'GLOSSARY', ...w })
      }
    }
  }

  const countLinks = html => {
    for (const low of extractTermLinks(html)) {
      const e = byLow.get(low)
      if (e) e.linkedCount++
    }
  }

  if (Array.isArray(PLAYGROUNDS)) {
    for (const pg of PLAYGROUNDS) {
      if (!isObj(pg)) continue
      if (typeof pg.summary === 'string') countLinks(pg.summary)
      if (isObj(pg.spec)) mapPlaygroundHtml(pg.spec, s => { countLinks(s); return s })
    }
  }

  const checkUnlinkedField = ({ lesson, lessonIdx, card, t, field, htmlList }) => {
    if (!entriesByLen.length || !htmlList.length) return
    const linkedHere = new Set(htmlList.flatMap(extractTermLinks))
    let rem = htmlList.map(plainUnlinkedProse).join(' ')
    for (const e of entriesByLen) {
      if (linkedHere.has(e.low) || isForwardTerm(e, lessonIdx)) continue
      const re = termPattern(e.term)
      if (!re) continue
      const m = re.exec(rem)
      if (!m) continue
      unlinkedQuizMentions++
      warnings.push({
        lesson,
        ...(card !== undefined && { card, t }),
        field,
        find: m[2],
        kind: 'unlinked_in_quiz',
        msg: `glossary term "${e.term}" appears unlinked in ${field}; wrap it as [[${e.term}]] so learners can hover it`,
      })
      rem = rem.replace(termPattern(e.term), '$1 ')
    }
  }

  for (const u of Array.isArray(UNITS) ? UNITS : []) {
    for (const l of Array.isArray(u?.lessons) ? u.lessons : []) {
      const lessonIdx = typeof l?.id === 'string' && lessonIndexById.has(l.id) ? lessonIndexById.get(l.id) : lessonCount
      lessonCount++
      for (const e of entries) {
        if (e.definedLessonIdx !== null && e.definedLessonIdx <= lessonIdx) activateGlossaryEntry(e)
      }
      if (Array.isArray(l?.flashcards)) flashcards += l.flashcards.length
      for (const [ci, c] of (Array.isArray(l?.cards) ? l.cards : []).entries()) {
        if (!c || typeof c !== 'object') continue
        pos++
        if (c.t === 'learn') {
          const h = typeof c.h === 'string' ? c.h : '', body = typeof c.body === 'string' ? c.body : ''
          const learnPlain = `${plainHtml(h)} ${plainHtml(stripHtmlTags(body, ['svg']))} ${extractSvgPlain(body)} ${extractVizPlain(body)}`
          taughtLearnCorpus += ` ${learnPlain.toLowerCase()}`
          for (const acr of extractAcronyms(learnPlain)) taughtAcronyms.add(acr)
          const markLearn = entry => {
            if (entry.firstLearnPos === null) {
              entry.firstLearnPos = pos
              entry.firstLearnWhere = `lesson ${l.id} learn card ${ci + 1}`
              taughtLearnCorpus += ` ${entry.term.toLowerCase()} ${entry.defPlain.toLowerCase()}`
              for (const acr of [...extractAcronyms(entry.term), ...extractAcronyms(entry.defPlain)]) taughtAcronyms.add(acr)
              activateGlossaryEntry(entry)
            }
          }
          for (const [field, lowList] of [['h', extractTermLinks(h)], ['body', extractTermLinks(body)]]) {
            for (const low of lowList) {
              const e = byLow.get(low)
              if (!e) continue
              e.linkedCount++
              if (!recordForwardLink({ entry: e, lessonId: l.id, lessonIdx, card: ci, t: c.t, field })) {
                e.linkedInLearn++
                markLearn(e)
              }
            }
          }
          for (const e of entries) {
            if (e.firstLearnPos === null && !isForwardTerm(e, lessonIdx) && matchesTerm(learnPlain, e.term)) markLearn(e)
          }
          if (hasLongProseStaticViz(body)) {
            warnings.push({
              lesson: l.id,
              card: ci,
              t: c.t,
              field: 'body',
              kind: 'static_viz_needs_step',
              msg: 'learn card pairs long prose with a static diagram; convert it to an interactive ```viz (step, inspect, switch, or arithmetic) with a 1-sentence lead-in so learners follow step by step instead of reading back and forth',
            })
          }
          for (const w of checkArithmeticCarryAlignment(body)) warnings.push({ lesson: l.id, card: ci, t: c.t, field: 'body', ...w })
          continue
        }

        if (c.t === 'mcq') {
          for (const w of checkMcqDistractors(c)) warnings.push({ lesson: l.id, card: ci, t: c.t, ...w })
        }
        if (quizNeedsArithmeticViz(c)) {
          warnings.push({
            lesson: l.id,
            card: ci,
            t: c.t,
            field: 'q',
            kind: 'quiz_needs_arithmetic_viz',
            msg: 'quiz asks stacked or multi-digit column math in plain text; attach a ```viz arithmetic block (using "?" cells for the target output) so learners see aligned columns directly',
          })
        }
        if (typeof c.q === 'string') {
          for (const w of checkArithmeticCarryAlignment(c.q)) warnings.push({ lesson: l.id, card: ci, t: c.t, field: 'q', ...w })
        }

        const wrongVals = isObj(c.wrong) ? Object.values(c.wrong).filter(s => typeof s === 'string') : []
        const htmlFields = [c.q, c.why, c.expect, ...wrongVals, ...(Array.isArray(c.hint) ? c.hint : c.hint ? [c.hint] : [])].filter(s => typeof s === 'string')
        for (const f of htmlFields) countLinks(f)
        if (c.t !== 'mcq' && Array.isArray(c.o)) {
          for (const o of c.o) {
            if (typeof o !== 'string') continue
            countLinks(o)
            for (const low of extractTermLinks(o)) {
              const e = byLow.get(low)
              if (e) recordForwardLink({ entry: e, lessonId: l.id, lessonIdx, card: ci, t: c.t, field: 'o' })
            }
          }
        }

        const quizFields = [
          ['q', typeof c.q === 'string' ? [c.q] : []],
          ['expect', typeof c.expect === 'string' ? [c.expect] : []],
          ['hint', (Array.isArray(c.hint) ? c.hint : typeof c.hint === 'string' ? [c.hint] : []).filter(s => typeof s === 'string')],
          ['wrong', wrongVals],
          ['why', typeof c.why === 'string' ? [c.why] : []],
        ]
        for (const [field, list] of quizFields) {
          if (!list.length) continue
          const fieldLinks = list.flatMap(extractTermLinks)
          for (const low of fieldLinks) {
            const e = byLow.get(low)
            if (e) recordForwardLink({ entry: e, lessonId: l.id, lessonIdx, card: ci, t: c.t, field })
          }
          const fieldProsePlain = list.map(plainUnlinkedProse).join(' ')
          for (const e of entries) {
            const linkedForward = fieldLinks.includes(e.low) && isForwardTerm(e, lessonIdx)
            if (!linkedForward && e.firstLearnPos === null && e.firstQuizPos === null && (fieldLinks.includes(e.low) || matchesTerm(fieldProsePlain, e.term))) {
              e.firstQuizPos = pos
              e.firstQuizWhere = { lesson: l.id, card: ci, t: c.t, field }
            }
          }
          checkUnlinkedField({ lesson: l.id, lessonIdx, card: ci, t: c.t, field, htmlList: list })
        }

        const qHtml = typeof c.q === 'string' ? c.q : ''
        const qProsePlain = plainHtml(stripHtmlTags(qHtml, ['pre', 'code', 'svg']))
        const qVisualAndTargets = `${extractSvgPlain(qHtml)} ${extractVizPlain(qHtml)} ${Array.isArray(c.targets) ? c.targets.join(' ') : ''}`
        for (const [field, list, extra] of [
          ['q', typeof c.q === 'string' ? [c.q] : [], qVisualAndTargets],
          ['expect', typeof c.expect === 'string' ? [c.expect] : [], ''],
          ['hint', (Array.isArray(c.hint) ? c.hint : typeof c.hint === 'string' ? [c.hint] : []).filter(s => typeof s === 'string'), ''],
          ['wrong', wrongVals, ''],
          ['why', typeof c.why === 'string' ? [c.why] : [], ''],
        ]) {
          if (!list.length && !extra) continue
          const fieldPlain = list.map(s => plainHtml(stripHtmlTags(s, ['pre', 'code', 'svg']))).join(' ')
          for (const acr of extractAcronyms(`${fieldPlain} ${extra}`)) {
            if (!taughtAcronyms.has(acr) && !taughtGlossaryAcronyms.has(acr) && !expandedInline(fieldPlain, acr) && !expandedInline(qProsePlain, acr) && !warnedAcronyms.has(acr)) {
              warnedAcronyms.add(acr)
              warnings.push({ lesson: l.id, card: ci, t: c.t, field, find: acr, kind: 'unexplained_acronym', msg: `acronym "${acr}" appears in quiz without appearing in a prior learn card or terms:; explain it first or add it to terms:` })
            }
          }
        }

        const cardLocalCorpus = `${typeof c.code === 'string' ? c.code : ''} ${extractSvgPlain(qHtml)} ${extractVizPlain(qHtml)}`.toLowerCase()
        const codeSources = [qHtml]
        if (c.t === 'mcq' && Array.isArray(c.o) && Number.isInteger(c.a) && typeof c.o[c.a] === 'string') codeSources.push(c.o[c.a])
        if (c.t === 'match' && Array.isArray(c.pairs)) {
          for (const p of c.pairs) {
            if (!Array.isArray(p)) continue
            if (typeof p[0] === 'string') codeSources.push(p[0])
            if (typeof p[1] === 'string') codeSources.push(p[1])
          }
        }
        for (const tok of codeSources.flatMap(extractCodeTerms)) {
          if (isAcronymToken(tok)) {
            if (!taughtAcronyms.has(tok) && !taughtGlossaryAcronyms.has(tok) && !expandedInline(qProsePlain, tok) && !warnedAcronyms.has(tok)) {
              warnedAcronyms.add(tok)
              warnings.push({ lesson: l.id, card: ci, t: c.t, field: 'q', find: tok, kind: 'unexplained_acronym', msg: `acronym "${tok}" appears in quiz without appearing in a prior learn card or terms:; explain it first or add it to terms:` })
            }
            continue
          }
          const lowTok = tok.toLowerCase()
          const segs = lowTok.split(/[^\w-]+/).filter(s => s.length >= 3)
          const covered = s => taughtLearnCorpus.includes(s) || cardLocalCorpus.includes(s) || taughtGlossaryCorpus.includes(s)
          if (!covered(lowTok) && (!segs.length || !segs.every(covered)) && !warnedCodeTerms.has(lowTok)) {
            warnedCodeTerms.add(lowTok)
            warnings.push({ lesson: l.id, card: ci, t: c.t, field: 'q', find: tok, kind: 'unexplained_code_term', msg: `code term "${tok}" appears in quiz without appearing in a prior learn card or terms:; teach it first or add it to terms:` })
          }
        }
      }
      if (typeof l?.recap === 'string') {
        countLinks(l.recap)
        for (const low of extractTermLinks(l.recap)) {
          const e = byLow.get(low)
          if (e) recordForwardLink({ entry: e, lessonId: l.id, lessonIdx, field: 'recap' })
        }
        checkUnlinkedField({ lesson: l.id, lessonIdx, field: 'recap', htmlList: [l.recap] })
        const recapPlain = plainHtml(l.recap)
        taughtLearnCorpus += ` ${recapPlain.toLowerCase()}`
        for (const acr of extractAcronyms(recapPlain)) taughtAcronyms.add(acr)
      }
    }
  }

  if (entries.length === 0 && lessonCount > 0) {
    warnings.push({ scope: 'GLOSSARY', kind: 'no_glossary_terms', msg: 'no glossary terms defined; add terms: to lessons and link key concepts with [[Term]]' })
  }
  if (Array.isArray(UNITS) && UNITS.length >= 3) {
    const last = UNITS.at(-1)
    const lastLessons = Array.isArray(last?.lessons) ? last.lessons : []
    const hasCapstone = lastLessons.some(l => {
      const cards = Array.isArray(l?.cards) ? l.cards : []
      const quizCards = cards.filter(c => c && c.t !== 'learn').length
      const learnCards = cards.filter(c => c?.t === 'learn').length
      return quizCards >= 3 && learnCards <= 1
    })
    if (!hasCapstone) {
      warnings.push({
        unit: UNITS.length - 1,
        kind: 'capstone_needs_mixed_review',
        msg: 'final unit has no mixed-assessment capstone lesson (at least 3 quiz cards and at most 1 learn card); add a closing mastery check testing earlier units and an integrative scenario',
      })
    }
  }
  let linked = 0, introducedInLearn = 0, linkedInLearn = 0
  const unlinkedTerms = [], unlinkedInLearnTerms = []
  for (const e of entries) {
    if (e.linkedCount > 0) {
      linked++
      if (e.linkedInLearn > 0) linkedInLearn++
      else {
        unlinkedInLearnTerms.push(e.term)
        warnings.push({ scope: 'GLOSSARY', kind: 'unlinked_in_learn', msg: `glossary term "${e.term}" is never linked inline with [[${e.term}]] in any learn card` })
      }
    } else {
      unlinkedTerms.push(e.term)
      warnings.push({ scope: 'GLOSSARY', kind: 'unused_term', msg: `glossary term "${e.term}" is never linked inline with [[${e.term}]] in any lesson` })
    }
    if (e.firstLearnPos !== null) introducedInLearn++
    if (e.firstQuizWhere) {
      warnings.push({
        ...e.firstQuizWhere,
        kind: 'quiz_before_learn_term',
        msg: e.firstLearnWhere
          ? `glossary term "${e.term}" is quizzed before ${e.firstLearnWhere} introduces it`
          : `glossary term "${e.term}" appears in a quiz before any learn card introduces it`,
      })
    }
  }
  return {
    stats: { total: entries.length, linked, introducedInLearn, linkedInLearn, unlinkedTerms, unlinkedInLearnTerms, unlinkedQuizMentions, flashcards },
    warnings,
  }
}

export function formatGlossaryStats(stats) {
  const fc = stats.flashcards > 0 ? ` · ${stats.flashcards} flashcard${stats.flashcards === 1 ? '' : 's'}` : ''
  if (!stats.total) return `Glossary: 0 terms defined${fc}`
  const pct = Math.round((stats.linked / stats.total) * 100)
  const inLearn = stats.linkedInLearn ?? stats.introducedInLearn
  const quizGap = stats.unlinkedQuizMentions > 0 ? ` · ${stats.unlinkedQuizMentions} unlinked quiz/recap mention${stats.unlinkedQuizMentions === 1 ? '' : 's'}` : ''
  return `Glossary: ${stats.linked}/${stats.total} terms linked (${pct}%), ${inLearn}/${stats.total} in learn cards${quizGap}${fc}`
}

function canonJson(v) {
  if (Array.isArray(v)) return `[${v.map(canonJson).join(',')}]`
  if (isObj(v)) return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonJson(v[k])}`).join(',')}}`
  return JSON.stringify(v)
}

const hintCount = h => (h === undefined ? 0 : Array.isArray(h) ? h.length : 1)

function vizStructure(fig) {
  if (!fig?.specAttr) return null
  let spec
  try { spec = decodeSpec(fig.specAttr) } catch { return null }
  if (!isObj(spec)) return null
  const stage = fig.svg ? 'svg' : fig.hasCards ? 'cards' : 'auto'
  const stageMeta = fig.hasCards ? { stage, ids: [...extractSvgIds(fig.stage)].sort() } : { stage }
  if (fig.type === 'step') return { ...stageMeta, steps: Array.isArray(spec.steps) ? spec.steps.length : 0 }
  if (fig.type === 'arithmetic') return { steps: Array.isArray(spec.steps) ? spec.steps.length : 0 }
  if (fig.type === 'switch') return { ...stageMeta, views: Array.isArray(spec.views) ? spec.views.length : 0 }
  if (fig.type === 'inspect') return { ...stageMeta, items: isObj(spec.items) ? Object.keys(spec.items).sort() : [] }
  if (fig.type === 'param') {
    return {
      ...stageMeta,
      kind: spec.kind ?? null,
      controls: Array.isArray(spec.controls) ? spec.controls.map(c => `${c?.id ?? ''}:${c?.kind ?? ''}`) : [],
      tour: Array.isArray(spec.tour) ? spec.tour.length : 0,
    }
  }
  if (fig.type === 'machine') {
    return {
      initial: spec.initial ?? null,
      states: Array.isArray(spec.states) ? spec.states.map(s => s?.id ?? '') : [],
      events: Array.isArray(spec.events) ? spec.events.map(e => e?.id ?? '') : [],
      transitions: Array.isArray(spec.transitions) ? spec.transitions.map(t => `${t?.from ?? ''}:${t?.event ?? ''}->${t?.to ?? ''}`).sort() : [],
    }
  }
  return null
}

function checkVizListParity(defHtml, locHtml, field, err) {
  const df = extractVizFigures(defHtml)
  const lf = extractVizFigures(locHtml)
  const dt = df.map(f => f.type), lt = lf.map(f => f.type)
  if (canonJson(dt) !== canonJson(lt)) {
    err(`interactive visuals in ${field} (${lt.join(', ') || 'none'}) do not match default locale (${dt.join(', ') || 'none'})`, field)
    return
  }
  for (let i = 0; i < df.length; i++) {
    const ds = vizStructure(df[i]), ls = vizStructure(lf[i])
    if (ds && ls && canonJson(ds) !== canonJson(ls)) {
      err(`interactive visual #${i + 1} (${df[i].type}) in ${field} structure does not match default locale`, field)
    }
  }
}

export function validateLessonParity(defLesson, locLesson, code) {
  const problems = []
  if (!isObj(defLesson) || !isObj(locLesson)) return problems
  const pfx = `[locale ${code}] `
  const lid = defLesson.id ?? locLesson.id ?? '?'
  const defFc = Array.isArray(defLesson.flashcards) ? defLesson.flashcards.length : 0
  const locFc = Array.isArray(locLesson.flashcards) ? locLesson.flashcards.length : 0
  if (defFc !== locFc) {
    problems.push({ lesson: lid, locale: code, field: 'flashcards', msg: `${pfx}has ${locFc} flashcard(s), but default locale has ${defFc}` })
  }
  const defCards = Array.isArray(defLesson.cards) ? defLesson.cards : []
  const locCards = Array.isArray(locLesson.cards) ? locLesson.cards : []
  if (defCards.length !== locCards.length) {
    problems.push({ lesson: lid, locale: code, msg: `${pfx}has ${locCards.length} card(s), but default locale has ${defCards.length}` })
    return problems
  }
  for (let ci = 0; ci < defCards.length; ci++) {
    const dc = defCards[ci] ?? {}, lc = locCards[ci] ?? {}
    const err = (msg, field) => problems.push({ lesson: lid, card: ci, t: lc.t ?? dc.t, locale: code, ...(field && { field }), msg: `${pfx}${msg}` })
    if (dc.t !== lc.t) {
      err(`card type "${lc.t}" does not match default locale "${dc.t}"`)
      continue
    }
    if ((dc.lang ?? null) !== (lc.lang ?? null)) {
      err(`lang "${lc.lang ?? '(none)'}" does not match default locale "${dc.lang ?? '(none)'}"`, 'lang')
    }
    if (hintCount(dc.hint) !== hintCount(lc.hint)) {
      err(`has ${hintCount(lc.hint)} authored hint(s), but default locale has ${hintCount(dc.hint)}`, 'hint')
    }
    if (dc.t === 'learn') {
      checkVizListParity(dc.body, lc.body, 'body', err)
      continue
    }
    checkVizListParity(dc.q, lc.q, 'q', err)
    if (dc.t === 'mcq' || dc.t === 'fill') {
      const dLen = Array.isArray(dc.o) ? dc.o.length : 0
      const lLen = Array.isArray(lc.o) ? lc.o.length : 0
      if (dLen !== lLen) err(`has ${lLen} option(s), but default locale has ${dLen}`, 'o')
      if (dc.a !== lc.a) err(`correct option index a=${lc.a} does not match default locale a=${dc.a}`, 'o')
      const dWrong = isObj(dc.wrong) ? Object.keys(dc.wrong).sort() : []
      const lWrong = isObj(lc.wrong) ? Object.keys(lc.wrong).sort() : []
      if (canonJson(dWrong) !== canonJson(lWrong)) {
        err(`wrong diagnostic indices [${lWrong.join(', ')}] do not match default locale [${dWrong.join(', ')}]`, 'wrong')
      }
    } else if (dc.t === 'order') {
      const dLen = Array.isArray(dc.items) ? dc.items.length : 0
      const lLen = Array.isArray(lc.items) ? lc.items.length : 0
      if (dLen !== lLen) err(`has ${lLen} item(s), but default locale has ${dLen}`, 'items')
    } else if (dc.t === 'blanks') {
      const dAns = Array.isArray(dc.answers) ? dc.answers.length : 0
      const lAns = Array.isArray(lc.answers) ? lc.answers.length : 0
      if (dAns !== lAns) err(`has ${lAns} blank answer(s), but default locale has ${dAns}`, 'answers')
      const dExt = Array.isArray(dc.extra) ? dc.extra.length : 0
      const lExt = Array.isArray(lc.extra) ? lc.extra.length : 0
      if (dExt !== lExt) err(`has ${lExt} extra chip(s), but default locale has ${dExt}`, 'extra')
    } else if (dc.t === 'match') {
      const dPairs = Array.isArray(dc.pairs) ? dc.pairs.length : 0
      const lPairs = Array.isArray(lc.pairs) ? lc.pairs.length : 0
      if (dPairs !== lPairs) err(`has ${lPairs} pair(s), but default locale has ${dPairs}`, 'pairs')
      const dExt = Array.isArray(dc.extra) ? dc.extra.length : 0
      const lExt = Array.isArray(lc.extra) ? lc.extra.length : 0
      if (dExt !== lExt) err(`has ${lExt} extra item(s), but default locale has ${dExt}`, 'extra')
    } else if (dc.t === 'hotspot') {
      const dIds = Array.isArray(dc.targets) ? dc.targets.map(t => parseTarget(t).id) : []
      const lIds = Array.isArray(lc.targets) ? lc.targets.map(t => parseTarget(t).id) : []
      if (canonJson(dIds) !== canonJson(lIds)) {
        err(`hotspot target ids [${lIds.join(', ')}] do not match default locale [${dIds.join(', ')}]`, 'targets')
      }
      if (canonJson(dc.a ?? []) !== canonJson(lc.a ?? [])) {
        err(`hotspot answer indices ${JSON.stringify(lc.a)} do not match default locale ${JSON.stringify(dc.a)}`, 'targets')
      }
    } else if (dc.t === 'challenge') {
      if (dc.goal !== lc.goal) err(`goal "${lc.goal}" does not match default locale "${dc.goal}"`, 'goal')
      if (dc.solution !== lc.solution) err(`solution "${lc.solution}" does not match default locale "${dc.solution}"`, 'solution')
      const dFig = extractVizFigures(dc.q).find(f => f.type === 'param' || f.type === 'machine')
      const lFig = extractVizFigures(lc.q).find(f => f.type === 'param' || f.type === 'machine')
      if (dFig && lFig && dFig.type !== lFig.type) {
        err(`challenge visual type "${lFig.type}" does not match default locale "${dFig.type}"`, 'q')
      }
    }
  }
  return problems
}

function playgroundParitySignature(pg) {
  const s = pg?.spec
  if (!isObj(s)) return null
  if (s.kind === 'arithmetic') {
    return {
      kind: 'arithmetic',
      ops: Array.isArray(s.ops) ? s.ops.map(o => normPgArithOp(String(o).trim())) : [],
      bases: Array.isArray(s.bases) ? s.bases : [10],
      maxDigits: s.maxDigits ?? 4,
      allowNegative: !!s.allowNegative,
    }
  }
  if (s.kind === 'logic') {
    return {
      kind: 'logic',
      inputs: Array.isArray(s.inputs) ? s.inputs : [],
      outputs: Array.isArray(s.outputs) ? s.outputs : [],
      gates: Array.isArray(s.gates) ? s.gates : [],
      maxGates: s.maxGates ?? 6,
      goals: Array.isArray(s.goals) ? s.goals.map(g => ({
        id: g?.id ?? null,
        expr: isObj(g?.expr) ? g.expr : null,
        maxGates: g?.maxGates ?? null,
        allowedGates: Array.isArray(g?.allowedGates) ? g.allowedGates : null,
      })) : [],
    }
  }
  if (s.kind === 'formula') {
    return {
      kind: 'formula',
      inputs: Array.isArray(s.inputs) ? s.inputs.map(c => ({
        id: c?.id ?? null,
        kind: c?.kind ?? null,
        min: c?.min ?? null,
        max: c?.max ?? null,
        step: c?.step ?? null,
        options: Array.isArray(c?.options) ? c.options.map(o => o?.value ?? null) : null,
      })) : [],
      answer: {
        expr: s.answer?.expr ?? null,
        format: s.answer?.format ?? 'number',
        tolerance: s.answer?.tolerance ?? null,
      },
    }
  }
  return { kind: s.kind ?? null }
}

export function validateLocaleParity(def, loc, code) {
  const problems = []
  const pfx = `[locale ${code}] `
  const defUnits = Array.isArray(def?.UNITS) ? def.UNITS : []
  const locUnits = Array.isArray(loc?.UNITS) ? loc.UNITS : []
  if (defUnits.length !== locUnits.length) {
    problems.push({ scope: 'UNITS', locale: code, msg: `${pfx}has ${locUnits.length} unit(s), but default locale has ${defUnits.length}` })
  } else {
    for (let ui = 0; ui < defUnits.length; ui++) {
      const du = defUnits[ui], lu = locUnits[ui]
      if (du?.id !== lu?.id) {
        problems.push({ unit: ui, locale: code, msg: `${pfx}unit id "${lu?.id}" does not match default locale "${du?.id}"` })
        continue
      }
      if (du?.color !== lu?.color) problems.push({ unit: ui, locale: code, msg: `${pfx}unit color "${lu?.color}" does not match default locale "${du?.color}"` })
      if (du?.dark !== lu?.dark) problems.push({ unit: ui, locale: code, msg: `${pfx}unit dark "${lu?.dark}" does not match default locale "${du?.dark}"` })
      const dls = Array.isArray(du?.lessons) ? du.lessons : []
      const lls = Array.isArray(lu?.lessons) ? lu.lessons : []
      if (dls.length !== lls.length) {
        problems.push({ unit: ui, locale: code, msg: `${pfx}unit "${du.id}" has ${lls.length} lesson(s), but default locale has ${dls.length}` })
        continue
      }
      for (let li = 0; li < dls.length; li++) {
        const dl = dls[li], ll = lls[li]
        if (dl?.id !== ll?.id) {
          problems.push({ unit: ui, locale: code, msg: `${pfx}unit "${du.id}" lesson #${li + 1} id "${ll?.id}" does not match default locale "${dl?.id}"` })
          continue
        }
        problems.push(...validateLessonParity(dl, ll, code))
      }
    }
  }

  const defGloss = Array.isArray(def?.GLOSSARY) ? def.GLOSSARY : []
  const locGloss = Array.isArray(loc?.GLOSSARY) ? loc.GLOSSARY : []
  if (defGloss.length !== locGloss.length) {
    problems.push({ scope: 'GLOSSARY', locale: code, msg: `${pfx}has ${locGloss.length} glossary term(s), but default locale has ${defGloss.length}` })
  }

  const defPgs = Array.isArray(def?.PLAYGROUNDS) ? def.PLAYGROUNDS : []
  const locPgs = Array.isArray(loc?.PLAYGROUNDS) ? loc.PLAYGROUNDS : []
  if (defPgs.length !== locPgs.length) {
    problems.push({ scope: 'PLAYGROUNDS', locale: code, msg: `${pfx}has ${locPgs.length} playground(s), but default locale has ${defPgs.length}` })
  } else {
    for (let pi = 0; pi < defPgs.length; pi++) {
      const dp = defPgs[pi], lp = locPgs[pi]
      const pgId = str(lp?.id) ? lp.id : (str(dp?.id) ? dp.id : `#${pi + 1}`)
      if (dp?.id !== lp?.id) {
        problems.push({ playground: pgId, locale: code, field: 'id', msg: `${pfx}playground #${pi + 1} id "${lp?.id}" does not match default locale "${dp?.id}"` })
        continue
      }
      if ((dp?.unit ?? null) !== (lp?.unit ?? null)) {
        problems.push({ playground: pgId, locale: code, field: 'unit', msg: `${pfx}unit "${lp?.unit ?? '(none)'}" does not match default locale "${dp?.unit ?? '(none)'}"` })
      }
      if (dp?.spec?.kind !== lp?.spec?.kind) {
        problems.push({ playground: pgId, locale: code, field: 'spec', msg: `${pfx}kind "${lp?.spec?.kind}" does not match default locale "${dp?.spec?.kind}"` })
        continue
      }
      const ds = playgroundParitySignature(dp), ls = playgroundParitySignature(lp)
      if (ds && ls && canonJson(ds) !== canonJson(ls)) {
        problems.push({ playground: pgId, locale: code, field: 'spec', msg: `${pfx}structural spec does not match default locale` })
      }
    }
  }
  return problems
}

export function validateI18nCourse(data, opts = {}) {
  const defaultBundle = {
    COURSE: data?.COURSE,
    UNITS: data?.UNITS,
    GLOSSARY: data?.GLOSSARY,
    PLAYGROUNDS: data?.PLAYGROUNDS,
  }
  const problems = validateCourse(defaultBundle, opts)
  if (!data?.I18N) return problems
  const { config, problems: cfgProblems } = normalizeI18nConfig(data.I18N, { allowCompiled: true })
  for (const msg of cfgProblems) problems.push({ scope: 'I18N', msg })
  if (!config) return problems

  const localeCodes = new Set(config.locales.map(l => l.code))
  if (data.I18N.ui !== undefined && !isObj(data.I18N.ui)) {
    problems.push({ scope: 'I18N', msg: 'I18N.ui must be an object mapping locale codes to UI dictionaries' })
  } else {
    const uiMap = isObj(data.I18N.ui) ? data.I18N.ui : {}
    for (const k of Object.keys(uiMap)) {
      if (!localeCodes.has(k)) problems.push({ scope: 'I18N', msg: `I18N.ui has entry for unknown locale "${k}"` })
    }
    for (const loc of config.locales) {
      const res = resolveUiPack(loc.code, uiMap[loc.code] ?? {})
      for (const msg of res.problems) problems.push({ scope: `I18N.ui.${loc.code}`, msg })
    }
  }

  const secondaryCodes = config.locales.map(l => l.code).filter(c => c !== config.defaultLocale)
  if (data.I18N.content !== undefined && !isObj(data.I18N.content)) {
    problems.push({ scope: 'I18N', msg: 'I18N.content must be an object mapping secondary locale codes to localized content' })
    return problems
  }
  const content = isObj(data.I18N.content) ? data.I18N.content : {}
  const secSet = new Set(secondaryCodes)
  for (const k of Object.keys(content)) {
    if (!secSet.has(k)) problems.push({ scope: 'I18N', msg: `I18N.content has unexpected locale "${k}" (only secondary locales belong in content)` })
  }
  for (const code of secondaryCodes) {
    if (!Object.prototype.hasOwnProperty.call(content, code)) {
      problems.push({ scope: 'I18N', msg: `I18N.content is missing locale "${code}"` })
      continue
    }
    const c = content[code]
    if (!isObj(c)) {
      problems.push({ scope: 'I18N', locale: code, msg: `[locale ${code}] content must be an object` })
      continue
    }
    for (const k of ['title', 'logoHtml', 'heading', 'subtitle']) {
      if (!str(c.course?.[k])) problems.push({ scope: 'COURSE', locale: code, msg: `[locale ${code}] missing ${k}` })
    }
    const locBundle = {
      COURSE: { ...(isObj(data.COURSE) ? data.COURSE : {}), ...(isObj(c.course) ? c.course : {}) },
      UNITS: c.units,
      GLOSSARY: c.glossary,
      PLAYGROUNDS: c.playgrounds ?? [],
    }
    for (const p of validateCourse(locBundle, opts)) {
      problems.push({ ...p, locale: code, msg: `[locale ${code}] ${p.msg}` })
    }
    problems.push(...validateLocaleParity(defaultBundle, locBundle, code))
  }
  return problems
}
