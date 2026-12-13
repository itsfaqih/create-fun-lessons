import { agent } from './ui-sdk-agent'
import '@ui-sdk/web/tabs'
import '@ui-sdk/web/popover'
import '@ui-sdk/web/collapsible'
import '@ui-sdk/web/toggle'
import '@ui-sdk/web/radio'
import '@ui-sdk/web/progress'
import '@ui-sdk/web/tooltip'
import '@ui-sdk/web/toolbar'
import '@ui-sdk/web/input'
import {
  announce,
  bindRepeat,
  createColorScheme,
  createLocalStorage,
  createReorder,
  createRovingFocus,
  definePrimitive,
  isComposing,
  prepareAnnouncements,
  spatialMove,
} from '@ui-sdk/core'
import { createChange } from '@ui-sdk/core'
import { createParts } from '@ui-sdk/web'

export { agent, announce, bindRepeat, isComposing, prepareAnnouncements }

const themeStorageBase = createLocalStorage('cfl-site-theme')

export const siteColorScheme = createColorScheme({
  storage: {
    ...themeStorageBase,
    get: () => {
      const saved = themeStorageBase.get()
      return saved === 'light' || saved === 'dark' ? saved : 'system'
    },
    set: (value: string) =>
      value === 'light' || value === 'dark' ? themeStorageBase.set(value) : themeStorageBase.remove(),
  },
})

export function syncRootColorScheme(value: 'system' | 'light' | 'dark'): void {
  const root = document.documentElement
  root.classList.add('is-switching-theme')
  if (value === 'light' || value === 'dark') {
    root.dataset.theme = value
  } else {
    delete root.dataset.theme
  }
  requestAnimationFrame(() => root.classList.remove('is-switching-theme'))
}

export function bindRovingGroup(
  container: Element | null | undefined,
  selector: string,
  options: {
    orientation?: 'horizontal' | 'vertical' | 'both'
    loop?: boolean
    spatial?: boolean
    focusable?: (el: HTMLElement) => boolean
  } = {},
): () => void {
  if (!container) return () => {}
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
      orientation: () => (options.orientation ?? 'horizontal'),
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
  return () => {
    observer.disconnect()
    itemCleanups.forEach((fn) => fn())
    itemCleanups.clear()
    cleanups.forEach((fn) => fn())
  }
}

type OrderState = {
  value: string[]
  draft: { key: string; keys: string[]; order: string[]; pointer: boolean } | null
  stop: string | null
}

type OrderOptions = {
  value?: string[]
  onValueChange?: (value: string[], details: { reason: string; event?: Event }) => void
}

const cflOrderPrimitive = definePrimitive({
  name: 'cfl-order',
  options: {
    value: 'value',
    onValueChange: 'callback',
  },
  state: (options: OrderOptions) => ({
    value: Array.isArray(options.value) ? [...options.value] : [],
    draft: null,
    stop: null,
  } as OrderState),
  sync: (options: OrderOptions) =>
    Array.isArray(options.value) ? { value: [...options.value] } : {},
  api: (context) => {
    const change = createChange(context)
    const { store } = context
    const dragEndedAt = new WeakMap<HTMLElement, number>()
    const reorder = createReorder(context, {
      slot: 'item',
      key: 'value',
      draft: 'draft',
      orientation: () => 'vertical',
      set: (next, details) => change('value', next, details),
    })
    const roving = createRovingFocus(context, {
      slot: 'item',
      key: 'stop',
      orientation: () => 'vertical',
      loop: () => false,
    })
    return {
      getValue: () => [...store.get().value],
      setValue: (next: string[] = []) => change('value', [...next], { reason: 'imperative' }),
      markDragEnd: () => {
        dragEndedAt.set(context.element('root') ?? (null as unknown as HTMLElement), Date.now())
      },
      wasJustDragged: () => {
        const root = context.element('root')
        return Boolean(root && Date.now() - (dragEndedAt.get(root) ?? 0) < 120)
      },
      reorder,
      roving,
    }
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({ role: 'list' }),
      on: {
        click: (event, { el, api }) => {
          if (api.wasJustDragged()) return
          const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('cfl-order-item')
          const key = target?.getAttribute('value')
          if (key) {
            el?.dispatchEvent(new CustomEvent('removeitem', { detail: { value: key } }))
          }
        },
      },
      bind(el, { api, store }) {
        const syncLiveOrder = () => {
          const order = api.reorder.order(store.get())
          const items = [...el.querySelectorAll<HTMLElement>('cfl-order-item')]
          const animateFlip =
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
            document.documentElement.dataset.input !== 'keyboard'
          const beforeTop = new Map<HTMLElement, number>()
          if (animateFlip) {
            items.forEach((item) => {
              if (!item.hasAttribute('data-dragging')) {
                beforeTop.set(item, item.getBoundingClientRect().top)
              }
            })
          }
          items.forEach((item) => {
            const key = item.getAttribute('value') ?? ''
            const idx = order.indexOf(key)
            if (idx >= 0) {
              item.style.order = String(idx)
              const badge = item.querySelector<HTMLElement>('.n')
              if (badge) badge.textContent = String(idx + 1)
            }
          })
          if (animateFlip && beforeTop.size) {
            items.forEach((item) => {
              const prev = beforeTop.get(item)
              if (prev === undefined || !item.animate) return
              const dy = prev - item.getBoundingClientRect().top
              if (Math.abs(dy) > 1) {
                item.getAnimations().forEach((a) => a.cancel())
                item.animate(
                  [{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
                  { duration: 190, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
                )
              }
            })
          }
        }
        const unsub = store.subscribe(syncLiveOrder)
        const observer = new MutationObserver(syncLiveOrder)
        observer.observe(el, { childList: true })
        syncLiveOrder()
        return () => {
          observer.disconnect()
          unsub()
        }
      },
    }),
    item: slot<{ value: string }>({
      props: { value: 'string' },
      attrs: (state, part) => ({
        role: 'listitem',
        tabindex: part.api.roving.tabIndex(state, part),
        'data-moving': part.api.reorder.moving(state, part.key) ? '' : undefined,
        'data-dragging': part.api.reorder.dragging(state, part.key) ? '' : undefined,
      }),
      on: {
        keydown: (event, { el, api, key }) => {
          if (api.reorder.keydown(event, key)) return
          if (event.key === 'Backspace' || event.key === 'Delete') {
            event.preventDefault()
            el?.closest('cfl-order-slots')?.dispatchEvent(new CustomEvent('removeitem', { detail: { value: key } }))
            return
          }
          if (el) api.roving.keydown(event, el)
        },
        pointerdown: (event, { api, store, key }) => {
          if ((event.target as HTMLElement | null)?.closest('.rm')) return
          let startedDrag = false
          const unsub = store.subscribe(() => {
            if (api.reorder.dragging(store.get(), key)) startedDrag = true
          })
          const finish = () => {
            unsub()
            window.removeEventListener('pointerup', finish)
            window.removeEventListener('pointercancel', finish)
            if (startedDrag) api.markDragEnd()
          }
          window.addEventListener('pointerup', finish, { once: true })
          window.addEventListener('pointercancel', finish, { once: true })
          api.reorder.pointerdown(event, key)
        },
      },
      bind(el, part) {
        const unbindRoving = part.api.roving.bind(el, part)
        const unbindReorder = part.api.reorder.bind(el, part)
        return () => {
          unbindReorder()
          unbindRoving()
        }
      },
    }),
  }),
})

createParts(cflOrderPrimitive, {
  root: {
    tag: 'cfl-order-slots',
    display: 'block',
    properties: ['value'],
    state: {
      value: {
        get: (api) => api.getValue(),
        set: (api, value) => api.setValue(Array.isArray(value) ? value : []),
      },
    },
    api: ['getValue', 'setValue'],
  },
  item: {
    tag: 'cfl-order-item',
    display: 'block',
  },
})

if (typeof document !== 'undefined') {
  prepareAnnouncements(document)
}
