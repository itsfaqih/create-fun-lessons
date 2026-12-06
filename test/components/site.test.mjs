import { afterEach, describe, expect, test } from 'vitest'
import { commands } from 'vitest/browser'
import { siteDistReady } from 'virtual:cfl-meta'
import { VIEWPORTS, mountSite } from './harness.mjs'

const stageHosts = []

afterEach(() => {
  while (stageHosts.length) stageHosts.pop().remove()
  delete window.__stageshow
})

function createStageNode(html = '<span data-target="btn">Tap</span><span data-type="cmd">ls</span><span class="touch"></span>') {
  const el = document.createElement('div')
  el.className = 'ss-stage'
  el.style.cssText = 'position:fixed;top:0;left:0;width:320px;height:200px;background:#fff;z-index:2147483000;'
  el.innerHTML = html
  document.body.append(el)
  stageHosts.push(el)
  return el
}

const poll = async (pred, timeoutMs = 1500) => {
  const end = performance.now() + timeoutMs
  while (performance.now() < end) {
    if (pred()) return true
    await new Promise(r => setTimeout(r, 15))
  }
  return false
}

describe('site stage player (site/src/scripts/stage.ts)', () => {
  test('plays once on intersection, resets after loop pause, and snaps to poster under reduced motion', async () => {
    window.__stageshow = { slow: 0.05 }
    const { stage } = await import('../../site/src/scripts/stage.ts')

    const elOnce = createStageNode()
    stage(elOnce, {
      initial: { step: '0' },
      poster: { step: '2' },
      async script(act) {
        act.set({ step: '1' })
        await act.tap('btn')
        await act.type('cmd', 'ok', 20)
        act.set({ step: '2' })
      },
    })
    expect(await poll(() => elOnce.dataset.mark === 'end' && elOnce.dataset.step === '2')).toBe(true)
    elOnce.remove()

    let runs = 0
    const elLoop = createStageNode()
    stage(elLoop, {
      initial: { frame: 'start' },
      poster: { frame: 'final' },
      loop: true,
      loopPauseMs: 400,
      async script(act) {
        runs++
        act.set({ frame: 'mid' })
        const target = act.target('btn')
        target.dataset.pressed = ''
        await act.wait(100)
        act.set({ frame: 'final' })
      },
    })
    expect(await poll(() => runs >= 2)).toBe(true)
    elLoop.remove()

    await commands.emulateMedia({ reducedMotion: 'reduce' })
    const elReduced = createStageNode()
    stage(elReduced, {
      initial: { state: 'idle' },
      poster: { state: 'poster' },
      async script(act) {
        act.set({ state: 'animated' })
      },
    })
    expect(elReduced.dataset.state).toBe('poster')
    expect(elReduced.dataset.mark).toBe('end')
  })
})

describe.runIf(siteDistReady)('landing page components (site/dist)', () => {
  test('renders protected pitch lines without overflow across wide desktop and mobile in light and dark themes', async () => {
    for (const [vp, theme] of [
      [VIEWPORTS.wide, 'light'],
      [VIEWPORTS.wide, 'dark'],
      [VIEWPORTS.siteMobile, 'light'],
      [VIEWPORTS.siteMobile, 'dark'],
    ]) {
      const s = await mountSite({ viewport: vp, theme })
      const text = s.doc.body.textContent
      expect(text).toContain("Turn any topic into a course you'll finish.")
      expect(text).toContain('Small wins, and a reason to come back tomorrow.')
      expect(s.auditLayout()).toEqual([])
      expect(s.errors).toEqual([])
      await s.unmount()
    }
  })

  test('hero mini-lesson completes 3 cards with zero layout shift, solid filled blanks, and semantic footer colors', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })
    const howTopBefore = s.q('#how').getBoundingClientRect().top
    const checkBtn = s.q('[data-check-btn]')
    const initialBg = s.win.getComputedStyle(checkBtn).backgroundColor

    s.click('[data-hint-btn]')
    expect(s.q('[data-h1-hint-box]').classList.contains('is-open')).toBe(true)

    s.click('[data-val="forget"]')
    const blank = s.q('[data-h1-blank]')
    expect(blank.classList.contains('is-filled')).toBe(true)
    expect(s.win.getComputedStyle(blank).borderBottomStyle).toBe('solid')

    s.click(checkBtn)
    expect(s.q('#pg-hero-player').classList.contains('is-graded')).toBe(true)
    expect(s.win.getComputedStyle(s.q('[data-assist-row]')).display).toBe('none')
    expect(parseFloat(s.win.getComputedStyle(s.q('.pg-fb-collapse .fb')).paddingBottom)).toBeGreaterThanOrEqual(12)
    expect(s.win.getComputedStyle(checkBtn).backgroundColor).not.toBe(initialBg)
    expect(blank.classList.contains('is-done')).toBe(true)
    expect(s.win.getComputedStyle(blank).borderBottomStyle).toBe('solid')
    expect(s.q('#how').getBoundingClientRect().top).toBe(howTopBefore)

    s.click(checkBtn)
    s.clickCenter('.pg-cell[data-cell="1"]')
    s.clickCenter('.pg-cell[data-cell="2"]')
    s.click(checkBtn)
    expect(s.q('[data-player-footer]').classList.contains('is-ok')).toBe(true)
    s.click(checkBtn)

    s.click('[data-step-btn="reviews:1"]')
    s.click('[data-step-btn="reviews:1"]')
    s.click('[data-step-btn="gap:1"]')
    s.click('[data-step-btn="gap:1"]')
    s.click('[data-step-btn="gap:1"]')
    expect(s.q('[data-ch-out]').textContent).toContain('3 reviews, 4 days apart')
    s.click(checkBtn)
    expect(s.q('[data-player-footer]').classList.contains('is-ok')).toBe(true)
    s.click(checkBtn)

    expect(s.q('[data-slide="3"]').classList.contains('is-active')).toBe(true)
    expect(s.q('[data-done-acc]').textContent).toBe('67%')
    expect(s.q('#how').getBoundingClientRect().top).toBe(howTopBefore)
    expect(s.errors).toEqual([])
  })

  test('interactive 7-tab workbench stays fixed height and works across mcq, blanks, flashcards, and playground', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })
    const stageEl = s.q('.pg-wb-stage')
    const baseHeight = Math.round(stageEl.getBoundingClientRect().height)

    for (const id of ['mcq', 'order', 'blanks', 'type', 'visual', 'flashcards', 'playground']) {
      s.click(`[data-wb-tab="${id}"]`)
      expect(s.q(`[data-wb-panel="${id}"]`).classList.contains('is-on')).toBe(true)
      expect(Math.round(stageEl.getBoundingClientRect().height)).toBe(baseHeight)
    }

    s.click('[data-wb-tab="mcq"]')
    s.click('[data-g-toggle]')
    expect(s.q('[data-g-pop]').hidden).toBe(false)
    s.click('[data-g-toggle]')
    expect(s.q('[data-g-pop]').hidden).toBe(true)
    s.click('[data-wb-mcq="right"]')
    expect(s.q('[data-wb-mcq-msg]').classList.contains('is-ok')).toBe(true)

    s.click('[data-wb-tab="blanks"]')
    s.click('[data-bchip="rises"]')
    s.click('[data-bchip="increases"]')
    expect(s.q('[data-blanks-msg]').classList.contains('is-ok')).toBe(true)
    expect(s.win.getComputedStyle(s.q('[data-wb-b="0"]')).borderBottomStyle).toBe('solid')
    expect(s.win.getComputedStyle(s.q('[data-wb-b="1"]')).borderBottomStyle).toBe('solid')

    s.click('[data-wb-tab="flashcards"]')
    s.click('[data-fc-card]')
    expect(s.q('[data-fc-card]').classList.contains('is-flipped')).toBe(true)
    s.click('[data-fc-rate="good"]')
    expect(s.q('[data-fc-box]').textContent).toContain('Box 3 · 7 days')
    s.click('[data-fc-rate="again"]')
    expect(s.q('[data-fc-box]').textContent).toContain('Box 0 · Due today')

    s.click('[data-wb-tab="playground"]')
    s.type('[data-pg-ans]', '85')
    s.click('[data-pg-check]')
    expect(s.q('[data-pg-math-verdict]').classList.contains('is-ok')).toBe(true)

    s.click('[data-pg-tab="logic"]')
    s.click('[data-pg-lg-in="A"]')
    expect(s.q('[data-pg-lg-out]').textContent).toBe('OUT = (A XOR B) = 1')
    const gateSel = s.q('[data-pg-lg-gate]')
    gateSel.value = 'AND'
    gateSel.dispatchEvent(new s.win.Event('change', { bubbles: true }))
    expect(s.q('[data-pg-lg-out]').textContent).toBe('OUT = (A AND B) = 0')
    expect(s.errors).toEqual([])
  })

  test('HowItWorks walkthrough updates step state and preserves stage height', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })
    const well = s.q('.how-well')
    const baseHeight = Math.round(well.getBoundingClientRect().height)

    for (let i = 0; i < 4; i++) {
      s.click(`[data-how-jump="${i}"]`)
      expect(s.q('#how-scrolly').dataset.step).toBe(String(i))
      expect(s.q(`[data-how-step="${i}"]`).classList.contains('is-on')).toBe(true)
      expect(Math.round(well.getBoundingClientRect().height)).toBe(baseHeight)
    }
    expect(s.errors).toEqual([])
  })
})
