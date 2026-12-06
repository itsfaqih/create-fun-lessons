import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import { findChrome } from './skills/create-fun-lessons/scripts/selfcheck.mjs'
import { cflTestPlugin } from './test/components/vite-plugin-cfl.mjs'

const chrome = findChrome()
const isLinuxRoot = process.platform === 'linux' && process.getuid?.() === 0

export default defineConfig({
  plugins: [cflTestPlugin()],
  test: {
    include: ['test/components/**/*.test.{js,mjs,ts}'],
    testTimeout: 30_000,
    browser: {
      enabled: true,
      headless: true,
      viewport: { width: 1480, height: 960 },
      provider: playwright({
        launchOptions: {
          ...(chrome ? { executablePath: chrome } : {}),
          ...(isLinuxRoot ? { args: ['--no-sandbox'] } : {}),
        },
      }),
      instances: [{ browser: 'chromium' }],
      commands: {
        async emulateMedia(ctx, opts) {
          await ctx.page.emulateMedia(opts)
        },
      },
    },
  },
})
