import { describe, expect, test } from 'vitest'
import { UI_EN } from '../../skills/create-fun-lessons/scripts/i18n.mjs'
import { TEST_UI_ID } from '../fixtures/ui-id.mjs'
import { VIEWPORTS, mountCard, mountCourse, mountPlayground, mountViz } from './harness.mjs'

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

  test('param output interpolates {expr} and localized, numeric-bit, format:bit, and custom toggle labels across all 4 kinds and locales', async () => {
    const i18nId = {
      defaultLocale: 'id',
      locales: [
        { code: 'id', label: 'Bahasa Indonesia', short: 'ID', dir: 'ltr' },
        { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
      ],
      ui: { id: TEST_UI_ID, en: UI_EN },
      content: {
        en: {
          course: { title: 'Binary', logoHtml: '<span>Binary</span>', heading: 'Binary', subtitle: 'Bits' },
          glossary: [],
          playgrounds: [],
          units: [{
            id: 'u1',
            title: 'Unit 1',
            blurb: 'Bits',
            color: '#1f9d6b',
            dark: '#157a52',
            lessons: [{
              id: 'u1l1',
              title: 'Lesson 1',
              recap: 'Recap.',
              cards: [{ t: 'learn', h: 'Visual', body: '<p>Placeholder</p>' }],
            }],
          }],
        },
      },
    }

    const nibbleSvg = `<svg viewBox="0 0 320 60" role="img" aria-label="4-bit nibble">
  <g data-id="g3"><rect class="box" x="16" y="12" width="60" height="36" rx="6"/><text data-id="t3" class="mono" x="46" y="30" dy=".35em" text-anchor="middle">1</text></g>
  <g data-id="g2"><rect class="box" x="92" y="12" width="60" height="36" rx="6"/><text data-id="t2" class="mono" x="122" y="30" dy=".35em" text-anchor="middle">0</text></g>
  <g data-id="g1"><rect class="box" x="168" y="12" width="60" height="36" rx="6"/><text data-id="t1" class="mono" x="198" y="30" dy=".35em" text-anchor="middle">1</text></g>
  <g data-id="g0"><rect class="box" x="244" y="12" width="60" height="36" rx="6"/><text data-id="t0" class="mono" x="274" y="30" dy=".35em" text-anchor="middle">0</text></g>
</svg>`

    const customViz = await mountViz(
      {
        type: 'param',
        kind: 'custom',
        svg: nibbleSvg,
        controls: [
          { id: 'b3', label: 'MSB (8)', kind: 'toggle', value: 1 },
          { id: 'b2', label: 'Bit 2 (4)', kind: 'toggle', value: 0 },
          { id: 'b1', label: 'Bit 1 (2)', kind: 'toggle', value: 1 },
          { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 0 },
        ],
        bindings: [
          { target: 'g3', hi: 'b3' },
          { target: 't3', text: 'b3' },
          { target: 'g2', hi: 'b2' },
          { target: 't2', text: 'b2' },
          { target: 'g1', hi: 'b1' },
          { target: 't1', text: 'b1' },
          { target: 'g0', hi: 'b0' },
          { target: 't0', text: 'b0' },
        ],
        output: 'Biner: {b3}{b2}{b1}{b0} = Desimal {b3 * 8 + b2 * 4 + b1 * 2 + b0}',
      },
      { i18n: i18nId }
    )

    expect(customViz.q('.viz-out').textContent).toBe('Biner: 1010 = Desimal 10')
    expect(customViz.q('[data-ctrl-id="b3"]').textContent).toBe('1 (aktif)')
    expect(customViz.q('[data-ctrl-id="b2"]').textContent).toBe('0 (nonaktif)')

    customViz.click('[data-ctrl-id="b2"]')
    expect(customViz.q('[data-ctrl-id="b2"]').textContent).toBe('1 (aktif)')
    expect(customViz.q('.viz-out').textContent).toBe('Biner: 1110 = Desimal 14')
    await customViz.unmount()

    const cellsViz = await mountViz(
      {
        type: 'param',
        kind: 'cells',
        ariaLabel: 'Bit cells',
        items: ['d0', 'd1', 'd2', 'd3'],
        highlight: 'en && i < width',
        controls: [
          { id: 'en', label: 'Enable', kind: 'toggle', value: true },
          { id: 'width', label: 'Width', kind: 'stepper', min: 1, max: 4, value: 2 },
          { id: 'bitf', label: 'Carry', kind: 'toggle', value: false, format: 'bit' },
        ],
        output: 'Status: {en} | carry={bitf} | dipilih={selected} ({count}/{len}, sisa {len - count})',
      },
      { i18n: i18nId }
    )
    expect(cellsViz.q('[data-ctrl-id="en"]').textContent).toBe('aktif')
    expect(cellsViz.q('[data-ctrl-id="bitf"]').textContent).toBe('0 (nonaktif)')
    expect(cellsViz.q('.viz-out').textContent).toBe('Status: aktif | carry=0 | dipilih=d0, d1 (2/4, sisa 2)')
    cellsViz.click('[data-ctrl-id="en"]')
    expect(cellsViz.q('.viz-out').textContent).toBe('Status: nonaktif | carry=0 | dipilih= (0/4, sisa 4)')
    await cellsViz.unmount()

    const barsViz = await mountViz({
      type: 'param',
      kind: 'bars',
      ariaLabel: 'Bars expression output',
      max: 100,
      bars: [
        { label: 'A', expr: 'x' },
        { label: 'B', expr: 'x * (turbo ? 2 : 1)' },
      ],
      controls: [
        { id: 'x', label: 'x', kind: 'stepper', min: 10, max: 30, step: 10, value: 15 },
        { id: 'turbo', label: 'Turbo', kind: 'toggle', value: true, onLabel: 'HIGH', offLabel: 'LOW' },
      ],
      output: 'Mode {turbo}: sum={sum}, spread={max - min}',
    })
    expect(barsViz.q('[data-ctrl-id="turbo"]').textContent).toBe('HIGH')
    expect(barsViz.q('.viz-out').textContent).toBe('Mode HIGH: sum=45, spread=15')
    barsViz.click('[data-ctrl-id="turbo"]')
    expect(barsViz.q('[data-ctrl-id="turbo"]').textContent).toBe('LOW')
    expect(barsViz.q('.viz-out').textContent).toBe('Mode LOW: sum=30, spread=0')
    await barsViz.unmount()

    const lineViz = await mountViz({
      type: 'param',
      kind: 'line',
      ariaLabel: 'Line expression output',
      points: 4,
      max: 32,
      yExpr: '(i + 1) * (dbl ? 4 : 2)',
      controls: [{ id: 'dbl', label: 'Double', kind: 'toggle', value: false }],
      output: 'Double={dbl}, peak={max}, next={last * 2}',
    })
    expect(lineViz.q('[data-ctrl-id="dbl"]').textContent).toBe('off')
    expect(lineViz.q('.viz-out').textContent).toBe('Double=off, peak=8, next=16')
    lineViz.click('[data-ctrl-id="dbl"]')
    expect(lineViz.q('.viz-out').textContent).toBe('Double=on, peak=16, next=32')
  })

  test('diagram clarity guardrails keep recessed opacity legible, style .viz .hi .box groups, and flag low-opacity SVG labels and inert param controls', async () => {
    const stepViz = await mountViz(
      {
        type: 'step',
        svg: `<svg viewBox="0 0 320 68" role="img" aria-label="Spotlight vs recessed stage">
  <g data-id="active"><rect class="box" x="12" y="14" width="110" height="36" rx="8"/><text x="67" y="32" dy=".35em" text-anchor="middle">Active</text></g>
  <path class="edge" d="M122 32H194"/>
  <g data-id="recessed"><rect class="box" x="196" y="14" width="110" height="36" rx="8"/><text x="251" y="32" dy=".35em" text-anchor="middle">Recessed</text></g>
</svg>`,
        steps: [
          { hi: ['active'], dim: ['recessed'], note: 'Focus active stage while recessed stage stays legible.' },
          { done: ['active'], hi: ['recessed'], note: 'Advance focus to second stage.' },
        ],
      },
      { reducedMotion: true }
    )
    const dimOpacity = parseFloat(stepViz.win.getComputedStyle(stepViz.q('g[data-id="recessed"]')).opacity)
    expect(dimOpacity).toBeCloseTo(0.58, 2)
    expect(stepViz.auditLayout()).toEqual([])
    await stepViz.unmount()

    const arithViz = await mountViz(
      {
        type: 'arithmetic',
        op: '-',
        borrows: ['4', '12'],
        crossed: [0, 1],
        operands: ['52', '17'],
        result: '35',
        steps: [
          { col: 0, note: 'Borrow 1 ten.' },
          { col: 1, note: 'Subtract tens.' },
        ],
      },
      { reducedMotion: true }
    )
    const crossedOpacity = parseFloat(arithViz.win.getComputedStyle(arithViz.q('.arith-digit.is-crossed')).opacity)
    expect(crossedOpacity).toBeCloseTo(0.55, 2)
    expect(arithViz.auditLayout()).toEqual([])
    await arithViz.unmount()

    const segViz = await mountViz(
      `<figure class="viz"><svg viewBox="0 0 320 64" role="img" aria-label="Seven-segment group highlight">
  <g id="g-sa"><rect class="box" x="16" y="14" width="84" height="34" rx="7"/><text x="58" y="31" dy=".35em" text-anchor="middle">seg a</text></g>
  <g id="g-sb"><rect class="box" x="118" y="14" width="84" height="34" rx="7"/><text x="160" y="31" dy=".35em" text-anchor="middle">seg b</text></g>
  <g class="is-hi" id="g-ref"><rect class="box" x="220" y="14" width="84" height="34" rx="7"/><text x="262" y="31" dy=".35em" text-anchor="middle">ref</text></g>
</svg></figure>`,
      { reducedMotion: true }
    )
    segViz.q('#g-sa').classList.add('hi')
    const saStyle = segViz.win.getComputedStyle(segViz.q('#g-sa .box'))
    const sbStyle = segViz.win.getComputedStyle(segViz.q('#g-sb .box'))
    const refStyle = segViz.win.getComputedStyle(segViz.q('#g-ref .box'))
    expect(saStyle.stroke).toBe(refStyle.stroke)
    expect(saStyle.fill).toBe(refStyle.fill)
    expect(saStyle.stroke).not.toBe(sbStyle.stroke)
    await segViz.unmount()

    const entranceViz = await mountViz(
      `<figure class="viz"><svg viewBox="0 0 320 64" role="img" aria-label="Panel entrance and ghost label check">
  <g id="g-normal"><rect class="box" x="16" y="14" width="88" height="34" rx="7"/><text x="60" y="31" dy=".35em" text-anchor="middle">Crisp</text></g>
  <g id="g-gone" class="viz-hit is-gone"><rect class="box" x="116" y="14" width="88" height="34" rx="7"/><text x="160" y="31" dy=".35em" text-anchor="middle">Eliminated</text></g>
  <g class="viz-fx"><text x="260" y="20" style="opacity:0.1">FX</text></g>
</svg></figure>`,
      { reducedMotion: false }
    )
    expect(entranceViz.cfl.auditSvgs(entranceViz.app)).toEqual([])

    const styleEl = entranceViz.doc.createElement('style')
    styleEl.textContent = '.viz .ghost-fade { opacity: 0.26; }'
    entranceViz.doc.head.append(styleEl)
    entranceViz.q('#g-normal').classList.add('ghost-fade')
    const ghostIssues = entranceViz.cfl.auditSvgs(entranceViz.app)
    expect(ghostIssues.some(m => m.includes('Crisp') && /opacity/i.test(m))).toBe(true)
    await entranceViz.unmount()

    const brokenGateSvg = `<svg viewBox="0 0 360 124" role="img" aria-label="Gate circuit without live input nodes">
  <g data-id="g-and"><rect class="box" x="20" y="12" width="112" height="34" rx="8"/><text x="76" y="29" dy=".35em" text-anchor="middle">AND (A, B)</text></g>
  <g data-id="g-not"><rect class="box" x="20" y="72" width="112" height="34" rx="8"/><text x="76" y="89" dy=".35em" text-anchor="middle">NOT (C)</text></g>
  <path class="edge" data-id="w-p" d="M132 29H180V51H208"/>
  <path class="edge" data-id="w-q" d="M132 89H180V67H208"/>
  <g data-id="g-or"><rect class="box" x="210" y="42" width="116" height="34" rx="8"/><text data-id="t-or" x="268" y="59" dy=".35em" text-anchor="middle">OR -> Y=0</text></g>
  <g data-id="g-hid" class="is-hidden"><text data-id="t-hid" x="10" y="116">1</text></g>
</svg>`
    const brokenCircuit = await mountViz({
      type: 'param',
      kind: 'custom',
      svg: brokenGateSvg,
      controls: [
        { id: 'A', label: 'A', kind: 'toggle', value: 1 },
        { id: 'B', label: 'B', kind: 'toggle', value: 0 },
        { id: 'C', label: 'C', kind: 'toggle', value: 1 },
      ],
      bindings: [
        { target: 'g-and', hi: 'A && B' },
        { target: 'w-p', hi: 'A && B' },
        { target: 'g-not', hi: '!C' },
        { target: 'w-q', hi: '!C' },
        { target: 'g-or', hi: '(A && B) || !C' },
        { target: 't-or', text: "(A && B) || !C ? 'OR -> Y=1' : 'OR -> Y=0'" },
        { target: 't-hid', text: 'A' },
      ],
      output: 'P={A && B ? 1 : 0}, Q={!C ? 1 : 0}, Y={(A && B) || !C ? 1 : 0}',
    })
    const probeFailures = []
    brokenCircuit.win.probeVizRoot(
      brokenCircuit.panel,
      'u1l1 card 1',
      () => {},
      null,
      (at, msg) => probeFailures.push(`${at}: ${msg}`)
    )
    expect(probeFailures.some(m => m.includes('"A"'))).toBe(true)
    expect(probeFailures.some(m => m.includes('"B"'))).toBe(false)
    expect(probeFailures.some(m => m.includes('"C"'))).toBe(false)
    await brokenCircuit.unmount()

    const mirroredGateSvg = `<svg viewBox="0 0 380 156" role="img" aria-label="Gate circuit with live input pins">
  <g data-id="pin-a"><rect class="box" x="8" y="8" width="54" height="26" rx="6"/><text data-id="txt-a" class="mono" x="35" y="21" dy=".35em" text-anchor="middle">A = 1</text></g>
  <g data-id="pin-b"><rect class="box" x="8" y="60" width="54" height="26" rx="6"/><text data-id="txt-b" class="mono" x="35" y="73" dy=".35em" text-anchor="middle">B = 0</text></g>
  <g data-id="pin-c"><rect class="box" x="8" y="112" width="54" height="26" rx="6"/><text data-id="txt-c" class="mono" x="35" y="125" dy=".35em" text-anchor="middle">C = 1</text></g>
  <path class="edge" data-id="w-a" d="M62 21H88V34H112"/>
  <path class="edge" data-id="w-b" d="M62 73H88V50H112"/>
  <path class="edge" data-id="w-c" d="M62 125H112"/>
  <g data-id="g-and"><rect class="box" x="114" y="24" width="98" height="36" rx="8"/><text data-id="txt-and" class="mono" x="163" y="42" dy=".35em" text-anchor="middle">AND (1, 0)</text></g>
  <g data-id="g-not"><rect class="box" x="114" y="107" width="98" height="36" rx="8"/><text data-id="txt-not" class="mono" x="163" y="125" dy=".35em" text-anchor="middle">NOT (1)</text></g>
  <path class="edge" data-id="w-p" d="M212 42H238V74H262"/>
  <path class="edge" data-id="w-q" d="M212 125H238V90H262"/>
  <g data-id="g-or"><rect class="box" x="264" y="64" width="106" height="36" rx="8"/><text data-id="txt-or" class="mono" x="317" y="82" dy=".35em" text-anchor="middle">OR -> Y = 0</text></g>
</svg>`
    const mirroredCircuit = await mountViz({
      type: 'param',
      kind: 'custom',
      svg: mirroredGateSvg,
      controls: [
        { id: 'A', label: 'A', kind: 'toggle', value: 1 },
        { id: 'B', label: 'B', kind: 'toggle', value: 0 },
        { id: 'C', label: 'C', kind: 'toggle', value: 1 },
      ],
      bindings: [
        { target: 'pin-a', hi: 'A' },
        { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" },
        { target: 'w-a', hi: 'A' },
        { target: 'pin-b', hi: 'B' },
        { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" },
        { target: 'w-b', hi: 'B' },
        { target: 'pin-c', hi: 'C' },
        { target: 'txt-c', text: "C ? 'C = 1' : 'C = 0'" },
        { target: 'w-c', hi: 'C' },
        { target: 'g-and', hi: 'A && B' },
        { target: 'txt-and', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
        { target: 'w-p', hi: 'A && B' },
        { target: 'g-not', hi: '!C' },
        { target: 'txt-not', text: "C ? 'NOT (1)' : 'NOT (0)'" },
        { target: 'w-q', hi: '!C' },
        { target: 'g-or', hi: '(A && B) || !C' },
        { target: 'txt-or', text: "(A && B) || !C ? 'OR -> Y = 1' : 'OR -> Y = 0'" },
      ],
      output: 'P={A && B ? 1 : 0}, Q={!C ? 1 : 0}, Y={(A && B) || !C ? 1 : 0}',
    })
    const mirroredFailures = []
    mirroredCircuit.win.probeVizRoot(
      mirroredCircuit.panel,
      'u1l1 card 1',
      () => {},
      null,
      (at, msg) => mirroredFailures.push(`${at}: ${msg}`)
    )
    expect(mirroredFailures).toEqual([])
    expect(mirroredCircuit.auditLayout()).toEqual([])
    await mirroredCircuit.unmount()

    const edgeParam = await mountViz({
      type: 'param',
      kind: 'custom',
      svg: `<svg viewBox="0 0 320 64" role="img" aria-label="Non-divisible stepper, symmetric range, and aria-hidden child group">
  <g aria-hidden="true" data-id="g-step"><rect class="box" x="12" y="14" width="136" height="36" rx="8"/><text data-id="t-step" class="mono" x="80" y="32" dy=".35em" text-anchor="middle">s = 6</text></g>
  <g aria-hidden="true" data-id="g-rng"><rect class="box" x="172" y="14" width="136" height="36" rx="8"/><text data-id="t-rng" class="mono" x="240" y="32" dy=".35em" text-anchor="middle">d = 0</text></g>
</svg>`,
      controls: [
        { id: 's', label: 's', kind: 'stepper', min: 0, max: 7, step: 3, value: 6 },
        { id: 'r', label: 'r', kind: 'range', min: 0, max: 2, step: 1, value: 1 },
      ],
      bindings: [
        { target: 't-step', text: 's' },
        { target: 't-rng', text: 'abs(r - 2) == 1 ? 0 : 1' },
      ],
    })
    expect(edgeParam.cfl.probeVizRoot(edgeParam.panel, 'edge param', () => {})).toEqual([])
    expect(edgeParam.cfl.auditSvgs(edgeParam.app)).toEqual([])
    edgeParam.q('[data-id="g-step"]').style.opacity = '0.25'
    expect(edgeParam.cfl.auditSvgs(edgeParam.app).some(m => /opacity/i.test(m))).toBe(true)
    await edgeParam.unmount()
  })

  test('animates directional flow along active and data-flow edges, pulses active custom param wires, and restores solid reduced-motion strokes', async () => {
    const flowHtml = [
      `<figure class="viz" id="fig-classes"><svg viewBox="0 0 320 96" role="img" aria-label="Edge directional states">`,
      `  <path class="edge" data-id="e-plain" d="M16 14H136"/>`,
      `  <path class="edge flow" data-id="e-flow" d="M16 30H136"/>`,
      `  <path class="edge is-hi" data-id="e-hi" d="M16 46H136"/>`,
      `  <g class="is-hi"><path class="edge" data-id="e-ghi" d="M16 62H136"/></g>`,
      `  <path class="edge is-rel" data-id="e-rel" d="M176 14H296"/>`,
      `  <g class="is-rel"><path class="edge" data-id="e-grel" d="M176 30H296"/></g>`,
      `  <path class="edge back" data-id="e-back" d="M296 62H176"/>`,
      `</svg></figure>`,
      `<figure class="viz" id="fig-flow" data-flow><svg viewBox="0 0 320 36" role="img" aria-label="Figure flow"><path class="edge" data-id="e-figflow" d="M16 18H296"/></svg></figure>`,
      `<figure class="viz" id="fig-svgflow"><svg data-flow="lr" viewBox="0 0 320 44" role="img" aria-label="SVG flow"><path class="edge" data-id="e-svgflow" d="M16 14H296"/><path class="edge back" data-id="e-svgback" d="M296 32H16"/></svg></figure>`,
    ].join('\n')

    const live = await mountViz(flowHtml, { reducedMotion: false })
    const styleOf = sel => live.win.getComputedStyle(live.q(sel))
    expect(styleOf('[data-id="e-plain"]').animationName).toBe('none')
    expect(styleOf('[data-id="e-plain"]').strokeDasharray).toBe('none')

    for (const sel of [
      '[data-id="e-flow"]',
      '[data-id="e-hi"]',
      '[data-id="e-ghi"]',
      '[data-id="e-rel"]',
      '[data-id="e-grel"]',
      '[data-id="e-figflow"]',
      '[data-id="e-svgflow"]',
    ]) {
      const st = styleOf(sel)
      expect(st.animationName).not.toBe('none')
      expect(st.strokeDasharray).not.toBe('none')
    }

    expect(styleOf('[data-id="e-back"]').animationName).toBe('none')
    expect(styleOf('[data-id="e-back"]').strokeDasharray).not.toBe('none')
    expect(styleOf('[data-id="e-svgback"]').animationName).toBe('none')
    expect(styleOf('[data-id="e-svgback"]').strokeDasharray).not.toBe('none')

    const flowEdge = live.q('[data-id="e-flow"]')
    const [anim] = flowEdge.getAnimations()
    expect(anim).toBeDefined()
    anim.pause()
    anim.currentTime = 100
    const offEarly = parseFloat(live.win.getComputedStyle(flowEdge).strokeDashoffset)
    anim.currentTime = 450
    const offLater = parseFloat(live.win.getComputedStyle(flowEdge).strokeDashoffset)
    expect(offLater).toBeLessThan(offEarly)

    live.q('#fig-classes').classList.add('viz-audit-rest')
    expect(styleOf('[data-id="e-flow"]').animationName).toBe('none')
    expect(styleOf('[data-id="e-flow"]').strokeDasharray).toBe('none')
    expect(styleOf('[data-id="e-hi"]').strokeDasharray).toBe('none')
    expect(styleOf('[data-id="e-back"]').strokeDasharray).not.toBe('none')
    await live.unmount()

    const reduced = await mountViz(flowHtml, { reducedMotion: true })
    const rStyle = sel => reduced.win.getComputedStyle(reduced.q(sel))
    for (const sel of ['[data-id="e-flow"]', '[data-id="e-hi"]', '[data-id="e-ghi"]', '[data-id="e-figflow"]', '[data-id="e-svgflow"]']) {
      expect(rStyle(sel).animationName).toBe('none')
      expect(rStyle(sel).strokeDasharray).toBe('none')
    }
    expect(rStyle('[data-id="e-back"]').animationName).toBe('none')
    expect(rStyle('[data-id="e-back"]').strokeDasharray).not.toBe('none')
    expect(rStyle('[data-id="e-back"]').markerEnd).not.toBe('none')
    await reduced.unmount()

    const gateSpec = {
      type: 'param',
      kind: 'custom',
      svg: `<svg viewBox="0 0 380 96" role="img" aria-label="Two-input AND gate">
  <g data-id="pin-a"><rect class="box" x="10" y="8" width="66" height="28" rx="6"/><text data-id="txt-a" class="mono" x="43" y="22" dy=".35em" text-anchor="middle">A = 1</text></g>
  <g data-id="pin-b"><rect class="box" x="10" y="60" width="66" height="28" rx="6"/><text data-id="txt-b" class="mono" x="43" y="74" dy=".35em" text-anchor="middle">B = 0</text></g>
  <path class="edge" data-id="w-a" d="M76 22H98V38H122"/>
  <path class="edge" data-id="w-b" d="M76 74H98V58H122"/>
  <g data-id="g-and"><rect class="box" x="124" y="28" width="112" height="40" rx="8"/><text data-id="txt-and" class="mono" x="180" y="48" dy=".35em" text-anchor="middle">AND (1, 0)</text></g>
  <path class="edge" data-id="w-y" d="M236 48H282"/>
  <g data-id="g-y"><rect class="box" x="284" y="34" width="84" height="28" rx="6"/><text data-id="txt-y" class="mono" x="326" y="48" dy=".35em" text-anchor="middle">Y = 0</text></g>
</svg>`,
      controls: [
        { id: 'A', label: 'A', kind: 'toggle', value: 1 },
        { id: 'B', label: 'B', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'pin-a', hi: 'A' },
        { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" },
        { target: 'w-a', hi: 'A' },
        { target: 'pin-b', hi: 'B' },
        { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" },
        { target: 'w-b', hi: 'B' },
        { target: 'g-and', hi: 'A && B' },
        { target: 'txt-and', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
        { target: 'w-y', hi: 'A && B' },
        { target: 'g-y', hi: 'A && B' },
        { target: 'txt-y', text: "A && B ? 'Y = 1' : 'Y = 0'" },
      ],
    }

    const pulseViz = await mountViz(gateSpec, { reducedMotion: false })
    expect(pulseViz.win.getComputedStyle(pulseViz.q('[data-id="w-a"]')).animationName).not.toBe('none')
    expect(pulseViz.win.getComputedStyle(pulseViz.q('[data-id="w-b"]')).animationName).toBe('none')
    expect(pulseViz.qa('.viz-fx-edge, .viz-fx-dot')).toHaveLength(0)
    pulseViz.click('[data-ctrl-id="B"]')
    expect(pulseViz.qa('.viz-fx-edge').length).toBeGreaterThanOrEqual(3)
    expect(pulseViz.qa('.viz-fx-dot').length).toBeGreaterThanOrEqual(3)
    await pulseViz.unmount()

    const quietViz = await mountViz(gateSpec, { reducedMotion: true })
    quietViz.click('[data-ctrl-id="B"]')
    expect(quietViz.qa('.viz-fx-edge, .viz-fx-dot')).toHaveLength(0)
    await quietViz.unmount()
  })

  test('drags diagram nodes with live orthogonal edge re-routing, preserves inspect taps vs drags, pans canvas viewBox, and resets view', async () => {
    const dragBy = (win, target, dx, dy, { pointerId = 11, steps = 4, emitClick = false } = {}) => {
      const anchor = target.querySelector?.('.box') || target
      const r = anchor.getBoundingClientRect()
      const sx = r.left + r.width / 2
      const sy = r.top + r.height / 2
      anchor.dispatchEvent(new win.PointerEvent('pointerdown', {
        pointerId,
        button: 0,
        buttons: 1,
        clientX: sx,
        clientY: sy,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true,
      }))
      for (let i = 1; i <= steps; i++) {
        win.dispatchEvent(new win.PointerEvent('pointermove', {
          pointerId,
          buttons: 1,
          clientX: sx + (dx * i) / steps,
          clientY: sy + (dy * i) / steps,
          pointerType: 'mouse',
          bubbles: true,
          cancelable: true,
        }))
      }
      const ex = sx + dx
      const ey = sy + dy
      win.dispatchEvent(new win.PointerEvent('pointerup', {
        pointerId,
        button: 0,
        buttons: 0,
        clientX: ex,
        clientY: ey,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true,
      }))
      if (emitClick) {
        anchor.dispatchEvent(new win.MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          clientX: ex,
          clientY: ey,
        }))
      }
    }

    const i18nId = {
      defaultLocale: 'id',
      locales: [
        { code: 'id', label: 'Bahasa Indonesia', short: 'ID', dir: 'ltr' },
        { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
      ],
      ui: { id: TEST_UI_ID, en: UI_EN },
      content: {
        en: {
          course: { title: 'Flow', logoHtml: '<span>Flow</span>', heading: 'Flow', subtitle: 'Nodes' },
          glossary: [],
          playgrounds: [],
          units: [{
            id: 'u1',
            title: 'Unit 1',
            blurb: 'Flow',
            color: '#1f9d6b',
            dark: '#157a52',
            lessons: [{
              id: 'u1l1',
              title: 'Lesson 1',
              recap: 'Recap.',
              cards: [{ t: 'learn', h: 'Visual', body: '<p>Visual.</p>' }],
            }],
          }],
        },
      },
    }

    const circuit = await mountViz(
      {
        type: 'param',
        kind: 'custom',
        svg: `<svg data-flow="lr" viewBox="0 0 320 84" role="img" aria-label="Source through gate to output">
  <g data-id="g-src"><rect class="box" x="10" y="24" width="76" height="36" rx="8"/><text data-id="t-src" class="mono" x="48" y="42" dy=".35em" text-anchor="middle">A = 1</text></g>
  <path class="edge" data-id="e-1" d="M86 42H122"/>
  <g data-id="g-mid"><rect class="box" x="124" y="24" width="84" height="36" rx="8"/><text data-id="t-mid" class="mono" x="166" y="42" dy=".35em" text-anchor="middle">BUF (1)</text></g>
  <path class="edge" data-id="e-2" d="M208 42H242"/>
  <rect class="box" id="raw-out" x="244" y="24" width="66" height="36" rx="8"/>
  <text id="raw-out-t" class="mono" x="277" y="42" dy=".35em" text-anchor="middle">OUT</text>
</svg>`,
        controls: [{ id: 'A', label: 'A', kind: 'toggle', value: 1 }],
        bindings: [
          { target: 'g-src', hi: 'A' },
          { target: 't-src', text: "A ? 'A = 1' : 'A = 0'" },
          { target: 'e-1', hi: 'A' },
          { target: 'g-mid', hi: 'A' },
          { target: 't-mid', text: "A ? 'BUF (1)' : 'BUF (0)'" },
          { target: 'e-2', hi: 'A' },
        ],
      },
      { reducedMotion: true }
    )

    const svgStyle = circuit.win.getComputedStyle(circuit.svg)
    expect(svgStyle.cursor).toBe('grab')
    expect(svgStyle.touchAction).toContain('pan-y')
    expect(svgStyle.touchAction).toContain('pinch-zoom')
    const mid = circuit.q('g[data-id="g-mid"]')
    expect(circuit.win.getComputedStyle(mid).cursor).toBe('grab')
    expect(circuit.win.getComputedStyle(mid).touchAction).toBe('none')
    expect(circuit.q('.viz-reset')?.hidden ?? true).toBe(true)

    const origE1 = circuit.q('[data-id="e-1"]').getAttribute('d')
    const origE2 = circuit.q('[data-id="e-2"]').getAttribute('d')
    const origVb = circuit.svg.getAttribute('viewBox')
    const midBefore = mid.getBoundingClientRect()

    dragBy(circuit.win, mid, 24, 22)
    const midAfter = mid.getBoundingClientRect()
    expect(midAfter.left - midBefore.left).toBeGreaterThan(14)
    expect(midAfter.top - midBefore.top).toBeGreaterThan(12)
    const movedTransform = mid.getAttribute('transform')
    expect(movedTransform).toMatch(/translate\(/)

    const nextE1 = circuit.q('[data-id="e-1"]').getAttribute('d')
    const nextE2 = circuit.q('[data-id="e-2"]').getAttribute('d')
    expect(nextE1).not.toBe(origE1)
    expect(nextE2).not.toBe(origE2)
    expect(nextE1).toMatch(/^M[\d.\s-]+(?:[HV][\d.\s-]+)+$/)
    expect(nextE2).toMatch(/^M[\d.\s-]+(?:[HV][\d.\s-]+)+$/)

    const e1Len = circuit.q('[data-id="e-1"]').getTotalLength()
    const e1End = circuit.q('[data-id="e-1"]').getPointAtLength(e1Len)
    const e2Start = circuit.q('[data-id="e-2"]').getPointAtLength(0)
    expect(Math.abs(e1End.y - e2Start.y)).toBeLessThan(6)
    expect(e1End.y).toBeGreaterThan(50)

    circuit.click('[data-ctrl-id="A"]')
    expect(mid.getAttribute('transform')).toBe(movedTransform)
    expect(circuit.q('[data-id="t-mid"]').textContent).toBe('BUF (0)')

    const rawOut = circuit.q('#raw-out')
    const rawTxt = circuit.q('#raw-out-t')
    dragBy(circuit.win, rawOut, -14, -18)
    expect(rawOut.getAttribute('transform')).toMatch(/translate\(/)
    expect(rawTxt.getAttribute('transform')).toBe(rawOut.getAttribute('transform'))

    const resetBtn = circuit.q('.viz-reset')
    expect(resetBtn).not.toBeNull()
    expect(resetBtn.hidden).toBe(false)
    expect(resetBtn.getAttribute('aria-label') || resetBtn.textContent).toContain('Reset view')
    expect(circuit.cfl.auditSvgs(circuit.app)).toEqual([])

    circuit.click(resetBtn)
    expect(resetBtn.hidden).toBe(true)
    expect(mid.getAttribute('transform') || '').toBe('')
    expect(rawOut.getAttribute('transform') || '').toBe('')
    expect(rawTxt.getAttribute('transform') || '').toBe('')
    expect(circuit.q('[data-id="e-1"]').getAttribute('d')).toBe(origE1)
    expect(circuit.q('[data-id="e-2"]').getAttribute('d')).toBe(origE2)
    expect(circuit.svg.getAttribute('viewBox')).toBe(origVb)

    const svgRect = circuit.svg.getBoundingClientRect()
    circuit.svg.dispatchEvent(new circuit.win.PointerEvent('pointerdown', {
      pointerId: 19,
      button: 0,
      buttons: 1,
      clientX: svgRect.left + 4,
      clientY: svgRect.top + 4,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    }))
    circuit.win.dispatchEvent(new circuit.win.PointerEvent('pointermove', {
      pointerId: 19,
      buttons: 1,
      clientX: svgRect.left + 36,
      clientY: svgRect.top + 20,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    }))
    circuit.win.dispatchEvent(new circuit.win.PointerEvent('pointerup', {
      pointerId: 19,
      button: 0,
      buttons: 0,
      clientX: svgRect.left + 36,
      clientY: svgRect.top + 20,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    }))
    expect(circuit.svg.getAttribute('viewBox')).not.toBe(origVb)
    expect(resetBtn.hidden).toBe(false)

    circuit.svg.dispatchEvent(new circuit.win.MouseEvent('dblclick', {
      bubbles: true,
      cancelable: true,
      clientX: svgRect.left + 4,
      clientY: svgRect.top + 4,
    }))
    expect(circuit.svg.getAttribute('viewBox')).toBe(origVb)
    expect(resetBtn.hidden).toBe(true)
    await circuit.unmount()

    const inspectViz = await mountViz({
      type: 'inspect',
      svg: `<svg viewBox="0 0 320 68" role="img" aria-label="Browser to Server">
  <g data-id="browser"><rect class="box" x="12" y="14" width="110" height="36" rx="8"/><text x="67" y="32" dy=".35em" text-anchor="middle">Browser</text></g>
  <path class="edge" data-id="req" d="M122 32H194"/>
  <g data-id="server"><rect class="box" x="196" y="14" width="110" height="36" rx="8"/><text x="251" y="32" dy=".35em" text-anchor="middle">Server</text></g>
</svg>`,
      items: {
        browser: { title: 'Browser', detail: 'Sends HTTP requests.' },
        server: { title: 'Server', edges: ['req'], detail: 'Handles incoming calls.' },
      },
      initial: 'browser',
    })
    const srv = inspectViz.q('g[data-id="server"]')
    const brw = inspectViz.q('g[data-id="browser"]')
    dragBy(inspectViz.win, srv, 2, 1, { emitClick: true })
    expect(srv.classList.contains('is-hi')).toBe(true)
    expect(inspectViz.q('.viz-reset')?.hidden ?? true).toBe(true)

    dragBy(inspectViz.win, brw, 26, 16, { emitClick: true })
    expect(brw.getAttribute('transform')).toMatch(/translate\(/)
    expect(srv.classList.contains('is-hi')).toBe(true)
    expect(brw.classList.contains('is-hi')).toBe(false)
    expect(inspectViz.q('.viz-reset').hidden).toBe(false)
    await inspectViz.unmount()

    const barsNoPan = await mountViz({
      type: 'param',
      kind: 'bars',
      max: 100,
      unit: 'ms',
      bars: [{ label: 'Latency', expr: 'x', hi: '1' }],
      controls: [{ id: 'x', label: 'x', kind: 'stepper', min: 10, max: 40, step: 10, value: 20 }],
    })
    expect(barsNoPan.svg.classList.contains('is-draggable')).toBe(false)
    expect(barsNoPan.q('.viz-reset')).toBeNull()
    const barsVb0 = barsNoPan.svg.getAttribute('viewBox')
    dragBy(barsNoPan.win, barsNoPan.svg, 28, 12)
    expect(barsNoPan.svg.getAttribute('viewBox')).toBe(barsVb0)
    await barsNoPan.unmount()

    const optInPan = await mountViz(
      `<figure class="viz" data-draggable="true"><svg viewBox="0 0 320 64" role="img" aria-label="Opt-in pannable box row">
  <rect class="box" x="16" y="14" width="60" height="36" rx="6"/><text class="mono" x="46" y="32" dy=".35em" text-anchor="middle">8</text>
  <rect class="box" x="92" y="14" width="60" height="36" rx="6"/><text class="mono" x="122" y="32" dy=".35em" text-anchor="middle">4</text>
</svg></figure>`,
      { i18n: i18nId }
    )
    expect(optInPan.svg.classList.contains('is-draggable')).toBe(true)
    const vb0 = optInPan.svg.getAttribute('viewBox')
    dragBy(optInPan.win, optInPan.svg, 28, 12)
    expect(optInPan.svg.getAttribute('viewBox')).not.toBe(vb0)
    const idReset = optInPan.q('.viz-reset')
    expect(idReset.getAttribute('aria-label') || idReset.textContent).toContain('Reset posisi')
    optInPan.click(idReset)
    expect(optInPan.svg.getAttribute('viewBox')).toBe(vb0)
    await optInPan.unmount()

    const optOutGraph = await mountViz(`<figure class="viz" data-draggable="false"><svg viewBox="0 0 320 68" role="img" aria-label="Opt-out connected graph">
  <g data-id="a"><rect class="box" x="16" y="16" width="100" height="36" rx="8"/><text x="66" y="34" dy=".35em" text-anchor="middle">A</text></g>
  <path class="edge" d="M116 34H202"/>
  <g data-id="b"><rect class="box" x="204" y="16" width="100" height="36" rx="8"/><text x="254" y="34" dy=".35em" text-anchor="middle">B</text></g>
</svg></figure>`)
    expect(optOutGraph.svg.classList.contains('is-draggable')).toBe(false)
    expect(optOutGraph.q('.viz-reset')).toBeNull()
    const optOutVb = optOutGraph.svg.getAttribute('viewBox')
    dragBy(optOutGraph.win, optOutGraph.q('[data-id="a"]'), 24, 14)
    expect(optOutGraph.q('[data-id="a"]').getAttribute('transform') || '').toBe('')
    dragBy(optOutGraph.win, optOutGraph.svg, 24, 14)
    expect(optOutGraph.svg.getAttribute('viewBox')).toBe(optOutVb)
    await optOutGraph.unmount()

    const edgelessRow = await mountViz(`<figure class="viz"><svg viewBox="0 0 320 64" role="img" aria-label="Un-wired 4-bit row">
  <rect class="box" x="16" y="14" width="60" height="36" rx="6"/><text class="mono" x="46" y="32" dy=".35em" text-anchor="middle">8</text>
  <rect class="box" x="92" y="14" width="60" height="36" rx="6"/><text class="mono" x="122" y="32" dy=".35em" text-anchor="middle">4</text>
  <rect class="box" x="168" y="14" width="60" height="36" rx="6"/><text class="mono" x="198" y="32" dy=".35em" text-anchor="middle">2</text>
  <rect class="box" x="244" y="14" width="60" height="36" rx="6"/><text class="mono" x="274" y="32" dy=".35em" text-anchor="middle">1</text>
</svg></figure>`)
    expect(edgelessRow.svg.classList.contains('is-draggable')).toBe(false)
    expect(edgelessRow.q('.viz-reset')).toBeNull()
    const edgelessVb = edgelessRow.svg.getAttribute('viewBox')
    dragBy(edgelessRow.win, edgelessRow.svg, 24, 14)
    expect(edgelessRow.svg.getAttribute('viewBox')).toBe(edgelessVb)
    await edgelessRow.unmount()

    const hotspotCard = await mountCard({
      t: 'hotspot',
      q: `<p>Select the active stage.</p><figure class="viz"><svg viewBox="0 0 320 68" role="img" aria-label="Hotspot diagram">
  <g data-id="a"><rect class="box" x="16" y="16" width="110" height="36" rx="8"/><text x="71" y="34" dy=".35em" text-anchor="middle">Stage A</text></g>
  <path class="edge" d="M126 34H188"/>
  <g data-id="b"><rect class="box" x="190" y="16" width="110" height="36" rx="8"/><text x="245" y="34" dy=".35em" text-anchor="middle">Stage B</text></g>
</svg></figure>`,
      targets: ['a: Stage A', 'b: Stage B'],
      a: [1],
      why: 'Stage B is active.',
    })
    expect(hotspotCard.q('.panel svg').classList.contains('is-draggable')).toBe(false)
    expect(hotspotCard.q('.viz-reset')).toBeNull()
    const hsTarget = hotspotCard.q('[data-id="b"]')
    expect(hsTarget.hasAttribute('data-viz-node')).toBe(false)
    dragBy(hotspotCard.win, hsTarget, 24, 16, { emitClick: true })
    expect(hsTarget.getAttribute('transform') || '').toBe('')
    expect(hsTarget.classList.contains('is-sel')).toBe(true)
    await hotspotCard.unmount()

    const uturnViz = await mountViz(`<figure class="viz"><svg viewBox="0 0 320 120" role="img" aria-label="U-turn loop">
  <g data-id="src"><rect class="box" x="110" y="8" width="100" height="30" rx="8"/><text x="160" y="23" dy=".35em" text-anchor="middle">Source</text></g>
  <path class="edge" d="M160 38V68"/>
  <g data-id="sink"><rect class="box" x="110" y="70" width="100" height="30" rx="8"/><text x="160" y="85" dy=".35em" text-anchor="middle">Sink</text></g>
  <path class="edge back" id="uturn-edge" d="M110 85H72V23H108"/>
</svg></figure>`)
    dragBy(uturnViz.win, uturnViz.q('[data-id="sink"]'), 0, 12)
    const uturnD = uturnViz.q('#uturn-edge').getAttribute('d')
    expect(uturnD).toMatch(/^M110 [\d.]+H72V23H108$/)
    await uturnViz.unmount()

    const arithNoPan = await mountViz({
      type: 'arithmetic',
      op: '+',
      carries: '1 ',
      operands: ['27', '15'],
      result: '42',
      steps: [
        { col: 0, note: 'Ones column.' },
        { col: 1, note: 'Tens column.' },
      ],
    })
    expect(arithNoPan.svg.classList.contains('is-draggable')).toBe(false)
    expect(arithNoPan.q('.viz-reset')).toBeNull()
    const arithOrigVb = arithNoPan.svg.getAttribute('viewBox')
    dragBy(arithNoPan.win, arithNoPan.svg, 24, 14)
    expect(arithNoPan.svg.getAttribute('viewBox')).toBe(arithOrigVb)
    await arithNoPan.unmount()

    const logicNoPan = await mountPlayground({
      kind: 'logic',
      inputs: ['A', 'B'],
      outputs: ['Y'],
      gates: ['AND'],
      initial: { values: { A: 1, B: 0 }, gates: [{ id: 'g1', type: 'AND', inputs: ['A', 'B'] }], outputs: { Y: 'g1' } },
    })
    const logicSvg = logicNoPan.q('.viz-stage svg')
    expect(logicSvg.classList.contains('is-draggable')).toBe(false)
    expect(logicNoPan.q('.viz-reset')).toBeNull()
    const logicVb = logicSvg.getAttribute('viewBox')
    dragBy(logicNoPan.win, logicSvg, 24, 14)
    expect(logicSvg.getAttribute('viewBox')).toBe(logicVb)
    await logicNoPan.unmount()
  })

  test('structures .viz-ctrls as edge-aligned 1- or 2-column grids, raises default SVG max-width to 520px, and flags box-too-close diagrams', async () => {
    const wideFlow = await mountViz(
      `<figure class="viz" data-anim="flow"><svg viewBox="0 0 400 84" role="img" aria-label="Spacious 400-unit flow"><rect class="box" data-beat="1" x="16" y="24" width="104" height="36" rx="8"/><text data-beat="1" x="68" y="42" dy=".35em" text-anchor="middle">Input</text><path class="edge" data-beat="2" d="M120 42H154"/><rect class="box hi" data-beat="2" x="156" y="24" width="104" height="36" rx="8"/><text data-beat="2" x="208" y="42" dy=".35em" text-anchor="middle">Transform</text><path class="edge" data-beat="3" d="M260 42H294"/><rect class="box" data-beat="3" x="296" y="24" width="88" height="36" rx="8"/><text data-beat="3" x="340" y="42" dy=".35em" text-anchor="middle">Output</text></svg><figcaption>Spacious pipeline</figcaption></figure>`,
      { viewport: VIEWPORTS.desktop, reducedMotion: false }
    )
    await wideFlow.waitForFrame(2)
    expect(wideFlow.win.getComputedStyle(wideFlow.svg).maxWidth).toBe('520px')
    expect(wideFlow.win.getComputedStyle(wideFlow.q('.viz-animbar')).maxWidth).toBe('520px')
    expect(wideFlow.auditLayout()).toEqual([])
    await wideFlow.unmount()

    const fourTogglesSpec = {
      type: 'param',
      kind: 'custom',
      svg: `<svg viewBox="0 0 320 64" role="img" aria-label="Four bit cells">
  <g data-id="g3"><rect class="box" x="16" y="14" width="60" height="36" rx="6"/><text data-id="t3" class="mono" x="46" y="32" dy=".35em" text-anchor="middle">1</text></g>
  <g data-id="g2"><rect class="box" x="92" y="14" width="60" height="36" rx="6"/><text data-id="t2" class="mono" x="122" y="32" dy=".35em" text-anchor="middle">0</text></g>
  <g data-id="g1"><rect class="box" x="168" y="14" width="60" height="36" rx="6"/><text data-id="t1" class="mono" x="198" y="32" dy=".35em" text-anchor="middle">1</text></g>
  <g data-id="g0"><rect class="box" x="244" y="14" width="60" height="36" rx="6"/><text data-id="t0" class="mono" x="274" y="32" dy=".35em" text-anchor="middle">0</text></g>
</svg>`,
      controls: [
        { id: 'b3', label: 'MSB (8)', kind: 'toggle', value: 1 },
        { id: 'b2', label: 'Bit 2 (4)', kind: 'toggle', value: 0 },
        { id: 'b1', label: 'Bit 1 (2)', kind: 'toggle', value: 1 },
        { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'g3', hi: 'b3' }, { target: 't3', text: 'b3' },
        { target: 'g2', hi: 'b2' }, { target: 't2', text: 'b2' },
        { target: 'g1', hi: 'b1' }, { target: 't1', text: 'b1' },
        { target: 'g0', hi: 'b0' }, { target: 't0', text: 'b0' },
      ],
    }

    const fourGrid = await mountViz(fourTogglesSpec, { viewport: VIEWPORTS.mobile })
    const ctrlsEl = fourGrid.q('.viz-ctrls')
    expect(fourGrid.win.getComputedStyle(ctrlsEl).display).toBe('grid')
    expect(ctrlsEl.dataset.cols).toBe('2')
    const mobRects = fourGrid.qa('.viz-ctrl').map(el => el.getBoundingClientRect())
    expect(mobRects).toHaveLength(4)
    expect(Math.round(mobRects[0].left)).toBe(Math.round(mobRects[1].left))
    expect(Math.round(mobRects[0].width)).toBe(Math.round(mobRects[1].width))
    expect(mobRects[1].top).toBeGreaterThan(mobRects[0].bottom)
    const firstCtrl = fourGrid.q('.viz-ctrl')
    const firstCtrlStyle = fourGrid.win.getComputedStyle(firstCtrl)
    expect(parseFloat(firstCtrlStyle.borderTopWidth)).toBeGreaterThanOrEqual(1)
    expect(firstCtrlStyle.justifyContent).toBe('space-between')
    const lblRect = firstCtrl.querySelector('label').getBoundingClientRect()
    const btnRect = firstCtrl.querySelector('button').getBoundingClientRect()
    expect(btnRect.left).toBeGreaterThan(lblRect.right)
    expect(fourGrid.auditLayout()).toEqual([])

    fourGrid.setViewport(VIEWPORTS.desktop)
    await fourGrid.waitForFrame(2)
    const deskRects = fourGrid.qa('.viz-ctrl').map(el => el.getBoundingClientRect())
    expect(Math.round(deskRects[0].top)).toBe(Math.round(deskRects[1].top))
    expect(Math.round(deskRects[2].top)).toBe(Math.round(deskRects[3].top))
    expect(deskRects[2].top).toBeGreaterThan(deskRects[0].bottom)
    expect(Math.round(deskRects[0].left)).toBe(Math.round(deskRects[2].left))
    expect(Math.round(deskRects[1].left)).toBe(Math.round(deskRects[3].left))
    await fourGrid.unmount()

    const threeGrid = await mountViz(
      {
        type: 'param',
        kind: 'bars',
        max: 100,
        bars: [
          { label: 'A', expr: 'a' },
          { label: 'B', expr: 'b' },
          { label: 'C', expr: 'c' },
        ],
        controls: [
          { id: 'a', label: 'Stage A', kind: 'stepper', min: 0, max: 50, step: 10, value: 20 },
          { id: 'b', label: 'Stage B', kind: 'stepper', min: 0, max: 50, step: 10, value: 30 },
          { id: 'c', label: 'Stage C', kind: 'stepper', min: 0, max: 50, step: 10, value: 40 },
        ],
      },
      { viewport: VIEWPORTS.desktop }
    )
    expect(threeGrid.q('.viz-ctrls').dataset.cols).toBeUndefined()
    const oddRects = threeGrid.qa('.viz-ctrl').map(el => el.getBoundingClientRect())
    expect(Math.round(oddRects[0].left)).toBe(Math.round(oddRects[1].left))
    expect(Math.round(oddRects[1].left)).toBe(Math.round(oddRects[2].left))
    expect(Math.round(oddRects[0].width)).toBe(Math.round(oddRects[2].width))
    expect(oddRects[2].top).toBeGreaterThan(oddRects[1].bottom)
    await threeGrid.unmount()

    const mixedWidget = await mountViz(
      {
        type: 'widget',
        ariaLabel: 'Widget control grid',
        script: [
          'ctx.svg.innerHTML="<rect class=\\"box\\" x=\\"20\\" y=\\"20\\" width=\\"90\\" height=\\"36\\" rx=\\"8\\"/><text x=\\"65\\" y=\\"38\\" dy=\\".35em\\" text-anchor=\\"middle\\">Ready</text>";',
          'ctx.controls.stepper("Alpha",{min:0,max:10,value:2},()=>{});',
          'ctx.controls.stepper("Beta",{min:0,max:10,value:4},()=>{});',
          'ctx.controls.range("Span",{min:0,max:100,value:50},()=>{});',
          'ctx.controls.button("Run simulation",()=>{});',
        ].join(''),
      },
      { viewport: VIEWPORTS.desktop }
    )
    const wCtrls = mixedWidget.qa('.viz-ctrl:not(.is-range)').map(el => el.getBoundingClientRect())
    const wRange = mixedWidget.q('.viz-ctrl.is-range').getBoundingClientRect()
    const wBtn = mixedWidget.q('.viz-ctrls > .btn').getBoundingClientRect()
    expect(Math.round(wCtrls[0].top)).toBe(Math.round(wCtrls[1].top))
    const fullRowWidth = Math.round(wCtrls[1].right - wCtrls[0].left)
    expect(Math.round(wRange.width)).toBe(fullRowWidth)
    expect(Math.round(wBtn.width)).toBe(fullRowWidth)
    await mixedWidget.unmount()

    const pairedBtnWidget = await mountViz(
      {
        type: 'widget',
        ariaLabel: 'Widget paired buttons after range',
        script: [
          'ctx.svg.innerHTML="<rect class=\\"box\\" x=\\"20\\" y=\\"20\\" width=\\"90\\" height=\\"36\\" rx=\\"8\\"/><text x=\\"65\\" y=\\"38\\" dy=\\".35em\\" text-anchor=\\"middle\\">Ready</text>";',
          'ctx.controls.stepper("Alpha",{min:0,max:10,value:2},()=>{});',
          'ctx.controls.stepper("Beta",{min:0,max:10,value:4},()=>{});',
          'ctx.controls.range("Span",{min:0,max:100,value:50},()=>{});',
          'ctx.controls.button("Step",()=>{});',
          'ctx.controls.button("Reset",()=>{});',
        ].join(''),
      },
      { viewport: VIEWPORTS.desktop }
    )
    const pSteppers = pairedBtnWidget.qa('.viz-ctrl:not(.is-range)').map(el => el.getBoundingClientRect())
    const pBtns = pairedBtnWidget.qa('.viz-ctrls > .btn').map(el => el.getBoundingClientRect())
    expect(pBtns).toHaveLength(2)
    expect(Math.round(pBtns[0].top)).toBe(Math.round(pBtns[1].top))
    expect(Math.round(pBtns[0].width)).toBe(Math.round(pSteppers[0].width))
    expect(Math.round(pBtns[1].width)).toBe(Math.round(pSteppers[1].width))
    await pairedBtnWidget.unmount()

    const crampedViz = await mountViz(
      `<figure class="viz"><svg viewBox="0 0 320 76" role="img" aria-label="Cramped pins">
  <g data-id="pin-a"><rect class="box" x="8" y="8" width="58" height="26" rx="6"/><text class="mono" x="37" y="21" dy=".35em" text-anchor="middle">A = 1</text></g>
  <g data-id="pin-b"><rect class="box" x="8" y="42" width="58" height="26" rx="6"/><text class="mono" x="37" y="55" dy=".35em" text-anchor="middle">B = 0</text></g>
  <path class="edge" d="M66 21H116"/>
  <path class="edge" d="M66 55H116"/>
  <g data-id="gate"><rect class="box" x="118" y="19" width="96" height="38" rx="8"/><text class="mono" x="166" y="38" dy=".35em" text-anchor="middle">AND</text></g>
</svg></figure>`
    )
    const crampedIssues = crampedViz.cfl.auditSvgs(crampedViz.app)
    expect(crampedIssues.some(m => m.includes('box-too-close') && m.includes('A = 1') && m.includes('B = 0'))).toBe(true)
    await crampedViz.unmount()

    const contiguousAndContainer = await mountViz([
      `<figure class="viz"><svg viewBox="0 0 320 112" role="img" aria-label="Contiguous cells with pointer arrows">`,
      `  <text class="mono" x="88" y="12" dy=".35em" text-anchor="middle">p = 1</text><path class="edge hi" d="M88 22V42"/>`,
      `  <rect class="box" x="40" y="44" width="48" height="40"/><rect class="box hi" x="88" y="44" width="48" height="40"/><rect class="box" x="136" y="44" width="48" height="40"/>`,
      `  <text class="mono" x="64" y="64" dy=".35em" text-anchor="middle">a</text><text class="mono" x="112" y="64" dy=".35em" text-anchor="middle">b</text><text class="mono" x="160" y="64" dy=".35em" text-anchor="middle">c</text>`,
      `</svg></figure>`,
      `<figure class="viz"><svg viewBox="0 0 340 84" role="img" aria-label="Container around two spacious nodes">`,
      `  <rect class="box soft" x="4" y="6" width="332" height="72" rx="12"/>`,
      `  <rect class="box" x="20" y="24" width="110" height="36" rx="8"/><text x="75" y="42" dy=".35em" text-anchor="middle">Source</text>`,
      `  <path class="edge" d="M130 42H208"/>`,
      `  <rect class="box hi" x="210" y="24" width="110" height="36" rx="8"/><text x="265" y="42" dy=".35em" text-anchor="middle">Sink</text>`,
      `</svg></figure>`,
    ].join('\n'))
    expect(contiguousAndContainer.cfl.auditSvgs(contiguousAndContainer.app)).toEqual([])
    await contiguousAndContainer.unmount()

    const logicPg = await mountPlayground({
      kind: 'logic',
      inputs: ['A', 'B', 'C'],
      outputs: ['Y'],
      gates: ['AND', 'OR', 'NOT'],
      initial: {
        values: { A: 1, B: 0, C: 1 },
        gates: [
          { id: 'g1', type: 'AND', inputs: ['A', 'B'] },
          { id: 'g2', type: 'NOT', inputs: ['C'] },
          { id: 'g3', type: 'OR', inputs: ['g1', 'g2'] },
        ],
        outputs: { Y: 'g3' },
      },
    })
    expect(logicPg.cfl.auditSvgs(logicPg.app)).toEqual([])
    const logicPinBoxes = logicPg.qa('.lg-in .box').map(el => el.getBBox())
    expect(logicPinBoxes).toHaveLength(3)
    expect(logicPinBoxes[1].y - (logicPinBoxes[0].y + logicPinBoxes[0].height)).toBeGreaterThanOrEqual(20)
    expect(logicPinBoxes[2].y - (logicPinBoxes[1].y + logicPinBoxes[1].height)).toBeGreaterThanOrEqual(20)
    await logicPg.unmount()

    const formulaThree = await mountPlayground(
      {
        kind: 'formula',
        question: 'Compute {a} + {b} + {c}.',
        inputs: [
          { id: 'a', label: 'First', kind: 'stepper', min: 1, max: 9, value: 2 },
          { id: 'b', label: 'Second', kind: 'stepper', min: 1, max: 9, value: 3 },
          { id: 'c', label: 'Third', kind: 'stepper', min: 1, max: 9, value: 4 },
        ],
        answer: { expr: 'a + b + c', format: 'integer' },
      },
      { viewport: VIEWPORTS.desktop }
    )
    expect(formulaThree.q('.viz-ctrls').dataset.cols).toBeUndefined()
    const fRects = formulaThree.qa('.viz-ctrl').map(el => el.getBoundingClientRect())
    expect(Math.round(fRects[0].left)).toBe(Math.round(fRects[1].left))
    expect(Math.round(fRects[1].left)).toBe(Math.round(fRects[2].left))
    expect(Math.round(fRects[0].width)).toBe(Math.round(fRects[2].width))
    await formulaThree.unmount()
  })

  test('viz-cards CSS-wrapping HTML stage wraps cleanly across 320px/400px/desktop and drives static, step, param, inspect, switch, and hotspot interactions', async () => {
    const bitCardsHtml = `<div class="viz-cards">
  <div class="viz-card hi" data-id="c3"><span class="viz-card-k">MSB (8)</span><span class="viz-card-v mono" data-id="v3">1</span><small>2^3 = 8</small></div>
  <div class="viz-card" data-id="c2"><span class="viz-card-k">Weight 4</span><span class="viz-card-v mono" data-id="v2">0</span><small>2^2 = 4</small></div>
  <div class="viz-card hi" data-id="c1"><span class="viz-card-k">Weight 2</span><strong class="mono" data-id="v1">1</strong><small>2^1 = 2</small></div>
  <div class="viz-card" data-id="c0"><span class="viz-card-k">LSB (1)</span><strong data-id="v0">0</strong><small>2^0 = 1</small></div>
</div>`

    const staticCards = await mountViz(`<figure class="viz">${bitCardsHtml}<figcaption>4-bit place weights</figcaption></figure>`, {
      viewport: { width: 320, height: 640 },
    })
    expect(staticCards.win.getComputedStyle(staticCards.q('.viz-cards')).display).toBe('flex')
    expect(staticCards.win.getComputedStyle(staticCards.q('.viz-cards')).flexWrap).toBe('wrap')
    expect(staticCards.win.getComputedStyle(staticCards.q('[data-id="v3"]')).fontFamily).toContain('Geist Mono')
    expect(staticCards.win.getComputedStyle(staticCards.q('[data-id="v3"]')).fontWeight).toBe('600')
    const narrowRects = staticCards.qa('.viz-card').map(el => el.getBoundingClientRect())
    expect(narrowRects[2].top).toBeGreaterThan(narrowRects[0].bottom)
    expect(staticCards.auditLayout()).toEqual([])
    expect(staticCards.q('.viz-reset')).toBeNull()

    staticCards.setViewport(VIEWPORTS.mobile)
    await staticCards.waitForFrame(2)
    expect(staticCards.auditLayout()).toEqual([])

    staticCards.setViewport(VIEWPORTS.desktop)
    await staticCards.waitForFrame(2)
    const wideRects = staticCards.qa('.viz-card').map(el => el.getBoundingClientRect())
    expect(Math.round(wideRects[0].top)).toBe(Math.round(wideRects[3].top))
    expect(staticCards.auditLayout()).toEqual([])
    await staticCards.unmount()

    const paramCardsHtml = `<figure class="viz viz-ix" data-viz="param" data-spec='${JSON.stringify({
      kind: 'custom',
      controls: [
        { id: 'b3', label: 'MSB (8)', kind: 'toggle', value: 1 },
        { id: 'b2', label: 'Weight 4', kind: 'toggle', value: 0 },
        { id: 'b1', label: 'Weight 2', kind: 'toggle', value: 1 },
        { id: 'b0', label: 'LSB (1)', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'c3', hi: 'b3' }, { target: 'v3', text: 'b3' },
        { target: 'c2', hi: 'b2' }, { target: 'v2', text: 'b2' },
        { target: 'c1', hi: 'b1' }, { target: 'v1', text: 'b1' },
        { target: 'c0', hi: 'b0' }, { target: 'v0', text: 'b0' },
      ],
      output: 'Decimal = {b3 * 8 + b2 * 4 + b1 * 2 + b0}',
    })}'>${bitCardsHtml.replace(/ hi/g, '')}</figure>`
    const paramCards = await mountViz(paramCardsHtml)
    expect(paramCards.q('.viz-stage svg')).toBeNull()
    expect(paramCards.q('.viz-stage .viz-cards')).not.toBeNull()
    expect(paramCards.q('[data-id="c3"]').classList.contains('is-hi')).toBe(true)
    expect(paramCards.q('[data-id="c2"]').classList.contains('is-hi')).toBe(false)
    paramCards.click('[data-ctrl-id="b2"]')
    expect(paramCards.q('[data-id="c2"]').classList.contains('is-hi')).toBe(true)
    expect(paramCards.q('[data-id="v2"]').textContent).toBe('1')
    expect(paramCards.q('.viz-out').textContent).toBe('Decimal = 14')
    expect(paramCards.errors).toEqual([])
    await paramCards.unmount()

    const inspectCards = await mountViz(`<figure class="viz viz-ix" data-viz="inspect" data-spec='${JSON.stringify({
      initial: 'c3',
      items: {
        c3: { title: 'MSB (8)', detail: 'Carries weight 8.', related: ['c2'] },
        c2: { title: 'Weight 4', detail: 'Carries weight 4.' },
      },
    })}'><div class="viz-cards">
      <div class="viz-card" data-id="c3"><span class="viz-card-k">Bit 3</span><span class="viz-card-v">MSB</span></div>
      <div class="viz-card" data-id="c2"><span class="viz-card-k">Bit 2</span><span class="viz-card-v">Next</span></div>
    </div></figure>`)
    expect(inspectCards.q('[data-id="c3"]').classList.contains('is-hi')).toBe(true)
    expect(inspectCards.q('[data-id="c2"]').classList.contains('is-rel')).toBe(true)
    inspectCards.click('[data-id="c2"]')
    expect(inspectCards.q('[data-id="c2"]').classList.contains('is-hi')).toBe(true)
    expect(inspectCards.q('.viz-note').textContent).toContain('Carries weight 4.')
    await inspectCards.unmount()

    const switchStepCards = await mountViz([
      `<figure class="viz viz-ix" id="sw-cards" data-viz="switch" data-spec='${JSON.stringify({
        views: [
          { label: 'Unsigned', note: 'MSB adds +8.', hi: ['msb'], text: { w: '+8' } },
          { label: 'Signed', note: 'MSB subtracts 8.', hi: ['msb'], text: { w: '-8' } },
        ],
      })}'><div class="viz-cards"><div class="viz-card" data-id="msb"><span class="viz-card-k">MSB</span><span class="viz-card-v mono" data-id="w">+8</span></div><div class="viz-card" data-id="lsb"><span class="viz-card-k">LSB</span><span class="viz-card-v mono">+1</span></div></div></figure>`,
      `<figure class="viz viz-ix" id="st-cards" data-viz="step" data-spec='${JSON.stringify({
        steps: [
          { note: 'Inspect MSB.', hi: ['s1'], dim: ['s2'] },
          { note: 'Inspect LSB.', done: ['s1'], hi: ['s2'], text: { sv2: 'done' } },
        ],
      })}'><div class="viz-cards"><div class="viz-card" data-id="s1"><span class="viz-card-v">MSB</span></div><div class="viz-card" data-id="s2"><span class="viz-card-v" data-id="sv2">LSB</span></div></div></figure>`,
    ].join('\n'))
    switchStepCards.click('#sw-cards .viz-tab[data-vi="1"]')
    expect(switchStepCards.q('#sw-cards [data-id="w"]').textContent).toBe('-8')
    switchStepCards.click('#st-cards [data-act="next"]')
    expect(switchStepCards.q('#st-cards [data-id="s1"]').classList.contains('is-done')).toBe(true)
    expect(switchStepCards.q('#st-cards [data-id="s2"]').classList.contains('is-hi')).toBe(true)
    expect(switchStepCards.q('#st-cards [data-id="sv2"]').textContent).toBe('done')
    await switchStepCards.unmount()

    const hsCards = await mountCard({
      t: 'hotspot',
      q: `<p>Pick the active bit card.</p><figure class="viz"><div class="viz-cards">
  <div class="viz-card" data-id="b8"><span class="viz-card-k">Bit 3</span><span class="viz-card-v mono">8</span></div>
  <div class="viz-card" data-id="b4"><span class="viz-card-k">Bit 2</span><span class="viz-card-v mono">4</span></div>
  <div class="viz-card" data-id="b2"><span class="viz-card-k">Bit 1</span><span class="viz-card-v mono">2</span></div>
</div></figure>`,
      targets: ['b8: Weight 8', 'b4: Weight 4', 'b2: Weight 2'],
      a: [1],
      hint: 'Check `2^2`.',
      why: 'Bit 2 carries weight `4`.',
    })
    hsCards.doc.dispatchEvent(new hsCards.win.KeyboardEvent('keydown', { key: '1', bubbles: true }))
    expect(hsCards.q('[data-id="b8"]').classList.contains('is-sel')).toBe(true)
    hsCards.click('#cta')
    expect(hsCards.q('[data-id="b8"]').classList.contains('is-wrong')).toBe(true)
    hsCards.click('#fb-close')
    hsCards.click('#hintbtn')
    const goneCards = hsCards.qa('.viz-card.is-gone')
    expect(goneCards).toHaveLength(1)
    hsCards.click('[data-id="b4"]')
    hsCards.click('#cta')
    expect(hsCards.q('[data-id="b4"]').classList.contains('is-right')).toBe(true)
    expect(hsCards.errors).toEqual([])
    await hsCards.unmount()
  })

  test('param tour autoplays annotated frames, yields immediately on control or node drag takeover, supports dots and play/pause, honors reduced-motion hero frame, and localizes in Indonesian', async () => {
    const andTourSvg = `<svg viewBox="0 0 380 96" role="img" aria-label="Two input pins A and B driving an AND gate to output Y">
  <g data-id="pin-a"><rect class="box" x="10" y="8" width="66" height="28" rx="6"/><text data-id="txt-a" class="mono" x="43" y="22" dy=".35em" text-anchor="middle">A = 0</text></g>
  <g data-id="pin-b"><rect class="box" x="10" y="60" width="66" height="28" rx="6"/><text data-id="txt-b" class="mono" x="43" y="74" dy=".35em" text-anchor="middle">B = 0</text></g>
  <path class="edge" data-id="w-a" d="M76 22H98V38H122"/>
  <path class="edge" data-id="w-b" d="M76 74H98V58H122"/>
  <g data-id="gate"><rect class="box" x="124" y="28" width="112" height="40" rx="8"/><text data-id="txt-gate" class="mono" x="180" y="48" dy=".35em" text-anchor="middle">AND (0, 0)</text></g>
  <path class="edge" data-id="w-y" d="M236 48H282"/>
  <g data-id="out-y"><rect class="box" x="284" y="34" width="84" height="28" rx="6"/><text data-id="txt-y" class="mono" x="326" y="48" dy=".35em" text-anchor="middle">Y = 0</text></g>
</svg>`

    const tourSpec = {
      type: 'param',
      kind: 'custom',
      svg: andTourSvg,
      autoplay: 1200,
      hero: 2,
      manualNote: 'Live: <code>A = {A}</code>, <code>B = {B}</code> -> <code>Y = {A && B ? 1 : 0}</code>.',
      controls: [
        { id: 'A', label: 'A', kind: 'toggle', value: 0 },
        { id: 'B', label: 'B', kind: 'toggle', value: 0 },
      ],
      bindings: [
        { target: 'pin-a', hi: 'A' }, { target: 'txt-a', text: "A ? 'A = 1' : 'A = 0'" }, { target: 'w-a', hi: 'A' },
        { target: 'pin-b', hi: 'B' }, { target: 'txt-b', text: "B ? 'B = 1' : 'B = 0'" }, { target: 'w-b', hi: 'B' },
        { target: 'gate', hi: 'A && B' },
        { target: 'txt-gate', text: "A ? (B ? 'AND (1, 1)' : 'AND (1, 0)') : (B ? 'AND (0, 1)' : 'AND (0, 0)')" },
        { target: 'w-y', hi: 'A && B' }, { target: 'out-y', hi: 'A && B' },
        { target: 'txt-y', text: "A && B ? 'Y = 1' : 'Y = 0'" },
      ],
      tour: [
        {
          set: { A: 0, B: 0 },
          title: 'Idle inputs',
          note: 'Both inputs hold <code>0</code> so output stays low.',
          focus: ['pin-a', 'pin-b'],
        },
        {
          set: { A: 1, B: 0 },
          title: 'Half armed',
          note: '<code>A = 1</code> alone leaves <code>Y = 0</code>.',
          focus: ['pin-a', 'gate'],
        },
        {
          set: { A: 1, B: 1 },
          title: 'Gate active',
          note: 'Both inputs high drive <code>Y = 1</code>.',
          focus: ['gate', 'out-y'],
        },
      ],
      output: 'A = {A}, B = {B} -> Y = {A && B ? 1 : 0}',
    }

    const v = await mountViz(tourSpec, { viewport: VIEWPORTS.mobile, reducedMotion: false })
    const tourEl = v.q('.viz-note.viz-tour')
    expect(tourEl).not.toBeNull()
    expect(tourEl.nextElementSibling).toBe(v.q('.viz-ctrls'))
    expect(tourEl.dataset.tourMode).toBe('playing')
    expect(v.q('.viz-tour-status').textContent).toBe('Auto · 1 / 3')
    expect(v.q('.viz-tour-title').textContent).toBe('Idle inputs')
    expect(v.q('.viz-tour-title').tagName.toLowerCase()).toBe('span')
    expect(v.q('.viz-tour-body').textContent).toContain('Both inputs hold 0')
    expect(v.q('[data-id="pin-a"]').classList.contains('is-focus')).toBe(true)
    expect(v.q('[data-id="pin-b"]').classList.contains('is-focus')).toBe(true)
    expect(v.q('.viz-sdot[data-step="0"]').getAttribute('aria-current')).toBe('step')

    const playBtn = v.q('[data-act="tour-play"]')
    expect(playBtn.getAttribute('aria-label')).toBe('Pause guided tour')
    const playRect = playBtn.getBoundingClientRect()
    expect(Math.round(playRect.width)).toBeGreaterThanOrEqual(36)
    expect(Math.round(playRect.height)).toBeGreaterThanOrEqual(36)
    expect(v.auditLayout()).toEqual([])

    await new Promise(r => setTimeout(r, 1320))
    expect(tourEl.dataset.tourMode).toBe('playing')
    expect(v.q('.viz-tour-status').textContent).toBe('Auto · 2 / 3')
    expect(v.q('.viz-tour-title').textContent).toBe('Half armed')
    expect(v.q('[data-id="txt-a"]').textContent).toBe('A = 1')
    expect(v.q('[data-id="pin-a"]').classList.contains('is-focus')).toBe(true)
    expect(v.q('[data-id="gate"]').classList.contains('is-focus')).toBe(true)
    expect(v.q('[data-id="pin-b"]').classList.contains('is-focus')).toBe(false)

    v.click('.viz-sdot[data-step="2"]')
    expect(tourEl.dataset.tourMode).toBe('paused')
    expect(v.q('.viz-tour-status').textContent).toBe('Paused · 3 / 3')
    expect(v.q('[data-id="txt-y"]').textContent).toBe('Y = 1')
    expect(v.q('[data-id="out-y"]').classList.contains('is-focus')).toBe(true)
    expect(playBtn.getAttribute('aria-label')).toBe('Play guided tour')

    v.click('[data-ctrl-id="A"]')
    expect(tourEl.dataset.tourMode).toBe('manual')
    expect(v.q('.viz-tour-status').textContent).toBe('Your controls')
    expect(v.qa('.is-focus')).toHaveLength(0)
    expect(v.q('.viz-sdot[aria-current]')).toBeNull()
    expect(v.q('.viz-tour-title').hidden).toBe(true)
    expect(v.q('.viz-tour-body').textContent).toContain('Live: A = 0, B = 1 -> Y = 0.')

    v.click('[data-ctrl-id="B"]')
    expect(tourEl.dataset.tourMode).toBe('manual')
    expect(v.q('.viz-tour-status').textContent).toBe('Your controls')
    expect(v.q('.viz-tour-title').hidden).toBe(false)
    expect(v.q('.viz-tour-title').textContent).toBe('Idle inputs')
    expect(v.q('.viz-tour-body').textContent).toContain('Both inputs hold 0')

    v.click('[data-act="tour-play"]')
    expect(tourEl.dataset.tourMode).toBe('playing')
    expect(v.q('.viz-tour-status').textContent).toMatch(/^Auto · [123] \/ 3$/)

    const gateNode = v.q('g[data-id="gate"]')
    const gr = gateNode.getBoundingClientRect()
    gateNode.dispatchEvent(new v.win.PointerEvent('pointerdown', {
      pointerId: 31,
      button: 0,
      buttons: 1,
      clientX: gr.left + gr.width / 2,
      clientY: gr.top + gr.height / 2,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    }))
    v.win.dispatchEvent(new v.win.PointerEvent('pointerup', {
      pointerId: 31,
      button: 0,
      buttons: 0,
      clientX: gr.left + gr.width / 2,
      clientY: gr.top + gr.height / 2,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    }))
    expect(tourEl.dataset.tourMode).toBe('manual')
    expect(v.qa('.is-focus')).toHaveLength(0)
    await v.unmount()

    const i18nId = {
      defaultLocale: 'id',
      locales: [{ code: 'id', label: 'Bahasa Indonesia', short: 'ID' }],
      ui: { id: TEST_UI_ID },
    }
    const reducedId = await mountViz(
      { ...tourSpec, manualNote: undefined },
      { viewport: VIEWPORTS.desktop, reducedMotion: true, i18n: i18nId, locale: 'id' }
    )
    const rTour = reducedId.q('.viz-note.viz-tour')
    expect(rTour.dataset.tourMode).toBe('paused')
    expect(reducedId.q('.viz-tour-status').textContent).toBe('Dijeda · 3 / 3')
    expect(reducedId.q('[data-id="txt-y"]').textContent).toBe('Y = 1')
    const deskPlayRect = reducedId.q('[data-act="tour-play"]').getBoundingClientRect()
    expect(Math.round(deskPlayRect.width)).toBe(32)
    expect(Math.round(deskPlayRect.height)).toBe(32)

    reducedId.click('[data-act="tour-play"]')
    expect(rTour.dataset.tourMode).toBe('paused')
    expect(reducedId.q('.viz-tour-status').textContent).toBe('Dijeda · 1 / 3')
    expect(reducedId.q('[data-id="txt-y"]').textContent).toBe('Y = 0')

    reducedId.click('[data-ctrl-id="B"]')
    expect(rTour.dataset.tourMode).toBe('manual')
    expect(reducedId.q('.viz-tour-status').textContent).toBe('Kontrolmu')
    expect(reducedId.q('.viz-tour-body').textContent).toBe('Ubah kontrol di bawah sesukamu, atau ketuk tombol putar untuk melihat tur otomatis.')
    expect(reducedId.auditLayout()).toEqual([])
    await reducedId.unmount()
  })
})
