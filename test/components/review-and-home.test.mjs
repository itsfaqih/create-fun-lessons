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
    expect(c.app.textContent).not.toMatch(/\bXP\b|\bstreak\b/i)
    expect(c.q('#pg-open')).not.toBeNull()

    c.click('[data-lesson="u1l1"]')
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

    const onPop = new Promise(resolve => c.win.addEventListener('popstate', resolve, { once: true }))
    c.cfl.leaveLesson()
    await onPop
    await c.waitForFrame()
    expect(c.q('.overall > span').textContent).toBe('2 / 3 lessons')

    c.win.confirm = () => true
    c.click('[data-lesson="u2l1"]')
    c.click('#cta')
    c.click('#cta')
    c.cfl.showHome()
    expect(c.q('.overall > span').textContent).toBe('3 / 3 lessons')

    c.click('[data-reset-unit="0"]')
    expect(c.q('.overall > span').textContent).toBe('1 / 3 lessons')
    expect(c.state().S.done).toEqual({ u2l1: true })

    const code = c.q('#code').value
    const blocked = await mountCourse({ blockStorage: true, units })
    expect(blocked.q('.saved.warn')).not.toBeNull()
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
})
