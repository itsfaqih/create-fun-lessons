import { describe, expect, test } from 'vitest'
import { mountPlayground } from './harness.mjs'

describe('playground components', () => {
  test('arithmetic playground validates sums, diagnoses missed carries, enforces base-2 digits, and reveals worked steps', async () => {
    const c = await mountPlayground({
      kind: 'arithmetic',
      ops: ['+', '-'],
      bases: [10, 2],
      defaultBase: 10,
      maxDigits: 4,
      initial: { a: '47', b: '38', op: '+', base: 10 },
      presets: [{ label: 'Carry cascade', a: '99', b: '14', op: '+', base: 10 }],
    })

    c.type('[data-pg-ans]', '75')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-no')).toBe(true)
    expect(c.q('.pg-verdict').textContent).toContain('Missed carry')

    c.click('[data-pg-act="reveal"]')
    expect(c.q('.pg-verdict').textContent).toContain('47 + 38 = 85')

    c.type('[data-pg-ans]', '85')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)

    c.click('[data-pg-base="2"]')
    c.type('[data-pg-ans]', '29')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-warn')).toBe(true)
    expect(c.q('.pg-verdict').textContent).toContain('Invalid base-2 digits')

    c.type('[data-pg-a]', '1011')
    c.type('[data-pg-b]', '0110')
    c.type('[data-pg-ans]', '10001')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)

    c.click('[data-pg-preset="0"]')
    expect(c.q('[data-pg-a]').value).toBe('99')
    c.click('[data-pg-act="random"]')
    expect(c.q('[data-pg-a]').value.length).toBeGreaterThan(0)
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

  test('logic playground wires gates, rejects cycles, supports truth-table clicks, and verifies multi-output circuits', async () => {
    const c = await mountPlayground({
      kind: 'logic',
      inputs: ['A', 'B'],
      outputs: ['SUM', 'CARRY'],
      gates: ['AND', 'OR', 'XOR', 'NOT'],
      maxGates: 3,
      initial: {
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
      ],
    })

    c.click('[data-pg-act="verify"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    expect(c.q('.pg-verdict').textContent).toContain('Verified (4/4 rows)')

    expect(c.q('.pg-lg-build').hidden).toBe(false)
    expect(c.q('.pg-tt').hidden).toBe(true)
    expect(c.q('[data-lg-act="clear"]').classList.contains('pg-danger')).toBe(true)
    c.click('[data-lg-pane="table"]')
    expect(c.q('.pg-lg-build').hidden).toBe(true)
    expect(c.q('.pg-tt').hidden).toBe(false)
    c.click('[data-tt-row="2"]')
    expect(c.q('[data-lg-toggle="A"]').getAttribute('aria-pressed')).toBe('true')
    expect(c.q('[data-lg-toggle="B"]').getAttribute('aria-pressed')).toBe('false')
    expect(c.q('[data-lg-out-badge="SUM"]').textContent).toBe('SUM: 1')
    expect(c.q('[data-lg-out-badge="CARRY"]').textContent).toBe('CARRY: 0')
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

    c.click('[data-lg-act="reset"]')
    c.click('[data-pg-act="verify"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    for (const vp of ['narrow', 'desktop']) {
      c.setViewport(vp)
      c.click('[data-lg-pane="build"]')
      expect(c.auditLayout()).toEqual([])
      c.click('[data-lg-pane="table"]')
      expect(c.auditLayout()).toEqual([])
    }
    expect(c.errors).toEqual([])
  })

  test('formula playground checks tolerances, shows worked steps, and handles Random', async () => {
    const c = await mountPlayground({
      kind: 'formula',
      question: 'Compute area of a {w} by {h} rectangle.',
      inputs: [
        { id: 'w', label: 'Width', kind: 'stepper', min: 2, max: 10, value: 4 },
        { id: 'h', label: 'Height', kind: 'number', min: 2, max: 10, value: 5 },
      ],
      answer: { expr: 'w * h', format: 'number', tolerance: 0.01, label: 'Area' },
      explain: [{ label: 'w * h', expr: 'w * h' }],
    })

    expect(c.q('.pg-qbox').textContent).toContain('4 by 5')
    c.type('[data-pg-ans]', '19')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-no')).toBe(true)

    c.click('[data-pg-act="reveal"]')
    expect(c.q('.pg-verdict').textContent).toContain('Answer: 20')
    expect(c.q('.pg-steps').textContent).toContain('20')

    c.type('[data-pg-ans]', '20.005')
    c.click('[data-pg-act="check"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)

    c.click('[data-pg-act="random"]')
    expect(c.q('.pg-verdict').hidden).toBe(true)
    expect(c.auditLayout()).toEqual([])
  })

  test('custom playground wires controls and setResult, and error boundary catches script throws', async () => {
    const c = await mountPlayground({
      kind: 'custom',
      script: 'let clean=false; ctx.onCleanup(()=>{clean=true;window.__pgClean=true;}); ctx.controls.button("Verify",()=>ctx.setResult({ok:true,title:"Passed",detail:"All good."}));',
    })

    c.click('[data-widget-ctrl="1"]')
    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    c.cfl.showHome()
    expect(c.win.__pgClean).toBe(true)

    const broken = await mountPlayground({
      kind: 'custom',
      script: 'throw new Error("pg fail")',
    })
    await broken.waitForFrame(2)
    expect(broken.q('.viz-err').textContent).toContain('pg fail')
    expect(broken.errors.some(m => m.includes('pg fail'))).toBe(true)
  })

  test('inline playground inside learn card prevents Enter from advancing card and leaves progress untouched', async () => {
    const c = await mountPlayground(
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

    const inp = c.q('[data-pg-ans]')
    inp.focus()
    c.type(inp, '46')
    c.press('Enter', { target: inp })
    c.press('Enter', { target: c.doc })

    expect(c.q('.pg-verdict').classList.contains('is-ok')).toBe(true)
    expect(c.state().L.pos).toBe(0)
    expect(c.state().S.done).toEqual({})
    expect(c.state().S.sr).toBeUndefined()
    expect(c.errors).toEqual([])
  })
})
