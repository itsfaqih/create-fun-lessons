// Build a create-fun-lessons page from a course folder (course.json,
// syllabus.md, lessons/*.md), check the folder, or create one.
// The lesson file format is in references/lessons.md.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, realpathSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { CARD_TYPES, validateCourse, validateUnit, validateLesson, validateLessonParity, validateLocaleParity, parseSyllabus, checkCovers, checkRepoCoverage, analyzeGlossaryCoverage, formatGlossaryStats, shownProblems, decode, encodeSpec, decodeSpec, mapVizHtml, mapPlaygroundHtml } from './schema.mjs'
import { UI_EN, RTL_LOCALES, primarySubtag, findBuiltInUiPack, normalizeI18nConfig, resolveUiPack, diffUiOverrides } from './i18n.mjs'
import { loadPage, checkPage, trackedFiles, summary } from './check.mjs'
import { selfcheck, resumeMatches, SCREEN, DESKTOP_SCREEN, NoBrowser } from './selfcheck.mjs'

const TEMPLATE = fileURLToPath(new URL('../template.html', import.meta.url))
const USAGE = `usage:
  node lessons.mjs init <dir> [--from <page.html>] [--repo <repo-dir>]
  node lessons.mjs i18n-init <dir> <locale> [--default <code>] [--label <autonym>] [--short <badge>] [--dir <ltr|rtl>]
  node lessons.mjs check <dir> [<lesson-or-unit-id> ...] [--locale <code>] [--repo <repo-dir>]
  node lessons.mjs build <dir> [--repo <repo-dir>]
  node lessons.mjs selfcheck <dir>`

const LESSON_FIELDS = { id: { kind: 'plain' }, recap: { kind: 'html' }, covers: { kind: 'names' }, terms: { kind: 'terms' }, flashcards: { kind: 'flashcards' } }
const LESSON_ID = /^\w[\w.-]*$/
const REPO_RULE = 'the git repo the course teaches, relative to the course folder (such as "../ky"), or null for a library or topic course'


const FENCE_OPEN = /^([ \t]*)(`{3,})([^`\s]*)[ \t]*$/
const FENCE_CLOSE = /^[ \t]*(`{3,})[ \t]*$/
const FIELD = /^([a-z][A-Za-z]*):(?:[ \t]+(.*?))?[ \t]*$/
const CARD = /^## /
const TITLE = /^# /
const LIST = /^-( |$)/
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
const escAttr = s => esc(s).replace(/"/g, '&quot;')
const unesc = s => s.replace(/&(amp|lt|gt);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>' }[e]))
// A «…» highlight that runs over line breaks becomes one span per line, with
// the line breaks and indentation between them left outside.
// A fence in one of these languages, or with no language, may show an entity on purpose.
const MARKUP = /^(html|xml|svg|xhtml|markup|vue|svelte|jsx|tsx|md|markdown|text|plaintext)?$/i
const mark = s => s.replace(/«([^«»]*)»/g, (_, h) => h.split(/(\s*\n\s*)/)
  .map((p, i, all) => i % 2 || (!p && all.length > 1) ? p : `<span class="hl">${p}</span>`).join(''))

// Lines grouped so that a ``` fence is one block: nothing inside a fence is
// ever read as structure.
function toBlocks(lines, err) {
  const blocks = []
  for (let i = 0; i < lines.length; i++) {
    const m = FENCE_OPEN.exec(lines[i])
    if (!m) { blocks.push({ text: lines[i], line: i + 1 }); continue }
    const [, indent, ticks, info] = m, content = []
    let j = i + 1
    for (; j < lines.length; j++) {
      const c = FENCE_CLOSE.exec(lines[j])
      if (c && c[1].length >= ticks.length) break
      content.push(lines[j].startsWith(indent) ? lines[j].slice(indent.length) : lines[j])
    }
    if (j === lines.length) err(i + 1, `this ${ticks} fence is never closed`)
    blocks.push({ fence: true, indent, ticks, info, content, line: i + 1 })
    i = j
  }
  return blocks
}

const blank = b => !b.fence && !b.text.trim()
const fieldOf = b => !b.fence && FIELD.exec(b.text)
const listItem = b => !b.fence && LIST.test(b.text)
const trim = bs => { let a = 0, z = bs.length; while (a < z && blank(bs[a])) a++; while (z > a && blank(bs[z - 1])) z--; return bs.slice(a, z) }

const isPlainObj = v => v && typeof v === 'object' && !Array.isArray(v)
const DOUBLE_ENTITY = /&amp;(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/gi

function compileViz(b, err) {
  const sections = [{ lines: [], startLine: b.line + 1 }]
  b.content.forEach((l, k) => {
    if (l.trim() === '---') sections.push({ lines: [], startLine: b.line + k + 2 })
    else sections.at(-1).lines.push(l)
  })
  if (sections.length > 3) {
    err(sections[3].startLine - 1, 'a ```viz block takes at most three sections (JSON, optional <svg> or .viz-cards stage, and optional widget script) separated by ---')
    return ''
  }
  let spec
  try { spec = JSON.parse(sections[0].lines.join('\n')) }
  catch (e) { err(sections[0].startLine, `viz JSON error: ${e.message}`); return '' }
  if (!isPlainObj(spec) || typeof spec.type !== 'string' || !spec.type.trim()) {
    err(sections[0].startLine, 'viz JSON needs a "type" string (step, inspect, switch, param, machine, arithmetic, playground, or widget)')
    return ''
  }
  const { type, caption, width, ...rest } = spec
  if (width !== undefined && (typeof width !== 'number' || !Number.isFinite(width) || width <= 0)) {
    err(sections[0].startLine, 'viz "width" must be a positive number')
    return ''
  }
  if (caption !== undefined && typeof caption !== 'string') {
    err(sections[0].startLine, 'viz "caption" must be a string')
    return ''
  }
  const rawStage = sections[1]?.lines.join('\n').trim() ?? ''
  const script = sections[2]?.lines.join('\n').trim() ?? ''
  const allowScript = type === 'widget' || (type === 'playground' && rest.kind === 'custom')
  if (sections[2] && !allowScript) {
    err(sections[2].startLine - 1, 'only a "widget" or custom "playground" visual takes a third script section')
    return ''
  }
  const isStageMarkup = /^<svg\b/i.test(rawStage) || /^<div\b[^>]*\bclass\s*=\s*(?:"[^"]*\bviz-cards\b[^"]*"|'[^']*\bviz-cards\b[^']*')/i.test(rawStage)
  if (allowScript && sections.length === 2 && rawStage && !isStageMarkup) {
    err(sections[1].startLine, 'for a scripted visual with no initial <svg>, leave the middle section empty between two --- lines and put the script in the third section')
    return ''
  }
  if (script) rest.script = script
  const compileSnippet = (s, checkDouble) => {
    const out = inlineMarkup(s, { depth: 0 }, (_, msg) => err(sections[0].startLine, msg))
    if (checkDouble && DOUBLE_ENTITY.test(out)) {
      DOUBLE_ENTITY.lastIndex = 0
      for (const p of shownProblems(out, 'html')) if (!p.msg.includes('«')) err(sections[0].startLine, p.msg)
    }
    return out
  }
  mapVizHtml(type, rest, s => compileSnippet(s, true))
  const stageHtml = rawStage ? (/^<svg\b/i.test(rawStage) ? rawStage : compileSnippet(rawStage, true)) : ''
  const captionHtml = caption ? compileSnippet(caption, false) : ''
  const wAttr = width ? ` style="--w:${width}px"` : ''
  return `<figure class="viz viz-ix"${wAttr} data-viz="${esc(type)}" data-spec="${encodeSpec(rest)}">${stageHtml ? `\n${stageHtml}\n` : ''}${captionHtml ? `<figcaption>${captionHtml}</figcaption>` : ''}</figure>`
}

// HTML source -> HTML: a ``` fence becomes <pre><code>, escaped, with «…»
// highlighted; a ```raw fence goes in as written; a ```viz fence compiles to
// an interactive <figure>; `x` outside tags, <pre> and <code> becomes <code>.
// What the learner would see wrongly is reported at its source line.
function renderHtml(blocks, err) {
  const out = [], from = [], state = { depth: 0 }
  let text = []
  const put = (html, lines) => html.split('\n').forEach((l, k) => { out.push(l); from.push(lines(k)) })
  const flush = () => {
    if (!text.length) return
    const t = text, src = t.map(b => b.text).join('\n'), lineAt = k => t[k]?.line ?? t.at(-1).line
    put(inlineMarkup(src, state, (at, msg) => err(lineAt(src.slice(0, at).split('\n').length - 1), msg)), lineAt)
    text = []
  }
  for (const b of blocks) {
    if (!b.fence) { text.push(b); continue }
    flush()
    if (b.info === 'viz') {
      const compiled = compileViz(b, err)
      if (compiled) put(b.indent + compiled, k => Math.min(b.line + 1 + k, b.line + b.content.length))
      continue
    }
    const body = b.content.join('\n')
    if (b.info !== 'raw' && !MARKUP.test(b.info)) b.content.forEach((l, k) => {
      const e = /&(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/i.exec(l)
      if (e) err(b.line + 1 + k, `the learner sees "${e[0]}" as written: a \`\`\` fence shows code exactly as typed, so write the character itself`)
    })
    put(b.indent + (b.info === 'raw' ? body : `<pre><code${b.info ? ` class="language-${b.info}"` : ''}>${mark(esc(body))}</code></pre>`), k => b.line + 1 + k)
  }
  flush()
  const html = out.join('\n')
  for (const p of shownProblems(html)) err(from[p.line], p.msg)
  return html
}
const SKIP_TAG = /^<(\/?)(?:pre|code|svg|script|style)\b/i
const trackTag = (m, state) => {
  const t = SKIP_TAG.exec(m)
  if (!t) return
  if (t[1]) state.depth = Math.max(0, state.depth - 1)
  else if (!/\/\s*>$/.test(m)) state.depth++
}
const STRAY = 'the learner sees a stray backtick: a `code` span ends at the next run of the same number of backticks on its line; for a literal backtick write &#96;'
const STRAY_TERM = 'the learner sees stray "[[": close a glossary link with "]]", or write &#91;&#91; for literal brackets'
// As in Markdown, a run of backticks opens a span that the next run of the same
// length closes (on its line), so ``x`y`` holds a backtick; a run nothing
// closes stays as written, and `onErr` gets its offset and message. Outside
// tags, <pre>, <code>, <svg>, <script>, <style>, and backtick spans, [[Term]]
// or [[display|Term]] compiles to an inline glossary link.
function inlineMarkup(text, state, onErr) {
  const tokens = /<[^>]*>|`+|\[\[/g
  let out = '', done = 0
  for (let m; (m = tokens.exec(text));) {
    if (m[0][0] === '<') { trackTag(m[0], state); continue }
    if (state.depth) continue
    const start = tokens.lastIndex, eol = text.indexOf('\n', start)
    if (m[0][0] === '`') {
      const n = m[0].length
      const close = [...text.slice(start, eol < 0 ? undefined : eol).matchAll(/`+/g)].find(r => r[0].length === n)
      if (!close) { onErr(m.index, STRAY); continue }
      let code = text.slice(start, start + close.index)
      if (code[0] === ' ' && code.at(-1) === ' ' && code.trim()) code = code.slice(1, -1)
      out += `${text.slice(done, m.index)}<code>${esc(decode(code))}</code>`
      done = tokens.lastIndex = start + close.index + n
      continue
    }
    const rest = text.slice(start, eol < 0 ? undefined : eol)
    const close = rest.indexOf(']]'), nested = rest.indexOf('[[')
    if (close < 0 || (nested >= 0 && nested < close)) { onErr(m.index, STRAY_TERM); continue }
    const raw = rest.slice(0, close), endPos = start + close + 2
    let replacement = null
    if (raw.includes('`')) onErr(m.index, `remove backticks inside "[[${raw}]]"; write [[Term]] or [[display|Term]]`)
    else {
      const parts = raw.split('|')
      if (parts.length > 2) onErr(m.index, `bad glossary link "[[${raw}]]"; write [[Term]] or [[display|Term]]`)
      else {
        const label = decode(parts[0].trim()), term = decode((parts[1] ?? parts[0]).trim())
        if (!label || !term) onErr(m.index, `${parts.length === 2 ? 'bad' : 'empty'} glossary link "[[${raw}]]"; write [[Term]] or [[display|Term]]`)
        else replacement = `<span class="g-term" data-term="${escAttr(term)}">${esc(label)}</span>`
      }
    }
    out += replacement === null ? text.slice(done, endPos) : `${text.slice(done, m.index)}${replacement}`
    done = tokens.lastIndex = endPos
  }
  return out + text.slice(done)
}
const renderLine = (text, line, err) => renderHtml([{ text, line }], err)
// A plain field is shown as written; only the «…» markers can go wrong.
const checkPlain = (v, line, err) => { for (const p of shownProblems(v, 'plain')) err(line + p.line, p.msg) }
// Lesson fields are not YAML: outer '...' or "..." would show on the page.
// Allow sentences that merely start with one quoted phrase and end with another.
function outerQuote(s) {
  const t = s.trim()
  if (t.length < 2) return null
  const q = t[0]
  if ((q !== "'" && q !== '"') || t.at(-1) !== q) return null
  const inner = t.slice(1, -1)
  if (q === '"') return inner.replace(/\\"/g, '').includes('"') ? null : q
  return inner.replace(/''/g, '').replace(/(?<=\w)'(?=\w)/g, '').includes("'") ? null : q
}
function checkOuterQuotes(raw, line, err) {
  const q = outerQuote(raw)
  if (q) err(line, `the learner sees the outer ${q}…${q} quotes: lesson fields are not YAML, so remove the surrounding quotes (or wrap a literal string in backticks)`)
}

// A file holds one or more lessons, each starting at a "# <title>" line. A
// lesson's id is its "id:" line, or, in a file holding one lesson, the file
// name; never its place in the file, so inserting a lesson moves no id.
export function parseLessonFile(text, name) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), fence = []
  const blocks = toBlocks(lines, (line, msg) => fence.push({ line, msg }))
  const starts = blocks.flatMap((b, i) => !b.fence && TITLE.test(b.text) ? [i] : [])
  const cuts = [0, ...starts.slice(1), blocks.length]
  const lessons = cuts.slice(0, -1).map((a, k) => {
    const L = parseLesson(blocks.slice(a, cuts[k + 1]))
    L.end = cuts[k + 1] < blocks.length ? blocks[cuts[k + 1]].line - 1 : lines.length
    if (L.id === undefined && cuts.length === 2 && name !== undefined && !LESSON_ID.test(name)) L.problems.push({ line: L.lines.title, msg: `the file name "${name}" is not a lesson id, so it cannot name this lesson; rename the file with letters, digits, _, . and -, as in u2l1, or add an "id: <lesson id>" line under the # title` })
    else if (L.id === undefined && cuts.length === 2) L.id = name
    else if (L.id === undefined) L.problems.push({ line: L.lines.title, msg: `this file holds ${cuts.length - 1} lessons, so each needs an "id: <lesson id>" line under its # title` })
    else if (!LESSON_ID.test(L.id)) { L.problems.push({ line: L.lines.fields.id, msg: `id "${L.id}" is not a lesson id; use letters, digits, _, . and -, as in u2l1` }); L.id = undefined }
    L.lesson = { id: L.id, ...L.lesson }
    return L
  })
  // An unclosed fence runs to the end of the file, so it is in the last lesson.
  lessons.at(-1).problems.unshift(...fence)
  return lessons
}

function parseLesson(blocks) {
  const problems = []
  const err = (line, msg) => problems.push({ line, msg })
  const heads = blocks.flatMap((b, i) => !b.fence && CARD.test(b.text) ? [i] : [])
  const header = blocks.slice(0, heads[0] ?? blocks.length)
  const first = header.findIndex(b => !blank(b))
  const tm = first >= 0 && !header[first].fence && /^# +(.*?)[ \t]*$/.exec(header[first].text)
  if (!tm) err(header[first]?.line ?? 1, 'a lesson starts with "# <lesson title>"')
  const head = parseFields(header.slice(tm ? first + 1 : 0), LESSON_FIELDS, 'the lesson header', err)
  const lines = { title: header[first]?.line ?? 1, fields: head.lines, cards: [] }
  const cards = []
  heads.forEach((h, k) => {
    const parsed = parseCard(blocks[h], blocks.slice(h + 1, heads[k + 1] ?? blocks.length), cards.length + 1, err)
    if (!parsed) return
    cards.push(parsed.card)
    lines.cards.push(parsed.lines)
  })
  return {
    id: head.values.id, lesson: { title: tm ? tm[1] : undefined, recap: head.values.recap, ...(head.values.flashcards?.length ? { flashcards: head.values.flashcards } : {}), cards },
    covers: head.values.covers ?? [], terms: head.values.terms ?? [], lines, problems,
  }
}

function parseCard(head, body, n, fileErr) {
  const m = /^## +([A-Za-z]+)[ \t]*(?::[ \t]*(.*?))?[ \t]*$/.exec(head.text)
  const t = m?.[1], type = CARD_TYPES[t]
  if (!type) {
    fileErr(head.line, `card ${n}: unknown card type "${t ?? head.text.slice(3)}"; a card starts with ## learn: <heading>, or ## ${Object.keys(CARD_TYPES).filter(k => k !== 'learn').join(', ## ')}`)
    return null
  }
  const err = (line, msg) => fileErr(line, `${t} card ${n}: ${msg}`)
  const card = { t }
  if (type.heading) {
    if (!m[2]) err(head.line, `needs a heading: ## ${t}: <heading>`)
    else card[type.heading] = renderLine(m[2], head.line, err)
    const own = trim(body)
    card[type.rest] = renderHtml(own, err)
    return { card, lines: { line: head.line, fields: { [type.heading]: head.line, [type.rest]: own[0]?.line ?? head.line } } }
  }
  if (m[2] !== undefined) err(head.line, `only a learn card takes a heading; write ## ${t}`)
  const { values, lines, langs, failed } = parseFields(body, type.fields, `a ${t} card`, err)
  for (const name of Object.keys(type.fields)) if (values[name] !== undefined) card[name] = values[name]
  const [lang, ...others] = langs
  for (const o of others) if (o.lang !== lang.lang) { failed.add('lang'); err(o.line, `${o.from} says lang ${o.lang}, but ${lang.from} says ${lang.lang}; give the card one language`) }
  if (lang) card.lang = lang.lang
  return { card, lines: { line: head.line, fields: lines, failed } }
}

// A field the parser already reported is left out of the schema's problems,
// so one mistake gives one message.
function parseFields(blocks, spec, what, fileErr) {
  const names = Object.keys(spec).filter(k => spec[k].kind !== 'index' && spec[k].kind !== 'wrong')
  const values = {}, lines = {}, langs = [], failed = new Set()
  let err = fileErr
  let i = 0
  const nextField = j => { while (j < blocks.length && !fieldOf(blocks[j])) j++; return j }
  while (i < blocks.length) {
    const b = blocks[i]
    if (blank(b)) { i++; continue }
    const m = fieldOf(b)
    if (!m) { fileErr(b.line, `expected a field line "<name>: <value>"; ${what} takes ${names.join(', ')}`); i = nextField(i + 1); continue }
    const [, key, rest = ''] = m, f = spec[key]
    err = (line, msg) => { failed.add(key); fileErr(line, msg) }
    const j = nextField(i + 1), own = blocks.slice(i + 1, j)
    i = j
    if (!f || f.kind === 'index' || f.kind === 'wrong') { fileErr(b.line, `unknown field "${key}" in ${what}; its fields are ${names.join(', ')}`); continue }
    if (key in lines) err(b.line, `${key} is given twice`)
    lines[key] = b.line
    const stray = bs => { const s = bs.find(x => !blank(x)); if (s) err(s.line, `unexpected line after ${key}; ${hint(key, f)}`) }
    const items = rest === '' && own.find(x => !blank(x)) && listItem(own.find(x => !blank(x)))
    if (f.kind === 'lang') { values.lang = rest || undefined; if (rest) langs.unshift({ lang: rest, line: b.line, from: 'lang:' }); else err(b.line, 'lang: needs a value'); stray(own); continue }
    if (f.kind === 'terms') {
      if (rest !== '') { err(b.line, `${key} takes a list: "${key}:" then one "- " line per item`); continue }
      const stripDent = s => s.replace(/^(?:  |\t| )/, '')
      let end = 0
      while (end < own.length && blank(own[end])) end++
      const termItems = []
      while (end < own.length && listItem(own[end])) {
        const head = own[end++]
        const cont = []
        while (end < own.length) {
          const nxt = own[end]
          if (blank(nxt)) cont.push(own[end++])
          else if (nxt.fence && nxt.indent.length > 0) cont.push({ ...own[end++], indent: stripDent(nxt.indent) })
          else if (!nxt.fence && /^[ \t]+/.test(nxt.text)) cont.push({ ...own[end++], text: stripDent(nxt.text) })
          else break
        }
        termItems.push({ line: head.line, text: head.text.slice(2), cont })
      }
      stray(own.slice(end))
      values[key] = parseTermItems(termItems, err, fileErr)
      continue
    }
    if (items || f.list === 'list' || f.list === 'choices' || f.list === 'multi' || f.kind === 'flashcards' || f.kind === 'pairs' || (f.kind === 'names' && rest === '')) {
      if (rest !== '' && f.kind !== 'names') { err(b.line, `${key} takes a list: "${key}:" then one "- " line per item`); continue }
      const diagOf = x => f.list === 'choices' && !x.fence ? /^[ \t]+>[ \t]*(.*)$/.exec(x.text) : null
      let end = 0
      const rawItems = []
      while (end < own.length) {
        if (blank(own[end])) { end++; continue }
        if (!listItem(own[end])) break
        const head = own[end++]
        const item = { text: head.text.slice(2), line: head.line }
        while (end < own.length && blank(own[end])) end++
        const dm = end < own.length && diagOf(own[end])
        if (dm) {
          item.wrongText = dm[1]
          item.wrongLine = own[end++].line
          while (end < own.length) {
            if (blank(own[end])) { end++; continue }
            if (!diagOf(own[end])) break
            err(own[end++].line, 'only one ">" diagnostic line is allowed per option')
          }
        }
        rawItems.push(item)
      }
      stray(own.slice(end))
      values[key] = listValue(key, f, rawItems, values, err, fileErr, b.line)
      continue
    }
    if (f.kind === 'names') { values[key] = rest.split(',').map(s => s.trim()).filter(Boolean); stray(own); continue }
    if (f.kind === 'plain') {
      if (rest !== '') { values[key] = rest; checkPlain(rest, b.line, fileErr); stray(own); continue }
      const k = own.findIndex(x => !blank(x))
      if (k < 0 || !own[k].fence) { err(b.line, `${key} is empty; ${hint(key, f)}`); stray(own); continue }
      values[key] = own[k].content.join('\n')
      checkPlain(values[key], own[k].line + 1, fileErr)
      if (own[k].info) langs.push({ lang: own[k].info, line: own[k].line, from: `the ${key} fence` })
      stray(own.slice(k + 1))
      continue
    }
    const cut = own.findIndex(listItem)
    const src = trim([...(rest !== '' ? [{ text: rest, line: b.line }] : []), ...(cut < 0 ? own : own.slice(0, cut))])
    if (src.length && !src.some(x => x.fence)) checkOuterQuotes(src.map(x => x.text).join('\n'), src[0].line, fileErr)
    values[key] = renderHtml(src, fileErr)
    if (cut >= 0) stray(own.slice(cut))
  }
  return { values, lines, langs, failed }
}

function hint(key, f) {
  if (f.kind === 'plain') return `${key} takes one line, or "${key}:" then a \`\`\` fence`
  if (f.kind === 'pairs') return `${key} takes a list: "${key}:" then one "- <left> :: <right>" line per pair`
  if (f.list) return `${key} takes a list: "${key}:" then one "- " line per item`
  return `${key} continues until the next field line`
}

function splitPairSep(text) {
  const tokens = /<[^>]*>|`+| :: /g
  const state = { depth: 0 }
  for (let m; (m = tokens.exec(text));) {
    if (m[0][0] === '<') { trackTag(m[0], state); continue }
    if (state.depth) continue
    if (m[0][0] === '`') {
      const start = tokens.lastIndex, n = m[0].length
      const close = [...text.slice(start).matchAll(/`+/g)].find(r => r[0].length === n)
      if (close) tokens.lastIndex = start + close.index + n
      continue
    }
    return [text.slice(0, m.index), text.slice(m.index + 4)]
  }
  return null
}

function parseTermItems(items, err, shown) {
  return items.flatMap(({ line, text, cont }) => {
    const at = text.indexOf(': ')
    let rawTerm, firstDef
    if (at >= 1) { rawTerm = text.slice(0, at); firstDef = text.slice(at + 2) }
    else if (text.endsWith(':') && text.length > 1 && cont.some(b => !blank(b))) { rawTerm = text.slice(0, -1); firstDef = '' }
    else { err(line, 'a term is "- <term>: <meaning>"'); return [] }
    const defBlocks = trim([...(firstDef ? [{ text: firstDef, line }] : []), ...cont])
    if (!rawTerm.trim() || !defBlocks.length) { err(line, 'a term is "- <term>: <meaning>"'); return [] }
    checkOuterQuotes(rawTerm, line, shown)
    if (!defBlocks.some(b => b.fence)) checkOuterQuotes(defBlocks.map(b => b.text).join('\n'), defBlocks[0].line, shown)
    const term = renderLine(rawTerm, line, shown)
    const def = renderHtml(defBlocks, shown)
    if (term.includes('<span class="g-term"') || def.includes('<span class="g-term"')) err(line, 'glossary links [[…]] cannot go inside terms:; write plain text here')
    return [[term, def]]
  })
}

// `err` marks the field as reported; `shown` reports what the learner would
// see wrongly without hiding the schema's other problems with the field.
function listValue(key, f, items, values, err, shown, fieldLine) {
  if (f.kind === 'names') return items.map(x => x.text.trim()).filter(Boolean)
  if (f.kind === 'flashcards') {
    if (!items.length) { err(fieldLine, 'flashcards: has no items; write "- <front> :: <back>" lines or remove flashcards:'); return [] }
    return items.flatMap(x => {
      const at = x.text.indexOf(' :: ')
      if (at < 1) { err(x.line, 'a flashcard is "- <front> :: <back>"'); return [] }
      const rawFront = x.text.slice(0, at), rawBack = x.text.slice(at + 4)
      if (!rawFront.trim() || !rawBack.trim()) { err(x.line, 'a flashcard needs both front and back: "- <front> :: <back>"'); return [] }
      checkOuterQuotes(rawFront, x.line, shown)
      checkOuterQuotes(rawBack, x.line, shown)
      const front = renderLine(rawFront, x.line, shown)
      const back = renderLine(rawBack, x.line, shown)
      if (front.includes('<span class="g-term"') || back.includes('<span class="g-term"')) err(x.line, 'glossary links [[…]] cannot go inside flashcards:; write plain text here')
      return [[front, back]]
    })
  }
  if (f.kind === 'pairs') {
    if (!items.length) { err(fieldLine, `${key}: has no items; write "- <left> :: <right>" lines`); return [] }
    return items.flatMap(x => {
      const split = splitPairSep(x.text)
      if (!split) { err(x.line, 'a match pair is "- <left> :: <right>"'); return [] }
      const [rawLeft, rawRight] = split
      if (!rawLeft.trim() || !rawRight.trim()) { err(x.line, 'a match pair needs both sides: "- <left> :: <right>"'); return [] }
      checkOuterQuotes(rawLeft, x.line, shown)
      checkOuterQuotes(rawRight, x.line, shown)
      const left = renderLine(rawLeft, x.line, shown)
      const right = renderLine(rawRight, x.line, shown)
      if (left.includes('<span class="g-term"') || right.includes('<span class="g-term"')) err(x.line, 'glossary links [[…]] cannot go inside pairs:; write plain text here')
      return [[left, right]]
    })
  }
  const item = (s, line) => {
    if (f.kind === 'html') { checkOuterQuotes(s, line, shown); return renderLine(s, line, shown) }
    checkPlain(s, line, shown)
    return s
  }
  if (f.list !== 'choices' && f.list !== 'multi') return items.map(x => item(x.text, x.line))
  const right = [], wrongMap = {}
  const out = items.map((x, i) => {
    const m = /^\[([ xX])\] ?(.*)$/.exec(x.text)
    if (!m) { err(x.line, `each ${key} item starts with [x] (the right one) or [ ]`); return item(x.text, x.line) }
    if (m[1] !== ' ') right.push(i)
    if (f.list === 'choices' && x.wrongText !== undefined) {
      if (m[1] !== ' ') err(x.wrongLine, 'a ">" diagnostic belongs only on wrong [ ] options; explain the right answer in why:')
      else if (!x.wrongText.trim()) err(x.wrongLine, '">" diagnostic is empty; write why this wrong option fails or remove the line')
      else {
        checkOuterQuotes(x.wrongText, x.wrongLine, shown)
        wrongMap[i] = renderLine(x.wrongText, x.wrongLine, shown)
      }
    }
    return item(m[2], x.line)
  })
  const ok = f.list === 'multi' ? right.length >= 1 : right.length === 1
  if (ok) values.a = f.list === 'multi' ? right : right[0]
  else err(items[0]?.line ?? fieldLine, items.length
    ? (f.list === 'multi' ? `mark at least one ${key} item [x]; 0 are marked` : `mark exactly one ${key} item [x]; ${right.length} are marked`)
    : `${key} has no items; ${hint(key, f)}, marking the right one${f.list === 'multi' ? 's' : ''} [x]`)
  if (f.list === 'choices' && Object.keys(wrongMap).length) values.wrong = wrongMap
  return out
}


// Each value is written in the most readable form that parses back to it
// exactly: backticks and fences, then the HTML as it is, then a ```raw fence.
const fenceTicks = lines => '`'.repeat(Math.max(3, ...lines.map(l => (FENCE_CLOSE.exec(l)?.[1].length ?? 0) + 1)))
function prettyInline(v) {
  const state = { depth: 0 }
  return v.replace(/<code>([^<\n]*)<\/code>|<span class="g-term" data-term="([^"\n]*)">([^<\n]*)<\/span>|<[^>]*>/g, (m, inner, termAttr, termLabel) => {
    if (termAttr !== undefined) {
      if (state.depth) return m
      const term = decode(termAttr), label = decode(termLabel)
      if (!term || !label || term.trim() !== term || label.trim() !== label || /[[\]|`]/.test(term) || /[[\]|`]/.test(label) || escAttr(term) !== termAttr || esc(label) !== termLabel) return m
      return label === term ? `[[${term}]]` : `[[${label}|${term}]]`
    }
    if (inner === undefined) { trackTag(m, state); return m }
    const code = unesc(inner)
    if (state.depth || !code || esc(code) !== inner || decode(code) !== code) return m
    const ticks = '`'.repeat(Math.max(0, ...(code.match(/`+/g) ?? []).map(r => r.length)) + 1)
    const pad = /^`|`$/.test(code) || (/^ .* $/.test(code) && code.trim()) ? ' ' : ''
    return ticks + pad + code + pad + ticks
  })
}
function prettyHtml(v) {
  const vizSlots = []
  const withSlots = v.replace(/(^|\n)([ \t]*)<figure\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/figure>(?=\n|$)/g, (m, nl, indent, attrs, inner) => {
    const vizM = /\bdata-viz=(?:"([^"]*)"|'([^']*)')/i.exec(attrs)
    const specM = /\bdata-spec=(?:"([^"]*)"|'([^']*)')/i.exec(attrs)
    if (!vizM || !specM) return m
    let spec
    try { spec = decodeSpec(specM[1] ?? specM[2]) } catch { return m }
    if (!isPlainObj(spec)) return m
    const vizType = vizM[1] ?? vizM[2]
    const widthM = /\bstyle=(?:"[^"]*--w\s*:\s*(\d+)px[^"]*"|'[^']*--w\s*:\s*(\d+)px[^']*')/i.exec(attrs)
    const capM = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(inner)
    const stageInner = inner.replace(/<figcaption\b[^>]*>[\s\S]*?<\/figcaption>/gi, '').trim()
    const svgM = stageInner.match(/<svg\b[\s\S]*?<\/svg>/i)
    const stage = svgM
      ? svgM[0].trim()
      : (/<div\b[^>]*\bclass\s*=\s*(?:"[^"]*\bviz-cards\b[^"]*"|'[^']*\bviz-cards\b[^']*')/i.test(stageInner) ? prettyInline(stageInner) : '')
    const keepScript = vizType === 'widget' || (vizType === 'playground' && spec.kind === 'custom')
    const { script, ...specRest } = keepScript ? spec : { ...spec, script: undefined }
    mapVizHtml(vizType, specRest, s => prettyInline(s))
    const outObj = { type: vizType }
    if (widthM) outObj.width = Number(widthM[1] ?? widthM[2])
    if (capM) outObj.caption = prettyInline(capM[1])
    Object.assign(outObj, specRest)
    const parts = [JSON.stringify(outObj, null, 2)]
    if (stage || script) parts.push(stage)
    if (script) parts.push(script)
    const bodyLines = parts.join('\n---\n').split('\n')
    const ticks = fenceTicks(bodyLines)
    const fence = [nl + indent + ticks + 'viz', ...bodyLines.map(l => l && indent + l), indent + ticks].join('\n')
    const id = vizSlots.push(fence) - 1
    return `\u0000VIZ${id}\u0000`
  })
  const s = prettyInline(withSlots).replace(/(^|\n)([ \t]*)<pre><code(?: class="language-([^"\s`]+)")?>([\s\S]*?)<\/code><\/pre>(?=\n|$)/g, (m, nl, indent, info = '', body) => {
    if (info === 'raw' || /[«»]/.test(body)) return m
    const marked = body.replace(/<span class="hl">([^<«»\n]*)<\/span>/g, '«$1»')
    if (marked.includes('<') || mark(esc(unesc(marked))) !== body) return m
    const lines = unesc(marked).split('\n'), ticks = fenceTicks(lines)
    return [nl + indent + ticks + info, ...lines.map(l => l && indent + l), indent + ticks].join('\n')
  })
  return s.replace(/\u0000VIZ(\d+)\u0000/g, (_, id) => vizSlots[+id])
}
const rawFence = v => { const lines = v.split('\n'), t = fenceTicks(lines); return [`${t}raw`, ...lines, t] }
const where = path => path.split('.').map((x, i, all) => /^\d+$/.test(x) ? `${{ cards: 'card', terms: 'term', flashcards: 'flashcard' }[all[i - 1]] ?? 'item'} ${+x + 1}` : x)
  .filter(x => x !== 'cards' && x !== 'terms' && x !== 'flashcards').join(' ')
const oneLine = v => typeof v === 'string' && v !== '' && !v.includes('\n') && v.trim() === v

function writeLesson(lesson, covers, terms, level) {
  const out = [], at = []
  const lv = path => level.get(path) ?? 0
  const emit = (path, ...lines) => { for (const l of lines) { out.push(l); at.push(path) } }
  const htmlSrc = (path, v) => (lv(path) === 0 ? prettyHtml(v) : v)
  const html = (key, v, path) => {
    if (lv(path) >= 2) return emit(path, `${key}:`, ...rawFence(v))
    const [head, ...more] = htmlSrc(path, v).split('\n')
    if (oneLine(head) && !FENCE_OPEN.test(head)) emit(path, `${key}: ${head}`, ...more)
    else emit(path, `${key}:`, head, ...more)
  }
  const line = (path, v) => {
    const s = htmlSrc(path, v)
    if (s.includes('\n')) throw new Error(`${where(path)} has a line break, which this place in the lesson format cannot hold`)
    return s
  }
  emit('title', `# ${lesson.title}`)
  if (lesson.id !== undefined) emit('id', `id: ${lesson.id}`)
  if (lesson.recap !== undefined) html('recap', lesson.recap, 'recap')
  if (covers.length) emit('covers', covers.some(c => c.includes(',')) ? 'covers:' : `covers: ${covers.join(', ')}`, ...(covers.some(c => c.includes(',')) ? covers.map(c => `- ${c}`) : []))
  if (terms.length) emit('terms', 'terms:')
  terms.forEach(([k, m], i) => {
    const tp = `terms.${i}`
    const ks = line(tp, k)
    if (lv(tp) >= 2) return emit(tp, `- ${ks}:`, ...rawFence(m).map(l => `  ${l}`))
    const ms = htmlSrc(tp, m)
    const [head, ...more] = ms.split('\n')
    if (!more.length && oneLine(head) && !FENCE_OPEN.test(head)) emit(tp, `- ${ks}: ${head}`)
    else if (oneLine(head) && !FENCE_OPEN.test(head)) emit(tp, `- ${ks}: ${head}`, ...more.map(l => (l ? `  ${l}` : '')))
    else emit(tp, `- ${ks}:`, ...[head, ...more].map(l => (l ? `  ${l}` : '')))
  })
  const fcs = lesson.flashcards ?? []
  if (fcs.length) emit('flashcards', 'flashcards:')
  fcs.forEach(([front, back], i) => emit(`flashcards.${i}`, `- ${line(`flashcards.${i}`, front)} :: ${line(`flashcards.${i}`, back)}`))
  lesson.cards.forEach((c, ci) => {
    const p = `cards.${ci}`, type = CARD_TYPES[c.t]
    if (!type) throw new Error(`card ${ci + 1} has unknown type "${c.t}"`)
    const extra = Object.keys(c).filter(k => k !== 't' && !(k in type.fields))
    if (extra.length) throw new Error(`card ${ci + 1} (${c.t}) has ${extra.join(', ')}, which a ${c.t} card does not take`)
    emit(p, '')
    if (type.heading) {
      emit(`${p}.${type.heading}`, `## ${c.t}: ${line(`${p}.${type.heading}`, c[type.heading])}`)
      const bp = `${p}.${type.rest}`
      emit(bp, ...(lv(bp) >= 2 ? rawFence(c[type.rest]) : htmlSrc(bp, c[type.rest]).split('\n')))
      return
    }
    emit(p, `## ${c.t}`)
    const fenced = name => { const f = type.fields[name]; return f.kind === 'plain' && !f.list && c[name] !== undefined && (lv(`${p}.${name}`) >= 1 || !oneLine(c[name])) }
    const langFromFence = c.lang !== undefined && Object.keys(type.fields).some(fenced)
    for (const [name, f] of Object.entries(type.fields)) {
      const v = c[name], fp = `${p}.${name}`
      if (v === undefined || f.kind === 'index' || f.kind === 'wrong') continue
      if (f.kind === 'lang') { if (!langFromFence) emit(fp, `lang: ${v}`); continue }
      if (f.kind === 'plain' && !f.list) {
        if (!fenced(name)) { emit(fp, `${name}: ${v}`); continue }
        const lines = v.split('\n'), t = fenceTicks(lines)
        emit(fp, `${name}:`, `${t}${c.lang ?? ''}`, ...lines, t)
        continue
      }
      if (f.kind === 'pairs') {
        emit(fp, `${name}:`)
        v.forEach(([left, right], k) => {
          const ip = `${fp}.${k}`
          emit(ip, `- ${line(ip, left)} :: ${line(ip, right)}`)
        })
        continue
      }
      if (f.list === 'maybe' && !Array.isArray(v)) { html(name, v, fp); continue }
      if (!f.list) { html(name, v, fp); continue }
      emit(fp, `${name}:`)
      v.forEach((item, k) => {
        const ip = `${fp}.${k}`, s = f.kind === 'html' ? line(ip, item) : item
        if (typeof s !== 'string' || s.includes('\n')) throw new Error(`${where(ip)} must be one line of text to fit a list item`)
        const markBox = f.list === 'choices' ? (k === c.a ? '[x] ' : '[ ] ') : f.list === 'multi' ? (Array.isArray(c.a) && c.a.includes(k) ? '[x] ' : '[ ] ') : ''
        emit(ip, `- ${markBox}${s}`)
        if (f.list === 'choices' && c.wrong?.[k] !== undefined) emit(`${p}.wrong.${k}`, `  > ${line(`${p}.wrong.${k}`, c.wrong[k])}`)
      })
    }
  })
  return { text: out.join('\n') + '\n', at }
}

function valuesOf(lesson, covers, terms) {
  const out = [['title', lesson.title], ['id', lesson.id], ['recap', lesson.recap], ['covers', covers], ['flashcards', lesson.flashcards]]
  terms.forEach((t, i) => out.push([`terms.${i}`, t]))
  ;(lesson.flashcards ?? []).forEach((fc, i) => out.push([`flashcards.${i}`, fc]))
  lesson.cards.forEach((c, ci) => {
    out.push([`cards.${ci}`, c.t])
    for (const k of Object.keys(CARD_TYPES[c.t]?.fields ?? {})) {
      if (Array.isArray(c[k])) c[k].forEach((x, i) => out.push([`cards.${ci}.${k}.${i}`, x]))
      else if (c[k] && typeof c[k] === 'object') for (const [sk, sv] of Object.entries(c[k])) out.push([`cards.${ci}.${k}.${sk}`, sv])
      out.push([`cards.${ci}.${k}`, c[k]])
    }
  })
  return out
}

export function serializeLesson(lesson, covers, terms) {
  const extra = Object.keys(lesson).filter(k => !['id', 'title', 'recap', 'cards', 'flashcards'].includes(k))
  if (extra.length) throw new Error(`has ${extra.join(', ')}, which the lesson format does not hold`)
  if (!oneLine(lesson.title)) throw new Error('its title must be one line with no surrounding spaces')
  const level = new Map()
  const want = valuesOf(lesson, covers, terms)
  for (;;) {
    const { text, at } = writeLesson(lesson, covers, terms, level)
    const [back] = parseLessonFile(text)
    const got = new Map(valuesOf(back.lesson, back.covers, back.terms))
    const bad = want.find(([p, v]) => JSON.stringify(got.get(p)) !== JSON.stringify(v))?.[0]
      ?? at[(back.problems[0]?.line ?? 0) - 1]
      ?? (back.lesson.cards.length !== lesson.cards.length || back.terms.length !== terms.length ? 'cards' : null)
    if (!bad) return text
    const next = (level.get(bad) ?? 0) + 1
    if (next > 2) throw new Error(`cannot write ${where(bad)} in the lesson format: ${JSON.stringify(want.find(([p]) => p === bad)?.[1] ?? '').slice(0, 80)}`)
    level.set(bad, next)
  }
}


const PLAYGROUND_FIELDS = { id: { kind: 'plain' }, unit: { kind: 'plain' }, summary: { kind: 'html' } }

function compilePlaygroundFence(b, err) {
  const sections = [{ lines: [], startLine: b.line + 1 }]
  b.content.forEach((l, k) => {
    if (l.trim() === '---') sections.push({ lines: [], startLine: b.line + k + 2 })
    else sections.at(-1).lines.push(l)
  })
  if (sections.length > 3) {
    err(sections[3].startLine - 1, 'a ```playground block takes at most three sections (JSON, optional <svg>, and optional custom script) separated by ---')
    return { spec: null, svg: '' }
  }
  let spec
  try { spec = JSON.parse(sections[0].lines.join('\n')) }
  catch (e) { err(sections[0].startLine, `playground JSON error: ${e.message}`); return { spec: null, svg: '' } }
  if (!isPlainObj(spec) || typeof spec.kind !== 'string' || !spec.kind.trim()) {
    err(sections[0].startLine, 'playground JSON needs a "kind" string (arithmetic, logic, formula, or custom)')
    return { spec: null, svg: '' }
  }
  const svg = sections[1]?.lines.join('\n').trim() ?? ''
  const script = sections[2]?.lines.join('\n').trim() ?? ''
  if (sections[2] && spec.kind !== 'custom') {
    err(sections[2].startLine - 1, 'only a "custom" playground takes a third script section')
    return { spec: null, svg: '' }
  }
  if (spec.kind === 'custom' && sections.length === 2 && svg && !/^<svg\b/i.test(svg)) {
    err(sections[1].startLine, 'for a custom playground with no initial <svg>, leave the middle section empty between two --- lines and put the script in the third section')
    return { spec: null, svg: '' }
  }
  if (script) spec.script = script
  const compileSnippet = (s, checkDouble) => {
    const out = inlineMarkup(s, { depth: 0 }, (_, msg) => err(sections[0].startLine, msg))
    if (checkDouble && DOUBLE_ENTITY.test(out)) {
      DOUBLE_ENTITY.lastIndex = 0
      for (const p of shownProblems(out, 'html')) if (!p.msg.includes('«')) err(sections[0].startLine, p.msg)
    }
    return out
  }
  mapPlaygroundHtml(spec, s => compileSnippet(s, true))
  return { spec, svg }
}

export function parsePlaygroundsFile(text) {
  if (!text.trim()) return []
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), fence = []
  const blocks = toBlocks(lines, (line, msg) => fence.push({ line, msg }))
  const starts = blocks.flatMap((b, i) => !b.fence && TITLE.test(b.text) ? [i] : [])
  const cuts = [0, ...starts.slice(1), blocks.length]
  const out = cuts.slice(0, -1).map((a, k) => {
    const slice = blocks.slice(a, cuts[k + 1])
    const problems = []
    const err = (line, msg) => problems.push({ line, msg })
    const first = slice.findIndex(b => !blank(b))
    const tm = first >= 0 && !slice[first].fence && /^# +(.*?)[ \t]*$/.exec(slice[first].text)
    const titleLine = slice[first]?.line ?? 1
    if (!tm) err(titleLine, 'a playground starts with "# <title>"')
    const title = tm ? renderLine(tm[1], titleLine, err) : undefined
    const rest = slice.slice(tm ? first + 1 : 0)
    const pgFenceIdx = rest.findIndex(b => b.fence && b.info === 'playground')
    const headerBlocks = pgFenceIdx >= 0 ? rest.slice(0, pgFenceIdx) : rest
    const pgFence = pgFenceIdx >= 0 ? rest[pgFenceIdx] : null
    const tailBlocks = pgFenceIdx >= 0 ? rest.slice(pgFenceIdx + 1) : []
    const head = parseFields(headerBlocks, PLAYGROUND_FIELDS, 'the playground header', err)
    if (head.values.id === undefined) err(titleLine, 'each playground needs an "id: <playground id>" line under its # title')
    else if (!LESSON_ID.test(head.values.id)) err(head.lines.id, `id "${head.values.id}" is not a playground id; use letters, digits, _, . and -`)
    if (head.values.summary === undefined) err(titleLine, 'each playground needs a "summary:" line')
    let compiled = { spec: null, svg: '' }
    if (!pgFence) err(titleLine, 'a playground needs a ```playground block with its JSON spec')
    else compiled = compilePlaygroundFence(pgFence, err)
    for (const b of tailBlocks) {
      if (blank(b)) continue
      err(b.line, b.fence && b.info === 'playground'
        ? 'only one ```playground block is allowed per playground; start the next playground with "# <title>"'
        : 'unexpected content after ```playground block; start the next playground with "# <title>"')
      break
    }
    const playground = {
      id: head.values.id,
      title,
      ...(head.values.unit ? { unit: head.values.unit } : {}),
      summary: head.values.summary,
      ...(compiled.svg ? { svg: compiled.svg } : {}),
      spec: compiled.spec,
    }
    return { id: head.values.id, playground, lines: { title: titleLine, fields: head.lines, spec: pgFence?.line ?? titleLine }, problems }
  })
  if (out.length) out.at(-1).problems.unshift(...fence)
  return out
}

const sameVal = (a, b) => {
  if (a === b) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameVal(x, b[i]))
  const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined)
  return ka.length === kb.length && ka.every(k => kb.includes(k) && sameVal(a[k], b[k]))
}

export function serializePlaygrounds(playgrounds) {
  if (!Array.isArray(playgrounds) || !playgrounds.length) return ''
  const writeOne = (pg, summaryLevel) => {
    const out = []
    const titleSrc = prettyInline(pg.title)
    if (!oneLine(titleSrc)) throw new Error(`playground ${pg.id} title must be one line with no surrounding spaces`)
    out.push(`# ${titleSrc}`)
    out.push(`id: ${pg.id}`)
    if (pg.unit) out.push(`unit: ${pg.unit}`)
    if (summaryLevel >= 2) {
      out.push('summary:', ...rawFence(pg.summary))
    } else {
      const [head, ...more] = prettyHtml(pg.summary).split('\n')
      if (oneLine(head) && !FENCE_OPEN.test(head)) out.push(`summary: ${head}`, ...more)
      else out.push('summary:', head, ...more)
    }
    const specCopy = JSON.parse(JSON.stringify(pg.spec ?? {}))
    const script = specCopy.kind === 'custom' && typeof specCopy.script === 'string' ? specCopy.script : ''
    if ('script' in specCopy) delete specCopy.script
    mapPlaygroundHtml(specCopy, s => prettyInline(s))
    const parts = [JSON.stringify(specCopy, null, 2)]
    const svg = typeof pg.svg === 'string' ? pg.svg.trim() : ''
    if (svg || script) parts.push(svg)
    if (script) parts.push(script.trim())
    const bodyLines = parts.join('\n---\n').split('\n')
    const ticks = fenceTicks(bodyLines)
    out.push('', `${ticks}playground`, ...bodyLines, ticks)
    return out.join('\n')
  }
  const chunks = playgrounds.map(pg => {
    for (let lv = 0; lv <= 2; lv += 2) {
      const text = writeOne(pg, lv) + '\n'
      const [back] = parsePlaygroundsFile(text)
      if (back && !back.problems.length && sameVal(back.playground, pg)) return text
    }
    throw new Error(`cannot write playground "${pg.id}" in the playgrounds.md format`)
  })
  return chunks.join('\n')
}

const rel = p => { const r = relative(process.cwd(), p) || '.'; return r.startsWith('..') ? p : r }

const LOCALE_COURSE_KEYS = new Set(['title', 'logoHtml', 'heading', 'subtitle', 'units', 'ui'])
const LOCALE_UNIT_KEYS = new Set(['title', 'blurb'])
const DEFAULT_AUTONYMS = {
  en: 'English',
  id: 'Bahasa Indonesia',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
  ar: 'العربية',
  hi: 'हिन्दी',
  vi: 'Tiếng Việt',
  ms: 'Bahasa Melayu',
  nl: 'Nederlands',
  it: 'Italiano',
  tr: 'Türkçe',
  pl: 'Polski',
  ru: 'Русский',
  th: 'ไทย',
}

function defaultAutonym(code) {
  const low = String(code ?? '').trim().toLowerCase()
  if (DEFAULT_AUTONYMS[low]) return DEFAULT_AUTONYMS[low]
  if (DEFAULT_AUTONYMS[primarySubtag(low)]) return DEFAULT_AUTONYMS[primarySubtag(low)]
  try {
    const name = new Intl.DisplayNames([low], { type: 'language' }).of(low)
    if (name) return name[0].toUpperCase() + name.slice(1)
  } catch {}
  return low.toUpperCase()
}

function readCourse(dir) {
  const file = join(dir, 'course.json')
  const fatal = msg => ({ fatal: `${rel(file)}: ${msg}` })
  if (!existsSync(file)) return fatal(`missing; create the course with: node lessons.mjs init ${dir}`)
  let json
  try { json = JSON.parse(readFileSync(file, 'utf8')) } catch (e) { return fatal(`not valid JSON: ${e.message}`) }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return fatal('must be a JSON object')
  const { units, languages = [], repo, i18n, ...COURSE } = json
  const problems = []
  const at = msg => problems.push(`${rel(file)}: ${msg}`)
  if (!Array.isArray(units) || !units.length) return fatal('needs "units": [{ "id", "title", "blurb", "color", "dark", "lessons": [lesson ids] }]')
  if (!Array.isArray(languages) || !languages.every(l => typeof l === 'string' && /^[a-z0-9][\w-]*$/i.test(l))) at('"languages" must be a list of highlight.js language names, such as ["haskell"]')
  if (repo !== undefined && repo !== null && (typeof repo !== 'string' || !repo.trim())) at(`"repo" ${REPO_RULE}`)
  units.forEach((u, ui) => {
    if (!Array.isArray(u?.lessons) || !u.lessons.every(id => typeof id === 'string' && LESSON_ID.test(id)))
      at(`unit ${ui + 1} (${u?.id ?? '?'}): "lessons" must list lesson ids, such as "u1l1"`)
  })
  const { config: i18nConfig, problems: i18nProblems } = normalizeI18nConfig(i18n)
  for (const p of i18nProblems) at(p)
  return {
    file, COURSE, repo, i18nConfig, hasRawI18n: i18n !== undefined,
    units: units.map(u => ({ ...u, lessons: Array.isArray(u?.lessons) ? u.lessons.filter(id => typeof id === 'string') : [] })),
    languages: Array.isArray(languages) ? languages.filter(l => typeof l === 'string') : [],
    problems,
  }
}

// Every lesson in lessons/*.md, in file order, and the first lesson with each
// id. A lesson's `where` is its id line, or its file when the file names it.
function readLessons(dir) {
  const lessonDir = join(dir, 'lessons'), all = [], byId = new Map()
  const names = existsSync(lessonDir) ? readdirSync(lessonDir).filter(f => f.endsWith('.md')).sort() : []
  for (const name of names) {
    const file = join(lessonDir, name)
    for (const L of parseLessonFile(readFileSync(file, 'utf8'), name.slice(0, -3))) {
      L.file = file
      L.where = L.lines.fields.id ? `${rel(file)}:${L.lines.fields.id}` : rel(file)
      all.push(L)
      if (L.id === undefined) continue
      const first = byId.get(L.id)
      if (first) L.problems.push({ line: L.lines.fields.id ?? L.lines.title, msg: `id "${L.id}" is also the id of the lesson at ${first.where}; give each lesson its own id` })
      else byId.set(L.id, L)
    }
  }
  return { all, byId }
}

function locate(p, { course, lessons, unitsData, sylFile, playgrounds, pgFile }) {
  if (p.syllabus) return `${rel(sylFile)}${p.syllabus.line ? `:${p.syllabus.line}` : ''}: ${p.msg}`
  if (p.playground !== undefined) {
    const pg = playgrounds?.get(p.playground)
    const line = pg ? (p.field === 'spec' ? pg.lines.spec : pg.lines.fields[p.field] ?? pg.lines.title) : undefined
    return `${rel(pgFile)}${line ? `:${line}` : ''}: playground ${p.playground}: ${p.msg}`
  }
  if (p.lesson !== undefined && lessons.has(p.lesson)) {
    const L = lessons.get(p.lesson), f = rel(L.file)
    if (p.card === undefined) return `${f}:${L.lines.fields[p.field] ?? L.lines.title}: ${p.msg}`
    const cl = L.lines.cards[p.card]
    let line = cl.fields[p.field === 'wrong' && !cl.fields.wrong ? 'o' : p.field] ?? cl.line
    if (p.find) {
      const src = readFileSync(L.file, 'utf8').split('\n'), end = L.lines.cards[p.card + 1]?.line ?? L.end + 1
      const k = src.slice(line - 1, end - 1).findIndex(s => s.replace(/[«»]/g, '').includes(p.find.trim()))
      if (k >= 0) line += k
    }
    return `${f}:${line}: ${p.t} card ${p.card + 1}: ${p.msg}`
  }
  if (p.unit !== undefined) return `${rel(course.file)}: unit ${p.unit + 1} (${unitsData[p.unit]?.id ?? '?'}): ${p.msg}`
  return `${rel(course.file)}: ${p.scope && p.scope !== 'COURSE' ? `${p.scope}: ` : ''}${p.msg}`
}

function readSecondaryLocale(dir, code, { course, rootLessons, rootData, listed, only, unitIdx, lessonIds, rootHasPg, opts }) {
  const locDir = join(dir, 'locales', code)
  const locCourseFile = join(locDir, 'course.json')
  const problems = []
  const atCourse = msg => problems.push(`${rel(locCourseFile)}: [locale ${code}] ${msg}`)
  let locJson = null
  if (!existsSync(locCourseFile)) {
    atCourse(`missing; run: node lessons.mjs i18n-init ${dir} ${code}`)
  } else {
    try { locJson = JSON.parse(readFileSync(locCourseFile, 'utf8')) }
    catch (e) { atCourse(`not valid JSON: ${e.message}`) }
    if (locJson !== null && !isPlainObj(locJson)) {
      atCourse('must be a JSON object')
      locJson = null
    }
  }
  const unitMetaMap = new Map()
  let resolvedUi = null
  if (locJson) {
    for (const k of Object.keys(locJson)) {
      if (!LOCALE_COURSE_KEYS.has(k)) {
        atCourse(`"${k}" belongs only in root course.json; locales/${code}/course.json allows only title, logoHtml, heading, subtitle, units, ui`)
      }
    }
    for (const k of ['title', 'logoHtml', 'heading', 'subtitle']) {
      if (typeof locJson[k] !== 'string' || !locJson[k].trim()) atCourse(`missing ${k}`)
    }
    if (!isPlainObj(locJson.units)) {
      atCourse('"units" must be an object mapping unit ids to { title, blurb }')
    } else {
      const rootUnitIds = new Set(course.units.map(u => u.id))
      for (const uid of Object.keys(locJson.units)) {
        if (!rootUnitIds.has(uid)) atCourse(`units["${uid}"] matches no unit id in root course.json`)
      }
      for (const u of course.units) {
        const lu = locJson.units[u.id]
        if (!isPlainObj(lu)) { atCourse(`units["${u.id}"] must be { title, blurb }`); continue }
        for (const k of Object.keys(lu)) {
          if (!LOCALE_UNIT_KEYS.has(k)) atCourse(`units["${u.id}"].${k} belongs only in root course.json; localized units allow only title and blurb`)
        }
        for (const k of ['title', 'blurb']) {
          if (typeof lu[k] !== 'string' || !lu[k].trim()) atCourse(`units["${u.id}"] is missing ${k}`)
        }
        unitMetaMap.set(u.id, { title: lu.title, blurb: lu.blurb })
      }
    }
    const uiRes = resolveUiPack(code, locJson.ui ?? {})
    for (const p of uiRes.problems) atCourse(p)
    resolvedUi = uiRes.ui
  }

  const disk = readLessons(locDir)
  const locLessons = new Map(lessonIds.filter(id => disk.byId.has(id)).map(id => [id, disk.byId.get(id)]))
  course.units.forEach((u, ui) => {
    for (const id of u.lessons) {
      if ((!only || unitIdx.includes(ui) || only.includes(id)) && !locLessons.has(id)) {
        problems.push(`${rel(locCourseFile)}: [locale ${code}] unit ${ui + 1} (${u.id}) lists "${id}", but no lesson in locales/${code}/lessons/ has that id`)
      }
    }
  })
  const files = new Set(disk.all.filter(L => locLessons.has(L.id)).map(L => L.file))
  for (const L of disk.all) {
    if (only && !(L.id === undefined ? files.has(L.file) : lessonIds.includes(L.id))) continue
    if (!only && L.id !== undefined && !listed.includes(L.id)) {
      problems.push(`${L.where}: [locale ${code}] not listed in root course.json`)
    }
    if (L.lines.fields.covers !== undefined || L.covers.length) {
      problems.push(`${rel(L.file)}:${L.lines.fields.covers ?? L.lines.title}: [locale ${code}] secondary locale lessons must not set covers:; syllabus coverage belongs in the root lessons`)
    }
    for (const p of L.problems) problems.push(`${rel(L.file)}:${p.line}: [locale ${code}] ${p.msg}`)
    const rootL = L.id !== undefined ? rootLessons.get(L.id) : null
    if (rootL && L.terms.length !== rootL.terms.length) {
      problems.push(`${rel(L.file)}:${L.lines.fields.terms ?? L.lines.title}: [locale ${code}] has ${L.terms.length} glossary term(s), but default locale lesson "${L.id}" has ${rootL.terms.length}`)
    }
  }

  const locUnitsData = course.units.map(u => {
    const meta = unitMetaMap.get(u.id) ?? {}
    return {
      id: u.id,
      title: meta.title,
      blurb: meta.blurb,
      color: u.color,
      dark: u.dark,
      lessons: u.lessons.filter(id => locLessons.has(id)).map(id => locLessons.get(id).lesson),
    }
  })
  const locGlossary = new Map(), locTermLessons = new Map()
  for (const id of listed) {
    for (const [k, m] of locLessons.get(id)?.terms ?? []) {
      const low = k.toLowerCase()
      if (!locGlossary.has(low)) {
        locGlossary.set(low, [k, m])
        locTermLessons.set(low, id)
      }
    }
  }

  const locPgFile = join(locDir, 'playgrounds.md')
  const locHasPg = existsSync(locPgFile)
  let pgParsed = []
  if (!only) {
    if (rootHasPg && !locHasPg) problems.push(`${rel(locPgFile)}: [locale ${code}] missing; root has playgrounds.md so locale "${code}" needs its own playgrounds.md`)
    else if (!rootHasPg && locHasPg) problems.push(`${rel(locPgFile)}: [locale ${code}] unexpected; root has no playgrounds.md`)
    else if (locHasPg) pgParsed = parsePlaygroundsFile(readFileSync(locPgFile, 'utf8'))
  }
  const playgroundsMap = new Map()
  for (const entry of pgParsed) {
    for (const p of entry.problems) problems.push(`${rel(locPgFile)}:${p.line}: [locale ${code}] ${p.msg}`)
    if (entry.id !== undefined && !playgroundsMap.has(entry.id)) playgroundsMap.set(entry.id, entry)
  }
  const playgroundsData = pgParsed.map(e => e.playground).filter(p => p && p.spec)
  const locCourseObj = locJson
    ? { title: locJson.title, logoHtml: locJson.logoHtml, heading: locJson.heading, subtitle: locJson.subtitle }
    : {}
  const locBundle = {
    COURSE: { ...course.COURSE, ...locCourseObj },
    UNITS: locUnitsData,
    GLOSSARY: [...locGlossary.values()],
    PLAYGROUNDS: playgroundsData,
  }
  const locCtx = { course: { file: locCourseFile }, lessons: locLessons, unitsData: locUnitsData, sylFile: join(dir, 'syllabus.md'), playgrounds: playgroundsMap, pgFile: locPgFile }
  const found = only
    ? [
        ...unitIdx.flatMap(i => validateUnit(locUnitsData[i], i, opts)),
        ...lessonIds.filter(id => !unitIdx.some(i => course.units[i].lessons.includes(id))).flatMap(id => validateLesson(locLessons.get(id)?.lesson, opts)),
      ].map(p => ({ ...p, locale: code, msg: `[locale ${code}] ${p.msg}` }))
    : validateCourse(locBundle, opts).map(p => ({ ...p, locale: code, msg: `[locale ${code}] ${p.msg}` }))
  const parity = only
    ? lessonIds.filter(id => rootLessons.has(id) && locLessons.has(id)).flatMap(id => validateLessonParity(rootLessons.get(id).lesson, locLessons.get(id).lesson, code))
    : validateLocaleParity(rootData, locBundle, code)
  const reported = p => p.shown || (p.card !== undefined && locLessons.get(p.lesson)?.lines.cards[p.card]?.failed?.has(p.field))
  for (const p of [...found, ...parity]) {
    if (!reported(p)) problems.push(locate(p, locCtx))
  }
  const cov = only ? null : analyzeGlossaryCoverage({ ...locBundle, TERM_LESSONS: locTermLessons })
  const warnings = cov ? cov.warnings.map(w => locate({ ...w, msg: `[locale ${code}] ${w.msg}` }, locCtx)) : []
  const cards = [...locLessons.values()].reduce((n, L) => n + L.lesson.cards.length, 0)
  return {
    problems,
    warnings,
    coverage: cov?.stats ?? null,
    resolvedUi,
    content: {
      course: locCourseObj,
      units: locUnitsData,
      glossary: locBundle.GLOSSARY,
      playgrounds: playgroundsData,
    },
    counts: { units: locUnitsData.length, lessons: locLessons.size, cards, playgrounds: playgroundsData.length },
  }
}

// Everything `check` and `build` validate. With `only`, just those lessons
// and units, and no course-wide rules. With `locale`, focuses on one locale.
function checkFolder(dir, { only, repo, locale } = {}) {
  const course = readCourse(dir)
  if (course.fatal) return { problems: [course.fatal] }
  const problems = [...course.problems]
  const targetLocale = locale ? locale.trim().toLowerCase() : null
  if (targetLocale) {
    if (!course.i18nConfig) {
      problems.push(`${rel(course.file)}: --locale "${targetLocale}" given, but course.json has no "i18n" config`)
      return { problems }
    }
    if (!course.i18nConfig.locales.some(l => l.code === targetLocale)) {
      problems.push(`${rel(course.file)}: unknown locale "${targetLocale}"; configured locales are ${course.i18nConfig.locales.map(l => l.code).join(', ')}`)
      return { problems }
    }
  }
  const checkRootOnly = !targetLocale || targetLocale === course.i18nConfig?.defaultLocale
  const listed = course.units.flatMap(u => u.lessons)
  const disk = readLessons(dir)
  let unitIdx = course.units.map((_, i) => i), lessonIds = listed
  if (only) {
    for (const id of only) if (!course.units.some(u => u.id === id) && !listed.includes(id) && !disk.byId.has(id)) problems.push(`${rel(course.file)}: no unit or lesson "${id}", and no lesson in lessons/ has that id`)
    unitIdx = unitIdx.filter(i => only.includes(course.units[i].id))
    lessonIds = [...new Set([...unitIdx.flatMap(i => course.units[i].lessons), ...only.filter(id => listed.includes(id) || disk.byId.has(id))])]
  }
  const lessons = new Map(lessonIds.filter(id => disk.byId.has(id)).map(id => [id, disk.byId.get(id)]))
  if (checkRootOnly) {
    course.units.forEach((u, ui) => {
      for (const id of u.lessons) if ((!only || unitIdx.includes(ui) || only.includes(id)) && !lessons.has(id)) problems.push(`${rel(course.file)}: unit ${ui + 1} (${u.id}) lists "${id}", but no lesson in lessons/ has that id; write it under "# <title>" with the line "id: ${id}"`)
    })
    // A check of some lessons also reports a lesson with no id in their files,
    // since it may be the one a writer meant to give that id.
    const files = new Set(disk.all.filter(L => lessons.has(L.id)).map(L => L.file))
    for (const L of disk.all) {
      if (only && !(L.id === undefined ? files.has(L.file) : lessonIds.includes(L.id))) continue
      if (!only && L.id !== undefined && !listed.includes(L.id)) problems.push(`${L.where}: not listed in course.json; add "${L.id}" to a unit's lessons, or delete ${L.lines.fields.id ? 'the lesson' : 'the file'}`)
      for (const p of L.problems) problems.push(`${rel(L.file)}:${p.line}: ${p.msg}`)
    }
  }

  const unitsData = course.units.map(u => ({ ...u, lessons: u.lessons.filter(id => lessons.has(id)).map(id => lessons.get(id).lesson) }))
  const glossary = new Map(), termLessons = new Map()
  for (const id of listed) {
    for (const [k, m] of lessons.get(id)?.terms ?? []) {
      const low = k.toLowerCase()
      if (!glossary.has(low)) {
        glossary.set(low, [k, m])
        termLessons.set(low, id)
      }
    }
  }
  const pgFile = join(dir, 'playgrounds.md')
  const rootHasPg = existsSync(pgFile)
  const pgParsed = !only && rootHasPg ? parsePlaygroundsFile(readFileSync(pgFile, 'utf8')) : []
  const playgroundsMap = new Map()
  for (const entry of pgParsed) {
    if (checkRootOnly) for (const p of entry.problems) problems.push(`${rel(pgFile)}:${p.line}: ${p.msg}`)
    if (entry.id !== undefined && !playgroundsMap.has(entry.id)) playgroundsMap.set(entry.id, entry)
  }
  const playgroundsData = pgParsed.map(e => e.playground).filter(p => p && p.spec)
  const data = { COURSE: course.COURSE, UNITS: unitsData, GLOSSARY: [...glossary.values()], PLAYGROUNDS: playgroundsData, I18N: null }
  const ctx = { course, lessons, unitsData, sylFile: join(dir, 'syllabus.md'), playgrounds: playgroundsMap, pgFile }
  const opts = { languages: course.languages }
  const found = checkRootOnly
    ? (only
      ? [...unitIdx.flatMap(i => validateUnit(unitsData[i], i, opts)),
        ...lessonIds.filter(id => !unitIdx.some(i => course.units[i].lessons.includes(id))).flatMap(id => validateLesson(lessons.get(id)?.lesson, opts))]
      : validateCourse(data, opts))
    : []

  // The repo whose top-level directories and contributing guide the syllabus must name:
  // --repo, else course.json's "repo". A check of some lessons names none.
  let repoDir = !only && checkRootOnly && repo, repoSrc = `--repo ${repo}`
  if (!repo && !only && checkRootOnly) {
    if (course.repo === undefined) problems.push(`${rel(course.file)}: missing "repo"; set it to ${REPO_RULE}`)
    else if (typeof course.repo === 'string' && course.repo.trim()) { repoDir = resolve(dir, course.repo); repoSrc = `${rel(course.file)}: "repo" ${course.repo}` }
  }

  let syllabus = null, rows = [], ids = new Map()
  if (checkRootOnly) {
    if (!existsSync(ctx.sylFile)) problems.push(`${rel(ctx.sylFile)}: missing; write the | Area | Sources | Lessons | table (see SKILL.md)`)
    else {
      syllabus = readFileSync(ctx.sylFile, 'utf8')
      const parsed = parseSyllabus(syllabus)
      rows = parsed.rows
      if (!only) found.push(...parsed.problems)
      const inOrder = (only ? lessonIds : listed).filter(id => lessons.has(id)).map(id => ({ id, covers: lessons.get(id).covers }))
      const covers = checkCovers(rows, inOrder, { full: !only })
      ids = covers.ids
      found.push(...covers.problems)
      if (repoDir) {
        try { found.push(...checkRepoCoverage(rows, trackedFiles(repoDir), basename(resolve(repoDir)))) }
        catch (e) { problems.push(`${repoSrc}: cannot list tracked files in ${rel(resolve(repoDir))}: ${e.message.split('\n')[0]}`) }
      }
    }
    const reported = p => p.shown || (p.card !== undefined && lessons.get(p.lesson)?.lines.cards[p.card]?.failed?.has(p.field))
    problems.push(...found.filter(p => !reported(p)).map(p => locate(p, ctx)))
  }

  const allWarnings = []
  let coverage = null
  if (!only && checkRootOnly) {
    const cov = analyzeGlossaryCoverage({ ...data, TERM_LESSONS: termLessons })
    coverage = cov.stats
    allWarnings.push(...cov.warnings.map(w => locate(w, ctx)))
  }

  let focusedCounts = null
  if (course.i18nConfig) {
    const defCode = course.i18nConfig.defaultLocale
    const defDir = join(dir, 'locales', defCode)
    if (existsSync(defDir)) {
      problems.push(`${rel(defDir)}: default locale "${defCode}" lives at the course root; remove locales/${defCode}/`)
    }
    const uiMap = {}
    const defUiRes = resolveUiPack(defCode, course.i18nConfig.ui ?? {})
    if (!findBuiltInUiPack(defCode) || JSON.stringify(defUiRes.ui) !== JSON.stringify(UI_EN)) uiMap[defCode] = defUiRes.ui
    const contentMap = {}
    const secondaryLocales = course.i18nConfig.locales.filter(l => l.code !== defCode)
    const runSecondaries = targetLocale
      ? secondaryLocales.filter(l => l.code === targetLocale)
      : (only ? [] : secondaryLocales)
    for (const loc of runSecondaries) {
      const r = readSecondaryLocale(dir, loc.code, {
        course, rootLessons: lessons, rootData: data, listed, only, unitIdx, lessonIds, rootHasPg, opts,
      })
      problems.push(...r.problems)
      allWarnings.push(...r.warnings)
      if (r.resolvedUi && (!findBuiltInUiPack(loc.code) || JSON.stringify(r.resolvedUi) !== JSON.stringify(UI_EN))) uiMap[loc.code] = r.resolvedUi
      contentMap[loc.code] = r.content
      if (targetLocale === loc.code) {
        focusedCounts = { ...r.counts, rows: rows.length }
        coverage = r.coverage
      }
    }
    if (!targetLocale && !only) {
      data.I18N = {
        defaultLocale: defCode,
        locales: course.i18nConfig.locales,
        ui: uiMap,
        content: contentMap,
      }
    }
  }

  const cards = [...lessons.values()].reduce((n, L) => n + L.lesson.cards.length, 0)
  const localesList = course.i18nConfig ? course.i18nConfig.locales.map(l => l.code) : null
  return {
    problems, data, course, syllabus, rows, ids,
    counts: focusedCounts ?? {
      units: unitsData.length, lessons: lessons.size, cards, rows: rows.length, playgrounds: playgroundsData.length,
      ...(localesList ? { locales: localesList } : {}),
    },
    coverage,
    warnings: allWarnings,
  }
}

const js = v => JSON.stringify(v, null, 1).replace(/<(\/script|!--)/gi, '\\u003c$1')
function buildPage(data, languages) {
  const template = readFileSync(TEMPLATE, 'utf8')
  const i18nLine = data.I18N ? `\nconst I18N = ${js(data.I18N)};\n` : ''
  const block = '/* ===== COURSE CONTENT: built by lessons.mjs from course.json and lessons/; edit those, then build again ===== */\n'
    + `const COURSE = ${js(data.COURSE)};\n\nconst UNITS = ${js(data.UNITS)};\n\nconst GLOSSARY = ${js(data.GLOSSARY)};\n\nconst PLAYGROUNDS = ${js(data.PLAYGROUNDS ?? [])};\n${i18nLine}`
  let out = template
    .replace(/\/\* ===== COURSE CONTENT[\s\S]*?(?=\/\* ===== END COURSE CONTENT ===== \*\/)/, () => block)
    .replace(/<script src="[^"]*\/highlight\.min\.js"[^>]*><\/script>/, tag => [tag, ...languages.map(n => `<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/languages/${n}.min.js"></script>`)].join('\n'))
  if (data.I18N) {
    const def = data.I18N.locales?.find(l => l.code === data.I18N.defaultLocale)
    if (def) out = out.replace(/<html lang="en">/, `<html lang="${escAttr(def.code)}" dir="${escAttr(def.dir || 'ltr')}">`)
  }
  return out
}

function fillSyllabus(text, rows, ids) {
  const lines = text.split('\n')
  for (const r of rows) {
    if (r.skip) continue
    const cells = [...r.cells]
    cells[2] = ids.get(r).join(', ')
    lines[r.line - 1] = `${lines[r.line - 1].match(/^\s*/)[0]}| ${cells.join(' | ')} |`
  }
  return lines.join('\n')
}

function build(dir, { repo, write }) {
  const r = checkFolder(dir, { repo })
  if (r.problems.length) return r
  const html = buildPage(r.data, r.course.languages)
  const syllabus = fillSyllabus(r.syllabus, r.rows, r.ids)
  let page
  try { page = checkPage(html, syllabus) }
  catch (e) { return { problems: [`${rel(join(dir, 'index.html'))} (built): ${e.message}`] } }
  if (page.problems.length) return { problems: page.problems.map(p => `${rel(join(dir, 'index.html'))} (built): ${p}`) }
  if (write) {
    const put = (f, s) => { if (!existsSync(f) || readFileSync(f, 'utf8') !== s) writeFileSync(f, s) }
    put(join(dir, 'index.html'), html)
    put(join(dir, 'syllabus.md'), syllabus)
  }
  return { problems: [], counts: page.counts, coverage: r.coverage, warnings: r.warnings }
}


const SAMPLE_SYLLABUS = `| Area | Sources | Lessons |
|---|---|---|
| Card types | \`template.html\` | u1l1 |
| Visual patterns | \`references/visuals.md\` | u1l2 |
| Interactive visuals | \`references/visuals.md\` | u1l3 |
| Toy before real | \`references/lessons.md\` | u1l4 |
| Generated pages | \`index.html\` | skip: built by lessons.mjs from the lesson files |
`

// The git repos a new course may teach: the one holding the course folder or
// the working directory, else each repo directly inside the working directory.
function findRepos(dir) {
  const top = p => { try { return execFileSync('git', ['-C', p, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return null } }
  let at = resolve(dir)
  while (!existsSync(at)) at = dirname(at)
  const found = top(at) ?? top('.')
  if (found) return [found]
  return readdirSync('.', { withFileTypes: true })
    .filter(e => e.isDirectory() && resolve(e.name) !== resolve(dir) && existsSync(join(e.name, '.git')))
    .map(e => resolve(e.name))
}

function init(dir, from, repo) {
  if (existsSync(join(dir, 'course.json'))) throw new Error(`${rel(join(dir, 'course.json'))} already exists; edit the course there, or init a new folder`)
  if (repo && !existsSync(repo)) throw new Error(`--repo ${repo}: no such folder`)
  const repos = repo ? [resolve(repo)] : findRepos(dir)
  const page = from ?? TEMPLATE
  const sylPath = join(dirname(page), 'syllabus.md')
  const syllabus = from ? (existsSync(sylPath) ? readFileSync(sylPath, 'utf8') : '| Area | Sources | Lessons |\n|---|---|---|\n') : SAMPLE_SYLLABUS
  const { data: { COURSE, UNITS, GLOSSARY, PLAYGROUNDS = [], I18N = null }, languages } = loadPage(readFileSync(page, 'utf8'))
  const sampleKey = loadPage(readFileSync(TEMPLATE, 'utf8')).data.COURSE.storageKey
  const rows = parseSyllabus(syllabus).rows
  const lessons = UNITS.flatMap(u => u.lessons)
  const course = { ...COURSE }
  const name = basename(resolve(dir))
  if (course.storageKey === sampleKey) course.storageKey = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course'}-v1`
  if (!from) {
    const words = name.split(/[-_\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1))
    course.title = words.join(' ') || 'Course'
    course.logoHtml = words.length > 1 ? `${words.slice(0, -1).join(' ')} <span>${words.at(-1)}</span>` : `<span>${course.title}</span>`
  }
  if (languages.length) course.languages = languages
  const units = UNITS.map(({ lessons, ...u }) => ({ ...u, lessons: lessons.map(l => l.id) }))

  // Each glossary term goes to the first lesson that mentions it, never
  // earlier than the term before it, so the built glossary keeps its order.
  const terms = new Map(lessons.map(l => [l.id, []]))
  const termSlots = []
  const text = lessons.map(l => JSON.stringify([l.title, l.recap, ...l.cards.flatMap(c => Object.values(c))]).toLowerCase())
  let floor = 0
  for (const [k, m] of GLOSSARY) {
    const i = text.findIndex((t, j) => j >= floor && t.includes(String(k).toLowerCase()))
    floor = i < 0 ? floor : i
    const slotId = lessons[floor].id
    termSlots.push(slotId)
    terms.get(slotId).push([k, m])
  }
  // One file per unit, named by the unit id, as SKILL.md has writers work.
  const files = new Map(), failed = []
  for (const u of UNITS) {
    if (!LESSON_ID.test(u.id ?? '') || files.has(u.id)) { failed.push(`unit "${u.id}": its id cannot name its own lesson file`); continue }
    const texts = []
    for (const l of u.lessons) {
      if (!LESSON_ID.test(l.id ?? '')) { failed.push(`lesson "${l.id}": not a lesson id; use letters, digits, _, . and -`); continue }
      const covers = rows.filter(r => !r.skip && r.lessons.split(/[\s,]+/).includes(l.id)).map(r => r.area)
      try { texts.push(serializeLesson(l, covers, terms.get(l.id))) }
      catch (e) { failed.push(`lesson ${l.id}: ${e.message}`) }
    }
    if (texts.length) files.set(u.id, texts.join('\n'))
  }
  if (failed.length) throw new Error(`${failed.length} lesson(s) cannot be imported:\n- ${failed.join('\n- ')}`)
  const playgroundsMd = PLAYGROUNDS.length ? serializePlaygrounds(PLAYGROUNDS) : ''

  const localeOutputs = []
  if (from && I18N && isPlainObj(I18N)) {
    const defCode = I18N.defaultLocale
    const defUiOverrides = I18N.ui?.[defCode] ? diffUiOverrides(defCode, I18N.ui[defCode]) : null
    course.i18n = {
      defaultLocale: defCode,
      locales: (I18N.locales || []).map(({ code, label, short, dir: d }) => ({
        code, label, ...(short ? { short } : {}), ...(d === 'rtl' ? { dir: d } : {}),
      })),
      ...(defUiOverrides ? { ui: defUiOverrides } : {}),
    }
    for (const [code, loc] of Object.entries(I18N.content || {})) {
      if (!isPlainObj(loc)) continue
      const locUnits = Array.isArray(loc.units) ? loc.units : []
      const locTerms = new Map(lessons.map(l => [l.id, []]))
      const locGloss = Array.isArray(loc.glossary) ? loc.glossary : []
      locGloss.forEach((entry, gi) => {
        const slotId = termSlots[gi] ?? lessons.at(-1)?.id
        if (slotId && locTerms.has(slotId)) locTerms.get(slotId).push(entry)
      })
      const locFiles = new Map()
      for (const u of locUnits) {
        const texts = []
        for (const l of u.lessons || []) {
          try { texts.push(serializeLesson(l, [], locTerms.get(l.id) ?? [])) }
          catch (e) { failed.push(`[locale ${code}] lesson ${l.id}: ${e.message}`) }
        }
        if (texts.length) locFiles.set(u.id, texts.join('\n'))
      }
      const locCourse = {
        title: loc.course?.title,
        logoHtml: loc.course?.logoHtml,
        heading: loc.course?.heading,
        subtitle: loc.course?.subtitle,
        units: Object.fromEntries(locUnits.map(u => [u.id, { title: u.title, blurb: u.blurb }])),
      }
      const locUiOverrides = I18N.ui?.[code] ? diffUiOverrides(code, I18N.ui[code]) : null
      if (locUiOverrides) locCourse.ui = locUiOverrides
      const locPgMd = Array.isArray(loc.playgrounds) && loc.playgrounds.length ? serializePlaygrounds(loc.playgrounds) : ''
      localeOutputs.push({ code, course: locCourse, files: locFiles, playgroundsMd: locPgMd })
    }
    if (failed.length) throw new Error(`${failed.length} lesson(s) cannot be imported:\n- ${failed.join('\n- ')}`)
  }

  // init writes a new course and never replaces a file someone wrote.
  const taken = [
    join(dir, 'syllabus.md'),
    ...(playgroundsMd ? [join(dir, 'playgrounds.md')] : []),
    ...[...files.keys()].map(id => join(dir, 'lessons', `${id}.md`)),
    ...localeOutputs.flatMap(lo => [
      join(dir, 'locales', lo.code, 'course.json'),
      ...(lo.playgroundsMd ? [join(dir, 'locales', lo.code, 'playgrounds.md')] : []),
      ...[...lo.files.keys()].map(id => join(dir, 'locales', lo.code, 'lessons', `${id}.md`)),
    ]),
  ].filter(f => existsSync(f))
  if (taken.length) throw new Error(`init would replace ${taken.map(rel).join(', ')}; move ${taken.length > 1 ? 'them' : 'it'} aside, or init a new folder`)
  mkdirSync(join(dir, 'lessons'), { recursive: true })
  // Several candidate repos leave "repo" out, so build asks for it.
  if (repos.length < 2) course.repo = repos.length ? relative(realpathSync(dir), realpathSync(repos[0])).split(sep).join('/') || '.' : null
  writeFileSync(join(dir, 'course.json'), JSON.stringify({ ...course, units }, null, 2) + '\n')
  writeFileSync(join(dir, 'syllabus.md'), syllabus)
  if (playgroundsMd) writeFileSync(join(dir, 'playgrounds.md'), playgroundsMd)
  for (const [id, text] of files) writeFileSync(join(dir, 'lessons', `${id}.md`), text)
  for (const lo of localeOutputs) {
    const locDir = join(dir, 'locales', lo.code)
    mkdirSync(join(locDir, 'lessons'), { recursive: true })
    writeFileSync(join(locDir, 'course.json'), JSON.stringify(lo.course, null, 2) + '\n')
    if (lo.playgroundsMd) writeFileSync(join(locDir, 'playgrounds.md'), lo.playgroundsMd)
    for (const [id, text] of lo.files) writeFileSync(join(locDir, 'lessons', `${id}.md`), text)
  }
  return { lessons: lessons.length, files: files.size, playgrounds: PLAYGROUNDS.length, locales: localeOutputs.map(l => l.code), syllabus: !from || existsSync(sylPath), repo: course.repo, repos }
}

function i18nInit(dir, rawLocale, { defaultLocale: rawDefault, label, short, dir: textDir } = {}) {
  const courseFile = join(dir, 'course.json')
  if (!existsSync(courseFile)) throw new Error(`${rel(courseFile)}: missing; create the course first with: node lessons.mjs init ${dir}`)
  let json
  try { json = JSON.parse(readFileSync(courseFile, 'utf8')) } catch (e) { throw new Error(`${rel(courseFile)}: not valid JSON: ${e.message}`) }
  if (!isPlainObj(json) || !Array.isArray(json.units) || !json.units.length) {
    throw new Error(`${rel(courseFile)}: invalid course.json (missing units)`)
  }
  const code = String(rawLocale ?? '').trim().toLowerCase()
  const existingI18n = json.i18n
  if (rawDefault && existingI18n?.defaultLocale && String(existingI18n.defaultLocale).trim().toLowerCase() !== String(rawDefault).trim().toLowerCase()) {
    throw new Error(`${rel(courseFile)}: defaultLocale is already "${existingI18n.defaultLocale}"; remove --default or update course.json directly`)
  }
  const defCode = existingI18n?.defaultLocale
    ? String(existingI18n.defaultLocale).trim().toLowerCase()
    : rawDefault ? String(rawDefault).trim().toLowerCase() : 'en'
  if (code === defCode) {
    throw new Error(`locale "${code}" is already the default locale at the course root`)
  }
  const newEntry = {
    code,
    label: label ? label.trim() : defaultAutonym(code),
    short: short ? short.trim().toUpperCase() : primarySubtag(code).toUpperCase().slice(0, 4),
    ...(textDir ? { dir: textDir } : RTL_LOCALES.has(primarySubtag(code)) ? { dir: 'rtl' } : {}),
  }
  const nextLocales = existingI18n && Array.isArray(existingI18n.locales)
    ? [...existingI18n.locales]
    : [{ code: defCode, label: defaultAutonym(defCode), short: primarySubtag(defCode).toUpperCase().slice(0, 4), ...(RTL_LOCALES.has(primarySubtag(defCode)) ? { dir: 'rtl' } : {}) }]
  const alreadyIdx = nextLocales.findIndex(l => String(l?.code ?? '').trim().toLowerCase() === code)
  if (alreadyIdx >= 0) {
    if (label || short || textDir) nextLocales[alreadyIdx] = { ...nextLocales[alreadyIdx], ...newEntry }
  } else {
    nextLocales.push(newEntry)
  }
  const seededDefaultUi = !findBuiltInUiPack(defCode) && !isPlainObj(existingI18n?.ui)
  const candidateI18n = {
    ...(isPlainObj(existingI18n) ? existingI18n : {}),
    defaultLocale: defCode,
    locales: nextLocales,
    ...(seededDefaultUi ? { ui: { ...UI_EN } } : {}),
  }
  const { problems: cfgProblems } = normalizeI18nConfig(candidateI18n)
  if (cfgProblems.length) throw new Error(`invalid locale config:\n- ${cfgProblems.join('\n- ')}`)

  const disk = readLessons(dir)
  const files = new Map(), failed = []
  let lessonCount = 0
  for (const u of json.units) {
    if (!LESSON_ID.test(u.id ?? '') || files.has(u.id)) { failed.push(`unit "${u.id}": invalid or duplicate unit id`); continue }
    const texts = []
    for (const lid of u.lessons || []) {
      const L = disk.byId.get(lid)
      if (!L) { failed.push(`lesson "${lid}" listed in unit "${u.id}" was not found in lessons/`); continue }
      lessonCount++
      try { texts.push(serializeLesson(L.lesson, [], L.terms)) }
      catch (e) { failed.push(`lesson ${lid}: ${e.message}`) }
    }
    if (texts.length) files.set(u.id, texts.join('\n'))
  }
  if (failed.length) throw new Error(`cannot scaffold locale "${code}":\n- ${failed.join('\n- ')}`)

  const rootPgFile = join(dir, 'playgrounds.md')
  let playgroundsMd = ''
  if (existsSync(rootPgFile)) {
    const parsed = parsePlaygroundsFile(readFileSync(rootPgFile, 'utf8'))
    const pgProbs = parsed.flatMap(e => e.problems.map(p => `${rel(rootPgFile)}:${p.line}: ${p.msg}`))
    if (pgProbs.length) throw new Error(`cannot scaffold playgrounds.md:\n- ${pgProbs.join('\n- ')}`)
    playgroundsMd = serializePlaygrounds(parsed.map(e => e.playground))
  }

  const locDir = join(dir, 'locales', code)
  const taken = [
    join(locDir, 'course.json'),
    ...(playgroundsMd ? [join(locDir, 'playgrounds.md')] : []),
    ...[...files.keys()].map(id => join(locDir, 'lessons', `${id}.md`)),
  ].filter(f => existsSync(f))
  if (taken.length) throw new Error(`i18n-init would replace ${taken.map(rel).join(', ')}; move ${taken.length > 1 ? 'them' : 'it'} aside first`)

  const locCourse = {
    title: json.title,
    logoHtml: json.logoHtml,
    heading: json.heading,
    subtitle: json.subtitle,
    units: Object.fromEntries(json.units.map(u => [u.id, { title: u.title, blurb: u.blurb }])),
  }
  const hasBuiltIn = !!findBuiltInUiPack(code)
  if (!hasBuiltIn) locCourse.ui = { ...UI_EN }

  const { units, ...restJson } = json
  const updatedRoot = { ...restJson, i18n: candidateI18n, units }

  mkdirSync(join(locDir, 'lessons'), { recursive: true })
  writeFileSync(join(locDir, 'course.json'), JSON.stringify(locCourse, null, 2) + '\n')
  if (playgroundsMd) writeFileSync(join(locDir, 'playgrounds.md'), playgroundsMd)
  for (const [id, text] of files) writeFileSync(join(locDir, 'lessons', `${id}.md`), text)
  writeFileSync(courseFile, JSON.stringify(updatedRoot, null, 2) + '\n')
  return { code, defaultLocale: defCode, locDir, lessons: lessonCount, files: files.size, hasPlaygrounds: !!playgroundsMd, hasBuiltIn, seededDefaultUi }
}


function main(argv) {
  const args = [...argv]
  const flag = name => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args.splice(i, 2)[1]; if (!v) usage(); return v }
  const usage = () => { console.error(USAGE); process.exit(2) }
  const cmd = args.shift()
  const repo = flag('--repo'), from = flag('--from'), locale = flag('--locale')
  const defaultLocale = flag('--default'), label = flag('--label'), short = flag('--short'), textDir = flag('--dir')
  const [dir, ...ids] = args
  const isI18nInit = cmd === 'i18n-init'
  if (!dir || !['init', 'i18n-init', 'check', 'build', 'selfcheck'].includes(cmd)) usage()
  if (isI18nInit && (ids.length !== 1 || repo || from || locale)) usage()
  if (!isI18nInit && (defaultLocale || label || short || textDir)) usage()
  if (!isI18nInit && cmd !== 'check' && ids.length) usage()
  if (from && cmd !== 'init') usage()
  if (locale && cmd !== 'check') usage()
  const fail = problems => { console.error(`${problems.length} problem(s):\n${problems.join('\n')}`); process.exit(1) }
  if (cmd === 'i18n-init') {
    try {
      const r = i18nInit(dir, ids[0], { defaultLocale, label, short, dir: textDir })
      console.log(`OK: scaffolded locale "${r.code}" in ${rel(r.locDir)} (${r.lessons} lesson(s) in ${r.files} unit file(s)${r.hasPlaygrounds ? ', plus playgrounds.md' : ''})`)
      if (!r.hasBuiltIn) console.log(`Locale "${r.code}" has no built-in UI pack; translate the "ui" keys in ${rel(join(r.locDir, 'course.json'))}.`)
      if (r.seededDefaultUi) console.log(`Default locale "${r.defaultLocale}" has no built-in UI pack; translate the "i18n.ui" keys in ${rel(join(dir, 'course.json'))}.`)
    } catch (e) { console.error(e.message); process.exit(1) }
    return
  }
  if (cmd === 'init') {
    try {
      const r = init(dir, from, repo)
      console.log(`OK: wrote ${rel(join(dir, 'course.json'))}, ${rel(join(dir, 'syllabus.md'))}${r.playgrounds ? `, ${rel(join(dir, 'playgrounds.md'))}` : ''} and ${r.lessons} lesson(s) in ${r.files} unit file(s) in ${rel(join(dir, 'lessons'))}${r.locales?.length ? ` (+ locales: ${r.locales.join(', ')})` : ''}`)
      console.log(r.repo ? `course.json "repo": "${r.repo}". Build fails on each tracked top-level directory of that repo missing from the syllabus Sources. Set "repo" to null if the course does not teach that repo.`
        : r.repo === null ? 'course.json "repo": null, as no git repo is here. For a codebase course, set "repo" to the repo\'s folder, relative to the course folder.'
          : `course.json has no "repo" yet, as the working directory holds several git repos (${r.repos.map(rel).join(', ')}). Set "repo" to ${REPO_RULE}; build fails until it is set.`)
      if (!r.syllabus) console.log(`No syllabus.md beside ${from}: write its rows, add a covers: line to each lesson, then build.`)
    } catch (e) { console.error(e.message); process.exit(1) }
    return
  }
  if (cmd === 'selfcheck') {
    const page = join(dir, 'index.html')
    if (!existsSync(page)) { console.error(`${rel(page)} does not exist; run build first`); process.exit(1) }
    selfcheck(page).then(({ report, resume, resumeMeta, tall, desktop, thrown }) => {
      const resumed = resumeMatches(report, resume, resumeMeta)
      console.log(`${report.trim()}\n\nAfter a reload, the map's resume card reads: ${resume}`)
      console.log(resumed ? 'Resume OK.' : 'Resume FAIL: the resume card does not name the lesson and card the report names.')
      if (tall.length) console.log(`WARN: learn card taller than a ${SCREEN.width}x${SCREEN.height}px phone screen; split it in two: ${tall.map(c => `${c.lesson} card ${c.card} (${c.px}px)`).join('; ')}`)
      if (desktop?.length) console.log(`FAIL: desktop (${DESKTOP_SCREEN.width}x${DESKTOP_SCREEN.height}) UI issues:\n${desktop.join('\n')}`)
      if (thrown.length) console.log(`FAIL: the page threw while it played:\n${thrown.join('\n')}`)
      process.exit(report.startsWith('Self-check PASS') && resumed && !desktop?.length && !thrown.length ? 0 : 1)
    }, e => {
      if (e instanceof NoBrowser) console.error(`selfcheck could not run: ${e.message}. Open ${rel(page)}#selfcheck in a browser 400px wide instead (SKILL.md, Build).`)
      else console.error(`Self-check FAIL: ${e.message}`)
      process.exit(e instanceof NoBrowser ? 3 : 1)
    })
    return
  }
  if (cmd === 'check' && (ids.length || locale)) {
    const r = checkFolder(dir, { only: ids.length ? ids : undefined, repo, locale })
    if (r.problems.length) fail(r.problems)
    const scopeNote = [locale ? `locale ${locale}` : '', ids.length ? ids.join(', ') : ''].filter(Boolean).join('; ')
    console.log(`OK: ${r.counts.lessons} lessons, ${r.counts.cards} cards (${scopeNote})`)
    if (r.coverage) console.log(formatGlossaryStats(r.coverage))
    for (const w of r.warnings ?? []) console.log(`WARN: ${w}`)
    return
  }
  const r = build(dir, { repo, write: cmd === 'build' })
  if (r.problems.length) fail(r.problems)
  console.log(`OK: ${summary(r.counts)}${cmd === 'build' ? `; wrote ${rel(join(dir, 'index.html'))}` : ''}`)
  if (r.coverage) console.log(formatGlossaryStats(r.coverage))
  for (const w of r.warnings ?? []) console.log(`WARN: ${w}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
