import { describe, expect, test } from 'vitest'
import { VIEWPORTS, mountCourse, mountReview } from './harness.mjs'

describe('home map, navigation, persistence, and spaced repetition review', () => {
  test('home map renders minimal progress, persists resume across reload, handles blocked storage, and resets units cleanly', async () => {
    const units = [
      {
        id: 'u1',
        title: 'Unit 1',
        blurb: 'First',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [
          { id: 'u1l1', title: 'Intro', recap: 'R1.', cards: [{ t: 'learn', h: 'A1', body: '<p>One</p>' }, { t: 'learn', h: 'A2', body: '<p>Two</p>' }] },
          { id: 'u1l2', title: 'Next', recap: 'R2.', cards: [{ t: 'learn', h: 'B1', body: '<p>Three</p>' }] },
        ],
      },
      {
        id: 'u2',
        title: 'Unit 2',
        blurb: 'Second',
        color: '#2563eb',
        dark: '#1d4ed8',
        lessons: [
          { id: 'u2l1', title: 'Deep', recap: 'R3.', cards: [{ t: 'learn', h: 'C1', body: '<p>Four</p>' }] },
        ],
      },
    ]
    const c = await mountCourse({
      units,
      playgrounds: [
        {
          id: 'pg-1',
          title: 'Addition lab',
          unit: 'u1',
          summary: 'Practice sums.',
          spec: { kind: 'arithmetic', ops: ['+'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '10', b: '20', op: '+', base: 10 } },
        },
      ],
    })

    expect(c.q('.overall > span').textContent).toBe('0 / 3 lessons')
    expect(c.q('.saved .saved-ic svg')).not.toBeNull()
    expect(c.win.getComputedStyle(c.doc.body).backgroundColor).not.toBe(
      c.win.getComputedStyle(c.q('.unit')).backgroundColor
    )
    expect(c.app.textContent).not.toMatch(/\bXP\b|\bstreak\b/i)
    expect(c.qa('#bnav .bnav-tab').map(b => b.textContent.trim())).toEqual([
      'Learn',
      'Review Quiz',
      'Flashcards',
      'Playground',
    ])
    expect(c.q('#bnav [data-nav="learn"]').getAttribute('aria-current')).toBe('page')
    expect(c.q('.topbar #theme-toggle')).not.toBeNull()
    expect(c.q('.topbar #fc-open')).toBeNull()
    expect(c.q('#review-open')).toBeNull()
    expect(c.q('#pg-open')).toBeNull()

    c.click('#theme-toggle')
    expect(c.doc.documentElement.dataset.theme || 'auto').toBe('auto')
    c.click('#theme-toggle')
    expect(c.doc.documentElement.dataset.theme).toBe('dark')
    expect(c.doc.documentElement.classList.contains('dark')).toBe(true)
    await c.reload()
    expect(c.doc.documentElement.dataset.theme).toBe('dark')
    expect(c.doc.documentElement.classList.contains('dark')).toBe(true)
    c.click('#theme-toggle')
    expect(c.doc.documentElement.dataset.theme).toBe('light')

    c.press('?')
    expect(c.q('#cfl-dialog').open).toBe(true)
    expect(c.q('#cfl-dlg-title').textContent).toBe('Keyboard shortcuts')
    c.click('#cfl-dlg-ok')
    expect(c.q('#cfl-dialog').open).toBe(false)

    c.click('[data-lesson="u1l1"]')
    expect(c.q('#bnav').hidden).toBe(true)
    c.click('#cta')
    expect(c.q('.panel h3').textContent).toBe('A2')

    c.click('#prev')
    expect(c.q('.panel h3').textContent).toBe('A1')
    expect(c.state().S.cur.pos).toBe(1)

    await c.reload()
    const resume = c.q('#resume')
    expect(resume).not.toBeNull()
    expect(resume.textContent).toContain('Continue where you left off')
    expect(resume.textContent).toContain('Card 2 of 2')

    c.click('#resume')
    expect(c.q('.panel h3').textContent).toBe('A2')
    c.click('#cta')
    c.click('#cta')
    expect(c.q('.panel h3').textContent).toBe('B1')
    c.click('#cta')
    expect(c.q('.done h2').textContent).toBe('Lesson complete')
    expect(c.q('#cta').textContent).toBe('Next: Deep')

    const onPop = new Promise(resolve => c.win.addEventListener('popstate', resolve, { once: true }))
    c.cfl.leaveLesson()
    await onPop
    await c.waitForFrame()
    expect(c.q('#bnav').hidden).toBe(false)
    expect(c.q('.overall > span').textContent).toBe('2 / 3 lessons')
    expect(c.qa('.unit-bar').length).toBe(2)
    const u1Path = c.q('#unit-path-0')
    expect(u1Path.hidden).toBe(true)
    expect(c.q('[data-toggle-unit="u1"]').textContent).toContain('Show')
    c.click('[data-toggle-unit="u1"]')
    expect(u1Path.hidden).toBe(false)
    expect(c.q('[data-toggle-unit="u1"]').textContent).toContain('Hide')
    const lresetRect = c.q('.lreset').getBoundingClientRect()
    expect(lresetRect.width).toBeGreaterThanOrEqual(40)
    expect(lresetRect.height).toBeGreaterThanOrEqual(40)

    c.click('[data-lesson="u2l1"]')
    c.click('#cta')
    expect(c.q('.done h2').textContent).toBe('Course complete')
    expect(c.q('#cta').textContent).toBe('Back to Learn')
    c.cfl.showHome()
    expect(c.q('.overall > span').textContent).toBe('3 / 3 lessons')

    const resetUnit0 = c.q('[data-reset-unit="0"]')
    resetUnit0.focus()
    c.click(resetUnit0)
    expect(c.q('#cfl-dialog').open).toBe(true)
    c.press('Escape', { target: c.q('#cfl-dialog-content') })
    await c.waitForFrame()
    expect(c.q('#cfl-dialog').open).toBe(false)
    expect(c.doc.activeElement).toBe(resetUnit0)

    c.click('[data-reset-unit="0"]')
    expect(c.q('#cfl-dialog').open).toBe(true)
    const dlgEntry = c.win.agent.snapshot().find(x => x.component === 'dialog' && x.open)
    expect(dlgEntry?.buttons).toContain('Reset unit')
    const denied = await c.win.agent.act({
      steps: [{ ref: dlgEntry.ref, action: 'press', args: ['Reset unit'] }],
    })
    expect(denied.ok).toBe(false)
    expect(c.q('#cfl-dialog').open).toBe(true)
    c.click('#cfl-dlg-cancel')
    expect(c.q('#cfl-dialog').open).toBe(false)
    expect(c.q('.overall > span').textContent).toBe('3 / 3 lessons')

    c.click('[data-reset-unit="0"]')
    c.click('#cfl-dlg-ok')
    expect(c.q('.overall > span').textContent).toBe('1 / 3 lessons')
    expect(c.state().S.done).toEqual({ u2l1: true })

    let copiedBackup = ''
    Object.defineProperty(c.win.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async v => { copiedBackup = v } },
    })
    c.q('#backup').open = true
    c.click('#copy')
    await c.waitForFrame(2)
    expect(copiedBackup).toBe(c.q('#code').value)
    expect(c.q('#copy').classList.contains('is-copied')).toBe(true)
    expect(c.q('#msg').textContent).toBe('')

    c.q('#paste').value = 'not-a-valid-code'
    c.click('#restore')
    expect(c.q('#msg').classList.contains('is-err')).toBe(true)

    const code = c.q('#code').value
    const blocked = await mountCourse({ blockStorage: true, units })
    expect(blocked.q('.saved.warn .saved-ic svg')).not.toBeNull()
    expect(blocked.q('#backup').open).toBe(true)
    blocked.q('#paste').value = code
    blocked.click('#restore')
    expect(blocked.q('.overall > span').textContent).toBe('1 / 3 lessons')
    expect(blocked.errors).toEqual([])
  })

  test('spaced repetition review supports filters, schedules Box 0 on miss/probe, and Repeat lesson restarts source lesson', async () => {
    const c = await mountCourse({
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Unit',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'HTTP Codes',
          recap: '404 means not found.',
          cards: [
            { t: 'learn', h: 'Status basics', body: '<p>200 OK, 404 Not Found.</p>' },
            {
              t: 'mcq',
              q: 'Which status means missing route?',
              o: ['200', '404', '500'],
              a: 1,
              wrong: { 0: '200 indicates success.' },
              why: '404 means not found.',
            },
            {
              t: 'mcq',
              q: 'Which status means server fault?',
              o: ['500', '204'],
              a: 0,
              why: '500 is Internal Server Error.',
            },
          ],
        }],
      }],
    })

    c.cfl.startReview('due')
    expect(c.q('.done h2').textContent).toBe('No reviews due yet')
    expect(c.win.getComputedStyle(c.q('.fc-filters')).flexWrap).toBe('nowrap')
    expect(c.qa('[data-sr-scope]').every(b => !!b.querySelector('.fc-cnt'))).toBe(true)
    c.click('#sr-alt')
    expect(c.state().L.scope).toBe('all')
    expect(c.state().L.queue.length).toBe(2)

    c.click('.opt[data-i="0"]')
    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')
    c.click('.opt[data-i="1"]')
    c.click('#cta')

    expect(c.q('#fb').textContent).toContain('Reset to Box 0')
    expect(c.q('#repeat-lesson').textContent).toContain('Repeat lesson: HTTP Codes')
    const firstSrId = c.cfl.QUIZ_ITEMS[0].id
    expect(c.state().S.sr[firstSrId][0]).toBe(0)

    c.click('#cta')
    c.click('.opt[data-i="0"]')
    c.click('#cta')
    expect(c.q('#fb').textContent).toContain('Box 1')
    c.click('#cta')

    expect(c.q('.done h2').textContent).toBe('Review complete')
    expect(c.q('.sr-missed')).not.toBeNull()

    for (const [vp, theme] of [
      [VIEWPORTS.mobile, 'light'],
      [VIEWPORTS.desktop, 'dark'],
    ]) {
      c.setViewport(vp)
      c.setTheme(theme)
      expect(c.auditLayout()).toEqual([])
    }

    c.click('[data-repeat-lesson="u1l1"]')
    expect(c.state().L.mode).toBe('lesson')
    expect(c.state().L.lesson.id).toBe('u1l1')
    expect(c.state().L.pos).toBe(0)
    expect(c.q('.panel h3').textContent).toBe('Status basics')

    const weakOnly = await mountReview(
      [
        {
          id: 'u1l1',
          title: 'Seeded Lesson',
          recap: 'Recap.',
          cards: [
            { t: 'mcq', q: 'Weak question', o: ['Right', 'Wrong'], a: 0, why: 'Right.' },
            { t: 'mcq', q: 'Strong question', o: ['Right', 'Wrong'], a: 0, why: 'Right.' },
          ],
        },
      ],
      { scope: 'all' }
    )
    const items = weakOnly.cfl.QUIZ_ITEMS
    weakOnly.cfl.setS({
      done: { u1l1: true },
      cur: null,
      sr: {
        [items[0].id]: [0, 0],
        [items[1].id]: [2, 999999],
      },
    })
    weakOnly.cfl.startReview('weak')
    expect(weakOnly.state().L.queue.length).toBe(1)
    expect(weakOnly.q('.panel h3').textContent).toBe('Weak question')
    expect(weakOnly.errors).toEqual([])
  })

  test('4-tab bottom bar switches views with single-entry history, keyboard support, empty states, and zero overlap across viewports and themes', async () => {
    const c = await mountCourse({
      glossary: [['Route', 'Maps an HTTP path to a handler.']],
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Routing',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'Routes',
          recap: 'Done.',
          flashcards: [
            ['What maps a path?', 'A router entry.'],
            ['Second card', 'Second back.'],
          ],
          cards: [
            { t: 'learn', h: 'Intro', body: '<p>See <span class="g-term" data-term="Route">route</span>.</p>' },
            {
              t: 'mcq',
              q: 'Which checks the <span class="g-term" data-term="Route">route</span>?',
              o: ['Router', 'Logger', 'Cache'],
              a: 0,
              wrong: { 1: 'Logger only records requests.' },
              why: 'Router matches the path.',
            },
          ],
        }],
      }],
      playgrounds: [{
        id: 'pg-1',
        title: 'Addition lab',
        unit: 'u1',
        summary: 'Practice sums.',
        spec: { kind: 'arithmetic', ops: ['+'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '12', b: '34', op: '+', base: 10 } },
      }],
    })

    // Seed 1 completed lesson with 1 due quiz in Box 0 so both Review Quiz and Flashcards show live due badges
    const qId = c.cfl.QUIZ_ITEMS[0].id
    c.cfl.setS({ done: { u1l1: true }, cur: null, sr: { [qId]: [0, 0] } })
    c.cfl.renderHome()

    expect(c.q('#bnav').hidden).toBe(false)
    expect(c.q('[data-nav="review"] .bnav-badge').textContent).toBe('1')
    expect(c.q('[data-nav="flashcards"] .bnav-badge').textContent).toBe('2')
    expect(c.q('[data-nav="playground"] .bnav-badge').hidden).toBe(true)

    // Switch across all 4 tabs; single-entry browser history returns to Learn in one Back step
    c.click('[data-nav="review"]')
    expect(c.state().L.mode).toBe('review')
    expect(c.q('[data-nav="review"]').getAttribute('aria-current')).toBe('page')
    expect(c.q('[data-nav="learn"]').hasAttribute('aria-current')).toBe(false)

    c.click('.opt[data-i="1"]')
    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')
    for (const [vp, theme] of [
      [VIEWPORTS.narrow, 'light'],
      [VIEWPORTS.mobile, 'dark'],
      [VIEWPORTS.desktop, 'dark'],
    ]) {
      c.setViewport(vp)
      c.setTheme(theme)
      expect(c.auditLayout()).toEqual([])
    }

    // Open glossary popover inside Review and confirm it avoids #bnav
    c.click('.panel h3 .g-term')
    const popRect = c.q('#g-pop').getBoundingClientRect()
    const bnavRect = c.q('#bnav').getBoundingClientRect()
    expect(popRect.bottom).toBeLessThanOrEqual(bnavRect.top + 1)

    // Keyboard navigation on #bnav (arrows move focus across all 4 tabs and wrap without triggering actions)
    const revTab = c.q('[data-nav="review"]')
    revTab.focus()
    c.press('ArrowRight', { target: revTab })
    expect(c.doc.activeElement).toBe(c.q('[data-nav="flashcards"]'))
    c.press('ArrowRight', { target: c.doc.activeElement })
    expect(c.doc.activeElement).toBe(c.q('[data-nav="playground"]'))
    c.press('ArrowRight', { target: c.doc.activeElement })
    expect(c.doc.activeElement).toBe(c.q('[data-nav="learn"]'))
    c.click('[data-nav="flashcards"]')
    expect(c.state().F).not.toBeNull()
    expect(c.q('[data-nav="flashcards"]').getAttribute('aria-current')).toBe('page')

    // Flip flashcard and check #fc-footer never overlaps #bnav; ArrowLeft inside #bnav does not rate card
    c.click('#fc-flip')
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(true)
    const fcTab = c.q('[data-nav="flashcards"]')
    fcTab.focus()
    c.press('ArrowLeft', { target: fcTab })
    expect(c.doc.activeElement).toBe(c.q('[data-nav="review"]'))
    expect(c.state().F.pos).toBe(0)
    for (const [vp, theme] of [
      [VIEWPORTS.narrow, 'light'],
      [VIEWPORTS.mobile, 'dark'],
      [VIEWPORTS.desktop, 'light'],
    ]) {
      c.setViewport(vp)
      c.setTheme(theme)
      expect(c.auditLayout()).toEqual([])
    }

    c.click('[data-nav="playground"]')
    expect(c.state().P).not.toBeNull()
    expect(c.q('[data-nav="playground"]').getAttribute('aria-current')).toBe('page')
    expect(c.auditLayout()).toEqual([])

    // Open glossary sidebar above #bnav
    c.click('#g-open')
    expect(c.q('#g-sidebar').hidden).toBe(false)
    c.click('#g-close')

    // Single browser Back pops back to Learn regardless of how many tabs were visited
    const onPop = new Promise(resolve => c.win.addEventListener('popstate', resolve, { once: true }))
    c.win.history.back()
    await onPop
    await c.waitForFrame()
    expect(c.state().L).toBeNull()
    expect(c.state().F).toBeNull()
    expect(c.state().P).toBeNull()
    expect(c.q('[data-nav="learn"]').getAttribute('aria-current')).toBe('page')
    expect(c.auditLayout()).toEqual([])
    expect(c.errors).toEqual([])
    await c.unmount()

    // Course with no quizzes, no flashcards, and no playgrounds shows helpful empty states instead of dead buttons
    const bare = await mountCourse({
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Reading only',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'Notes',
          recap: 'Done.',
          cards: [{ t: 'learn', h: 'Only reading', body: '<p>Plain text.</p>' }],
        }],
      }],
    })
    for (const [tab, heading] of [
      ['review', 'No review quizzes in this course'],
      ['flashcards', 'No flashcards in this course'],
      ['playground', 'No playgrounds in this course'],
    ]) {
      const btn = bare.q(`[data-nav="${tab}"]`)
      expect(btn.dataset.empty).toBe('true')
      btn.click()
      expect(bare.q('.done h2').textContent).toBe(heading)
      expect(bare.q(`[data-nav="${tab}"]`).getAttribute('aria-current')).toBe('page')
      expect(bare.auditLayout()).toEqual([])
      const backPop = new Promise(resolve => bare.win.addEventListener('popstate', resolve, { once: true }))
      bare.click('#empty-learn')
      await backPop
      await bare.waitForFrame()
      expect(bare.q('[data-nav="learn"]').getAttribute('aria-current')).toBe('page')
    }
    expect(bare.errors).toEqual([])
  })

  test('audit regressions: mobile unit header, confirm guard, theme tooltip sync, review tab focus, and WCAG contrast', async () => {
    const sampleRGBA = (doc, color, baseRgba = [255, 255, 255, 255]) => {
      const c = doc.createElement('canvas')
      c.width = 1
      c.height = 1
      const ctx = c.getContext('2d')
      ctx.fillStyle = `rgb(${baseRgba[0]} ${baseRgba[1]} ${baseRgba[2]})`
      ctx.fillRect(0, 0, 1, 1)
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      return [...ctx.getImageData(0, 0, 1, 1).data]
    }
    const lum = ([r, g, b]) => {
      const ch = [r, g, b].map(v => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
    }
    const contrastOver = (doc, fg, bg, backdrop = [255, 255, 255, 255]) => {
      const bgRgba = sampleRGBA(doc, bg, backdrop)
      const fgRgba = sampleRGBA(doc, fg, bgRgba)
      const l1 = lum(fgRgba)
      const l2 = lum(bgRgba)
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }

    const c = await mountCourse({
      units: [
        {
          id: 'u1',
          title: 'Functions',
          blurb: 'Pass data into functions and return results cleanly.',
          color: '#1f9d6b',
          dark: '#157a52',
          lessons: [{
            id: 'u1l1',
            title: 'Intro',
            recap: 'Done.',
            cards: [{
              t: 'mcq',
              q: 'Pick one',
              o: ['Right', 'Wrong', 'Other'],
              a: 0,
              wrong: { 1: 'Wrong hint.' },
              why: 'Right.',
            }],
          }],
        },
        {
          id: 'u2',
          title: 'Using Libraries',
          blurb: 'Import modules and reuse tested helpers across files.',
          color: '#2563eb',
          dark: '#1d4ed8',
          lessons: [{ id: 'u2l1', title: 'Imports', recap: 'Done.', cards: [{ t: 'learn', h: 'H', body: '<p>B</p>' }] }],
        },
      ],
      playgrounds: [
        {
          id: 'pg-1',
          title: 'Sum lab',
          unit: 'u1',
          summary: 'Sums.',
          spec: { kind: 'arithmetic', ops: ['+', '-'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '12', b: '34', op: '+', base: 10 } },
        },
        {
          id: 'pg-2',
          title: 'Sub lab',
          unit: 'u1',
          summary: 'Sub.',
          spec: { kind: 'arithmetic', ops: ['+', '-'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '20', b: '10', op: '+', base: 10 } },
        },
      ],
    })

    expect(c.q('#cfl-dlg-ok').hasAttribute('data-agent-confirm')).toBe(true)
    c.press('?')
    expect(c.q('#cfl-dialog').open).toBe(true)
    c.click('#cfl-dlg-ok')
    await c.waitForFrame(2)
    expect(c.q('#cfl-dlg-ok').hasAttribute('data-agent-confirm')).toBe(true)

    const thBtn = c.q('#theme-toggle')
    expect(thBtn.hasAttribute('title')).toBe(false)
    const tipEl = thBtn.closest('ui-tooltip').querySelector('ui-tooltip-content')
    c.click(thBtn)
    await c.waitForFrame()
    expect(tipEl.textContent).toBe(`Theme: ${thBtn.querySelector('span').textContent}`)
    c.click(thBtn)
    await c.waitForFrame()
    expect(tipEl.textContent).toBe(`Theme: ${thBtn.querySelector('span').textContent}`)
    if (c.doc.documentElement.classList.contains('dark')) {
      c.click(thBtn)
      await c.waitForFrame()
    }

    c.cfl.setS({ done: { u1l1: true }, cur: null, sr: { [c.cfl.QUIZ_ITEMS[0].id]: [0, 0] } })
    c.cfl.renderHome()
    await c.waitForFrame()

    for (const vp of [VIEWPORTS.narrow, VIEWPORTS.mobile]) {
      c.setViewport(vp)
      await c.waitForFrame()
      const h2R = c.q('#unit-card-0 h2').getBoundingClientRect()
      const pR = c.q('#unit-card-0 .unit-head p').getBoundingClientRect()
      const actsR = c.q('#unit-card-0 .unit-acts').getBoundingClientRect()
      const dotR = c.q('#unit-card-0 .unit-head small i').getBoundingClientRect()
      expect(h2R.width).toBeGreaterThanOrEqual(200)
      expect(actsR.top).toBeGreaterThanOrEqual(pR.bottom - 1)
      expect(dotR.width).toBeGreaterThanOrEqual(7)
    }

    c.setViewport(VIEWPORTS.desktop)
    c.setTheme('light')
    await c.waitForFrame()
    c.click('[data-toggle-unit="u1"]')
    await c.waitForFrame()
    const bodyBg = c.win.getComputedStyle(c.doc.body).backgroundColor
    const cardBg = c.win.getComputedStyle(c.q('.unit')).backgroundColor
    const mutedFg = c.win.getComputedStyle(c.q('#unit-card-0 .unit-head p')).color
    const badgeBg = c.win.getComputedStyle(c.q('#unit-card-0 .unit-head .badge')).backgroundColor
    expect(contrastOver(c.doc, mutedFg, bodyBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastOver(c.doc, mutedFg, badgeBg, sampleRGBA(c.doc, cardBg))).toBeGreaterThanOrEqual(4.5)

    const doneDotSt = c.win.getComputedStyle(c.q('#unit-card-0 .node.is-done .dot'))
    expect(contrastOver(c.doc, doneDotSt.color, doneDotSt.backgroundColor)).toBeGreaterThanOrEqual(4.5)
    const startBadgeSt = c.win.getComputedStyle(c.q('#unit-card-1 .node.next .badge'))
    expect(contrastOver(c.doc, startBadgeSt.color, startBadgeSt.backgroundColor)).toBeGreaterThanOrEqual(4.5)

    c.click('[data-reset-unit="0"]')
    await c.waitForFrame()
    const okBtnSt = c.win.getComputedStyle(c.q('#cfl-dlg-ok'))
    const dlgBg = c.win.getComputedStyle(c.q('#cfl-dialog-content')).backgroundColor
    expect(contrastOver(c.doc, okBtnSt.color, okBtnSt.backgroundColor, sampleRGBA(c.doc, dlgBg))).toBeGreaterThanOrEqual(4.5)
    c.click('#cfl-dlg-cancel')
    await c.waitForFrame()

    c.setTheme('dark')
    await c.waitForFrame()
    const darkCardBg = c.win.getComputedStyle(c.q('.unit')).backgroundColor
    const darkDoneDotSt = c.win.getComputedStyle(c.q('#unit-card-0 .node.is-done .dot'))
    expect(contrastOver(c.doc, darkDoneDotSt.color, darkDoneDotSt.backgroundColor)).toBeGreaterThanOrEqual(4.5)
    const darkBlueDotSt = c.win.getComputedStyle(c.q('#unit-card-1 .node.next .dot'))
    expect(contrastOver(c.doc, darkBlueDotSt.color, darkCardBg)).toBeGreaterThanOrEqual(4.5)

    c.setTheme('light')
    c.click('[data-nav="review"]')
    await c.waitForFrame()
    const dueTab = c.q('[data-sr-scope="due"]')
    dueTab.focus()
    c.press('ArrowRight', { target: dueTab })
    await c.flush()
    await c.waitForFrame()
    expect(c.doc.activeElement?.matches('[data-sr-scope]')).toBe(true)
    expect(c.doc.activeElement?.dataset.srScope).toBe(c.state().L.scope)
    expect(c.state().L.scope).not.toBe('due')
    expect(c.errors).toEqual([])
  })
})
