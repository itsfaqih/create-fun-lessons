import { describe, expect, test } from 'vitest'
import { siteDistReady } from 'virtual:cfl-meta'
import { VIEWPORTS, mountCourse } from './harness.mjs'

describe('component test harness', () => {
  test('mounts an isolated course with pinned Basecoat CSS, local highlight.js, and isolated storage', async () => {
    const c = await mountCourse({ viewport: VIEWPORTS.mobile, theme: 'light' })
    const cardToken = c.win.getComputedStyle(c.doc.documentElement).getPropertyValue('--card').trim()
    expect(cardToken).not.toBe('')
    expect(c.doc.documentElement.classList.contains('dark')).toBe(false)
    expect(typeof c.win.hljs?.highlight).toBe('function')
    expect(c.errors).toEqual([])
    expect(c.auditLayout()).toEqual([])
  })

  test('supports dark mode, system color-scheme fallback, and reduced-motion emulation', async () => {
    const c = await mountCourse({ theme: null, colorScheme: 'dark', reducedMotion: true })
    expect(c.doc.documentElement.classList.contains('dark')).toBe(true)
    expect(c.win.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
    expect(siteDistReady).toBe(true)
  })
})
