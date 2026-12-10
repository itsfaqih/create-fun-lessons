import { afterEach } from 'vitest'
import { commands } from 'vitest/browser'

export const VIEWPORTS = {
  narrow: { width: 360, height: 640 },
  mobile: { width: 400, height: 860 },
  siteMobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 860 },
  wide: { width: 1440, height: 900 },
}

const activeMounts = new Set()
let mountSeq = 1

function resolveViewport(vp) {
  if (!vp) return VIEWPORTS.mobile
  if (typeof vp === 'string') {
    const found = VIEWPORTS[vp]
    if (!found) throw new Error(`Unknown viewport "${vp}"`)
    return found
  }
  return vp
}

function encodeSpecAttr(obj) {
  return JSON.stringify(obj)
    .replace(/&/g, '\\u0026')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/"/g, '&quot;')
}

/**
 * Build a declarative `<figure class="viz viz-ix">` block matching `lessons.mjs`.
 */
export function encodeVizFigure(spec, { svg = '', script = '', caption = '', width } = {}) {
  const { type, ...rest } = spec
  if (!type) throw new Error('encodeVizFigure requires spec.type')
  if (script) rest.script = script
  const wAttr = width ? ` style="--w:${width}px"` : ''
  const capHtml = caption ? `<figcaption>${caption}</figcaption>` : ''
  return `<figure class="viz viz-ix"${wAttr} data-viz="${type}" data-spec="${encodeSpecAttr(rest)}">${svg ? `\n${svg}\n` : ''}${capHtml}</figure>`
}

function createStageIframe(src, vp) {
  const host = document.createElement('div')
  host.dataset.cflMount = '1'
  host.style.cssText = `position:fixed;top:0;left:0;width:${vp.width}px;height:${vp.height}px;overflow:hidden;background:#fff;z-index:2147483000;`
  const iframe = document.createElement('iframe')
  iframe.src = src
  iframe.style.cssText = `width:${vp.width}px;height:${vp.height}px;border:0;display:block;`
  host.append(iframe)
  document.body.append(host)
  return { host, iframe }
}

function attachErrorCollector(win, errors) {
  win.addEventListener('error', e => errors.push(e.message || String(e.error || e)))
  win.addEventListener('unhandledrejection', e => errors.push(e.reason?.message || String(e.reason)))
}

async function waitLoaded(iframe, errors, { forceWait = false } = {}) {
  await new Promise((resolve, reject) => {
    const onLoad = () => {
      try {
        attachErrorCollector(iframe.contentWindow, errors)
      } catch (e) {
        return reject(e)
      }
      resolve()
    }
    if (!forceWait && iframe.contentDocument?.readyState === 'complete' && iframe.contentDocument.body?.children.length) {
      onLoad()
      return
    }
    iframe.addEventListener('load', onLoad, { once: true })
    iframe.addEventListener('error', () => reject(new Error('Failed to load test frame')), { once: true })
  })
  const doc = iframe.contentDocument
  if (doc.fonts?.ready) await doc.fonts.ready
  await new Promise(r => iframe.contentWindow.requestAnimationFrame(() => iframe.contentWindow.requestAnimationFrame(r)))
}

function resolveEl(root, target) {
  if (typeof target !== 'string') return target
  const el = root.querySelector(target)
  if (!el) throw new Error(`Missing element matching "${target}"`)
  return el
}

function createHandle({ host, iframe, storageKey, frameId, errors, isCourse = true }) {
  const getWin = () => iframe.contentWindow
  const getDoc = () => iframe.contentDocument

  const handle = {
    get win() { return getWin() },
    get doc() { return getDoc() },
    get app() { return getDoc().getElementById('app') },
    get cfl() { return getWin().__CFL__ },
    iframe,
    storageKey,
    errors,
    q(sel, root = getDoc()) { return root.querySelector(sel) },
    qa(sel, root = getDoc()) { return [...root.querySelectorAll(sel)] },
    click(target) {
      const el = resolveEl(getDoc(), target)
      el.click()
      return el
    },
    hitAtCenter(target) {
      const doc = getDoc()
      const el = resolveEl(doc, target)
      const anchor = el.querySelector?.('.box,.fill,.dot') || el
      let rect = anchor.getBoundingClientRect()
      const vw = doc.documentElement.clientWidth
      const vh = doc.documentElement.clientHeight
      if (rect.top < 8 || rect.bottom > vh - 8 || rect.left < 0 || rect.right > vw) {
        anchor.scrollIntoView({ block: 'center', inline: 'center' })
        rect = anchor.getBoundingClientRect()
      }
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      return { x, y, el: doc.elementFromPoint(x, y), rect, anchor }
    },
    clickCenter(target) {
      const hit = handle.hitAtCenter(target)
      if (!hit.el) throw new Error('elementFromPoint returned null at target center')
      const win = getWin()
      hit.el.dispatchEvent(new win.MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        clientX: hit.x,
        clientY: hit.y,
      }))
      return hit
    },
    type(target, value) {
      const el = resolveEl(getDoc(), target)
      const win = getWin()
      el.value = value
      el.dispatchEvent(new win.Event('input', { bubbles: true }))
      return el
    },
    press(key, { target } = {}) {
      const doc = getDoc()
      const win = getWin()
      const dest = target ? (target === doc ? doc : resolveEl(doc, target)) : (doc.activeElement || doc)
      dest.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    },
    setTheme(theme) {
      const root = getDoc().documentElement
      if (theme === null) {
        delete root.dataset.theme
        root.classList.toggle('dark', getWin().matchMedia('(prefers-color-scheme: dark)').matches)
      } else {
        root.dataset.theme = theme
        root.classList.toggle('dark', theme === 'dark')
      }
      void getDoc().body.offsetWidth
    },
    setViewport(vp) {
      const nextVp = resolveViewport(vp)
      host.style.width = `${nextVp.width}px`
      host.style.height = `${nextVp.height}px`
      iframe.style.width = `${nextVp.width}px`
      iframe.style.height = `${nextVp.height}px`
      void getDoc().documentElement.offsetWidth
    },
    state() {
      return getWin().__CFL__.state
    },
    async waitForFrame(n = 1) {
      for (let i = 0; i < n; i++) {
        await new Promise(r => getWin().requestAnimationFrame(r))
      }
    },
    flush() {
      const w = getWin()
      return new Promise(r => w.queueMicrotask(() => w.queueMicrotask(r)))
    },
    async reload() {
      const p = waitLoaded(iframe, errors, { forceWait: true })
      getWin().location.reload()
      await p
    },
    auditLayout(root = getDoc().body) {
      if (!isCourse) {
        const doc = getDoc()
        const vw = doc.documentElement.clientWidth
        const sw = doc.documentElement.scrollWidth
        return sw > vw + 1 ? [`page overflows horizontally (${sw}px in ${vw}px)`] : []
      }
      const doc = getDoc()
      const win = getWin()
      const issues = []
      const vw = doc.documentElement.clientWidth
      const vh = doc.documentElement.clientHeight
      const sw = doc.documentElement.scrollWidth
      if (sw > vw + 1) issues.push(`page overflows horizontally (${sw}px in ${vw}px)`)
      const svgIssues = win.__CFL__.auditSvgs(root)
      for (const msg of svgIssues) issues.push(msg)
      root.querySelectorAll('svg').forEach(svg => {
        if (svg.closest('.viz') || svg.getAttribute('role') === 'img' || (svg.getAttribute('width') === '0' && svg.getAttribute('height') === '0')) return
        const st = win.getComputedStyle(svg)
        if (st.display === 'none' || st.visibility === 'hidden') return
        const r = svg.getBoundingClientRect()
        if (r.width > 44 || r.height > 44) issues.push(`oversized UI SVG (${Math.round(r.width)}x${Math.round(r.height)}px)`)
      })
      root.querySelectorAll('.viz-replay').forEach(btn => {
        const st = win.getComputedStyle(btn)
        if (st.display === 'none' || st.visibility === 'hidden') return
        const r = btn.getBoundingClientRect()
        const svg = btn.querySelector('svg')
        const sr = svg?.getBoundingClientRect()
        if (r.height > 40) issues.push(`tall replay button (${Math.round(r.height)}px)`)
        if (!sr || sr.width > 24 || sr.height > 24) issues.push('bad replay svg size')
      })
      const ft = doc.getElementById('footer') || doc.getElementById('fc-footer')
      if (ft) {
        const fr = ft.getBoundingClientRect()
        const z = Number(win.getComputedStyle(ft).zIndex)
        if (fr.height > vh * 0.55) issues.push(`footer covers ${Math.round(fr.height)}px in ${vh}px`)
        if (!Number.isFinite(z) || z <= 0) issues.push('sticky footer lacks positive z-index')
        if (ft.classList.contains('probe')) {
          const cta = doc.getElementById('cta')
          if (!doc.getElementById('fb-close') || !doc.getElementById('fb-reveal')) issues.push('probe footer missing dismiss/reveal controls')
          if (cta && cta.disabled && (cta.dataset.ctaAction === 'check' || cta.textContent.trim() === 'Check')) issues.push('probe CTA stays Check while disabled')
        }
      }
      const bn = doc.getElementById('bnav')
      if (root === doc.body && bn && !bn.hidden) {
        const br = bn.getBoundingClientRect()
        if (br.left < -1 || br.right > vw + 1) issues.push(`bottom bar overflows horizontally (${Math.round(br.left)}..${Math.round(br.right)} in ${vw})`)
        if (br.bottom > vh + 1) issues.push(`bottom bar extends past viewport bottom (${Math.round(br.bottom)} > ${vh})`)
        if (ft && ft.getBoundingClientRect().bottom > br.top + 1) {
          issues.push(`sticky footer overlaps bottom bar (${Math.round(ft.getBoundingClientRect().bottom)} > ${Math.round(br.top)})`)
        }
      }
      return issues
    },
    async unmount() {
      activeMounts.delete(handle)
      host.remove()
      if (storageKey) {
        try {
          window.localStorage.removeItem(storageKey)
          window.localStorage.removeItem(`${storageKey}:theme`)
          window.localStorage.removeItem(`${storageKey}:locale`)
          window.sessionStorage.removeItem(`${storageKey}:pg`)
        } catch {}
      }
      if (frameId) {
        try { await fetch(`/__cfl__/frame/${frameId}`, { method: 'DELETE' }) } catch {}
      }
    },
  }
  activeMounts.add(handle)
  return handle
}

export async function cleanupAll() {
  const list = [...activeMounts]
  for (const h of list) await h.unmount()
  await commands.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'light' })
}

afterEach(async () => {
  await cleanupAll()
})

const defaultCourse = id => ({
  title: 'Test Course',
  logoHtml: 'Test <span>Course</span>',
  heading: 'Test course heading',
  subtitle: 'Component test fixture',
  storageKey: id,
  homeUrl: 'https://example.test/course/',
  lang: 'javascript',
})

const defaultUnits = () => ([{
  id: 'u1',
  title: 'Unit 1',
  blurb: 'Test unit',
  color: '#1f9d6b',
  dark: '#157a52',
  lessons: [{
    id: 'u1l1',
    title: 'Lesson 1',
    recap: 'Test recap.',
    cards: [{ t: 'learn', h: 'Card 1', body: '<p>Fixture card.</p>' }],
  }],
}])

/**
 * Mount a full course in an isolated same-origin iframe inside Chromium.
 */
export async function mountCourse(opts = {}) {
  const storageKey = opts.course?.storageKey || `cfl-test-${Date.now()}-${mountSeq++}`
  const course = { ...defaultCourse(storageKey), ...(opts.course || {}), storageKey }
  const units = opts.units || defaultUnits()
  const glossary = opts.glossary || []
  const playgrounds = opts.playgrounds || []
  const languages = opts.languages || []
  const theme = opts.theme === undefined ? 'light' : opts.theme
  const vp = resolveViewport(opts.viewport)

  if (opts.storage !== undefined && !opts.blockStorage) {
    window.localStorage.setItem(storageKey, JSON.stringify(opts.storage))
  }
  if (opts.locale !== undefined && !opts.blockStorage) {
    window.localStorage.setItem(`${storageKey}:locale`, String(opts.locale))
  }
  if (opts.reducedMotion !== undefined || opts.colorScheme !== undefined) {
    await commands.emulateMedia({
      reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference',
      colorScheme: opts.colorScheme ?? (theme || 'light'),
    })
  }

  const res = await fetch('/__cfl__/mount', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      course,
      units,
      glossary,
      playgrounds,
      languages,
      i18n: opts.i18n ?? null,
      theme,
      blockStorage: !!opts.blockStorage,
    }),
  })
  if (!res.ok) throw new Error(`Failed to mount frame: ${res.status}`)
  const { id, url } = await res.json()
  const frameUrl = `${url}${opts.query || ''}${opts.hash || ''}`
  const errors = []
  const { host, iframe } = createStageIframe(frameUrl, vp)
  await waitLoaded(iframe, errors)
  return createHandle({ host, iframe, storageKey, frameId: id, errors, isCourse: true })
}

/**
 * Mount a single card (or sequence of cards) directly in the lesson player.
 */
export async function mountCard(card, opts = {}) {
  const cards = Array.isArray(opts.cards) ? opts.cards : [card]
  const h = await mountCourse({
    ...opts,
    units: [{
      id: 'u1',
      title: opts.unitTitle || 'Unit 1',
      blurb: 'Unit blurb',
      color: opts.color || '#1f9d6b',
      dark: '#157a52',
      lessons: [{
        id: 'u1l1',
        title: opts.lessonTitle || 'Lesson 1',
        recap: opts.recap || 'Recap text.',
        flashcards: opts.flashcards,
        cards,
      }],
    }],
  })
  h.cfl.startLesson('u1l1')
  if (typeof opts.startAt === 'number' && opts.startAt > 0) {
    const L = h.state().L
    L.pos = opts.startAt
    h.win.renderCard()
  }
  await h.waitForFrame()
  return Object.defineProperties(h, Object.getOwnPropertyDescriptors({
    get panel() { return h.q('.panel') },
    get footer() { return h.q('#footer') },
    get cta() { return h.q('#cta') },
  }))
}

/**
 * Mount an interactive `viz` spec or raw HTML `<figure>` inside a `learn` card.
 */
export async function mountViz(vizOrHtml, opts = {}) {
  const html = typeof vizOrHtml === 'string'
    ? vizOrHtml
    : encodeVizFigure(vizOrHtml, {
        svg: vizOrHtml.svg || '',
        script: vizOrHtml.script || '',
        caption: vizOrHtml.caption || '',
        width: vizOrHtml.width,
      })
  const h = await mountCard(
    {
      t: 'learn',
      h: opts.heading || 'Visual',
      body: `${opts.lead || '<p>Inspect the visual.</p>'}\n${html}`,
    },
    opts
  )
  return Object.defineProperties(h, Object.getOwnPropertyDescriptors({
    get fig() { return h.q('.panel figure') },
    get svg() { return h.q('.panel figure svg') },
  }))
}

/**
 * Mount a standalone or inline playground directly.
 */
export async function mountPlayground(pgOrSpec, opts = {}) {
  if (opts.inline) {
    const spec = pgOrSpec.spec ? pgOrSpec.spec : pgOrSpec
    const figHtml = encodeVizFigure(
      { type: 'playground', ...spec },
      { svg: pgOrSpec.svg || '', script: pgOrSpec.script || spec.script || '', caption: pgOrSpec.caption || '' }
    )
    const h = await mountCard({
      t: 'learn',
      h: opts.heading || 'Inline Playground',
      body: `<p>Try the lab below.</p>\n${figHtml}`,
    }, opts)
    return Object.defineProperties(h, Object.getOwnPropertyDescriptors({
      get fig() { return h.q('.panel figure[data-viz="playground"]') },
    }))
  }
  const pg = pgOrSpec.spec
    ? pgOrSpec
    : { id: 'pg-test', title: 'Playground', unit: 'u1', summary: 'Test playground.', spec: pgOrSpec }
  const h = await mountCourse({ ...opts, playgrounds: [pg] })
  h.cfl.startPlayground(0)
  await h.waitForFrame()
  return Object.defineProperties(h, Object.getOwnPropertyDescriptors({
    get fig() { return h.q('#pg-fig') },
  }))
}

/**
 * Mount the Flashcards deck directly on lesson-authored items or glossary fallback.
 */
export async function mountFlashcards(items = [], opts = {}) {
  const units = [{
    id: 'u1',
    title: 'Unit 1',
    blurb: 'Unit blurb',
    color: '#1f9d6b',
    dark: '#157a52',
    lessons: [{
      id: 'u1l1',
      title: opts.lessonTitle || 'Lesson 1',
      recap: 'Recap.',
      ...(items.length ? { flashcards: items } : {}),
      cards: [{ t: 'learn', h: 'Intro', body: '<p>Intro.</p>' }],
    }],
  }]
  const h = await mountCourse({ ...opts, units })
  h.cfl.startFlashcards(opts.scope ?? 'all')
  await h.waitForFrame()
  return h
}

/**
 * Mount glossary entries with optional lesson card/body and optional open sidebar.
 */
export async function mountGlossary(entries, opts = {}) {
  const cards = opts.card
    ? [opts.card]
    : opts.bodyHtml
      ? [{ t: 'learn', h: opts.heading || 'Terms', body: opts.bodyHtml }]
      : [{ t: 'learn', h: 'Terms', body: '<p>Glossary host card.</p>' }]
  const h = await mountCourse({
    ...opts,
    glossary: entries,
    units: [{
      id: 'u1',
      title: 'Unit 1',
      blurb: 'Unit blurb',
      color: '#1f9d6b',
      dark: '#157a52',
      lessons: [{ id: 'u1l1', title: 'Lesson 1', recap: opts.recap || 'Recap.', cards }],
    }],
  })
  if (opts.card || opts.bodyHtml) {
    h.cfl.startLesson('u1l1')
    await h.waitForFrame()
  }
  if (opts.open) {
    const sb = h.q('#g-sidebar')
    sb.style.transition = 'none'
    h.cfl.openSidebar()
    void sb.offsetWidth
    sb.style.transition = ''
    await h.waitForFrame()
  }
  return h
}

/**
 * Mount the standalone Spaced Repetition Review session.
 */
export async function mountReview(lessonsOrCards, opts = {}) {
  const lessons = Array.isArray(lessonsOrCards[0]) || lessonsOrCards[0]?.t
    ? [{
        id: 'u1l1',
        title: 'Lesson 1',
        recap: 'Recap.',
        cards: Array.isArray(lessonsOrCards[0]) ? lessonsOrCards.flat() : lessonsOrCards,
      }]
    : lessonsOrCards
  const units = [{
    id: 'u1',
    title: 'Unit 1',
    blurb: 'Unit blurb',
    color: '#1f9d6b',
    dark: '#157a52',
    lessons,
  }]
  const h = await mountCourse({ ...opts, units })
  h.cfl.startReview(opts.scope ?? 'all')
  await h.waitForFrame()
  return h
}

/**
 * Mount the built Astro landing page (`site/dist/`) in an isolated iframe.
 */
export async function mountSite(opts = {}) {
  const vp = resolveViewport(opts.viewport ?? 'wide')
  const theme = opts.theme ?? 'light'
  await commands.emulateMedia({
    reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference',
    colorScheme: theme,
  })
  const errors = []
  const { host, iframe } = createStageIframe('/__cfl__/site/', vp)
  await waitLoaded(iframe, errors)
  return createHandle({ host, iframe, storageKey: null, frameId: null, errors, isCourse: false })
}
