// Play a built course's #selfcheck in headless Chrome at 400px, then reload
// and read the map's resume card. Driven over the DevTools protocol, because
// the command line cannot make a headless window narrower than 500px.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const pf = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)
const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/snap/bin/chromium', '/usr/bin/microsoft-edge',
  ...pf.flatMap(p => [join(p, 'Google/Chrome/Application/chrome.exe'), join(p, 'Microsoft/Edge/Application/msedge.exe')]),
]

export const findChrome = () => CANDIDATES.find(p => p && existsSync(p))

export class NoBrowser extends Error {}

export const SCREEN = { width: 400, height: 860 }
export const DESKTOP_SCREEN = { width: 1280, height: 860 }

const LEARN_HEIGHTS = `(async () => {
  await document.fonts.ready
  const out = [], range = document.createRange()
  for (const lesson of VIEW.all) {
    S.cur = null; startLesson(lesson.id)
    lesson.cards.forEach((c, i) => {
      if (c.t !== 'learn') return
      L.pos = i; renderCard(); range.selectNodeContents(document.querySelector('.panel'))
      out.push({ lesson: lesson.id, card: i + 1, px: Math.round(range.getBoundingClientRect().height) })
    })
  }
  return out
})()`

const DESKTOP_AUDIT = `(async () => {
  await document.fonts.ready
  const issues = []
  const checkState = (lbl, root = document.body) => {
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight, sw = document.documentElement.scrollWidth
    if (sw > vw + 1) issues.push(lbl + ': page overflows horizontally (' + sw + 'px in ' + vw + 'px)')
    const svgMsgs = typeof auditSvgs === 'function' ? auditSvgs(root) : []
    for (const m of svgMsgs) issues.push(lbl + ': ' + m)
    if (!svgMsgs.some(m => m.includes('box-too-close'))) {
      const isHid = el => {
        const sr = el.closest?.('svg')
        for (let p = el; p && p.nodeType === 1; p = p.parentElement) {
          const out = !sr || p === sr || !sr.contains(p)
          if (p.hidden || (out && p.getAttribute('aria-hidden') === 'true')) return true
          const st = getComputedStyle(p)
          if (st.display === 'none' || st.visibility === 'hidden') return true
        }
        return false
      }
      const boxRect = (el, svg) => {
        if (typeof svgBBox === 'function') return svgBBox(el, svg)
        try { const b = el.getBBox(); return Number.isFinite(b.x) ? b : null } catch { return null }
      }
      const svgs = root.matches?.('svg') ? [root] : [...root.querySelectorAll('svg')]
      svgs.forEach(svg => {
        if (svg.closest('button') || isHid(svg)) return
        const sr = svg.getBoundingClientRect()
        if (!sr.width || !sr.height) return
        const hasEdges = [...svg.querySelectorAll('.edge,.lg-wire')].some(ed => !ed.closest('.viz-fx') && !isHid(ed))
        if (!hasEdges) return
        const boxes = [...svg.querySelectorAll('.box')].filter(bx => !bx.closest('.viz-fx') && !isHid(bx)).map(el => ({ el, b: boxRect(el, svg) })).filter(x => x.b && x.b.width > 0 && x.b.height > 0)
        if (boxes.length < 2) return
        const texts = [...svg.querySelectorAll('text')].filter(t => !t.closest('.viz-fx') && !isHid(t) && t.textContent.trim()).map(el => ({ txt: el.textContent.trim(), b: boxRect(el, svg) })).filter(x => x.b && x.b.width > 0 && x.b.height > 0)
        const encloses = (o, i) => i.x >= o.x - 1 && i.y >= o.y - 1 && i.x + i.width <= o.x + o.width + 1 && i.y + i.height <= o.y + o.height + 1 && (o.width * o.height > i.width * i.height + 1)
        const leaf = boxes.filter(bx => !boxes.some(other => other !== bx && encloses(bx.b, other.b)))
        const boxName = bx => {
          const hits = texts.filter(t => { const cx = t.b.x + t.b.width / 2, cy = t.b.y + t.b.height / 2; return cx >= bx.b.x && cx <= bx.b.x + bx.b.width && cy >= bx.b.y && cy <= bx.b.y + bx.b.height })
          return hits.length ? hits.map(h => h.txt).join(' ').slice(0, 24) : (bx.el.closest('[data-id]')?.dataset.id || bx.el.id || '(' + Math.round(bx.b.x) + ',' + Math.round(bx.b.y) + ')')
        }
        for (let i = 0; i < leaf.length; i++) {
          for (let j = i + 1; j < leaf.length; j++) {
            const a = leaf[i].b, b = leaf[j].b
            const dx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width))
            const dy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height))
            const gap = Math.hypot(dx, dy)
            if (gap > 2 && gap < 16) {
              issues.push(lbl + ': box-too-close: SVG boxes "' + boxName(leaf[i]) + '" and "' + boxName(leaf[j]) + '" are ' + (Math.round(gap * 10) / 10) + ' units apart (leave >= 20-28 units gap; use a 380-440 wide or TB viewBox)')
            }
          }
        }
      })
    }
    if (typeof auditText === 'function') {
      for (const m of auditText(root)) issues.push(lbl + ': ' + m)
    }
    root.querySelectorAll('.viz-card').forEach(card => {
      if (card.hidden || card.classList.contains('is-hidden')) return
      const st = getComputedStyle(card)
      if (st.display === 'none' || st.visibility === 'hidden') return
      const r = card.getBoundingClientRect()
      if (!r.width || !r.height) return
      if (r.left < -1 || r.right > vw + 1) issues.push(lbl + ': .viz-card overflows viewport horizontally')
    })
    root.querySelectorAll('svg').forEach(svg => {
      if (svg.closest('.viz') || svg.getAttribute('role') === 'img' || (svg.getAttribute('width') === '0' && svg.getAttribute('height') === '0')) return
      const st = getComputedStyle(svg)
      if (st.display === 'none' || st.visibility === 'hidden') return
      const r = svg.getBoundingClientRect()
      if (r.width > 44 || r.height > 44) issues.push(lbl + ': oversized UI SVG (' + Math.round(r.width) + 'x' + Math.round(r.height) + 'px)')
    })
    root.querySelectorAll('.viz-replay').forEach(btn => {
      const st = getComputedStyle(btn)
      if (st.display === 'none' || st.visibility === 'hidden') return
      const r = btn.getBoundingClientRect(), svg = btn.querySelector('svg'), sr = svg?.getBoundingClientRect()
      if (r.height > 40) issues.push(lbl + ': tall replay button (' + Math.round(r.height) + 'px)')
      if (!sr || sr.width > 24 || sr.height > 24) issues.push(lbl + ': bad replay svg size')
    })
    const ft = document.getElementById('footer') || document.getElementById('fc-footer')
    if (ft) {
      const fr = ft.getBoundingClientRect(), z = Number(getComputedStyle(ft).zIndex)
      if (fr.height > vh * 0.55) issues.push(lbl + ': footer covers ' + Math.round(fr.height) + 'px in ' + vh + 'px')
      if (!Number.isFinite(z) || z <= 0) issues.push(lbl + ': sticky footer lacks positive z-index')
      if (ft.classList.contains('probe')) {
        const cta = document.getElementById('cta')
        const sk = document.getElementById('skipbtn')
        if (!document.getElementById('fb-close') || !document.getElementById('fb-reveal')) issues.push(lbl + ': probe footer missing dismiss/reveal controls')
        if (sk && !sk.hidden) issues.push(lbl + ': probe keeps duplicate #skipbtn visible')
        if (cta && cta.disabled && (cta.dataset.ctaAction === 'check' || cta.textContent.trim() === 'Check')) issues.push(lbl + ': probe CTA stays Check while disabled')
      }
    }
    const bn = document.getElementById('bnav')
    if (root === document.body && bn && !bn.hidden) {
      const br = bn.getBoundingClientRect()
      if (br.left < -1 || br.right > vw + 1) issues.push(lbl + ': bottom bar overflows horizontally')
      if (br.bottom > vh + 1) issues.push(lbl + ': bottom bar extends past viewport bottom')
      if (ft && ft.getBoundingClientRect().bottom > br.top + 1) issues.push(lbl + ': sticky footer overlaps bottom bar')
    }
  }
  S = fresh(); save(); renderHome()
  const thBtn = document.getElementById('theme-toggle')
  if (!thBtn) issues.push('home: missing #theme-toggle')
  else {
    const tr = thBtn.getBoundingClientRect(), vw = document.documentElement.clientWidth
    if (tr.left < 0 || tr.right > vw + 1) issues.push('home: #theme-toggle overflows horizontally')
  }
  checkState('home')
  const runProbe = (r, lbl) => {
    if (typeof probeVizRoot === 'function' && r) {
      for (const m of probeVizRoot(r, lbl, l => checkState(l, r))) issues.push(m)
    }
  }
  if (VIEW.glossary.length) {
    gSidebar.style.transition = 'none'
    openSidebar()
    gSidebar.offsetWidth
    checkState('glossary', gSidebar)
    runProbe(gSidebar, 'glossary')
    closeSidebar()
    gSidebar.style.transition = ''
  }
  let checkedPop = false, probedOnce = false
  for (const lesson of VIEW.all) {
    startLesson(lesson.id)
    const bnDuring = document.getElementById('bnav')
    if (bnDuring && !bnDuring.hidden) issues.push(lesson.id + ': bottom bar visible inside active lesson')
    checkState(lesson.id + ' start')
    if (!checkedPop) {
      const gt = document.querySelector('.panel .g-term')
      if (gt) { checkedPop = true; gt.click(); checkState(lesson.id + ' popover', document.getElementById('g-pop') || document.body); closePop() }
    }
    const nCards = L.queue.length
    for (let i = 0; i < nCards; i++) {
      L.pos = i; renderCard()
      const c = L.queue[L.pos]
      const cardLbl = lesson.id + ' card ' + (i + 1)
      checkState(cardLbl)
      const panel = document.querySelector('.panel')
      runProbe(panel, cardLbl)
      if (!probedOnce && (c.t === 'mcq' || c.t === 'fill') && Array.isArray(c.o) && c.o.length >= 2) {
        const wrongBtn = document.querySelector('.opt:not([data-i="' + c.a + '"])')
        if (wrongBtn) {
          wrongBtn.click(); document.getElementById('cta')?.click()
          if (L.phase === 'probe') {
            probedOnce = true
            checkState(cardLbl + ' probe')
            document.getElementById('fb-reveal')?.click()
            checkState(cardLbl + ' feedback')
          } else {
            checkState(cardLbl + ' feedback')
          }
        }
      }
    }
    L.pos = L.queue.length; renderCard(); checkState(lesson.id + ' complete')
  }
  if (VIEW.flashcards.length) {
    const flipInstant = () => {
      const inner = document.querySelector('.fc-inner')
      if (inner) { inner.style.transition = 'none'; inner.offsetWidth }
      flipCard()
      document.querySelector('.fc-inner')?.offsetWidth
    }
    const fcScopes = (VIEW.authoredFc.length && VIEW.glossaryFc.length) ? ['all', 'glossary'] : ['all']
    for (const sc of fcScopes) {
      startFlashcards(sc)
      for (let i = 0; i < F.queue.length; i++) {
        F.pos = i; F.flipped = false; renderFlashcard()
        const fLbl = 'flashcard ' + sc + ' ' + (i + 1)
        checkState(fLbl + ' front')
        runProbe(document.querySelector('.fc-front'), fLbl + ' front')
        flipInstant()
        checkState(fLbl + ' back')
        runProbe(document.querySelector('.fc-back'), fLbl + ' back')
      }
    }
    F = null
  }
  if (VIEW.quizItems.length) { startReview('all'); checkState('review'); L = null }
  if (VIEW.playgroundsList.length) {
    for (let i = 0; i < VIEW.playgroundsList.length; i++) {
      startPlayground(i)
      const pLbl = 'playground ' + VIEW.playgroundsList[i].id
      checkState(pLbl)
      if (!document.getElementById('theme-toggle')) issues.push(pLbl + ': missing #theme-toggle')
      const panel = document.querySelector('.panel')
      if (typeof probePlayground === 'function' && panel) {
        const fig = document.getElementById('pg-fig')
        if (fig) {
          const vd = fig.querySelector('.pg-verdict')
          if (vd && vd.getAttribute('aria-live') !== 'polite') issues.push(pLbl + ': .pg-verdict lacks aria-live="polite"')
          probePlayground(fig, pLbl, l => checkState(l, panel))
        }
      }
    }
    P = null
  }
  if (typeof LOCALES !== 'undefined' && LOCALES.length > 1) {
    for (const loc of LOCALES) {
      if (loc.code === DEFAULT_LOCALE) continue
      showHome()
      if (!document.getElementById('lang-toggle')) issues.push('home [' + loc.code + ']: missing #lang-toggle')
      setLocale(loc.code, { persist: false })
      if (document.documentElement.lang !== loc.code) issues.push('home [' + loc.code + ']: html lang did not update')
      checkState('home [' + loc.code + ']')
      for (const lesson of VIEW.all) {
        startLesson(lesson.id, { restart: true })
        if (!document.getElementById('lang-toggle')) issues.push(lesson.id + ' [' + loc.code + ']: missing #lang-toggle')
        const nCards = L.queue.length
        for (let i = 0; i < nCards; i++) {
          L.pos = i; renderCard()
          const cardLbl = lesson.id + ' card ' + (i + 1) + ' [' + loc.code + ']'
          checkState(cardLbl)
          runProbe(document.querySelector('.panel'), cardLbl)
        }
        L.pos = L.queue.length; renderCard(); checkState(lesson.id + ' complete [' + loc.code + ']')
        L = null
      }
      for (let i = 0; i < VIEW.playgroundsList.length; i++) {
        startPlayground(i)
        const pLbl = 'playground ' + VIEW.playgroundsList[i].id + ' [' + loc.code + ']'
        if (!document.getElementById('lang-toggle')) issues.push(pLbl + ': missing #lang-toggle')
        checkState(pLbl)
        const panel = document.querySelector('.panel')
        const fig = document.getElementById('pg-fig')
        if (typeof probePlayground === 'function' && panel && fig) probePlayground(fig, pLbl, l => checkState(l, panel))
        P = null
      }
    }
    setLocale(DEFAULT_LOCALE, { persist: false })
  }
  return issues
})()`

// Chrome on Linux refuses to start as root with its sandbox on, as it runs in
// many containers; only there does the self-check turn the sandbox off.
export const chromeArgs = (profile, { platform = process.platform, uid = process.getuid?.() } = {}) => [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  ...(platform === 'linux' && uid === 0 ? ['--no-sandbox'] : []), 'about:blank',
]

export async function selfcheck(file, { chrome = findChrome(), timeoutMs = 180_000 } = {}) {
  if (!chrome) throw new NoBrowser('no Chrome, Chromium or Edge found; set CHROME_PATH')
  if (typeof WebSocket !== 'function') throw new NoBrowser(`Node ${process.versions.node} has no WebSocket; Node 22 or later runs the self-check`)
  const profile = mkdtempSync(join(tmpdir(), 'selfcheck-'))
  const proc = spawn(chrome, chromeArgs(profile), { stdio: 'ignore' })
  const gone = new Promise(r => { proc.on('exit', r); proc.on('error', r) })
  const waiting = new Map(), thrown = new Set()
  let ws, id = 0, step = 'the browser to start', dropped
  const drop = e => { dropped ??= e; for (const [, no] of waiting.values()) no(dropped); waiting.clear() }
  proc.on('exit', (code, signal) => drop(new Error(`the browser quit (${signal ?? `exit code ${code}`}) while waiting for ${step}`)))
  const timer = setTimeout(() => drop(new Error(`timed out after ${timeoutMs / 1000}s waiting for ${step}`)), timeoutMs)
  const send = (method, params = {}) => new Promise((ok, no) => {
    if (dropped) return no(dropped)
    waiting.set(++id, [ok, no])
    ws.send(JSON.stringify({ id, method, params }))
  })
  const until = async (expr, what) => {
    step = what
    for (;; await sleep(100)) {
      const v = (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.value
      if (v) return v
    }
  }
  // The page plays and measures in one task, so an error a card throws later,
  // such as an image's onerror, lands after it; a reload or a closed browser
  // would lose it. Let the page run its queued tasks and a frame first.
  const settle = () => send('Runtime.evaluate', { expression: 'new Promise(r => requestAnimationFrame(() => setTimeout(r, 250)))', awaitPromise: true })
  try {
    let port
    for (let i = 0; i < 200 && !port && !dropped; i++) {
      await sleep(100)
      const f = join(profile, 'DevToolsActivePort')
      if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]
    }
    if (!port) throw new NoBrowser(`${chrome} did not start its DevTools port`)
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(10_000) }).then(r => r.json(), e => { throw new NoBrowser(`no DevTools websocket (${e.message})`) })
    const page = targets.find(t => t.type === 'page')
    if (!page) throw new Error('the browser opened no page to drive')
    ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new NoBrowser(`no DevTools websocket at ${page.webSocketDebuggerUrl}`)) })
    ws.onclose = () => drop(new Error(`the browser closed its DevTools connection while waiting for ${step}`))
    ws.onmessage = e => {
      const m = JSON.parse(e.data)
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails
        thrown.add(`${(d.exception?.description ?? d.text).split('\n')[0]} (line ${d.lineNumber + 1})`)
      }
      const [ok, no] = waiting.get(m.id) ?? []
      waiting.delete(m.id)
      if (m.error) no?.(new Error(`${m.error.message} while waiting for ${step}`))
      else ok?.(m.result)
    }
    step = 'the page to open'
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { ...SCREEN, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: `${pathToFileURL(file)}#selfcheck` })
    const report = await until("document.title.startsWith('Self-check') && (document.getElementById('selfcheck') || document.getElementById('app')).textContent", 'the self-check report')
    await settle()
    await send('Page.reload')
    const resume = await until("document.getElementById('resume')?.innerText", 'the map\'s resume card after the reload')
    const resumeMeta = (await send('Runtime.evaluate', {
      expression: "(() => { const el = document.getElementById('resume'); return el ? { lesson: el.dataset.resumeLesson || '', pos: el.dataset.resumePos || '', total: el.dataset.resumeTotal || '' } : null })()",
      returnByValue: true,
    })).result?.value ?? null
    step = 'the learn cards\' heights'
    const measured = await send('Runtime.evaluate', { expression: LEARN_HEIGHTS, awaitPromise: true, returnByValue: true })
    if (measured.exceptionDetails) throw new Error(`measuring learn cards stopped with ${measured.exceptionDetails.exception?.description ?? measured.exceptionDetails.text}`)
    step = 'the desktop layout audit'
    await send('Emulation.setDeviceMetricsOverride', { ...DESKTOP_SCREEN, deviceScaleFactor: 1, mobile: false })
    const desk = await send('Runtime.evaluate', { expression: DESKTOP_AUDIT, awaitPromise: true, returnByValue: true })
    if (desk.exceptionDetails) throw new Error(`desktop layout audit stopped with ${desk.exceptionDetails.exception?.description ?? desk.exceptionDetails.text}`)
    await settle()
    return { report, resume: resume.replace(/\s+/g, ' ').trim(), resumeMeta, tall: measured.result.value.filter(c => c.px > SCREEN.height), desktop: desk.result.value, thrown: [...thrown] }
  } catch (e) {
    if (thrown.size) e.message += `\nThe page threw:\n${[...thrown].join('\n')}`
    throw e
  } finally {
    clearTimeout(timer)
    ws?.close()
    for (const signal of ['SIGTERM', 'SIGKILL']) {
      if (proc.exitCode !== null || proc.signalCode !== null) break
      proc.kill(signal)
      await Promise.race([gone, sleep(5000)])
    }
    // Under load rmSync hit ENOTEMPTY after Chrome exited, so it retries and never fails the run.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch {}
  }
}

// The report names the lesson and card the reload should resume at.
export function resumeMatches(report, resume, resumeMeta = null) {
  const loc = report.match(/the map should show "([^"]+)" for "([^"]+)", "([^"]+)"(?:\s+\[resume:([^:\]]+):(\d+):(\d+)\])?/)
  if (loc) {
    const textOk = resume.includes(loc[1]) && resume.includes(loc[2]) && resume.includes(loc[3])
    if (!textOk) return false
    if (resumeMeta && loc[4]) {
      return resumeMeta.lesson === loc[4] && String(resumeMeta.pos) === loc[5] && String(resumeMeta.total) === loc[6]
    }
    return true
  }
  const m = report.match(/"Continue where you left off" for "([^"]+)", card (\d+) of (\d+)/)
  return !!m && resume.includes('Continue where you left off') && resume.includes(m[1]) && resume.includes(`Card ${m[2]} of ${m[3]}`)
}
