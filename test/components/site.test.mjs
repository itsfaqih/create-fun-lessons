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

  test('theme toggle cycles Auto, Light, Dark and persists preference', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })
    s.win.localStorage.removeItem('cfl-site-theme')
    const btn = s.q('[data-theme-toggle]')
    const label = s.q('[data-theme-label]')

    s.click(btn)
    expect(['Light', 'Dark']).toContain(label.textContent)
    const afterFirst = s.doc.documentElement.dataset.theme
    expect(['light', 'dark']).toContain(afterFirst)
    expect(s.win.localStorage.getItem('cfl-site-theme')).toBe(afterFirst)

    s.click(btn)
    const afterSecond = s.doc.documentElement.dataset.theme
    expect(afterSecond).not.toBe(afterFirst)

    s.click(btn)
    expect(label.textContent).toBe('Auto')
    expect(s.doc.documentElement.dataset.theme).toBeUndefined()
    expect(s.win.localStorage.getItem('cfl-site-theme')).toBeNull()
    expect(s.errors).toEqual([])
  })

  test('hero mini-lesson shows Socratic probe on first miss, supports keyboard, and hides top reset on completion', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })
    const player = s.q('#pg-hero-player')
    const wrongOpt = s.q('[data-val="highlight"]')
    const checkBtn = s.q('[data-check-btn]')

    s.click(wrongOpt)
    s.click(checkBtn)
    expect(s.q('[data-player-footer]').classList.contains('is-probe')).toBe(true)
    expect(s.q('[data-fb-body]').textContent).toContain('Think again')
    expect(s.q('[data-fb-reveal]')).not.toBeNull()
    expect(wrongOpt.disabled).toBe(true)
    expect(checkBtn.disabled).toBe(true)

    s.click('[data-fb-close]')
    expect(s.q('[data-player-footer]').classList.contains('is-probe')).toBe(false)

    s.q('[data-val="forget"]').focus()
    s.press('1', { target: player })
    expect(s.q('[data-h1-blank]').classList.contains('is-filled')).toBe(true)
    s.press('Enter', { target: player })
    expect(player.classList.contains('is-graded')).toBe(true)
    expect(s.q('[data-player-footer]').classList.contains('is-ok')).toBe(true)
    expect(s.q('[data-fb-body]').textContent).toContain('Right')

    s.click(checkBtn)
    s.clickCenter('.pg-cell[data-cell="1"]')
    s.clickCenter('.pg-cell[data-cell="2"]')
    s.click(checkBtn)
    s.click(checkBtn)

    expect(checkBtn.disabled).toBe(true)
    s.click('[data-step-btn="reviews:1"]')
    s.click('[data-step-btn="reviews:1"]')
    s.click('[data-step-btn="gap:1"]')
    s.click('[data-step-btn="gap:1"]')
    s.click('[data-step-btn="gap:1"]')
    expect(checkBtn.disabled).toBe(false)
    s.click(checkBtn)
    s.click(checkBtn)

    expect(s.q('[data-slide="3"]').classList.contains('is-active')).toBe(true)
    expect(s.q('.pg-reset-mini').hidden).toBe(true)
    expect(s.q('[data-done-acc]').textContent).toBe('67%')
    expect(s.q('.pg-explore-btn').getAttribute('href')).toBe('#cards')
    expect(s.errors).toEqual([])
  })

  test('workbench supports ARIA tablists, persistent glossary Escape, order/blanks undo, code typing, and clickable logic pins', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })
    const mcqTab = s.q('[data-wb-tab="mcq"]')
    mcqTab.focus()
    s.press('ArrowRight', { target: mcqTab })
    expect(s.doc.activeElement?.getAttribute('data-wb-tab')).toBe('order')
    expect(s.q('[data-wb-tab="order"]').tabIndex).toBe(0)
    expect(mcqTab.tabIndex).toBe(-1)
    s.press('Home', { target: s.doc.activeElement })
    expect(s.doc.activeElement).toBe(mcqTab)

    s.click('[data-wb-mcq="right"]')
    expect(s.q('[data-wb-mcq-msg]').classList.contains('is-ok')).toBe(true)
    const gToggle = s.q('[data-g-toggle]')
    s.click(gToggle)
    expect(s.q('[data-g-pop]').hidden).toBe(false)
    s.press('Escape', { target: s.doc })
    expect(s.q('[data-g-pop]').hidden).toBe(true)
    expect(s.doc.activeElement).toBe(gToggle)

    s.click('[data-wb-tab="order"]')
    s.click('[data-chip="Learn one concept"]')
    s.click('[data-chip="Review again before forgetting"]')
    s.click('[data-placed-idx="1"]')
    expect(s.q('[data-chip="Review again before forgetting"]').classList.contains('is-used')).toBe(false)
    s.click('[data-chip="Test yourself without notes"]')
    s.click('[data-chip="Review again before forgetting"]')
    expect(s.q('[data-order-slots]').classList.contains('is-right')).toBe(true)

    s.click('[data-wb-tab="blanks"]')
    s.click('[data-bchip="increases"]')
    s.click('[data-bchip="rises"]')
    expect(s.q('[data-blanks-msg]').classList.contains('is-ok')).toBe(true)
    s.click('[data-wb-b="0"]')
    expect(s.q('[data-bchip="increases"]').classList.contains('is-used')).toBe(false)
    expect(s.q('[data-blanks-msg]').classList.contains('is-ok')).toBe(false)

    s.click('[data-wb-tab="type"]')
    s.click('[data-type-mode="code"]')
    s.type('[data-wb-type]', '  $ git status  ')
    s.click('[data-wb-type-check]')
    expect(s.q('[data-wb-entry]').classList.contains('is-right')).toBe(true)
    expect(s.q('[data-wb-type-msg]').classList.contains('is-ok')).toBe(true)

    s.click('[data-wb-tab="flashcards"]')
    expect(s.q('[data-fc-actions]').classList.contains('is-pre-flip')).toBe(true)
    s.click('[data-fc-card]')
    expect(s.q('[data-fc-actions]').classList.contains('is-pre-flip')).toBe(false)
    s.press('2', { target: s.q('#wb-panel-flashcards') })
    expect(s.q('[data-fc-box]').textContent).toContain('Box 3 · 7 days')

    s.click('[data-wb-tab="playground"]')
    s.click('[data-pg-tab="logic"]')
    s.q('#wb-pg-logic').scrollIntoView({ block: 'center', behavior: 'instant' })
    await s.waitForFrame(2)
    s.clickCenter('[data-pg-lg-pin="A"]')
    expect(s.q('[data-pg-lg-out]').textContent).toBe('OUT = (A XOR B) = 1')
    expect(s.q('[data-tt-row="10"]').classList.contains('is-now')).toBe(true)
    expect(s.errors).toEqual([])
  })

  test('narrow 320px/390px viewports have zero overflow, zero chrome or terminal overlap, working mobile walkthrough pills, and >=16px inputs', async () => {
    for (const [vp, theme] of [
      [{ width: 320, height: 740 }, 'light'],
      [VIEWPORTS.siteMobile, 'dark'],
    ]) {
      const s = await mountSite({ viewport: vp, theme })
      expect(s.auditLayout()).toEqual([])

      s.click('[data-how-pill="3"]')
      expect(s.q('#how-scrolly').dataset.step).toBe('3')
      expect(s.q('[data-how-mobile-title]').textContent).toContain('Open it in your browser')

      const bw = s.q('.how-browser-layer .bw')
      const lightsBox = bw.querySelector('.lights').getBoundingClientRect()
      const addrBox = bw.querySelector('.addr').getBoundingClientRect()
      expect(lightsBox.right).toBeLessThanOrEqual(addrBox.left + 1)

      s.click('[data-cov-jump="fail"]')
      expect(s.q('#coverage-demo').dataset.step).toBe('2')
      const covWinBox = s.q('.cov-win').getBoundingClientRect()
      const termBox = s.q('.cov-stage .term').getBoundingClientRect()
      expect(covWinBox.bottom).toBeLessThanOrEqual(termBox.top + 1)

      s.click('[data-wb-tab="playground"]')
      for (const inp of s.qa('#cards input, #cards select')) {
        const st = s.win.getComputedStyle(inp)
        if (st.display === 'none') continue
        expect(parseFloat(st.fontSize)).toBeGreaterThanOrEqual(16)
      }

      s.click('[data-closing-tab="book"]')
      expect(s.q('[data-closing-prompt]').textContent).toContain('PDF textbook')
      expect(s.errors).toEqual([])
      await s.unmount()
    }
  })

  test('@ui-sdk integrations support tabs arrows, tooltips, mobile collapsible, radio arrows, order Space/drag reorder, and window.agent snapshot', async () => {
    const s = await mountSite({ viewport: VIEWPORTS.wide, theme: 'light' })

    // Verbatim pitch lines + window.agent snapshot
    const bodyText = s.doc.body.textContent
    expect(bodyText).toContain("Turn any topic into a course you'll finish.")
    expect(bodyText).toContain('Small wins, and a reason to come back tomorrow.')
    const snap = s.win.agent.snapshot()
    const kinds = new Set(snap.map(x => x.component))
    expect(kinds.has('tabs')).toBe(true)
    expect(kinds.has('tooltip')).toBe(true)
    expect(kinds.has('radio')).toBe(true)

    // <ui-tooltip> opens on keyboard focus and hides on blur
    s.doc.dispatchEvent(new s.win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    const themeBtn = s.q('[data-theme-toggle]')
    themeBtn.focus()
    await s.waitForFrame()
    const themeTip = themeBtn.closest('ui-tooltip')?.querySelector('ui-tooltip-content')
    expect(themeTip).not.toBeNull()
    expect(themeTip.hidden).toBe(false)
    themeBtn.blur()

    // <ui-tabs> arrow navigation across Type subtabs and Closing tabs
    s.click('[data-wb-tab="type"]')
    const typeConcept = s.q('[data-type-mode="concept"]')
    typeConcept.focus()
    s.press('ArrowRight', { target: typeConcept })
    expect(s.doc.activeElement).toBe(s.q('[data-type-mode="code"]'))

    const closingFirst = s.q('[data-closing-tab]')
    closingFirst.focus()
    s.press('ArrowRight', { target: closingFirst })
    expect(s.doc.activeElement?.getAttribute('data-closing-tab')).not.toBe(closingFirst.getAttribute('data-closing-tab'))

    // <ui-radio-group> arrow navigation on Workbench MCQ
    s.click('[data-wb-tab="mcq"]')
    const mcqFirst = s.q('[data-wb-mcq-opts] .opt')
    mcqFirst.focus()
    s.press('ArrowDown', { target: mcqFirst })
    const mcqSecond = s.qa('[data-wb-mcq-opts] .opt')[1]
    expect(s.doc.activeElement).toBe(mcqSecond)
    expect(mcqSecond.getAttribute('aria-checked')).toBe('true')

    // <cfl-order-slots> Space+Arrow reorder and mouse pointer drag
    s.click('[data-wb-tab="order"]')
    s.click('[data-chip="Learn one concept"]')
    s.click('[data-chip="Review again before forgetting"]')
    s.click('[data-chip="Test yourself without notes"]')
    await s.flush()
    const beforeKbd = s.qa('cfl-order-item').map(el => el.getAttribute('value'))
    const firstItem = s.q('cfl-order-item')
    firstItem.focus()
    s.press(' ', { target: firstItem })
    expect(firstItem.hasAttribute('data-moving')).toBe(true)
    s.press('ArrowDown', { target: firstItem })
    s.press(' ', { target: firstItem })
    const afterKbd = s.qa('cfl-order-item').map(el => el.getAttribute('value'))
    expect(afterKbd[1]).toBe(beforeKbd[0])

    await s.flush()
    const dragItem = s.q('cfl-order-item')
    const r0 = dragItem.getBoundingClientRect()
    const sx = r0.left + r0.width / 2
    const sy = r0.top + r0.height / 2
    dragItem.dispatchEvent(new s.win.PointerEvent('pointerdown', { pointerId: 7, button: 0, buttons: 1, clientX: sx, clientY: sy, pointerType: 'mouse', bubbles: true }))
    s.doc.dispatchEvent(new s.win.PointerEvent('pointermove', { pointerId: 7, buttons: 1, clientX: sx, clientY: sy + r0.height + 16, pointerType: 'mouse', bubbles: true }))
    await s.waitForFrame()
    s.doc.dispatchEvent(new s.win.PointerEvent('pointerup', { pointerId: 7, button: 0, buttons: 0, clientX: sx, clientY: sy + r0.height + 16, pointerType: 'mouse', bubbles: true }))
    await s.waitForFrame()
    const afterDrag = s.qa('cfl-order-item').map(el => el.getAttribute('value'))
    expect(afterDrag[0]).not.toBe(afterKbd[0])
    expect(s.errors).toEqual([])
    await s.unmount()

    // Mobile collapsible nav open/close via <ui-collapsible>
    const mob = await mountSite({ viewport: VIEWPORTS.siteMobile, theme: 'dark' })
    expect(new Set(mob.win.agent.snapshot().map(x => x.component)).has('collapsible')).toBe(true)
    expect(mob.q('#mobile-nav').hidden).toBe(true)
    mob.click('[data-menu-btn]')
    expect(mob.q('#mobile-nav').hidden).toBe(false)
    mob.press('Escape', { target: mob.doc })
    await mob.waitForFrame()
    expect(mob.q('#mobile-nav').hidden).toBe(true)
    expect(mob.auditLayout()).toEqual([])
    expect(mob.errors).toEqual([])
    await mob.unmount()
  })
})
