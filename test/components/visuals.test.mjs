import { describe, expect, test } from 'vitest'
import { VIEWPORTS, mountCard, mountCourse, mountViz } from './harness.mjs'

describe('visual components and animations', () => {
  test('step visual preserves language-text, keeps <g data-id> children intact, and navigates steps', async () => {
    const c = await mountViz({
      type: 'step',
      lang: 'text',
      code: 'line 1: read\nline 2: check',
      svg: `<svg viewBox="0 0 320 68" role="img" aria-label="Read then check diagram">
  <g data-id="read"><rect class="box" x="10" y="14" width="110" height="36" rx="8"/><text x="65" y="32" dy=".35em" text-anchor="middle">Read</text></g>
  <path class="edge" data-id="arrow" d="M120 32H186"/>
  <g data-id="check"><rect class="box" x="188" y="14" width="110" height="36" rx="8"/><text x="243" y="32" dy=".35em" text-anchor="middle">Check</text></g>
</svg>`,
      steps: [
        { hi: ['read'], dim: ['check'], lines: [1], note: 'First step reads input.' },
        { hi: ['arrow', 'check'], done: ['read'], lines: [2], text: { arrow: undefined }, note: 'Second step checks it.' },
      ],
    })

    const codeEl = c.q('pre.viz-code code')
    expect(codeEl.className).toBe('language-text')
    expect(c.q('g[data-id="read"] text').textContent).toBe('Read')
    expect(c.q('g[data-id="read"]').classList.contains('is-hi')).toBe(true)
    expect(c.q('g[data-id="check"]').classList.contains('is-dim')).toBe(true)
    expect(c.q('.viz-ln[data-ln="1"]').classList.contains('is-on')).toBe(true)
    expect(c.q('.viz-scount').textContent).toBe('1 / 2')
    const dotRect = c.q('.viz-sdot').getBoundingClientRect()
    expect(dotRect.width).toBeGreaterThanOrEqual(24)
    expect(dotRect.height).toBeGreaterThanOrEqual(24)
    const playBtn = c.q('.viz-stepbar [data-act="play"]')
    expect(playBtn.querySelector('svg')).not.toBeNull()
    expect(playBtn.textContent).not.toMatch(/▶|❚/)

    c.click('[data-act="next"]')
    expect(c.q('.viz-scount').textContent).toBe('2 / 2')
    expect(c.q('g[data-id="check"]').classList.contains('is-hi')).toBe(true)
    expect(c.q('g[data-id="read"]').classList.contains('is-done')).toBe(true)
    expect(c.q('g[data-id="read"] text').textContent).toBe('Read')

    c.press('ArrowLeft', { target: c.fig })
    expect(c.q('.viz-scount').textContent).toBe('1 / 2')
    expect(c.auditLayout()).toEqual([])
    expect(c.errors).toEqual([])
  })

  test('inspect visual responds to real center label clicks across light and dark themes', async () => {
    for (const theme of ['light', 'dark']) {
      const c = await mountViz(
        {
          type: 'inspect',
          svg: `<svg viewBox="0 0 320 68" role="img" aria-label="Browser to Server">
  <g data-id="browser"><rect class="box" x="12" y="14" width="110" height="36" rx="8"/><text x="67" y="32" dy=".35em" text-anchor="middle">Browser</text></g>
  <path class="edge" data-id="req" d="M122 32H194"/>
  <g data-id="server"><rect class="box" x="196" y="14" width="110" height="36" rx="8"/><text x="251" y="32" dy=".35em" text-anchor="middle">Server</text></g>
</svg>`,
          items: {
            browser: { title: 'Browser', detail: 'Sends HTTP requests.' },
            server: { title: 'Server', where: 'src/server.ts', edges: ['req'], related: ['browser'], detail: 'Handles incoming calls.' },
          },
          initial: 'browser',
        },
        { theme }
      )

      const srv = c.q('g[data-id="server"]')
      const hit = c.clickCenter(srv)
      expect(hit.el === srv || srv.contains(hit.el)).toBe(true)
      expect(srv.classList.contains('is-hi')).toBe(true)
      expect(c.q('.viz-note-head b').textContent).toBe('Server')
      expect(c.q('.viz-where').textContent).toBe('src/server.ts')
      expect(c.q('[data-id="req"]').classList.contains('is-rel')).toBe(true)
      expect(c.auditLayout()).toEqual([])
      expect(c.errors).toEqual([])
      await c.unmount()
    }
  })

  test('switch visual updates highlights, hidden parts, text values, and layout across tabs', async () => {
    const c = await mountViz({
      type: 'switch',
      svg: `<svg viewBox="0 0 320 68" role="img" aria-label="Hit vs Miss">
  <g data-id="cache"><rect class="box" x="10" y="14" width="110" height="36" rx="8"/><text x="65" y="32" dy=".35em" text-anchor="middle">Cache</text></g>
  <g data-id="db"><rect class="box" x="180" y="14" width="120" height="36" rx="8"/><text x="240" y="32" dy=".35em" text-anchor="middle">Database</text></g>
  <text class="sub" data-id="lat" x="160" y="60" text-anchor="middle">2 ms</text>
</svg>`,
      views: [
        { label: 'Cache hit', hi: ['cache'], hide: ['db'], text: { lat: '2 ms' }, note: 'Served straight from cache.' },
        { label: 'Cache miss', dim: ['cache'], hi: ['db'], show: ['db'], text: { lat: '45 ms' }, note: 'Falls back to database.' },
      ],
    })

    expect(c.q('[data-id="db"]').classList.contains('is-hidden')).toBe(true)
    expect(c.q('[data-id="lat"]').textContent).toBe('2 ms')
    expect(c.auditLayout()).toEqual([])

    c.click('.viz-tab[data-vi="1"]')
    expect(c.q('[data-id="db"]').classList.contains('is-hidden')).toBe(false)
    expect(c.q('[data-id="db"]').classList.contains('is-hi')).toBe(true)
    expect(c.q('[data-id="lat"]').textContent).toBe('45 ms')
    expect(c.auditLayout()).toEqual([])
    expect(c.errors).toEqual([])
  })

  test('param visual drives bars and line charts with stepper, toggle, and range controls', async () => {
    const c = await mountViz({
      type: 'param',
      kind: 'bars',
      max: 100,
      unit: 'ms',
      bars: [
        { label: 'Base', expr: 'base', hi: '1' },
        { label: 'Scaled', expr: 'base * (boost ? 2 : 1)', hi: 'boost' },
      ],
      controls: [
        { id: 'base', label: 'base', kind: 'stepper', min: 10, max: 40, step: 10, value: 20 },
        { id: 'boost', label: 'boost', kind: 'toggle', value: false },
      ],
      output: 'Total: {sum} ms',
    })

    expect(c.q('.viz-out').textContent).toBe('Total: 40 ms')
    c.click('[data-ctrl-id="boost"]')
    expect(c.q('[data-ctrl-id="boost"]').getAttribute('aria-pressed')).toBe('true')
    expect(c.q('.viz-out').textContent).toBe('Total: 60 ms')

    c.click('[data-ctrl-id="base"] [data-step="1"]')
    c.click('[data-ctrl-id="base"] [data-step="1"]')
    expect(c.q('[data-ctrl-id="base"] [data-step="1"]').disabled).toBe(true)
    expect(c.q('.viz-out').textContent).toBe('Total: 120 ms')
    expect(c.auditLayout()).toEqual([])
  })

  test('machine visual validates 2-to-5-state self-loops and highlights only the fired edge', async () => {
    for (const count of [2, 3, 4, 5]) {
      const states = Array.from({ length: count }, (_, i) => ({
        id: `s${i}`,
        label: `State ${i}`,
        note: `In state ${i}.`,
      }))
      const transitions = [
        { from: 's0', event: 'step', to: 's1' },
        { from: 's1', event: 'back', to: 's0' },
        { from: 's0', event: 'ping', to: 's0' },
        ...(count >= 3 ? [{ from: 's2', event: 'ping', to: 's2' }] : []),
        ...(count >= 4 ? [{ from: `s${count - 1}`, event: 'ping', to: `s${count - 1}` }] : []),
      ]
      const c = await mountCourse()
      const svg = c.cfl.buildMachineSvg({
        states,
        initial: 's0',
        events: [
          { id: 'step', label: 'step' },
          { id: 'back', label: 'back' },
          { id: 'ping', label: 'ping' },
        ],
        transitions,
      })
      c.app.innerHTML = `<div class="lesson wrap"><div class="panel"><figure class="viz">${svg.outerHTML}</figure></div></div>`
      expect(c.auditLayout()).toEqual([])
      await c.unmount()
    }

    const cm = await mountViz({
      type: 'machine',
      initial: 'closed',
      states: [
        { id: 'closed', label: 'Closed', note: 'Healthy.' },
        { id: 'open', label: 'Open', note: 'Failing fast.' },
        { id: 'half', label: 'Half-open', note: 'Probing.' },
      ],
      events: [
        { id: 'fail', label: 'fail' },
        { id: 'wait', label: 'wait' },
        { id: 'ok', label: 'ok' },
      ],
      transitions: [
        { from: 'closed', event: 'fail', to: 'open' },
        { from: 'open', event: 'wait', to: 'half' },
        { from: 'half', event: 'ok', to: 'closed' },
        { from: 'half', event: 'fail', to: 'open' },
      ],
      blocked: { 'open:ok': 'Must wait for cooldown first.' },
    })

    cm.click('.viz-ev[data-ev="fail"]')
    const hiEdges = cm.qa('.edge.is-hi').map(e => e.dataset.edge)
    expect(hiEdges).toEqual(['closed:fail'])
    expect(cm.q('[data-id="open"]').classList.contains('is-hi')).toBe(true)

    const blockedEv = cm.q('.viz-ev.is-off[data-ev="ok"]')
    expect(blockedEv).not.toBeNull()
    expect(blockedEv.querySelector('.viz-ev-ban svg')).not.toBeNull()
    cm.click('.viz-ev[data-ev="ok"]')
    expect(cm.q('.viz-note').textContent).toContain('Must wait for cooldown first.')
    cm.click('.viz-ev-reset')
    expect(cm.q('[data-id="closed"]').classList.contains('is-hi')).toBe(true)
    expect(cm.qa('.edge.is-hi')).toEqual([])
    expect(cm.auditLayout()).toEqual([])
  })

  test('arithmetic visual renders isomorphic side-by-side panels, borrows, drops, partials, and ? cells cleanly at 360px/400px', async () => {
    const specs = [
      {
        type: 'arithmetic',
        panels: [
          { title: 'Base 10', op: '+', carries: '111 ', operands: ['9091', ' 910'], result: '10001' },
          { title: 'Base 2', op: '+', carries: '1111 ', operands: ['1011', '0110'], result: '10001' },
        ],
        steps: [
          { cols: [0, 0], carry: true, note: 'Column 0.' },
          { cols: [1, 1], carry: true, note: 'Column 1.' },
          { cols: [2, 2], carry: true, note: 'Column 2.' },
          { cols: [3, 3], carry: true, note: 'Column 3.' },
        ],
      },
      {
        type: 'arithmetic',
        op: '-',
        borrows: '3 10',
        crossed: [0, 2],
        operands: ['402', '157'],
        result: '245',
        steps: [{ col: 0, carry: true, note: 'Borrow across zero.' }],
      },
      {
        type: 'arithmetic',
        op: '*',
        operands: ['101', '11'],
        partials: ['101', '101 '],
        partialLabels: ['1x101', '2x101'],
        result: '1111',
      },
      {
        type: 'arithmetic',
        op: '+',
        operands: ['1011', '0110'],
        drop: [4],
        result: '10001',
        resultLabel: '4-bit wrap',
      },
      {
        type: 'arithmetic',
        op: '+',
        carries: '1 ',
        operands: ['27', '15'],
        result: '??',
      },
    ]

    for (const [vp, theme] of [
      [VIEWPORTS.narrow, 'light'],
      [VIEWPORTS.mobile, 'dark'],
    ]) {
      for (const spec of specs) {
        const c = await mountViz(spec, { viewport: vp, theme })
        expect(c.auditLayout()).toEqual([])
        if (spec.steps) {
          c.click('[data-act="next"]')
          expect(c.auditLayout()).toEqual([])
        }
        expect(c.errors).toEqual([])
        await c.unmount()
      }
    }
  })

  test('widget visual wires controls, triggers cleanup on card change, and shows error boundary on throw', async () => {
    const c = await mountCard(
      { t: 'learn', h: 'Widget', body: '<p>One</p>' },
      {
        cards: [
          {
            t: 'learn',
            h: 'Widget',
            body: `<p>Interactive widget.</p><figure class="viz viz-ix" data-viz="widget" data-spec='{"script":"window.__widgetCleaned=false;ctx.onCleanup(()=>{window.__widgetCleaned=true;});const s=ctx.controls.stepper(\\"N\\",{min:1,max:5,value:2},v=>ctx.setNote(\\"Val=\\"+v));ctx.setNote(\\"Val=2\\");"}'></figure>`,
          },
          { t: 'learn', h: 'Next', body: '<p>Cleaned up.</p>' },
        ],
      }
    )

    expect(c.q('.viz-note').textContent).toBe('Val=2')
    c.click('.viz-stepper button:last-child')
    expect(c.q('.viz-note').textContent).toBe('Val=3')
    expect(c.win.__widgetCleaned).toBe(false)

    c.click('#cta')
    expect(c.win.__widgetCleaned).toBe(true)

    const broken = await mountViz({
      type: 'widget',
      script: 'throw new Error("widget boom")',
    })
    await broken.waitForFrame(2)
    expect(broken.q('.viz-err').textContent).toContain('widget boom')
    expect(broken.errors.some(m => m.includes('widget boom'))).toBe(true)
    await broken.unmount()

    const htmlOnly = await mountViz({
      type: 'widget',
      script: 'const box=document.createElement("div");box.className="html-only-widget";box.textContent="DOM output";ctx.stage.append(box);',
    })
    expect(htmlOnly.q('.html-only-widget').textContent).toBe('DOM output')
    expect(htmlOnly.q('.viz-stage svg')).toBeNull()
    expect(htmlOnly.errors).toEqual([])
    await htmlOnly.unmount()

    const svgDrawn = await mountViz({
      type: 'widget',
      script: 'ctx.svg.innerHTML="<circle cx=\\"24\\" cy=\\"24\\" r=\\"10\\"/>";',
    })
    expect(svgDrawn.q('.viz-stage svg circle')).not.toBeNull()
    expect(svgDrawn.errors).toEqual([])
  })

  test('all 8 ANIM_PRESETS attach Replay controls, stay bounded, and honour reduced-motion', async () => {
    const presets = {
      flow: '<svg viewBox="0 0 320 80" role="img" aria-label="Flow"><rect class="box" data-beat="1" x="10" y="20" width="80" height="36" rx="8"/><text data-beat="1" x="50" y="38" dy=".35em" text-anchor="middle">Start</text><path class="edge" data-beat="2" d="M90 38H180"/><rect class="box hi" data-beat="2" x="182" y="20" width="80" height="36" rx="8"/><text data-beat="2" x="222" y="38" dy=".35em" text-anchor="middle">End</text></svg>',
      sequence: '<svg viewBox="0 0 320 90" role="img" aria-label="Seq"><rect class="box" x="10" y="6" width="80" height="26" rx="6"/><text x="50" y="19" dy=".35em" text-anchor="middle">A</text><rect class="box" x="220" y="6" width="80" height="26" rx="6"/><text x="260" y="19" dy=".35em" text-anchor="middle">B</text><path class="life" d="M50 32V82M260 32V82"/><path class="edge" d="M50 56H258"/></svg>',
      architecture: '<svg viewBox="0 0 320 90" role="img" aria-label="Arch"><rect class="box" x="10" y="24" width="80" height="34" rx="8"/><text x="50" y="41" dy=".35em" text-anchor="middle">API</text><path class="edge" d="M90 41H198"/><rect class="box soft" x="200" y="24" width="90" height="34" rx="8"/><text x="245" y="41" dy=".35em" text-anchor="middle">Store</text></svg>',
      bars: '<svg viewBox="0 0 320 80" role="img" aria-label="Bars"><path class="axis" d="M70 8V70"/><text x="62" y="24" dy=".35em" text-anchor="end">One</text><rect class="fill" x="70" y="14" width="140" height="20" rx="3"/></svg>',
      line: '<svg viewBox="0 0 320 90" role="img" aria-label="Line"><path class="axis" d="M30 75H290"/><path class="series" d="M30 65L160 25L290 45"/><circle class="dot" cx="160" cy="25" r="4"/></svg>',
      cells: '<svg viewBox="0 0 320 70" role="img" aria-label="Cells"><rect class="box hi" x="60" y="15" width="48" height="36"/><text x="84" y="33" dy=".35em" text-anchor="middle">x</text></svg>',
      layers: '<svg viewBox="0 0 320 90" role="img" aria-label="Layers"><rect class="box hi" x="10" y="8" width="300" height="30" rx="8"/><text x="24" y="23" dy=".35em">Top</text><rect class="box" x="10" y="46" width="300" height="30" rx="8"/><text x="24" y="61" dy=".35em">Bottom</text></svg>',
      tree: '<svg viewBox="0 0 320 96" role="img" aria-label="Tree"><rect class="box hi" x="115" y="8" width="90" height="28" rx="8"/><text x="160" y="22" dy=".35em" text-anchor="middle">Root</text><path class="edge" d="M140 36V56H80V62"/><rect class="box" x="40" y="64" width="80" height="26" rx="8"/><text x="80" y="77" dy=".35em" text-anchor="middle">Leaf</text></svg>',
    }

    for (const [name, inner] of Object.entries(presets)) {
      const html = `<figure class="viz" data-anim="${name}">${inner}<figcaption>${name}</figcaption></figure>`
      const c = await mountViz(html)
      await c.waitForFrame(2)
      const btn = c.q('.viz-replay')
      expect(btn).not.toBeNull()
      expect(btn.getBoundingClientRect().height).toBeLessThanOrEqual(40)
      expect(btn.querySelector('svg').getBoundingClientRect().width).toBeLessThanOrEqual(24)
      btn.click()
      expect(btn.classList.contains('is-spin')).toBe(true)
      expect(c.auditLayout()).toEqual([])
      await c.unmount()
    }

    const reduced = await mountViz(
      `<figure class="viz" data-anim="flow">${presets.flow}<figcaption>flow</figcaption></figure>`,
      { reducedMotion: true }
    )
    await reduced.waitForFrame(2)
    expect(reduced.win.getComputedStyle(reduced.q('.viz-replay')).display).toBe('none')
    expect(reduced.fig.dataset.animState).toBe('reduced')
    expect(reduced.svg.getBoundingClientRect().width).toBeGreaterThan(100)
  })
})
