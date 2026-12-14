import { describe, expect, test } from 'vitest'
import { UI_EN, UI_ID } from '../../skills/create-fun-lessons/scripts/i18n.mjs'
import { VIEWPORTS, encodeVizFigure, mountCard, mountCourse } from './harness.mjs'

describe('lesson card components', () => {
  test('learn card renders helpers, syntax-highlighted code, and advances on Continue', async () => {
    const c = await mountCard(
      {
        t: 'learn',
        h: 'Routing basics',
        body: `<p>Every request runs top to bottom.</p>
<div class="flow"><div class="step">Request</div><div class="arrow">↓</div><div class="step">Handler</div></div>
<div class="where"><code>src/app.ts</code></div>
<div class="tip">Order matters.</div>
<pre><code>const port = 3000</code></pre>`,
      },
      {
        cards: [
          {
            t: 'learn',
            h: 'Routing basics',
            body: `<p>Every request runs top to bottom.</p>
<div class="flow"><div class="step">Request</div><div class="arrow">↓</div><div class="step">Handler</div></div>
<div class="where"><code>src/app.ts</code></div>
<div class="tip">Order matters.</div>
<pre><code>const port = 3000</code></pre>`,
          },
          { t: 'learn', h: 'Second card', body: '<p>Done.</p><div class="where">📄 <code>src/legacy.ts</code></div>' },
        ],
      }
    )

    expect(c.q('.panel h3').textContent).toBe('Routing basics')
    expect(c.q('.flow')).not.toBeNull()
    expect(c.q('.where .where-ic svg')).not.toBeNull()
    expect(c.q('.where').textContent).toContain('src/app.ts')
    expect(c.q('.tip').textContent).toContain('Order matters.')
    expect(c.q('.lesson-top .step-count').textContent).toBe('1 / 2')
    expect(Number(c.q('.lesson-top .progress').getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(c.q('.code-wrap .code-lang').textContent).toBe('JS')

    let copiedCode = ''
    Object.defineProperty(c.win.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async v => { copiedCode = v } },
    })
    c.click('.code-wrap .code-copy')
    await c.waitForFrame(2)
    expect(copiedCode).toBe('const port = 3000')
    expect(c.q('.code-wrap .code-copy').classList.contains('is-copied')).toBe(true)

    const code = c.q('pre code')
    const baseColor = c.win.getComputedStyle(code).color
    const hlTokens = c.qa('pre code [class*="hljs-"]')
    expect(hlTokens.length).toBeGreaterThan(0)
    expect(hlTokens.some(el => c.win.getComputedStyle(el).color !== baseColor)).toBe(true)
    expect(c.auditLayout()).toEqual([])

    c.click('#cta')
    expect(c.q('.panel h3').textContent).toBe('Second card')
    expect(c.q('.where .where-ic svg')).not.toBeNull()
    expect(c.q('.where').textContent).not.toContain('📄')
    expect(c.errors).toEqual([])
  })

  test('mcq supports selection, keyboard shortcuts, hints, and skip retry behavior', async () => {
    const c = await mountCard(
      {
        t: 'mcq',
        q: 'Which verb creates a resource?',
        o: ['<code>GET</code>', '<code>POST</code>', '<code>HEAD</code>'],
        a: 1,
        why: '<code>POST</code> submits new data.',
      },
      {
        cards: [
          {
            t: 'mcq',
            q: 'Which verb creates a resource?',
            o: ['<code>GET</code>', '<code>POST</code>', '<code>HEAD</code>'],
            a: 1,
            hint: 'Think beyond reading.',
            why: '<code>POST</code> submits new data.',
          },
          { t: 'learn', h: 'Next', body: '<p>End.</p>' },
        ],
      }
    )

    expect(c.cta.disabled).toBe(true)
    await c.flush()
    const opts = c.qa('.opt')
    opts[0].focus()
    c.press('ArrowDown', { target: opts[0] })
    expect(c.doc.activeElement).toBe(opts[1])
    expect(opts[1].classList.contains('sel')).toBe(true)

    c.press('2')
    expect(opts[1].classList.contains('sel')).toBe(true)
    expect(c.cta.disabled).toBe(false)

    c.click('#hintbtn')
    expect(c.q('#hints .hint-item').textContent).toContain('Think beyond reading.')
    c.click('#hintbtn')
    expect(c.qa('.opt.gone').length).toBe(1)

    c.click('#skipbtn')
    expect(c.q('#footer').classList.contains('no')).toBe(true)
    expect(c.q('#fb').textContent).toContain('Skipped')
    expect(c.state().L.queue.length).toBe(3)
    c.click('#cta')
    c.click('#cta')

    expect(c.q('#footer')).not.toBeNull()
    expect(c.q('.lesson-top .step-retry').textContent).toBe('Retry')
    c.click('#skipbtn')
    expect(c.state().L.queue.length).toBe(3)
    c.click('#cta')
    expect(c.q('.done h2').textContent).toBe('Course complete')
    expect(c.errors).toEqual([])
  })

  test('mcq and fill deterministically balance option positions when authored with a: 0, keep key shortcuts aligned, and repeat identically on remount', async () => {
    const cards = Array.from({ length: 6 }, (_, i) => ({
      t: 'mcq',
      q: `Question ${i + 1}: which option matches rule ${i + 1}?`,
      o: [`Right ${i + 1}`, `Distractor A${i + 1}`, `Distractor B${i + 1}`],
      a: 0,
      why: `Right ${i + 1} is correct.`,
    }))
    const fillCards = Array.from({ length: 3 }, (_, i) => ({
      t: 'fill',
      q: `Fill ${i + 1}`,
      lang: 'javascript',
      code: `const x${i} = obj.____()`,
      o: [`ok${i}`, `noA${i}`, `noB${i}`],
      a: 0,
      why: `ok${i} is right.`,
    }))
    const allCards = [...cards, ...fillCards]

    const collectOrders = async () => {
      const h = await mountCard(allCards[0], { cards: allCards })
      const orders = []
      const answerSlots = []
      const retryOrders = []
      const retryAnswerSlots = []
      for (let i = 0; i < allCards.length; i++) {
        h.state().L.pos = i
        h.win.renderCard()
        const opts = h.qa('.opt')
        const order = opts.map(el => +el.dataset.i)
        const badges = opts.map(el => el.querySelector('.k').textContent.trim())
        expect(badges).toEqual(['1', '2', '3'])
        orders.push(order)
        answerSlots.push(order.indexOf(0))

        // Pressing key "2" must select the second visual option, not hardcoded data-i="1".
        h.press('2')
        expect(opts[1].classList.contains('sel')).toBe(true)
        expect(h.state().L.sel).toBe(order[1])
      }
      for (let i = 0; i < allCards.length; i++) {
        h.state().L.queue[i] = { ...h.state().L.queue[i], _retry: true }
        h.state().L.pos = i
        h.win.renderCard()
        const opts = h.qa('.opt')
        const order = opts.map(el => +el.dataset.i)
        const badges = opts.map(el => el.querySelector('.k').textContent.trim())
        expect(badges).toEqual(['1', '2', '3'])
        retryOrders.push(order)
        retryAnswerSlots.push(order.indexOf(0))
      }
      expect(h.errors).toEqual([])
      await h.unmount()
      return { orders, answerSlots, retryOrders, retryAnswerSlots }
    }

    const run1 = await collectOrders()
    const run2 = await collectOrders()

    // Deterministic across separate mounts, including retries.
    expect(run2.orders).toEqual(run1.orders)
    expect(run2.retryOrders).toEqual(run1.retryOrders)
    for (let i = 0; i < allCards.length; i++) {
      expect(run1.retryAnswerSlots[i]).not.toBe(run1.answerSlots[i])
    }
    // Balanced across all 3 visual slots instead of always slot 0 (A).
    const mcqSlots = run1.answerSlots.slice(0, 6)
    expect(mcqSlots.every(s => s === 0)).toBe(false)
    expect(mcqSlots.filter(s => s === 0).length).toBe(2)
    expect(mcqSlots.filter(s => s === 1).length).toBe(2)
    expect(mcqSlots.filter(s => s === 2).length).toBe(2)
    for (let i = 1; i < mcqSlots.length; i++) {
      expect(mcqSlots[i]).not.toBe(mcqSlots[i - 1])
    }
    const fillSlots = run1.answerSlots.slice(6)
    expect([...fillSlots].sort()).toEqual([0, 1, 2])
  })

  test('Socratic probe bounds bulb icon, supports dismiss/Escape, preserves Box 0 on 2nd-try recovery, and skips probe on 2-option cards', async () => {
    for (const [vp, theme] of [
      [VIEWPORTS.desktop, 'light'],
      [VIEWPORTS.mobile, 'dark'],
    ]) {
      const c = await mountCard(
        {
          t: 'mcq',
          q: 'Why does a CDN return 304?',
          o: ['The server crashed', 'Cached response matches ETag', 'DNS failed'],
          a: 1,
          wrong: {
            0: 'A server crash returns 5xx, not 304.',
            2: 'DNS errors prevent any HTTP status from arriving.',
          },
          why: '304 Not Modified revalidates a cached copy.',
        },
        { viewport: vp, theme }
      )

      for (const svgHtml of Object.values(c.cfl.I)) {
        const probeBox = c.doc.createElement('div')
        probeBox.innerHTML = svgHtml
        const svg = probeBox.firstElementChild
        expect(Number(svg.getAttribute('width'))).toBeLessThanOrEqual(24)
        expect(Number(svg.getAttribute('height'))).toBeLessThanOrEqual(24)
      }

      c.click('.opt[data-i="0"]')
      c.click('#cta')

      expect(c.state().L.phase).toBe('probe')
      expect(c.footer.classList.contains('probe')).toBe(true)
      expect(c.q('#fb').textContent).toContain('A server crash returns 5xx')
      expect(c.q('#fb').textContent).not.toContain('Answer:')
      expect(c.q('#fb-close')).not.toBeNull()
      expect(c.q('#fb-reveal')).not.toBeNull()
      expect(c.cta.disabled).toBe(true)
      expect(c.cta.textContent.trim()).toBe('Pick another choice')
      expect(c.q('#skipbtn').hidden).toBe(true)
      expect(c.q('#skipbtn').textContent.trim()).toBe('Show answer')
      expect(c.q('#probe-note').textContent).toBe('Try another option or reveal')

      const bulbSvg = c.q('#fb strong svg')
      const bulbRect = bulbSvg.getBoundingClientRect()
      expect(bulbRect.width).toBeLessThanOrEqual(24)
      expect(bulbRect.height).toBeLessThanOrEqual(24)
      expect(c.footer.getBoundingClientRect().height).toBeLessThanOrEqual(vp.height * 0.55)
      expect(c.auditLayout()).toEqual([])

      c.press('Escape')
      expect(c.footer.classList.contains('probe')).toBe(false)
      expect(c.state().L.phase).toBe('probe')
      expect(c.q('#skipbtn').hidden).toBe(false)
      expect(c.q('#probe-note')).toBeNull()
      expect(c.q('.opt[data-i="0"]').disabled).toBe(true)

      c.click('.opt[data-i="1"]')
      expect(c.cta.disabled).toBe(false)
      expect(c.cta.textContent.trim()).toBe('Check')
      c.click('#cta')

      expect(c.footer.classList.contains('ok')).toBe(true)
      expect(c.q('#fb').textContent).toContain('Right on the second try')
      c.click('#cta')

      expect(c.q('.done .tile b').textContent).toBe('0%')
      const srVals = Object.values(c.state().S.sr)
      expect(srVals.length).toBe(1)
      expect(srVals[0][0]).toBe(0)
      expect(c.errors).toEqual([])
      await c.unmount()
    }

    const twoOpt = await mountCard({
      t: 'mcq',
      q: 'Binary guard test',
      o: ['Wrong', 'Right'],
      a: 1,
      wrong: { 0: 'Should reveal straight away.' },
      why: 'Two options never enter a second-choice probe.',
    })
    twoOpt.click('.opt[data-i="0"]')
    twoOpt.click('#cta')
    expect(twoOpt.state().L.phase).toBe('feedback')
    expect(twoOpt.footer.classList.contains('no')).toBe(true)
    expect(twoOpt.q('#fb').textContent).toContain('Answer:')
  })

  test('fill card updates and syntax-highlights #fillcode live and supports Show answer from probe', async () => {
    const c = await mountCard({
      t: 'fill',
      q: 'Return early when empty.',
      lang: 'javascript',
      code: 'if (!items.____) return []',
      o: ['push', 'length', 'map'],
      a: 1,
      wrong: { 0: '<code>push</code> mutates the array.' },
      why: '<code>length</code> is 0 for an empty array.',
    })

    c.click('.opt[data-i="0"]')
    expect(c.q('#fillcode .blank').textContent).toBe('push')
    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')

    c.click('#fb-reveal')
    expect(c.state().L.phase).toBe('feedback')
    expect(c.footer.classList.contains('no')).toBe(true)
    expect(c.q('#fb').textContent).toContain('Answer:')
    expect(c.q('#fb').textContent).toContain('length')

    c.click('#cta')
    expect(c.q('#fillcode')).not.toBeNull()
    c.click('.opt[data-i="1"]')
    expect(c.q('#fillcode .blank').textContent).toBe('length')
    c.click('#cta')
    expect(c.footer.classList.contains('ok')).toBe(true)
    expect(c.errors).toEqual([])
  })

  test('order card supports tap placement, arrow-key reordering, Enter return, hints, and miss feedback', async () => {
    const c = await mountCard({
      t: 'order',
      q: 'Order the request lifecycle.',
      items: ['Parse', 'Validate', 'Save'],
      why: 'Parse bytes before validating and saving.',
    })

    expect(c.q('#slots .slots-empty').textContent).toContain('Tap or drag the items below into order')
    const shuffled = [...c.state().L.queue[0]._shuffled]
    for (const idx of shuffled.slice().reverse()) {
      c.click(`#bank .chip[data-i="${idx}"]`)
    }
    const placedBefore = c.qa('#slots .chip').map(el => +el.dataset.i)
    expect(placedBefore.length).toBe(3)
    const gripRect = c.q('#slots .chip .grip').getBoundingClientRect()
    expect(gripRect.width).toBeGreaterThanOrEqual(40)
    expect(gripRect.height).toBeGreaterThanOrEqual(40)

    c.click(`#slots .chip[data-i="${placedBefore[0]}"] [data-ord-act="down"]`)
    expect(c.qa('#slots .chip').map(el => +el.dataset.i)[1]).toBe(placedBefore[0])
    c.click(`#slots .chip[data-i="${placedBefore[0]}"] [data-ord-act="up"]`)
    expect(c.qa('#slots .chip').map(el => +el.dataset.i)[0]).toBe(placedBefore[0])

    const firstPlaced = c.q('#slots .chip')
    firstPlaced.focus()
    c.press('ArrowRight', { target: firstPlaced })
    const placedAfterArrow = c.qa('#slots .chip').map(el => +el.dataset.i)
    expect(placedAfterArrow[1]).toBe(placedBefore[0])

    c.click(c.q(`#slots .chip[data-i="${placedAfterArrow[0]}"] [data-ord-act="rm"]`))
    expect(c.qa('#slots .chip').length).toBe(2)
    expect(c.cta.disabled).toBe(true)

    c.click('#hintbtn')
    expect(c.qa('#slots .chip').map(el => +el.dataset.i)).toEqual([0])

    c.click(`#bank .chip[data-i="2"]`)
    c.click(`#bank .chip[data-i="1"]`)
    c.click('#cta')
    expect(c.footer.classList.contains('no')).toBe(true)
    expect(c.q('#fb').textContent).toContain('Correct order:')
    expect(c.errors).toEqual([])
    await c.unmount()

    const ordFocus = await mountCard({
      t: 'order',
      q: 'Return focus check.',
      items: ['First', 'Second'],
      why: 'First before Second.',
    })
    ordFocus.click('#bank .chip[data-i="0"]')
    ordFocus.click('#bank .chip[data-i="1"]')
    const rmPlaced = ordFocus.q('#slots .chip[data-i="0"]')
    rmPlaced.focus()
    ordFocus.press('Enter', { target: rmPlaced })
    expect(ordFocus.doc.activeElement?.closest('#slots')?.id).toBe('slots')
    const lastPlaced = ordFocus.q('#slots .chip[data-i="1"]')
    ordFocus.press('Enter', { target: lastPlaced })
    expect(ordFocus.doc.activeElement?.closest('#bank')?.id).toBe('bank')
    expect(ordFocus.doc.activeElement?.dataset.i).toBe('1')
    expect(ordFocus.errors).toEqual([])
  })

  test('blanks card shows blank count, locks hint blanks, and grades per blank', async () => {
    const c = await mountCard({
      t: 'blanks',
      q: 'Keep active items.',
      lang: 'javascript',
      code: 'const out = list.____(x => x.active ____ true)',
      answers: ['filter', '==='],
      extra: ['map'],
      why: '<code>filter</code> selects matching items using <code>===</code>.',
    })

    expect(c.q('.expect').textContent).toContain('Fill all 2 blanks')
    expect(c.q('.expect').textContent).toContain('1 chip is spare.')

    const pool = [...c.state().L.queue[0].answers, ...c.state().L.queue[0].extra]
    const mapIdx = pool.indexOf('map')
    const filterIdx = pool.indexOf('filter')
    const eqIdx = pool.indexOf('===')

    c.click('#cloze .slot[data-b="1"]')
    expect(c.q('#cloze .slot[data-b="1"]').classList.contains('next')).toBe(true)
    c.click(`#bank .chip[data-i="${eqIdx}"]`)
    expect(c.q('#cloze .slot[data-b="1"]').textContent).toBe('===')
    expect(c.q('#cloze .slot[data-b="0"]').textContent).toBe('')
    c.click('#cloze .slot[data-b="1"]')
    expect(c.q('#cloze .slot[data-b="1"]').textContent).toBe('')

    c.click(`#bank .chip[data-i="${mapIdx}"]`)
    expect(c.q('#cloze .slot[data-b="1"]').textContent).toBe('map')

    c.click('#cloze .slot[data-b="1"]')
    expect(c.q('#cloze .slot[data-b="1"]').textContent).toBe('')

    c.click('#hintbtn')
    expect(c.q('#cloze .slot[data-b="0"]').classList.contains('given')).toBe(true)
    expect(c.q('#cloze .slot[data-b="0"]').textContent).toBe('filter')

    c.click(`#bank .chip[data-i="${mapIdx}"]`)
    c.click('#cta')
    expect(c.footer.classList.contains('no')).toBe(true)
    expect(c.q('#cloze .slot[data-b="0"]').classList.contains('right')).toBe(true)
    expect(c.q('#cloze .slot[data-b="1"]').classList.contains('wrong')).toBe(true)
    expect(c.q('#fb').textContent).toContain('Correct fill:')

    c.click('#cta')
    c.click(`#bank .chip[data-i="${filterIdx}"]`)
    c.click(`#bank .chip[data-i="${eqIdx}"]`)
    c.click('#cta')
    expect(c.footer.classList.contains('ok')).toBe(true)
    expect(c.errors).toEqual([])
  })

  test('type card normalizes shell prompts, accepts regex, and blocks identical resubmission in probe', async () => {
    const c = await mountCard({
      t: 'type',
      q: 'List all files including dotfiles in long format.',
      lang: 'shell',
      accept: ['ls -la', 'ls -al', '/^ls -l -a$|^ls -a -l$/'],
      expect: 'One command, flags in any order.',
      hint: ['Start with <code>ls</code>.', 'Combine <code>-l</code> and <code>-a</code>.'],
      why: '<code>-l</code> shows long details and <code>-a</code> includes hidden entries.',
    })

    expect(c.q('#expect').textContent).toContain('One command, flags in any order.')
    expect(c.q('#expect').textContent).toContain('leading $ are ignored')

    c.type('#entry', 'pwd')
    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')
    expect(c.cta.disabled).toBe(true)
    expect(c.cta.textContent.trim()).toBe('Edit answer to retry')

    c.type('#entry', '  pwd  ')
    expect(c.cta.disabled).toBe(true)

    c.type('#entry', '$   ls   -a -l')
    expect(c.cta.disabled).toBe(false)
    c.click('#cta')
    expect(c.footer.classList.contains('ok')).toBe(true)
    expect(c.errors).toEqual([])
  })

  test('hotspot handles center label clicks via <g data-id>, styles light/dark states, and flags bare/ungrouped SVGs', async () => {
    const validSvg = `<figure class="viz"><svg viewBox="0 0 320 72" role="img" aria-label="Three pipeline stages">
  <g data-id="a"><rect class="box" x="10" y="14" width="88" height="36" rx="8"/><text x="54" y="32" dy=".35em" text-anchor="middle">Input</text></g>
  <path class="edge" d="M98 32H114"/>
  <g data-id="b"><rect class="box" x="116" y="14" width="88" height="36" rx="8"/><text x="160" y="32" dy=".35em" text-anchor="middle">Filter</text></g>
  <path class="edge" d="M204 32H220"/>
  <g data-id="c"><rect class="box" x="222" y="14" width="88" height="36" rx="8"/><text x="266" y="32" dy=".35em" text-anchor="middle">Save</text></g>
</svg></figure>`

    for (const theme of ['light', 'dark']) {
      const c = await mountCard(
        {
          t: 'hotspot',
          q: `<p>Tap the stage that drops invalid rows.</p>${validSvg}`,
          targets: ['a: Input', 'b: Filter', 'c: Save'],
          a: [1],
          why: 'Filter removes invalid records.',
        },
        { theme }
      )

      expect(c.auditLayout()).toEqual([])
      const groupB = c.q('g[data-id="b"]')
      const groupA = c.q('g[data-id="a"]')
      const groupC = c.q('g[data-id="c"]')
      await c.flush()
      groupA.focus()
      c.press('ArrowRight', { target: groupA })
      expect(c.doc.activeElement).toBe(groupB)
      c.press('ArrowRight', { target: groupB })
      expect(c.doc.activeElement).toBe(groupC)

      const hit = c.clickCenter(groupB)
      expect(hit.el === groupB || groupB.contains(hit.el)).toBe(true)
      expect(groupB.classList.contains('is-sel')).toBe(true)
      expect(c.cta.disabled).toBe(false)

      c.click('#hintbtn')
      expect(c.qa('.panel svg .is-gone').length).toBe(1)

      c.click('#cta')
      expect(c.footer.classList.contains('ok')).toBe(true)
      expect(groupB.classList.contains('is-right')).toBe(true)
      const rectFill = c.win.getComputedStyle(groupB.querySelector('.box')).fill
      const textFill = c.win.getComputedStyle(groupB.querySelector('text')).fill
      expect(rectFill).not.toBe('rgb(0, 0, 0)')
      expect(textFill).not.toBe(rectFill)
      expect(c.auditLayout()).toEqual([])
      await c.unmount()
    }

    const bareBroken = await mountCourse()
    bareBroken.app.innerHTML = `<div class="lesson wrap"><div class="panel"><svg viewBox="0 0 320 60" role="img" aria-label="Bare diagram"><rect class="box" x="10" y="10" width="80" height="30"/><path class="edge" d="M90 25H140"/></svg></div></div>`
    const bareIssues = bareBroken.auditLayout()
    expect(bareIssues.some(m => m.includes('not inside <figure class="viz">'))).toBe(true)
    expect(bareIssues.some(m => m.includes('black fill') || m.includes('non-none fill'))).toBe(true)

    const ungroupedBroken = await mountCard({
      t: 'hotspot',
      q: `<p>Broken target grouping.</p><figure class="viz"><svg viewBox="0 0 320 60" role="img" aria-label="Ungrouped">
        <rect class="box" data-id="a" x="10" y="12" width="90" height="34" rx="8"/><text x="55" y="29" dy=".35em" text-anchor="middle">Input</text>
        <rect class="box" data-id="b" x="120" y="12" width="90" height="34" rx="8"/><text x="165" y="29" dy=".35em" text-anchor="middle">Save</text>
      </svg></figure>`,
      targets: ['a: Input', 'b: Save'],
      a: [0],
      why: 'Grouped targets avoid text blocking clicks.',
    })
    const ungroupedIssues = ungroupedBroken.auditLayout()
    expect(ungroupedIssues.some(m => m.includes('center tap is blocked') || m.includes('outside <g data-id>'))).toBe(true)
  })

  test('challenge card evaluates param and machine specs, shows hints, and grades goals', async () => {
    const paramFig = encodeVizFigure({
      type: 'param',
      kind: 'cells',
      items: ['a', 'b', 'c', 'd'],
      highlight: 'i >= start && i < end',
      pointers: [{ label: 'start', at: 'start', hi: true }, { label: 'end', at: 'end' }],
      controls: [
        { id: 'start', label: 'start', kind: 'stepper', min: 0, max: 4, value: 0 },
        { id: 'end', label: 'end', kind: 'stepper', min: 0, max: 4, value: 1 },
      ],
      output: 'slice({start}, {end}) -> {selected}',
    })
    const cParam = await mountCard({
      t: 'challenge',
      q: `<p>Select b and c.</p>${paramFig}`,
      goal: 'start === 1 && end === 3',
      solution: 'start=1, end=3',
      why: 'slice(1, 3) takes indexes 1 and 2.',
    })

    cParam.click('[data-ctrl-id="start"] [data-step="1"]')
    expect(cParam.cta.disabled).toBe(false)
    cParam.click('#cta')
    expect(cParam.footer.classList.contains('no')).toBe(true)
    expect(cParam.q('#fb').textContent).toContain('Answer:')

    cParam.click('#cta')
    cParam.click('#hintbtn')
    expect(cParam.q('#hints').textContent).toContain('Hint set')
    cParam.click('[data-ctrl-id="end"] [data-step="1"]')
    cParam.click('[data-ctrl-id="end"] [data-step="1"]')
    cParam.click('#cta')
    expect(cParam.footer.classList.contains('ok')).toBe(true)

    const machineFig = encodeVizFigure({
      type: 'machine',
      states: [
        { id: 'closed', label: 'Closed', note: 'Traffic passes.' },
        { id: 'open', label: 'Open', note: 'Calls rejected.' },
      ],
      initial: 'closed',
      events: [{ id: 'trip', label: 'Trip' }],
      transitions: [{ from: 'closed', event: 'trip', to: 'open', note: 'Tripped open.' }],
    })
    const cMach = await mountCard({
      t: 'challenge',
      q: `<p>Open the breaker.</p>${machineFig}`,
      goal: 'state === "open"',
      solution: 'trip',
      why: 'Trip opens the breaker.',
    })
    cMach.click('.viz-ev[data-ev="trip"]')
    cMach.click('#cta')
    expect(cMach.footer.classList.contains('ok')).toBe(true)
    expect(cMach.errors).toEqual([])
  })

  test('challenge useHint formats toggle values with localized, bit, and custom button labels across locales', async () => {
    const svg = `<svg viewBox="0 0 320 50" role="img" aria-label="Bits"><g data-id="g-en"><rect class="box" x="16" y="8" width="84" height="32" rx="6"/><text x="58" y="24" dy=".35em" text-anchor="middle">EN</text></g><g data-id="g2"><rect class="box" x="118" y="8" width="84" height="32" rx="6"/><text x="160" y="24" dy=".35em" text-anchor="middle">B2</text></g><g data-id="g0"><rect class="box" x="220" y="8" width="84" height="32" rx="6"/><text x="262" y="24" dy=".35em" text-anchor="middle">B0</text></g></svg>`
    const makeChallengeCard = ({ bitLabel, enLabel }) => ({
      t: 'challenge',
      q: `<p>Configure bits.</p>${encodeVizFigure({
        type: 'param',
        kind: 'custom',
        controls: [
          { id: 'en', label: enLabel, kind: 'toggle', value: false },
          { id: 'b2', label: bitLabel, kind: 'toggle', value: 0 },
          { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 0 },
        ],
        bindings: [{ target: 'g-en', hi: 'en' }, { target: 'g2', hi: 'b2' }, { target: 'g0', hi: 'b0' }],
        output: '{en}: {b2}{b0}',
      }, { svg })}`,
      goal: 'en == 1 && b2 == 1 && b0 == 1',
      solution: 'en=true, b2=1, b0=1',
      why: 'Enable and set bits.',
    })

    const idCard = makeChallengeCard({ bitLabel: 'Bit 2 (4)', enLabel: 'Gerbang' })
    const enCard = makeChallengeCard({ bitLabel: 'Bit 2 (4)', enLabel: 'Gate' })

    const h = await mountCourse({
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Logic',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{ id: 'u1l1', title: 'Bit', recap: 'Done.', cards: [idCard] }],
      }],
      i18n: {
        defaultLocale: 'id',
        locales: [
          { code: 'id', label: 'Bahasa Indonesia', short: 'ID', dir: 'ltr' },
          { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
        ],
        ui: { id: UI_ID, en: UI_EN },
        content: {
          en: {
            course: { title: 'Logic', logoHtml: '<span>Logic</span>', heading: 'Logic', subtitle: 'Bits' },
            glossary: [],
            playgrounds: [],
            units: [{
              id: 'u1',
              title: 'Unit 1',
              blurb: 'Logic',
              color: '#1f9d6b',
              dark: '#157a52',
              lessons: [{ id: 'u1l1', title: 'Bits', recap: 'Done.', cards: [enCard] }],
            }],
          },
        },
      },
    })

    h.cfl.startLesson('u1l1')
    await h.waitForFrame()

    h.click('#hintbtn')
    h.click('#hintbtn')
    const idHints = h.qa('#hints .hint-item').map(el => el.textContent.trim())
    expect(idHints).toEqual([
      'Petunjuk mengatur Gerbang ke aktif.',
      'Petunjuk mengatur Bit 2 (4) ke 1 (aktif).',
    ])
    expect(h.q('[data-ctrl-id="en"]').textContent).toBe('aktif')
    expect(h.q('[data-ctrl-id="b2"]').textContent).toBe('1 (aktif)')

    h.click('#lang-toggle')
    const enHints = h.qa('#hints .hint-item').map(el => el.textContent.trim())
    expect(enHints).toEqual([
      'Hint set Gate to on.',
      'Hint set Bit 2 (4) to 1 (on).',
    ])
    expect(h.q('[data-ctrl-id="en"]').textContent).toBe('on')
    expect(h.q('[data-ctrl-id="b2"]').textContent).toBe('1 (on)')
  })

  test('glide() is disabled during #selfcheck so p.cloze blank slots never overflow horizontally on frame 0 at 385px-400px', async () => {
    const card = {
      t: 'blanks',
      q: 'Lengkapi aturan rangkaian.',
      lang: 'text',
      code: 'Jalur memakai ____ serta ____ sinkron.',
      answers: ['pembagi sinyal', 'komplemen dua penuh'],
      _bank: [0, 1],
      why: 'Komparator membandingkan bit.',
    }

    const normal = await mountCard({ ...card }, { viewport: { width: 388, height: 860 } })
    normal.click('#bank .chip[data-i="0"]')
    const waapiAnims = normal.q('#cloze .slot[data-b="0"]').getAnimations().filter(a => !(a instanceof normal.win.CSSTransition))
    expect(waapiAnims.length).toBe(1)
    await normal.unmount()

    const selfchecked = await mountCourse({
      viewport: { width: 388, height: 860 },
      hash: '#selfcheck',
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Blanks FLIP check',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'Cloze',
          recap: 'Done.',
          cards: [
            { t: 'learn', h: 'Intro', body: '<p>Intro.</p>' },
            { t: 'mcq', q: 'Check?', o: ['Yes', 'No'], a: 0, hint: 'Pick Yes.', why: 'Yes.' },
            { ...card },
          ],
        }],
      }],
    })
    await selfchecked.win.document.fonts.ready
    for (let i = 0; i < 40 && !selfchecked.doc.title.startsWith('Self-check '); i++) {
      await new Promise(r => setTimeout(r, 50))
    }
    expect(selfchecked.q('#selfcheck')?.textContent).toMatch(/^Self-check PASS\b/)
  })

  test('match card supports bidirectional pairing, spares, deterministic order, keyboard nav, hints, probe, feedback, and light/dark responsive layouts', async () => {
    const baseCard = {
      t: 'match',
      q: 'Match each HTTP method to its effect.',
      pairs: [
        ['<code>GET</code>', 'Read a resource safely'],
        ['<code>POST</code>', 'Create a new resource'],
        ['<code>PUT</code>', 'Replace a resource'],
        ['<code>DELETE</code>', 'Remove a resource'],
      ],
      extra: ['Open a raw TCP socket'],
      hint: ['Start with the read-only method.'],
      why: 'HTTP methods signal intent: GET reads, POST creates, PUT replaces, and DELETE removes.',
    }

    // 1. Deterministic non-identity right order across remounts + distinct retry order
    const getOrders = async () => {
      const h = await mountCard(baseCard)
      const firstOrder = h.qa('.match-right').map(el => +el.dataset.j)
      h.state().L.queue[0] = { ...h.state().L.queue[0], _retry: true }
      h.win.renderCard()
      const retryOrder = h.qa('.match-right').map(el => +el.dataset.j)
      expect(h.errors).toEqual([])
      await h.unmount()
      return { firstOrder, retryOrder }
    }
    const r1 = await getOrders()
    const r2 = await getOrders()
    expect(r2.firstOrder).toEqual(r1.firstOrder)
    expect(r2.retryOrder).toEqual(r1.retryOrder)
    expect(r1.firstOrder).not.toEqual([0, 1, 2, 3, 4])
    expect(r1.retryOrder).not.toEqual([0, 1, 2, 3, 4])
    expect(r1.retryOrder).not.toEqual(r1.firstOrder)

    // 2. Responsive + light/dark audit, bidirectional pairing, unpairing, reassigning, keyboard, Escape
    for (const [vp, theme] of [
      [VIEWPORTS.narrow, 'light'],
      [VIEWPORTS.mobile, 'dark'],
      [VIEWPORTS.desktop, 'light'],
    ]) {
      const c = await mountCard(baseCard, { viewport: vp, theme })
      expect(c.q('.kicker').textContent.trim()).toBe('Match the pairs')
      expect(c.q('.expect').textContent).toContain('Match all 4 items; 1 item on the other side is spare.')
      expect(c.cta.disabled).toBe(true)
      expect(c.auditLayout()).toEqual([])

      // Left -> right pairing
      c.click('.match-left[data-i="0"]')
      expect(c.q('.match-left[data-i="0"]').classList.contains('is-pick')).toBe(true)
      expect(c.q('.match-left[data-i="0"]').getAttribute('aria-pressed')).toBe('true')
      // Switch pick on same side
      c.click('.match-left[data-i="1"]')
      expect(c.q('.match-left[data-i="0"]').classList.contains('is-pick')).toBe(false)
      expect(c.q('.match-left[data-i="1"]').classList.contains('is-pick')).toBe(true)
      // Escape cancels pick
      c.press('Escape')
      expect(c.q('.match-left[data-i="1"]').classList.contains('is-pick')).toBe(false)
      expect(c.state().L.matchPick).toBeNull()

      // Left -> right pair (0 -> 0)
      c.click('.match-left[data-i="0"]')
      c.click('.match-right[data-j="0"]')
      expect(c.state().L.matches[0]).toBe(0)
      expect(c.q('.match-left[data-i="0"]').classList.contains('is-paired')).toBe(true)
      expect(c.q('.match-right[data-j="0"]').classList.contains('is-paired')).toBe(true)
      expect(c.q('.match-right[data-j="0"] .m-badge').textContent.trim()).toBe('1')
      expect(c.q('.match-left[data-i="0"]').dataset.pair).toBe('0')
      expect(c.q('.match-right[data-j="0"]').dataset.pair).toBe('0')

      // Right -> left pairing (right 2 -> left 2)
      c.click('.match-right[data-j="2"]')
      expect(c.q('.match-right[data-j="2"]').classList.contains('is-pick')).toBe(true)
      c.click('.match-left[data-i="2"]')
      expect(c.state().L.matches[2]).toBe(2)
      expect(c.q('.match-right[data-j="2"] .m-badge').textContent.trim()).toBe('3')

      // Reassigning right 0 to left 1 cleanly unpairs left 0
      c.click('.match-left[data-i="1"]')
      c.click('.match-right[data-j="0"]')
      expect(c.state().L.matches[1]).toBe(0)
      expect(c.state().L.matches[0]).toBeNull()
      expect(c.q('.match-left[data-i="0"]').classList.contains('is-paired')).toBe(false)
      expect(c.q('.match-right[data-j="0"] .m-badge').textContent.trim()).toBe('2')

      // Tapping an already-paired card with no active pick unpairs it
      c.click('.match-right[data-j="0"]')
      expect(c.state().L.matches[1]).toBeNull()
      expect(c.q('.match-right[data-j="0"]').classList.contains('is-paired')).toBe(false)
      expect(c.q('.match-right[data-j="0"] .m-badge').textContent.trim()).toBe('')

      // Spatial arrow focus + Enter on focused match card does not prematurely submit
      await c.flush()
      const left0 = c.q('.match-left[data-i="0"]')
      left0.focus()
      c.press('ArrowDown', { target: left0 })
      expect(c.doc.activeElement).toBe(c.q('.match-left[data-i="1"]'))
      c.press('ArrowRight', { target: c.doc.activeElement })
      expect(c.doc.activeElement?.dataset.side).toBe('right')

      expect(c.auditLayout()).toEqual([])
      expect(c.errors).toEqual([])
      await c.unmount()
    }

    // 3. Socratic probe, unchanged-resubmission guard, 2nd-try recovery (Box 0), and Enter guard
    const p = await mountCard(baseCard)
    // Pair 0->0 (right), 1->2 (wrong), 2->1 (wrong), 3->4 (wrong spare)
    for (const [li, rj] of [[0, 0], [1, 2], [2, 1], [3, 4]]) {
      p.click(`.match-left[data-i="${li}"]`)
      p.click(`.match-right[data-j="${rj}"]`)
    }
    expect(p.cta.disabled).toBe(false)
    // Pressing Enter while focused on a match-item must not trigger #cta submit
    const left0p = p.q('.match-left[data-i="0"]')
    left0p.focus()
    p.press('Enter', { target: left0p })
    expect(p.state().L.phase).toBe('answer')

    p.click('#cta')
    expect(p.state().L.phase).toBe('probe')
    expect(p.footer.classList.contains('probe')).toBe(true)
    expect(p.q('#fb').textContent).toContain('Start with the read-only method.')
    expect(p.cta.disabled).toBe(true)
    expect(p.cta.textContent.trim()).toBe('Adjust answer to retry')
    expect(p.q('.match-left[data-i="0"]').classList.contains('wrong')).toBe(false)
    expect(p.q('.match-left[data-i="1"]').classList.contains('wrong')).toBe(true)
    expect(p.q('.match-left[data-i="2"]').classList.contains('wrong')).toBe(true)
    expect(p.q('.match-left[data-i="3"]').classList.contains('wrong')).toBe(true)

    // Unpairing and re-pairing the exact same wrong pairing keeps CTA disabled
    p.click('.match-left[data-i="3"]')
    expect(p.cta.disabled).toBe(true)
    p.click('.match-left[data-i="3"]')
    p.click('.match-right[data-j="4"]')
    expect(p.cta.disabled).toBe(true)
    expect(p.cta.textContent.trim()).toBe('Adjust answer to retry')

    // Fix the 3 wrong pairs and recover on second try
    for (const [li, rj] of [[1, 1], [2, 2], [3, 3]]) {
      p.click(`.match-left[data-i="${li}"]`)
      if (!p.state().L.matchPick) p.click(`.match-left[data-i="${li}"]`)
      p.click(`.match-right[data-j="${rj}"]`)
    }
    expect(p.cta.disabled).toBe(false)
    expect(p.cta.textContent.trim()).toBe('Check')
    p.click('#cta')
    expect(p.footer.classList.contains('ok')).toBe(true)
    expect(p.q('#fb').textContent).toContain('Right on the second try')
    expect(p.qa('.match-item.right').length).toBe(8)
    expect(p.q('.match-right[data-j="4"]').disabled).toBe(true)
    expect(p.auditLayout()).toEqual([])
    p.click('#cta')
    expect(p.q('.done .tile b').textContent).toBe('0%')
    expect(Object.values(p.state().S.sr)[0][0]).toBe(0)
    expect(p.errors).toEqual([])
    await p.unmount()

    // 4. Hints (authored + givePair lock) and miss feedback reveal + retry re-order
    const exactCard = {
      t: 'match',
      q: 'Match each data structure to its rule.',
      pairs: [
        ['Stack', 'Last in, first out'],
        ['Queue', 'First in, first out'],
        ['Set', 'Stores unique values'],
        ['Map', 'Stores key-value pairs'],
      ],
      why: 'Each structure defines a distinct access pattern.',
    }
    const h = await mountCard(exactCard)
    // Exact 4 pairs -> autoCount = 4 - 2 = 2 givePair hints
    expect(h.q('.expect').textContent).toContain('Tap a card on one side, then its match on the other.')
    expect(h.q('#hintleft').textContent.trim()).toBe('2')

    // Give first pair hint (locks pair 0)
    h.click('#hintbtn')
    expect(h.q('.match-left[data-i="0"]').classList.contains('given')).toBe(true)
    expect(h.q('.match-right[data-j="0"]').classList.contains('given')).toBe(true)
    expect(h.q('.match-left[data-i="0"]').disabled).toBe(true)
    expect(h.q('.match-right[data-j="0"]').disabled).toBe(true)
    expect(h.q('.match-left[data-i="0"]').getAttribute('aria-label')).toContain('(from a hint)')

    // Give second pair hint (locks pair 1); hints exhausted
    h.click('#hintbtn')
    expect(h.q('.match-left[data-i="1"]').classList.contains('given')).toBe(true)
    expect(h.q('#hintbtn').disabled).toBe(true)

    // Submit wrong for pairs 2 and 3 (swapped) -> miss feedback with .fb-pairs
    h.click('.match-left[data-i="2"]')
    h.click('.match-right[data-j="3"]')
    h.click('.match-left[data-i="3"]')
    h.click('.match-right[data-j="2"]')
    const firstOrderH = h.qa('.match-right').map(el => +el.dataset.j)
    h.click('#cta')

    expect(h.footer.classList.contains('no')).toBe(true)
    expect(h.q('#fb').textContent).toContain('Correct matches:')
    expect(h.qa('#fb .fb-pairs li').length).toBe(4)
    expect(h.q('.match-left[data-i="0"]').classList.contains('right')).toBe(true)
    expect(h.q('.match-left[data-i="2"]').classList.contains('wrong')).toBe(true)
    expect(h.q('.match-right[data-j="3"]').classList.contains('wrong')).toBe(true)
    expect(h.auditLayout()).toEqual([])

    // Advance to retry -> right column re-ordered
    h.click('#cta')
    expect(h.state().L.queue[h.state().L.pos]._retry).toBe(true)
    const retryOrderH = h.qa('.match-right').map(el => +el.dataset.j)
    expect(retryOrderH).not.toEqual(firstOrderH)
    expect(h.errors).toEqual([])
    await h.unmount()

    // 5. #selfcheck passes on a course with match cards (with extra & authored hint)
    const sc = await mountCourse({
      viewport: VIEWPORTS.mobile,
      hash: '#selfcheck',
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Match selfcheck',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'Matching',
          recap: 'Done.',
          cards: [
            { t: 'learn', h: 'Intro', body: '<p>Match pairs.</p>' },
            { t: 'mcq', q: 'First quiz (skipped)?', o: ['A', 'B', 'C'], a: 0, why: 'A.' },
            baseCard,
            exactCard,
          ],
        }],
      }],
    })
    await sc.win.document.fonts.ready
    for (let i = 0; i < 60 && !sc.doc.title.startsWith('Self-check '); i++) {
      await new Promise(r => setTimeout(r, 50))
    }
    expect(sc.q('#selfcheck')?.textContent).toMatch(/^Self-check PASS\b/)
    expect(sc.errors).toEqual([])
  })
})
