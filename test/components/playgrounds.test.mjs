import { describe, expect, test } from 'vitest'
import { UI_EN } from '../../skills/create-fun-lessons/scripts/i18n.mjs'
import { TEST_UI_ID } from '../fixtures/ui-id.mjs'
import { mountCourse, mountPlayground } from './harness.mjs'

describe('playground components', () => {
  test('arithmetic playground validates sums, diagnoses missed carries, steps worked solutions, swaps subtraction, and handles Enter progression', async () => {
    const c = await mountPlayground({
      kind: 'arithmetic',
      ops: ['+', '-'],
      bases: [10, 2, 16],
      defaultBase: 10,
      maxDigits: 4,
      initial: { a: '47', b: '38', op: '+', base: 10 },
      presets: [{ label: 'Carry cascade', a: '99', b: '14', op: '+', base: 10 }],
    })

    const verdict = c.q('.pg-verdict')
    expect(verdict.getAttribute('role')).toBe('status')
    expect(verdict.getAttribute('aria-live')).toBe('polite')
    expect(c.q('[data-pg-a]').getAttribute('inputmode')).toBe('numeric')

    c.type('[data-pg-ans]', '75')
    c.click('[data-pg-act="check"]')
    expect(verdict.classList.contains('is-no')).toBe(true)
    expect(verdict.textContent).toContain('Missed carry')
    expect(c.q('#pg-fig svg .arith-band[data-col="1"]')).not.toBeNull()

    c.click('[data-pg-act="reveal"]')
    expect(verdict.classList.contains('is-info')).toBe(true)
    expect(verdict.textContent).toContain('47 + 38 = 85')
    c.click('[data-pg-act="step-toggle"]')
    expect(c.q('.pg-step-ctl').textContent).toContain('Step 1/2')
    c.click('[data-pg-act="step-next"]')
    expect(c.q('.pg-step-ctl').textContent).toContain('Step 2/2')
    c.click('[data-pg-act="step-all"]')
    expect(c.q('[data-pg-act="step-toggle"]')).not.toBeNull()

    c.type('[data-pg-ans]', '85')
    c.click('[data-pg-act="check"]')
    expect(verdict.classList.contains('is-ok')).toBe(true)
    expect(c.q('[data-pg-act="next-random"]')).not.toBeNull()

    c.click('[data-pg-base="2"]')
    expect(c.q('.pg-b10-ref').textContent).toContain('Base 10:')
    c.type('[data-pg-ans]', '29')
    c.click('[data-pg-act="check"]')
    expect(verdict.classList.contains('is-warn')).toBe(true)
    expect(verdict.textContent).toContain('Invalid base-2 digits')

    c.type('[data-pg-a]', '1011')
    c.type('[data-pg-b]', '0110')
    c.type('[data-pg-ans]', '10001')
    c.click('[data-pg-act="check"]')
    expect(verdict.classList.contains('is-ok')).toBe(true)

    c.q('[data-pg-base="10"]').focus()
    c.press('ArrowRight', { target: c.q('[data-pg-base="10"]') })
    expect(c.doc.activeElement).toBe(c.q('[data-pg-base="2"]'))
    c.click('[data-pg-base="10"]')

    c.click('[data-pg-op="-"]')
    c.type('[data-pg-a]', '14')
    c.type('[data-pg-b]', '99')
    c.click('[data-pg-act="check"]')
    expect(verdict.classList.contains('is-warn')).toBe(true)
    c.click('[data-pg-act="swap"]')
    expect(c.q('[data-pg-a]').value).toBe('99')
    expect(c.q('[data-pg-b]').value).toBe('14')

    c.click('[data-pg-preset="0"]')
    expect(c.q('[data-pg-a]').value).toBe('99')
    expect(c.q('[data-pg-preset="0"]').getAttribute('aria-pressed')).toBe('true')
    c.click('[data-pg-act="random"]')
    expect(c.q('[data-pg-a]').value.length).toBeGreaterThan(0)

    c.q('[data-pg-a]').focus()
    c.press('Enter', { target: c.q('[data-pg-a]') })
    expect(c.doc.activeElement).toBe(c.q('[data-pg-b]'))
    c.press('Enter', { target: c.q('[data-pg-b]') })
    expect(c.doc.activeElement).toBe(c.q('[data-pg-ans]'))

    c.setViewport('narrow')
    const rA = c.q('[data-pg-a]').getBoundingClientRect()
    const rOp = c.q('[data-pg-op="+"]').getBoundingClientRect()
    const rB = c.q('[data-pg-b]').getBoundingClientRect()
    const rAns = c.q('[data-pg-ans]').getBoundingClientRect()
    const rChk = c.q('[data-pg-act="check"]').getBoundingClientRect()
    expect(Math.round(rA.height)).toBe(38)
    expect(Math.round(rOp.height)).toBe(38)
    expect(Math.round(rAns.height)).toBe(38)
    expect(Math.round(rChk.height)).toBe(38)
    expect(Math.abs(rA.top - rB.top)).toBeLessThanOrEqual(2)
    expect(Math.abs(rAns.top - rChk.top)).toBeLessThanOrEqual(2)
    expect(c.auditLayout()).toEqual([])
    expect(c.errors).toEqual([])
  })

  test('logic playground supports signal+selection, undoable Clear, goal constraints, keyboard truth table, and wide side-by-side desktop', async () => {
    const c = await mountPlayground({
      kind: 'logic',
      inputs: ['A', 'B'],
      outputs: ['SUM', 'CARRY'],
      gates: ['AND', 'OR', 'XOR', 'NOT'],
      maxGates: 3,
      initial: {
        values: { A: 1, B: 0 },
        gates: [
          { id: 'g1', type: 'XOR', inputs: ['A', 'B'] },
          { id: 'g2', type: 'AND', inputs: ['A', 'B'] },
        ],
        outputs: { SUM: 'g1', CARRY: 'g2' },
      },
      goals: [
        {
          id: 'half-adder',
          label: 'Half adder',
          prompt: 'Verify SUM and CARRY.',
          expr: { SUM: '(A && !B) || (!A && B)', CARRY: 'A && B' },
        },
        {
          id: 'strict-ha',
          label: '2-gate HA',
          prompt: 'Strict limit.',
          expr: { SUM: '(A && !B) || (!A && B)', CARRY: 'A && B' },
          maxGates: 2,
          allowedGates: ['AND', 'XOR'],
        },
      ],
    })

    // Independent .is-sel and .is-hi + live goal constraints on goal 1
    const g1Node = c.q('.lg-gate[data-lg-gate="g1"]')
    expect(g1Node.classList.contains('is-sel')).toBe(true)
    expect(g1Node.classList.contains('is-hi')).toBe(true)
    c.click('[data-lg-goal="1"]')
    expect(c.q('.pg-lg-budget').textContent).toContain('2/2 · goal limit')
    expect(c.q('[data-lg-add="NOT"]').classList.contains('is-disallowed')).toBe(true)
    c.click('[data-lg-goal="0"]')
    expect(c.q('[data-lg-act="reset"]').disabled).toBe(true)
    expect(c.q('[data-lg-act="clear"]').disabled).toBe(false)

    // Clear offers immediate Undo recovery (and disables Clear when empty)
    c.click('[data-lg-act="clear"]')
    expect(c.q('.pg-verdict').classList.contains('is-info')).toBe(true)
    expect(c.q('[data-lg-act="clear"]').disabled).toBe(true)
    expect(c.q('.pg-lg-empty-hint')).not.toBeNull()
    c.click('[data-lg-act="undo"]')
    expect(c.qa('[data-lg-pick]').length).toBe(2)

    c.click('[data-pg-act="verify"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    expect(c.q('.pg-verdict').textContent).toContain('Verified (4/4 rows)')
    expect(c.q('[data-lg-goal="0"] .viz-tab-done')).not.toBeNull()
    expect(c.q('[data-lg-act="next-goal"]')).not.toBeNull()

    // Output click focuses its wiring selector
    c.clickCenter('.lg-out[data-lg-out="SUM"]')
    expect(c.doc.activeElement).toBe(c.q('[data-lg-out-src="SUM"]'))

    expect(c.q('.pg-lg-build').hidden).toBe(false)
    expect(c.q('.pg-tt').hidden).toBe(true)
    expect(c.q('[data-lg-act="clear"]').classList.contains('pg-danger')).toBe(true)
    c.click('[data-lg-pane="table"]')
    expect(c.q('.pg-lg-build').hidden).toBe(true)
    expect(c.q('.pg-tt').hidden).toBe(false)

    // Truth table keyboard navigation & Enter selection
    const row2 = c.q('[data-tt-row="2"]')
    expect(row2.getAttribute('tabindex')).toBe('0')
    row2.focus()
    c.press('Enter', { target: row2 })
    expect(c.q('[data-lg-toggle="A"]').getAttribute('aria-pressed')).toBe('true')
    expect(c.q('[data-lg-toggle="B"]').getAttribute('aria-pressed')).toBe('false')
    expect(c.q('[data-lg-out-badge="SUM"]').textContent).toBe('SUM: 1')
    expect(c.q('[data-lg-out-badge="CARRY"]').textContent).toBe('CARRY: 0')
    c.press('ArrowDown', { target: c.q('[data-tt-row="2"]') })
    expect(c.doc.activeElement).toBe(c.q('[data-tt-row="3"]'))
    c.click('[data-lg-pane="build"]')

    const gates = [
      { id: 'g1', type: 'XOR', inputs: ['A', 'B'] },
      { id: 'g2', type: 'NOT', inputs: ['g1'] },
    ]
    expect(c.cfl.canWireGate(gates, 'g1', 'g2')).toBe(false)
    expect(c.cfl.canWireGate(gates, 'g2', 'g1')).toBe(true)

    c.click('[data-lg-add="OR"]')
    expect(c.qa('[data-lg-pick]').length).toBe(3)
    expect(c.q('[data-lg-add="AND"]').disabled).toBe(true)
    const pinChoices = c.qa('[data-lg-pin="0"] option').map(o => o.value)
    expect(pinChoices).not.toContain('g3')

    const selType = c.q('[data-lg-type]')
    selType.value = 'OR'
    selType.dispatchEvent(new c.win.Event('change', { bubbles: true }))
    const outSel = c.q('[data-lg-out-src="CARRY"]')
    outSel.value = 'g3'
    outSel.dispatchEvent(new c.win.Event('change', { bubbles: true }))
    c.click('[data-pg-act="verify"]')
    expect(c.q('.pg-verdict').classList.contains('is-no')).toBe(true)
    expect(c.q('[data-lg-act="counterexample"]')).not.toBeNull()

    c.click('[data-lg-act="counterexample"]')
    expect(c.q('.pg-tt').hidden).toBe(false)
    expect(c.q('.pg-tt-tbl tr.is-now')).not.toBeNull()
    expect(c.q('[data-lg-act="first-mismatch"]')).not.toBeNull()

    c.click('[data-lg-act="reset"]')
    c.click('[data-pg-act="verify"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    const vStrong = c.q('.pg-verdict strong')
    const vIco = vStrong.querySelector('svg')
    expect(vIco.getBoundingClientRect().left - vStrong.getBoundingClientRect().left).toBeLessThan(8)
    expect(vIco.getBoundingClientRect().width).toBeLessThanOrEqual(20)

    c.setViewport('narrow')
    c.click('[data-lg-pane="build"]')
    expect(c.auditLayout()).toEqual([])
    c.click('[data-lg-pane="table"]')
    expect(c.auditLayout()).toEqual([])

    // Wide desktop shows both Wire gates and Truth table simultaneously side by side
    c.setViewport('desktop')
    await c.waitForFrame()
    expect(c.q('.pg-lg-build').getBoundingClientRect().width).toBeGreaterThan(200)
    expect(c.q('.pg-tt').getBoundingClientRect().width).toBeGreaterThan(200)
    expect(c.auditLayout()).toEqual([])
    expect(c.errors).toEqual([])
  })

  test('formula playground aligns on 360px, shows tolerance cue, rounds steps, supports Reset, and uses calm info reveal', async () => {
    const c = await mountPlayground({
      kind: 'formula',
      question: 'Compute area of a {w} by {h} rectangle plus {d}.',
      inputs: [
        { id: 'w', label: 'Width', kind: 'stepper', min: 2, max: 10, value: 4 },
        { id: 'h', label: 'Height', kind: 'number', min: 2, max: 10, value: 5 },
        { id: 'd', label: 'Offset', kind: 'range', min: 0.1, max: 0.5, step: 0.1, value: 0.2 },
        { id: 'dbl', label: 'Double', kind: 'toggle', value: false },
      ],
      answer: { expr: '(w * h + d) * (dbl ? 2 : 1)', format: 'number', unit: 'm^2', tolerance: 0.01, label: 'Area' },
      explain: [
        { label: 'Float sum', expr: '0.1 + d' },
        { label: 'Area', expr: '(w * h + d) * (dbl ? 2 : 1)' },
      ],
    })

    expect(c.q('.pg-verdict').getAttribute('aria-live')).toBe('polite')
    expect(c.q('.pg-qbox .pg-param').textContent).toBe('4')
    expect(c.q('.pg-rule-chip').textContent).toContain('±0.01')
    expect(c.q('.pg-unit-suffix').textContent).toBe('m²')
    expect(c.q('[data-pg-act="reset"]').disabled).toBe(true)

    c.click('.viz-stepper button:last-child')
    expect(c.q('.pg-qbox .pg-param').textContent).toBe('5')
    expect(c.q('[data-pg-act="reset"]').disabled).toBe(false)
    c.click('[data-pg-act="reset"]')
    expect(c.q('.pg-qbox .pg-param').textContent).toBe('4')

    c.type('[data-pg-ans]', '19')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-no')).toBe(true)

    c.click('[data-pg-act="reveal"]')
    expect(c.q('.pg-verdict').classList.contains('is-info')).toBe(true)
    expect(c.q('.pg-verdict').textContent).toContain('Answer: 20.2')
    expect(c.q('.pg-steps').textContent).toContain('0.3')
    expect(c.q('.pg-steps').textContent).not.toContain('0.30000000000000004')

    c.type('[data-pg-ans]', '20.205')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    expect(c.q('[data-pg-act="next-random"]')).not.toBeNull()

    c.setViewport('narrow')
    const rAns = c.q('[data-pg-ans]').getBoundingClientRect()
    const rChk = c.q('[data-pg-act="check"]').getBoundingClientRect()
    expect(Math.abs(rAns.top - rChk.top)).toBeLessThanOrEqual(2)
    expect(c.auditLayout()).toEqual([])

    c.click('[data-pg-act="random"]')
    expect(c.q('.pg-verdict').hidden).toBe(true)
  })

  test('custom playground associates labels, provides toggle/onSubmit, and recovers on script error', async () => {
    const c = await mountPlayground({
      kind: 'custom',
      script: 'let clean=false, mult=false; ctx.onCleanup(()=>{clean=true;window.__pgClean=true;}); const r=ctx.controls.range("Scale",{min:1,max:5,value:2},()=>{}); ctx.controls.toggle("Double",false,v=>{mult=v;}); ctx.controls.input("Goal",{value:"ok",width:"140px",inputMode:"text",onSubmit:val=>ctx.setResult({ok:val==="ok"&&mult,title:mult?"Passed":"Toggle off"})},()=>{}); ctx.controls.button("Verify",()=>ctx.setResult({ok:true,title:"Passed",detail:"Scale "+r.value}),{variant:"primary"});',
    })

    // Every generated control label is wired via for/id
    for (const inp of c.qa('#pg-fig input')) {
      expect(inp.id).toBeTruthy()
      expect(c.q(`label[for="${inp.id}"]`)).not.toBeNull()
    }
    const tog = c.q('#pg-fig .viz-toggle')
    expect(tog).not.toBeNull()
    c.click(tog)
    const textInp = c.q('#pg-fig input:not([type="range"])')
    expect(textInp.style.width).toBe('140px')
    textInp.focus()
    c.press('Enter', { target: textInp })
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)

    c.click('[data-widget-ctrl="1"].btn[data-size="sm"]:not(.viz-toggle)')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    c.cfl.showHome()
    expect(c.win.__pgClean).toBe(true)

    const broken = await mountPlayground({
      kind: 'custom',
      script: 'throw new Error("pg fail")',
    })
    await broken.waitForFrame(2)
    expect(broken.q('.viz-err').textContent).toContain('pg fail')
    expect(broken.q('.viz-err [data-pg-act="reload"]')).not.toBeNull()
    expect(broken.errors.some(m => m.includes('pg fail'))).toBe(true)
  })

  test('playground chrome provides theme, shortcuts, session continuity, unit links, inline empty-tab jump, and compact inline framing', async () => {
    const c = await mountCourse({
      units: [
        {
          id: 'u1',
          title: 'Unit 1: Numbers',
          blurb: 'Basics',
          color: '#1f9d6b',
          dark: '#157a52',
          lessons: [
            { id: 'u1l1', title: 'Intro', recap: 'Done.', cards: [{ t: 'learn', h: 'A1', body: '<p>One</p>' }] },
          ],
        },
      ],
      playgrounds: [
        {
          id: 'pg-a',
          title: 'Arithmetic lab',
          unit: 'u1',
          summary: 'Sums.',
          spec: { kind: 'arithmetic', ops: ['+'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '10', b: '20', op: '+', base: 10 } },
        },
        {
          id: 'pg-b',
          title: 'Second lab',
          unit: 'u1',
          summary: 'Diffs.',
          spec: { kind: 'arithmetic', ops: ['-'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '30', b: '12', op: '-', base: 10 } },
        },
      ],
    })

    // Home Unit advertises companion labs without hijacking #pg-open
    expect(c.q('#pg-open')).toBeNull()
    const uLab = c.q('[data-open-pg="pg-a"]')
    expect(uLab.textContent).toContain('2 labs')
    uLab.click()
    await c.flush()

    expect(c.q('.topbar #theme-toggle')).toBeNull()
    expect(c.q('.lesson-top #theme-toggle')).not.toBeNull()
    expect(c.q('.lesson-top #kbd-open')).not.toBeNull()
    expect(c.q('.step-count').textContent).toBe('Lab 1 / 2')

    // "?" modal lists Playground shortcuts while in Playground
    c.press('?')
    expect(c.q('#cfl-dlg-body').textContent).toContain('New random problem')
    c.click('#cfl-dlg-ok')

    // Arrow key navigation keeps focus on the newly active lab pill, and drafts survive tab switches
    const tab0 = c.q('[data-pg-tab="0"]')
    tab0.focus()
    c.press('ArrowRight', { target: tab0 })
    expect(c.state().P.idx).toBe(1)
    expect(c.doc.activeElement).toBe(c.q('[data-pg-tab="1"]'))
    c.type('[data-pg-a]', '77')
    c.click('[data-nav="learn"]')
    c.click('[data-nav="playground"]')
    expect(c.state().P.idx).toBe(1)
    expect(c.q('[data-pg-a]').value).toBe('77')

    // Solving marks pill as completed and Unit link navigates cleanly back to Learn
    c.type('[data-pg-ans]', '65')
    c.click('[data-pg-act="check"]')
    expect(c.q('[data-pg-tab="1"] .pg-done-ic')).not.toBeNull()
    const onUnitBack = new Promise(resolve => c.win.addEventListener('popstate', resolve, { once: true }))
    c.click('[data-pg-unit]')
    await onUnitBack
    await c.waitForFrame()
    expect(c.state().P).toBeNull()
    expect(c.q('#unit-card-0')).not.toBeNull()
    expect(c.errors).toEqual([])

    // Course with inline learn-card playground surfaces it in Playground tab and renders compact .is-inline
    const inlineHost = await mountPlayground(
      {
        kind: 'arithmetic',
        ops: ['+'],
        bases: [10],
        defaultBase: 10,
        maxDigits: 3,
        initial: { a: '12', b: '34', op: '+', base: 10 },
      },
      { inline: true }
    )
    expect(inlineHost.fig.classList.contains('is-inline')).toBe(true)
    const inp = inlineHost.q('[data-pg-ans]')
    inp.focus()
    inlineHost.type(inp, '46')
    inlineHost.press('Enter', { target: inp })
    inlineHost.press('Enter', { target: inlineHost.doc })
    expect(inlineHost.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    expect(inlineHost.state().L.pos).toBe(0)
    expect(inlineHost.state().S.done).toEqual({})

    inlineHost.cfl.leaveLesson()
    await inlineHost.waitForFrame()
    inlineHost.click('[data-nav="playground"]')
    expect(inlineHost.q('.pg-empty-item')).not.toBeNull()
    inlineHost.click('[data-open-inline="0"]')
    expect(inlineHost.state().L.mode).toBe('lesson')
    expect(inlineHost.state().L.pos).toBe(0)
    expect(inlineHost.errors).toEqual([])
  })

  test('formula playground interpolates computed {expr} placeholders and localized, bit, and custom toggle labels across locales', async () => {
    const specId = {
      kind: 'formula',
      question: 'Pencacah <code>MOD-{2 ** n}</code> dengan arah {up}, bit {msb}, dan sinyal {clk} memiliki nilai maksimum <code>{(2 ** n) - 1}</code>.',
      inputs: [
        { id: 'n', label: 'Jumlah bit', kind: 'stepper', min: 2, max: 6, value: 4 },
        { id: 'up', label: 'Hitung naik', kind: 'toggle', value: true },
        { id: 'msb', label: 'MSB', kind: 'toggle', value: 1 },
        { id: 'clk', label: 'Detak', kind: 'toggle', value: false, onLabel: 'TINGGI', offLabel: 'RENDAH' },
      ],
      answer: { expr: '(2 ** n) - 1', format: 'integer', label: 'Maksimum' },
    }
    const specEn = {
      ...specId,
      question: 'A <code>MOD-{2 ** n}</code> counter with up={up}, bit={msb}, and clock={clk} peaks at <code>{(2 ** n) - 1}</code>.',
      inputs: [
        { id: 'n', label: 'Bit count', kind: 'stepper', min: 2, max: 6, value: 4 },
        { id: 'up', label: 'Count up', kind: 'toggle', value: true },
        { id: 'msb', label: 'MSB', kind: 'toggle', value: 1 },
        { id: 'clk', label: 'Clock', kind: 'toggle', value: false, onLabel: 'HIGH', offLabel: 'LOW' },
      ],
    }

    const c = await mountCourse({
      playgrounds: [{ id: 'pg-mod', title: 'Lab Pencacah', unit: 'u1', summary: 'MOD-N.', spec: specId }],
      i18n: {
        defaultLocale: 'id',
        locales: [
          { code: 'id', label: 'Bahasa Indonesia', short: 'ID', dir: 'ltr' },
          { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
        ],
        ui: { id: TEST_UI_ID, en: UI_EN },
        content: {
          en: {
            course: { title: 'Counters', logoHtml: '<span>Counters</span>', heading: 'Counters', subtitle: 'MOD-N' },
            glossary: [],
            units: [{
              id: 'u1',
              title: 'Unit 1',
              blurb: 'Counters',
              color: '#1f9d6b',
              dark: '#157a52',
              lessons: [{ id: 'u1l1', title: 'Intro', recap: 'Done.', cards: [{ t: 'learn', h: 'A', body: '<p>One</p>' }] }],
            }],
            playgrounds: [{ id: 'pg-mod', title: 'Counter Lab', unit: 'u1', summary: 'MOD-N.', spec: specEn }],
          },
        },
      },
    })

    c.cfl.startPlayground(0)
    await c.waitForFrame()

    expect(c.q('.pg-qbox').textContent).toBe(
      'Pencacah MOD-16 dengan arah Aktif, bit 1, dan sinyal RENDAH memiliki nilai maksimum 15.'
    )
    const idTogLabels = c.qa('.pg-tog-lbl').map(el => el.textContent)
    expect(idTogLabels).toEqual(['Aktif', '1 (Aktif)', 'RENDAH'])

    c.click('.viz-stepper button:last-child')
    expect(c.q('.pg-qbox').textContent).toContain('MOD-32')
    expect(c.q('.pg-qbox').textContent).toContain('maksimum 31.')

    c.click('#lang-toggle')
    expect(c.q('.pg-qbox').textContent).toBe(
      'A MOD-32 counter with up=On, bit=1, and clock=LOW peaks at 31.'
    )
    const enTogLabels = c.qa('.pg-tog-lbl').map(el => el.textContent)
    expect(enTogLabels).toEqual(['On', '1 (On)', 'LOW'])
  })
})
