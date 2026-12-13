import { kubaiSvg } from './kubai'

export type TourMode = 'playing' | 'paused' | 'manual'

export type TourState =
  | { readonly mode: 'playing'; readonly index: number }
  | { readonly mode: 'paused'; readonly index: number }
  | { readonly mode: 'manual'; readonly lastIndex: number }

export type TourEvent =
  | { readonly type: 'tick' }
  | { readonly type: 'toggle-play' }
  | { readonly type: 'jump'; readonly index: number }
  | { readonly type: 'manual-takeover' }
  | { readonly type: 'visibility-pause' }

export interface VizTourStep<TState> {
  readonly title: string
  readonly body: string
  readonly state: TState
  readonly focusSelectors?: readonly string[]
}

export interface VizTourManualCopy {
  readonly title?: string
  readonly body: string
}

export interface VizTourConfig<TState> {
  readonly root: HTMLElement
  readonly tourEl: HTMLElement
  readonly steps: readonly VizTourStep<TState>[]
  readonly applyState: (state: TState, stepIndex: number) => void
  readonly manualCopy?: () => VizTourManualCopy
  readonly intervalMs?: number
  readonly heroIndex?: number
  readonly initialVisible?: boolean
}

export interface VizTourHandle {
  readonly enterManual: () => void
  readonly setVisible: (visible: boolean) => void
  readonly getState: () => TourState
  readonly isApplying: () => boolean
  readonly destroy: () => void
}

const PLAY_ICON = kubaiSvg('play', 16)
const PAUSE_ICON = kubaiSvg('pause', 16)

const wrapIndex = (index: number, total: number): number => ((index % total) + total) % total

export function transitionTour(state: TourState, event: TourEvent, total: number): TourState {
  if (total <= 0) return state
  switch (event.type) {
    case 'tick':
      return state.mode === 'playing'
        ? { mode: 'playing', index: wrapIndex(state.index + 1, total) }
        : state
    case 'toggle-play':
      if (state.mode === 'playing') return { mode: 'paused', index: state.index }
      if (state.mode === 'manual') return { mode: 'playing', index: wrapIndex(state.lastIndex + 1, total) }
      return { mode: 'playing', index: state.index }
    case 'jump':
      return { mode: 'paused', index: wrapIndex(event.index, total) }
    case 'manual-takeover':
      return {
        mode: 'manual',
        lastIndex: state.mode === 'manual' ? state.lastIndex : state.index,
      }
    case 'visibility-pause':
      return state.mode === 'playing' ? { mode: 'paused', index: state.index } : state
  }
}

export function mountVizTour<TState>(config: VizTourConfig<TState>): VizTourHandle {
  const { root, tourEl, steps, applyState, manualCopy } = config
  const total = steps.length
  const intervalMs = config.intervalMs ?? 3400
  const heroIndex = wrapIndex(config.heroIndex ?? 0, Math.max(1, total))

  const statusEl = tourEl.querySelector<HTMLElement>('.viz-tour-status')
  const titleEl = tourEl.querySelector<HTMLElement>('.viz-tour-title')
  const bodyEl = tourEl.querySelector<HTMLElement>('.viz-tour-body')
  const playBtn = tourEl.querySelector<HTMLButtonElement>('[data-act="tour-play"]')
  const dots = [...tourEl.querySelectorAll<HTMLButtonElement>('.viz-sdot')]

  const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)')
  const isReduced = () => reducedMotionMq.matches

  let state: TourState = isReduced()
    ? { mode: 'paused', index: heroIndex }
    : { mode: 'playing', index: heroIndex }
  let tabVisible = config.initialVisible ?? true
  let inView = true
  let applying = false
  let timer: number | undefined

  const stopTimer = () => {
    if (timer !== undefined) {
      window.clearInterval(timer)
      timer = undefined
    }
  }

  const clearFocus = () => {
    root.querySelectorAll('.is-focus').forEach((el) => el.classList.remove('is-focus'))
  }

  const syncFocus = () => {
    clearFocus()
    if (state.mode === 'manual') return
    const selectors = steps[state.index]?.focusSelectors
    if (!selectors) return
    for (const sel of selectors) {
      root.querySelectorAll(sel).forEach((el) => el.classList.add('is-focus'))
    }
  }

  let prevTitle = ''
  let prevBody = ''
  let prevPlaying: boolean | null = null
  let mounted = false

  const animateCopy = (el: HTMLElement) => {
    if (!mounted || isReduced() || !el.animate) return
    el.getAnimations().forEach((a) => a.cancel())
    el.animate(
      [{ opacity: 0.35, filter: 'blur(1.5px)', transform: 'translateY(3px)' }, { opacity: 1, filter: 'blur(0px)', transform: 'none' }],
      { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    )
  }

  const syncUi = () => {
    tourEl.dataset.tourMode = state.mode
    if (statusEl) {
      if (state.mode === 'playing') statusEl.textContent = `Auto · ${state.index + 1} / ${total}`
      else if (state.mode === 'paused') statusEl.textContent = `Paused · ${state.index + 1} / ${total}`
      else statusEl.textContent = 'Your controls'
    }

    let title = ''
    let body = ''
    if (state.mode === 'manual') {
      const copy = manualCopy?.()
      title = copy?.title ?? ''
      body = copy?.body ?? 'Adjust any control above, or resume the guided tour.'
    } else {
      const step = steps[state.index]
      title = step?.title ?? ''
      body = step?.body ?? ''
    }

    if (titleEl) {
      titleEl.hidden = !title
      titleEl.textContent = title
      if (title && title !== prevTitle) animateCopy(titleEl)
    }
    if (bodyEl) {
      bodyEl.textContent = body
      if (body && body !== prevBody) animateCopy(bodyEl)
    }
    prevTitle = title
    prevBody = body

    dots.forEach((dot, idx) => {
      if (state.mode !== 'manual' && idx === state.index) dot.setAttribute('aria-current', 'step')
      else dot.removeAttribute('aria-current')
    })

    if (playBtn) {
      const playing = state.mode === 'playing'
      playBtn.innerHTML = playing ? PAUSE_ICON : PLAY_ICON
      if (mounted && prevPlaying !== null && playing !== prevPlaying && !isReduced() && playBtn.firstElementChild?.animate) {
        playBtn.firstElementChild.animate(
          [{ opacity: 0.35, transform: 'scale(0.86)', filter: 'blur(1.5px)' }, { opacity: 1, transform: 'none', filter: 'blur(0px)' }],
          { duration: 150, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        )
      }
      prevPlaying = playing
      const label = playing ? 'Pause guided tour' : 'Play guided tour'
      playBtn.setAttribute('aria-label', label)
      playBtn.setAttribute('title', label)
    }
    mounted = true
  }

  const applyCurrentStep = () => {
    if (state.mode === 'manual' || !total) return
    const step = steps[state.index]
    if (!step) return
    applying = true
    try {
      applyState(step.state, state.index)
    } finally {
      applying = false
    }
  }

  const syncTimer = () => {
    stopTimer()
    if (state.mode !== 'playing' || !tabVisible || !inView || document.hidden || isReduced() || total <= 1) {
      return
    }
    timer = window.setInterval(() => {
      if (!root.isConnected) {
        stopTimer()
        return
      }
      state = transitionTour(state, { type: 'tick' }, total)
      applyCurrentStep()
      syncFocus()
      syncUi()
    }, intervalMs)
  }

  const onDotClick = (event: MouseEvent) => {
    const btn = event.currentTarget as HTMLButtonElement
    const idx = Number(btn.dataset.step)
    if (!Number.isFinite(idx)) return
    state = transitionTour(state, { type: 'jump', index: idx }, total)
    applyCurrentStep()
    syncFocus()
    syncUi()
    syncTimer()
  }

  const onPlayClick = () => {
    if (isReduced()) {
      const currentIdx = state.mode === 'manual' ? state.lastIndex : state.index
      state = transitionTour(state, { type: 'jump', index: currentIdx + 1 }, total)
      applyCurrentStep()
      syncFocus()
      syncUi()
      syncTimer()
      return
    }
    const wasManual = state.mode === 'manual'
    state = transitionTour(state, { type: 'toggle-play' }, total)
    if (wasManual) applyCurrentStep()
    syncFocus()
    syncUi()
    syncTimer()
  }

  const onVisibilityChange = () => {
    if (document.hidden && state.mode === 'playing') {
      stopTimer()
      return
    }
    syncTimer()
  }

  const onReducedMotionChange = () => {
    if (isReduced() && state.mode === 'playing') {
      state = transitionTour(state, { type: 'visibility-pause' }, total)
      syncFocus()
      syncUi()
    }
    syncTimer()
  }

  dots.forEach((dot) => dot.addEventListener('click', onDotClick))
  playBtn?.addEventListener('click', onPlayClick)
  document.addEventListener('visibilitychange', onVisibilityChange)
  reducedMotionMq.addEventListener('change', onReducedMotionChange)

  let observer: IntersectionObserver | null = null
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        inView = entry.isIntersecting
        syncTimer()
      },
      { threshold: 0.1 },
    )
    observer.observe(root)
  }

  applyCurrentStep()
  syncFocus()
  syncUi()
  syncTimer()

  return {
    enterManual() {
      if (applying) return
      state = transitionTour(state, { type: 'manual-takeover' }, total)
      clearFocus()
      syncUi()
      syncTimer()
    },
    setVisible(visible: boolean) {
      tabVisible = visible
      syncTimer()
    },
    getState: () => state,
    isApplying: () => applying,
    destroy() {
      stopTimer()
      observer?.disconnect()
      dots.forEach((dot) => dot.removeEventListener('click', onDotClick))
      playBtn?.removeEventListener('click', onPlayClick)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      reducedMotionMq.removeEventListener('change', onReducedMotionChange)
    },
  }
}
