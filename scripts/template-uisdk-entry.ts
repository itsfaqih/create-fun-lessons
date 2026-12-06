import { agent } from './template-uisdk-agent'
import '@ui-sdk/web/tabs'
import '@ui-sdk/web/dialog'
import '@ui-sdk/web/drawer'
import '@ui-sdk/web/collapsible'
import '@ui-sdk/web/toggle'
import '@ui-sdk/web/radio'
import '@ui-sdk/web/progress'
import '@ui-sdk/web/tooltip'
import '@ui-sdk/web/toolbar'
import '@ui-sdk/web/input'
import {
  announce,
  bindLayer,
  bindRepeat,
  createColorScheme,
  createLocalStorage,
  createRovingFocus,
  isComposing,
  position,
  prepareAnnouncements,
  spatialMove,
} from '@ui-sdk/core'
import { fuzzyScore, matchRanges, matchSegments } from '@ui-sdk/core/text-match'

export type AttachRovingOptions = {
  orientation?: 'horizontal' | 'vertical' | 'both'
  loop?: boolean
  spatial?: boolean
  focusable?: (el: HTMLElement) => boolean
}

export function attachRovingFocus(
  container: Element | null | undefined,
  selector: string,
  options: AttachRovingOptions = {},
) {
  const noop = Object.assign(() => {}, { refresh: () => {} })
  if (!container) return noop
  const state: { stop: string | null } = { stop: null }
  const listeners = new Set<() => void>()
  const cleanups: (() => void)[] = []
  const store = {
    get: () => state,
    set: (partial: Partial<typeof state>) => {
      if ('stop' in partial && partial.stop !== state.stop) {
        state.stop = partial.stop ?? null
        listeners.forEach((fn) => fn())
      }
    },
    subscribe: (fn: () => void) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
  }
  const roving = createRovingFocus(
    {
      store: store as unknown as Parameters<typeof createRovingFocus<typeof state>>[0]['store'],
      onDestroy: (fn) => cleanups.push(fn),
    },
    {
      slot: 'item',
      key: 'stop',
      orientation: () => options.orientation ?? 'horizontal',
      loop: () => options.loop ?? true,
      focusable: (item) => {
        const el = (item.props as { el?: HTMLElement } | undefined)?.el
        if (!el) return false
        return options.focusable
          ? options.focusable(el)
          : !el.hasAttribute('disabled') && !el.closest('[hidden]')
      },
      move: options.spatial ? spatialMove() : undefined,
    },
  )
  const itemCleanups = new Map<HTMLElement, () => void>()
  const partMap = new WeakMap<HTMLElement, { key: string; props: { el: HTMLElement } }>()
  let itemSeq = 0
  const syncTabIndexes = () => {
    itemCleanups.forEach((_, el) => {
      const part = partMap.get(el)
      if (!part) return
      el.setAttribute('tabindex', roving.tabIndex(state, part))
    })
  }
  cleanups.push(store.subscribe(syncTabIndexes))
  const refresh = () => {
    const els = [...container.querySelectorAll<HTMLElement>(selector)]
    const activeSet = new Set(els)
    itemCleanups.forEach((cleanup, el) => {
      if (!activeSet.has(el)) {
        cleanup()
        itemCleanups.delete(el)
      }
    })
    els.forEach((el) => {
      if (itemCleanups.has(el)) return
      const key = el.id || el.dataset.rovingKey || `r-${++itemSeq}`
      el.dataset.rovingKey = key
      const part = { key, props: { el } }
      partMap.set(el, part)
      const unbind = roving.bind(el, part)
      const onKey = (e: KeyboardEvent) => {
        if (roving.keydown(e, el)) syncTabIndexes()
      }
      el.addEventListener('keydown', onKey)
      itemCleanups.set(el, () => {
        el.removeEventListener('keydown', onKey)
        unbind()
      })
    })
    roving.check()
    syncTabIndexes()
  }
  const observer = new MutationObserver(() => refresh())
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['disabled', 'hidden', 'class'],
  })
  refresh()
  const destroy = () => {
    observer.disconnect()
    itemCleanups.forEach((fn) => fn())
    itemCleanups.clear()
    cleanups.forEach((fn) => fn())
  }
  return Object.assign(destroy, { refresh })
}

type ApiElement<T> = Element & { api?: T }

function installPreFlushClickBridge(doc: Document) {
  doc.addEventListener('click', (event) => {
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    const host = event.target.closest('ui-tabs-tab, ui-radio, ui-toggle, ui-collapsible-trigger')
    if (!host) return
    const tag = host.localName
    const btn =
      tag === 'ui-radio'
        ? host.hasAttribute('as-child')
          ? host.firstElementChild
          : host
        : (host.querySelector(':scope > button, :scope > a') ?? host.firstElementChild)
    if (!btn || btn.hasAttribute('data-slot')) return
    if (btn.hasAttribute('disabled') || host.hasAttribute('disabled')) return
    if (tag === 'ui-tabs-tab') {
      const root = host.closest('ui-tabs') as ApiElement<{
        select?: (v: string, o?: { reason: string; event: MouseEvent }) => boolean
      }> | null
      const val = host.getAttribute('value')
      if (root?.api?.select && val !== null) root.api.select(val, { reason: 'item-press', event })
    } else if (tag === 'ui-radio') {
      const group = host.closest('ui-radio-group') as ApiElement<{
        setValue?: (v: string, o?: { reason: string; event: MouseEvent }) => boolean
      }> | null
      const val = host.getAttribute('value')
      if (group?.api?.setValue && val !== null && !group.hasAttribute('disabled')) {
        group.api.setValue(val, { reason: 'item-press', event })
      }
    } else if (tag === 'ui-toggle') {
      const group = host.closest('ui-toggle-group') as ApiElement<{
        toggle?: (v: string, o?: { reason: string; event: MouseEvent }) => boolean
      }> | null
      if (group?.api?.toggle) {
        const val = host.getAttribute('value')
        if (val !== null) group.api.toggle(val, { reason: 'item-press', event })
      } else {
        const toggleHost = host as ApiElement<{
          toggle?: (o?: { reason: string; event: MouseEvent }) => boolean
        }>
        toggleHost.api?.toggle?.({ reason: 'press', event })
      }
    } else if (tag === 'ui-collapsible-trigger') {
      const col = host.closest('ui-collapsible') as ApiElement<{
        toggle?: (o?: { reason: string; event: MouseEvent }) => boolean
      }> | null
      col?.api?.toggle?.({ reason: 'trigger-press', event })
    }
  })
}

const runtime = {
  agent,
  announce,
  attachRovingFocus,
  bindLayer,
  bindRepeat,
  createColorScheme,
  createLocalStorage,
  fuzzyScore,
  isComposing,
  matchRanges,
  matchSegments,
  position,
  prepareAnnouncements,
}

if (typeof document !== 'undefined') {
  prepareAnnouncements(document)
  installPreFlushClickBridge(document)
}

if (typeof window !== 'undefined') {
  ;(window as unknown as { __CFL_UISDK__: typeof runtime }).__CFL_UISDK__ = runtime
}

export default runtime
