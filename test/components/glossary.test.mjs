import { describe, expect, test } from 'vitest'
import { VIEWPORTS, encodeVizFigure, mountCourse, mountGlossary } from './harness.mjs'

describe('glossary sidebar, search, rich media, and inline popovers', () => {
  test('sidebar opens without horizontal overflow at 360px, 400px, and 1280px and supports fuzzy search + Escape', async () => {
    const entries = [
      ['Card', 'One screen in a lesson.'],
      ['Visual', 'An inline SVG diagram or interactive stepper.'],
      ['Backpressure', 'Slowing producers when buffers fill up.'],
    ]

    for (const [vp, theme] of [
      [VIEWPORTS.narrow, 'light'],
      [VIEWPORTS.mobile, 'dark'],
      [VIEWPORTS.desktop, 'light'],
    ]) {
      const c = await mountGlossary(entries, { viewport: vp, theme, open: true })
      expect(c.q('#g-sidebar').hidden).toBe(false)
      expect(c.auditLayout(c.q('#g-sidebar'))).toEqual([])
      expect(c.doc.documentElement.scrollWidth).toBeLessThanOrEqual(c.doc.documentElement.clientWidth + 1)

      c.type('#g-search', 'vsl')
      expect(c.qa('#g-list dt').map(el => el.textContent.trim())).toEqual(['Visual'])
      expect(c.qa('#g-list mark.g-mark').length).toBeGreaterThan(0)

      c.type('#g-search', 'buffers')
      expect(c.qa('#g-list dt').map(el => el.textContent.trim())).toEqual(['Backpressure'])
      expect(c.q('#g-list dd mark.g-mark').textContent.toLowerCase()).toBe('buffers')

      c.type('#g-search', 'zzzzz')
      expect(c.q('#g-list .g-empty').textContent).toBe('No matching terms.')

      c.press('Escape')
      expect(c.q('#g-sidebar').hidden).toBe(true)
      expect(c.errors).toEqual([])
      await c.unmount()
    }
  })

  test('renders rich media glossary entries in sidebar and scrollable popover cleanly', async () => {
    const switchViz = encodeVizFigure(
      {
        type: 'switch',
        views: [
          { label: 'One', hi: ['n1'], note: 'First mode.' },
          { label: 'Two', hi: ['n2'], note: 'Second mode.' },
        ],
      },
      {
        svg: `<svg viewBox="0 0 320 52" role="img" aria-label="Two modes">
  <g data-id="n1"><rect class="box" x="12" y="10" width="100" height="30" rx="6"/><text x="62" y="25" dy=".35em" text-anchor="middle">Mode 1</text></g>
  <g data-id="n2"><rect class="box" x="200" y="10" width="100" height="30" rx="6"/><text x="250" y="25" dy=".35em" text-anchor="middle">Mode 2</text></g>
</svg>`,
      }
    )

    const richDef = `<p>Full rich glossary entry.</p>
${switchViz}
<table class="tbl"><tr><th>Key</th><th>Role</th></tr><tr><td>A</td><td>Primary</td></tr></table>
<div class="tip">Short glossary tip.</div>
<pre><code>const g = 1</code></pre>`

    const c = await mountGlossary([['Pipeline', richDef]], {
      viewport: VIEWPORTS.mobile,
      bodyHtml: '<p>Inspect the <span class="g-term" data-term="Pipeline">pipeline</span> entry.</p>',
    })

    c.click('.panel .g-term')
    const pop = c.q('#g-pop')
    expect(pop.hidden).toBe(false)
    expect(pop.classList.contains('is-pinned')).toBe(true)
    expect(pop.classList.contains('is-sheet')).toBe(true)
    expect(c.q('#g-pop-all')).not.toBeNull()
    expect(pop.querySelectorAll('.viz-tab').length).toBe(2)
    expect(pop.querySelectorAll('pre code [class*="hljs-"]').length).toBeGreaterThan(0)
    expect(c.auditLayout(pop)).toEqual([])

    c.click('.g-pop .viz-tab[data-vi="1"]')
    expect(c.q('.g-pop .viz-note').textContent).toBe('Second mode.')
    expect(c.q('#g-pop').hidden).toBe(false)

    c.click('#g-pop-all')
    expect(pop.hidden).toBe(true)
    expect(c.q('#g-sidebar').hidden).toBe(false)
    expect(c.q('#g-search').value).toBe('Pipeline')
    expect(c.q('#g-list dt mark.g-mark').textContent).toBe('Pipeline')
    c.click('#g-close')

    c.click('.panel .g-term')
    c.click('#g-pop-close')
    expect(pop.hidden).toBe(true)

    const gOpen = c.q('#g-open')
    gOpen.focus()
    c.click(gOpen)
    expect(c.q('#g-sidebar .viz-tab')).not.toBeNull()
    expect(c.auditLayout(c.q('#g-sidebar'))).toEqual([])
    await c.waitForFrame()
    c.press('Escape', { target: c.q('#g-sidebar') })
    await c.waitForFrame()
    expect(c.q('#g-sidebar').hidden).toBe(true)
    expect(c.doc.activeElement).toBe(gOpen)
    expect(c.errors).toEqual([])
  })

  test('wires only explicit .g-term spans for homographs, remains idempotent, and opens popovers inside quiz fields and recap', async () => {
    const c = await mountCourse({
      glossary: [
        ['Branch', 'A movable pointer to a commit in Git.'],
        ['Head', 'Pointer to the checked-out branch or commit.'],
      ],
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Unit',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'Branches',
          recap: 'A <span class="g-term" data-term="Branch">branch</span> moves on every commit.',
          cards: [
            {
              t: 'learn',
              h: 'Two meanings',
              body: '<p>A tree branch is wood, while a Git <span class="g-term" data-term="Branch">branch</span> is a ref. <code>branch</code> stays literal.</p>',
            },
            {
              t: 'mcq',
              q: 'Which pointer tracks your current <span class="g-term" data-term="Branch">branch</span>?',
              o: ['<code>HEAD</code>', '<code>stash</code>', '<code>tag</code>'],
              a: 0,
              hint: 'Look at <span class="g-term" data-term="Head">HEAD</span>.',
              why: '<span class="g-term" data-term="Head">HEAD</span> points to the checked-out <span class="g-term" data-term="Branch">branch</span>.',
            },
          ],
        }],
      }],
    })

    c.cfl.startLesson('u1l1')
    const spans = c.qa('.panel .g-term')
    expect(spans.length).toBe(1)
    expect(spans[0].dataset.termId).toBe('0')
    expect(c.q('.panel').innerHTML).not.toContain('tree <span')
    expect(c.q('.panel code .g-term')).toBeNull()

    c.cfl.wireTerms(c.q('.panel'))
    expect(c.qa('.panel .g-term').length).toBe(1)

    c.click('#cta')
    c.click('.panel h3 .g-term')
    expect(c.q('#g-pop').hidden).toBe(false)
    expect(c.q('#g-pop-head, .g-pop-head h4').textContent).toBe('Branch')

    c.click('.panel')
    expect(c.q('#g-pop').hidden).toBe(true)

    c.click('#hintbtn')
    c.click('#hints .g-term')
    expect(c.q('.g-pop-head h4').textContent).toBe('Head')

    c.click('.opt[data-i="0"]')
    c.click('#cta')
    c.click('#fb .g-term')
    expect(c.q('.g-pop-head h4').textContent).toBe('Head')

    c.click('#cta')
    c.click('.recap .g-term')
    expect(c.q('.g-pop-head h4').textContent).toBe('Branch')
    expect(c.errors).toEqual([])
  })
})
