import { announce, bindRepeat, isComposing } from './ui-sdk'

export interface FormulaState {
  sessions: number
  mins: number
  review: boolean
}

export type FormulaVerdict =
  | { readonly kind: 'idle' }
  | { readonly kind: 'ok'; readonly expected: number; readonly detail: string }
  | { readonly kind: 'no'; readonly title: string; readonly detail: string; readonly showStepsBtn: boolean }
  | { readonly kind: 'info'; readonly expected: number; readonly steps: readonly string[] }

const OK_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor" stroke="none" opacity=".18"/><path d="M7 12.5 10.5 16 17 9"/></svg>'
const NO_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor" stroke="none" opacity=".18"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>'
const INFO_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'

const SESSIONS_MIN = 2
const SESSIONS_MAX = 6
const MINS_MIN = 10
const MINS_MAX = 30
const REVIEW_BONUS = 10

export function computeFormulaResult(state: FormulaState): {
  base: number
  bonus: number
  total: number
  steps: readonly [string, string]
} {
  const base = state.sessions * state.mins
  const bonus = state.review ? REVIEW_BONUS : 0
  const total = base + bonus
  return {
    base,
    bonus,
    total,
    steps: [
      `Base study: ${state.sessions} × ${state.mins} = ${base} min`,
      `Weekly total: ${base} + ${bonus} = ${total} min`,
    ],
  }
}

export function evaluateFormulaAnswer(raw: string, state: FormulaState): FormulaVerdict {
  const trimmed = raw.trim()
  const { base, bonus, total } = computeFormulaResult(state)
  if (!trimmed) {
    return {
      kind: 'no',
      title: 'Enter an answer',
      detail: 'Type the weekly total in minutes before checking.',
      showStepsBtn: false,
    }
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return {
      kind: 'no',
      title: 'Enter a whole number',
      detail: 'Use digits only for the minute total.',
      showStepsBtn: false,
    }
  }
  const got = Number(trimmed)
  if (got === total) {
    return {
      kind: 'ok',
      expected: total,
      detail: `Matches ${total} min (${state.sessions} × ${state.mins}${bonus ? ` + ${bonus}` : ''}).`,
    }
  }
  const detail =
    bonus > 0 && got === base
      ? `You found the base ${base} min, then skipped the +${bonus} min extra review.`
      : 'Check the multiplication and extra review, or open the worked steps.'
  return {
    kind: 'no',
    title: 'Not quite',
    detail,
    showStepsBtn: true,
  }
}

export function mountFormulaLab(root: HTMLElement): void {
  const state: FormulaState = { sessions: 4, mins: 15, review: false }
  let verdict: FormulaVerdict = { kind: 'idle' }

  const sessionsCard = root.querySelector<HTMLElement>('[data-fl-card="sessions"]')
  const minsCard = root.querySelector<HTMLElement>('[data-fl-card="mins"]')
  const reviewCard = root.querySelector<HTMLElement>('[data-fl-card="review"]')
  const reviewTile = reviewCard?.closest<HTMLElement>('.viz-card')

  const sessionsParam = root.querySelector<HTMLElement>('[data-fl-param="sessions"]')
  const minsParam = root.querySelector<HTMLElement>('[data-fl-param="mins"]')
  const baseParam = root.querySelector<HTMLElement>('[data-fl-param="base"]')
  const bonusParam = root.querySelector<HTMLElement>('[data-fl-param="bonus"]')

  const sessionsOut = root.querySelector<HTMLElement>('[data-fl-val="sessions"]')
  const minsOut = root.querySelector<HTMLElement>('[data-fl-val="mins"]')
  const reviewToggle = root.querySelector<HTMLElement & { pressed?: boolean }>('[data-fl-review-toggle]')
  const reviewLbl = root.querySelector<HTMLElement>('[data-fl-review-lbl]')

  const ansInput = root.querySelector<HTMLInputElement>('[data-fl-ans]')
  const checkBtn = root.querySelector<HTMLButtonElement>('[data-fl-check]')
  const stepsBtn = root.querySelector<HTMLButtonElement>('[data-fl-steps]')
  const verdictEl = root.querySelector<HTMLElement>('[data-fl-verdict]')

  const bumpParam = (el: HTMLElement | null, next: string) => {
    if (!el || el.textContent === next) return
    el.textContent = next
    el.classList.remove('is-bump')
    void el.offsetWidth
    el.classList.add('is-bump')
  }

  const renderVerdict = () => {
    if (!verdictEl) return
    if (verdict.kind === 'idle') {
      verdictEl.hidden = true
      verdictEl.className = 'pg-verdict'
      verdictEl.innerHTML = ''
      return
    }
    verdictEl.hidden = false
    if (verdict.kind === 'ok') {
      verdictEl.className = 'pg-verdict is-ok'
      verdictEl.innerHTML = `<strong>${OK_ICON} Correct!</strong><p>${verdict.detail}</p>`
      announce(`Correct. ${verdict.detail}`)
      return
    }
    if (verdict.kind === 'no') {
      verdictEl.className = 'pg-verdict is-no'
      const actionHtml = verdict.showStepsBtn
        ? '<div class="pg-verdict-actions"><button type="button" class="btn" data-variant="outline" data-size="sm" data-fl-show-steps>Show worked steps</button></div>'
        : ''
      verdictEl.innerHTML = `<strong>${NO_ICON} ${verdict.title}</strong><p>${verdict.detail}</p>${actionHtml}`
      verdictEl.querySelector<HTMLButtonElement>('[data-fl-show-steps]')?.addEventListener('click', showSteps)
      announce(`${verdict.title}. ${verdict.detail}`)
      return
    }
    verdictEl.className = 'pg-verdict is-info'
    const items = verdict.steps.map((step) => `<li>${step}</li>`).join('')
    verdictEl.innerHTML = `<strong>${INFO_ICON} Worked solution</strong><ol class="pg-steps">${items}</ol>`
    announce(`Worked solution. ${verdict.steps.join('. ')}`)
  }

  const clearVerdict = () => {
    if (verdict.kind === 'idle') return
    verdict = { kind: 'idle' }
    renderVerdict()
  }

  const showSteps = () => {
    const { total, steps } = computeFormulaResult(state)
    verdict = { kind: 'info', expected: total, steps }
    renderVerdict()
  }

  const syncUi = (animateParams = false) => {
    const { base, bonus } = computeFormulaResult(state)
    if (sessionsCard) sessionsCard.textContent = String(state.sessions)
    if (minsCard) minsCard.textContent = `${state.mins} min`
    if (reviewCard) reviewCard.textContent = state.review ? `+${REVIEW_BONUS} min` : 'Off'
    reviewTile?.classList.toggle('is-hi', state.review)

    const setParam = (el: HTMLElement | null, val: string) => {
      if (animateParams) bumpParam(el, val)
      else if (el) el.textContent = val
    }
    setParam(sessionsParam, String(state.sessions))
    setParam(minsParam, String(state.mins))
    setParam(baseParam, String(base))
    setParam(bonusParam, String(bonus))

    if (sessionsOut) sessionsOut.textContent = String(state.sessions)
    if (minsOut) minsOut.textContent = String(state.mins)
    if (reviewLbl) reviewLbl.textContent = state.review ? 'On' : 'Off'
    if (reviewToggle && reviewToggle.pressed !== state.review) reviewToggle.pressed = state.review

    const decSessions = root.querySelector<HTMLButtonElement>('[data-fl-step="sessions:-1"]')
    const incSessions = root.querySelector<HTMLButtonElement>('[data-fl-step="sessions:1"]')
    const decMins = root.querySelector<HTMLButtonElement>('[data-fl-step="mins:-5"]')
    const incMins = root.querySelector<HTMLButtonElement>('[data-fl-step="mins:5"]')
    if (decSessions) decSessions.disabled = state.sessions <= SESSIONS_MIN
    if (incSessions) incSessions.disabled = state.sessions >= SESSIONS_MAX
    if (decMins) decMins.disabled = state.mins <= MINS_MIN
    if (incMins) incMins.disabled = state.mins >= MINS_MAX
  }

  root.querySelectorAll<HTMLButtonElement>('[data-fl-step]').forEach((btn) => {
    bindRepeat(btn, {
      onStep: () => {
        const [field, deltaStr] = (btn.dataset.flStep ?? '').split(':')
        const delta = Number(deltaStr)
        const before = field === 'sessions' ? state.sessions : state.mins
        if (field === 'sessions') {
          state.sessions = Math.max(SESSIONS_MIN, Math.min(SESSIONS_MAX, state.sessions + delta))
        } else if (field === 'mins') {
          state.mins = Math.max(MINS_MIN, Math.min(MINS_MAX, state.mins + delta))
        }
        const after = field === 'sessions' ? state.sessions : state.mins
        if (after === before) return false
        clearVerdict()
        syncUi(true)
        return delta > 0
          ? after < (field === 'sessions' ? SESSIONS_MAX : MINS_MAX)
          : after > (field === 'sessions' ? SESSIONS_MIN : MINS_MIN)
      },
    })
  })

  reviewToggle?.addEventListener('pressedchange', (e) => {
    const next = Boolean((e as CustomEvent<{ value: boolean }>).detail?.value)
    if (state.review === next) return
    state.review = next
    clearVerdict()
    syncUi(true)
  })

  const checkAnswer = () => {
    verdict = evaluateFormulaAnswer(ansInput?.value ?? '', state)
    renderVerdict()
  }

  ansInput?.addEventListener('input', clearVerdict)
  ansInput?.addEventListener('keydown', (e) => {
    if (!isComposing(e) && e.key === 'Enter') {
      e.preventDefault()
      checkAnswer()
    }
  })
  checkBtn?.addEventListener('click', checkAnswer)
  stepsBtn?.addEventListener('click', showSteps)

  syncUi(false)
}
