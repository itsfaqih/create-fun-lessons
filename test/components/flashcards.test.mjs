import { describe, expect, test } from 'vitest'
import { VIEWPORTS, encodeVizFigure, mountCourse, mountFlashcards } from './harness.mjs'

describe('flashcards review deck', () => {
  test('supports lesson-authored cards, glossary fallback, 3D flip, and synthetic Document keydown events', async () => {
    const c = await mountFlashcards(
      [
        ['What is a <code>hook</code>?', 'A callback triggered on lifecycle transitions.'],
        ['Second term', 'Second answer.'],
      ],
      { glossary: [['Fallback', 'Glossary fallback definition.']] }
    )

    expect(c.state().F.queue.length).toBe(2)
    expect(c.q('.fc-front .fc-body').textContent).toBe('What is a hook?')
    expect(c.q('.fc-front .fc-head .fc-pips')).not.toBeNull()
    expect(c.q('.fc-front .fc-head .fc-stat').textContent).toContain('Box 0 · 1 / 2')
    expect(c.q('.fc-tap kbd.kbd-cue').textContent).toBe('Space')
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(false)

    c.press(' ', { target: c.doc })
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(true)
    expect(c.q('#fc-again kbd.kbd-cue').textContent).toBe('1')
    expect(c.q('#fc-good kbd.kbd-cue').textContent).toBe('2')

    const fcCard = c.q('#fc-card')
    fcCard.focus()
    fcCard.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    expect(fcCard.classList.contains('is-flipped')).toBe(false)
    expect(c.errors).toEqual([])
    await c.unmount()

    const fallback = await mountFlashcards([], {
      glossary: [['Index', 'Fast lookup structure.']],
    })
    expect(fallback.q('.fc-front .fc-body').textContent).toBe('Index')
    expect(fallback.q('.fc-head').textContent).toContain('Glossary')
    expect(fallback.errors).toEqual([])
  })

  test('does not flip #fc-card when interacting with embedded interactive visuals', async () => {
    const switchViz = encodeVizFigure(
      {
        type: 'switch',
        views: [
          { label: 'Fast path', hi: ['a'], note: 'Uses cache.' },
          { label: 'Slow path', hi: ['b'], note: 'Reads disk.' },
        ],
      },
      {
        svg: `<svg viewBox="0 0 320 56" role="img" aria-label="Fast vs slow path">
  <g data-id="a"><rect class="box" x="10" y="10" width="120" height="34" rx="8"/><text x="70" y="27" dy=".35em" text-anchor="middle">Cache</text></g>
  <g data-id="b"><rect class="box" x="180" y="10" width="120" height="34" rx="8"/><text x="240" y="27" dy=".35em" text-anchor="middle">Disk</text></g>
</svg>`,
      }
    )

    const c = await mountFlashcards([['Cache lookup', `<p>Tap tabs without flipping.</p>${switchViz}`]])
    c.click('#fc-flip')
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(true)

    c.click('.fc-back .viz-tab[data-vi="1"]')
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(true)
    expect(c.q('.fc-back .viz-note').textContent).toBe('Reads disk.')
    expect(c.errors).toEqual([])
  })

  test('schedules Leitner boxes on Again and Got it, handles scope filters, and clears layout audits', async () => {
    const c = await mountCourse({
      units: [
        {
          id: 'u1',
          title: 'Unit 1',
          blurb: 'First unit',
          color: '#1f9d6b',
          dark: '#157a52',
          lessons: [{
            id: 'u1l1',
            title: 'L1',
            recap: 'Done',
            flashcards: [
              ['Card A', 'Answer A'],
              ['Card B', 'Answer B'],
            ],
            cards: [{ t: 'learn', h: 'H1', body: '<p>Body</p>' }],
          }],
        },
        {
          id: 'u2',
          title: 'Unit 2',
          blurb: 'Second unit',
          color: '#2563eb',
          dark: '#1d4ed8',
          lessons: [{
            id: 'u2l1',
            title: 'L2',
            recap: 'Done',
            flashcards: [['Card C', 'Answer C']],
            cards: [{ t: 'learn', h: 'H2', body: '<p>Body</p>' }],
          }],
        },
      ],
      glossary: [['Term G', 'Glossary term.']],
    })

    c.cfl.startFlashcards('due')
    expect(c.qa('[data-fc-scope]').map(b => b.dataset.fcScope)).toEqual(['due', 'all', 'unit:u1', 'unit:u2', 'glossary'])
    expect(c.qa('[data-fc-scope]').every(b => !!b.querySelector('.fc-cnt'))).toBe(true)
    expect(c.win.getComputedStyle(c.q('.fc-filters')).flexWrap).toBe('nowrap')

    const firstId = c.state().F.queue[0].id
    c.press(' ')
    c.press('1')
    expect(c.state().S.fc[firstId][0]).toBe(0)
    expect(c.state().F.queue.length).toBe(4)

    for (let i = 0; i < 3; i++) {
      c.press('Enter')
      c.press('ArrowRight')
    }

    expect(c.q('.done h2').textContent).toBe('Deck complete')
    expect(c.q('.done .tiles').textContent).toContain('67%')
    expect(c.state().S.fc[firstId][0]).toBe(1)

    await c.flush()
    c.click('[data-fc-scope="due"]')
    expect(c.q('.done h2').textContent).toBe('All caught up')

    await c.flush()
    c.click('[data-fc-scope="glossary"]')
    expect(c.q('.fc-front .fc-body').textContent).toBe('Term G')

    await c.flush()
    const fcTabG = c.q('[data-fc-scope="glossary"]')
    fcTabG.focus()
    c.press('ArrowLeft', { target: fcTabG })
    await c.flush()
    await c.waitForFrame()
    expect(c.doc.activeElement).not.toBe(fcTabG)
    expect(c.doc.activeElement?.matches('[data-fc-scope]')).toBe(true)
    expect(c.doc.activeElement?.dataset.fcScope).toBe(c.state().F.scope)

    for (const [vp, theme] of [
      [VIEWPORTS.narrow, 'light'],
      [VIEWPORTS.mobile, 'dark'],
      [VIEWPORTS.desktop, 'dark'],
    ]) {
      c.setViewport(vp)
      c.setTheme(theme)
      expect(c.auditLayout()).toEqual([])
    }
    expect(c.errors).toEqual([])
  })
})
