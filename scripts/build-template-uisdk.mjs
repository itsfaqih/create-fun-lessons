#!/usr/bin/env node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const ENTRY = join(ROOT, 'scripts/template-uisdk-entry.ts')
const TEMPLATE = join(ROOT, 'skills/create-fun-lessons/template.html')
const START_MARKER = '<!-- ===== UI-SDK RUNTIME ===== -->'
const END_MARKER = '<!-- ===== END UI-SDK RUNTIME ===== -->'

const outDir = mkdtempSync(join(tmpdir(), 'cfl-uisdk-'))
try {
  await build({
    configFile: false,
    logLevel: 'silent',
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    build: {
      outDir,
      emptyOutDir: true,
      minify: true,
      sourcemap: false,
      lib: {
        entry: ENTRY,
        formats: ['iife'],
        name: '__cflUisdkBundle',
        fileName: () => 'uisdk.iife.js',
      },
    },
  })

  const rawBundle = readFileSync(join(outDir, 'uisdk.iife.js'), 'utf8').trim()
  const safeBundle = rawBundle.replace(/<\/script/gi, '<\\/script')
  const tpl = readFileSync(TEMPLATE, 'utf8')
  const startIdx = tpl.indexOf(START_MARKER)
  const endIdx = tpl.indexOf(END_MARKER)
  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    throw new Error(`Missing ${START_MARKER} ... ${END_MARKER} markers in template.html`)
  }
  const replacement = `${START_MARKER}\n<script data-ui-sdk>\n${safeBundle}\n</script>\n${END_MARKER}`
  const nextTpl = tpl.slice(0, startIdx) + replacement + tpl.slice(endIdx + END_MARKER.length)
  writeFileSync(TEMPLATE, nextTpl)
  console.log(`Injected ui-sdk offline runtime (${Buffer.byteLength(safeBundle, 'utf8')} bytes) into template.html`)
} finally {
  rmSync(outDir, { recursive: true, force: true })
}
