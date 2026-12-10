#!/usr/bin/env node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { serializeUiDefault } from '../skills/create-fun-lessons/scripts/i18n.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const ENTRY = join(ROOT, 'scripts/template-uisdk-entry.ts')
const TEMPLATE = join(ROOT, 'skills/create-fun-lessons/template.html')
const START_MARKER = '<!-- ===== UI-SDK RUNTIME ===== -->'
const END_MARKER = '<!-- ===== END UI-SDK RUNTIME ===== -->'
const UI_START_MARKER = '/* ===== UI DEFAULT ===== */'
const UI_END_MARKER = '/* ===== END UI DEFAULT ===== */'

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
  let nextTpl = tpl.slice(0, startIdx) + replacement + tpl.slice(endIdx + END_MARKER.length)

  const uiStartIdx = nextTpl.indexOf(UI_START_MARKER)
  const uiEndIdx = nextTpl.indexOf(UI_END_MARKER)
  if (uiStartIdx < 0 || uiEndIdx < 0 || uiEndIdx <= uiStartIdx) {
    throw new Error(`Missing ${UI_START_MARKER} ... ${UI_END_MARKER} markers in template.html`)
  }
  const safeUi = serializeUiDefault().replace(/<(\/script|!--)/gi, '\\u003c$1')
  const uiReplacement = `${UI_START_MARKER}\nconst UI_DEFAULT = ${safeUi};\n${UI_END_MARKER}`
  nextTpl = nextTpl.slice(0, uiStartIdx) + uiReplacement + nextTpl.slice(uiEndIdx + UI_END_MARKER.length)

  writeFileSync(TEMPLATE, nextTpl)
  console.log(`Injected ui-sdk offline runtime (${Buffer.byteLength(safeBundle, 'utf8')} bytes) and UI_DEFAULT (${Buffer.byteLength(safeUi, 'utf8')} bytes) into template.html`)
} finally {
  rmSync(outDir, { recursive: true, force: true })
}
