import { existsSync, readFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const TEMPLATE_PATH = join(ROOT, 'skills/create-fun-lessons/template.html')
const BASECOAT_CSS = join(ROOT, 'node_modules/basecoat-css/dist/basecoat.cdn.min.css')
const HLJS_JS = join(ROOT, 'node_modules/@highlightjs/cdn-assets/highlight.min.js')
const HLJS_LANGS_DIR = join(ROOT, 'node_modules/@highlightjs/cdn-assets/languages')
const SITE_DIST_DIR = join(ROOT, 'site/dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
}

const jsVal = v => JSON.stringify(v, null, 1).replace(/<(\/script|!--)/gi, '\\u003c$1')

const CFL_BRIDGE = `
window.__CFL__ = {
  get state() { return { S, L, F, P, EMPTY_TAB, SIDEBAR, POP, UNIT_OPEN, PG_SESSION, dlgKind: DLG.kind }; },
  setS(v) { S = v; save(); },
  get COURSE() { return VIEW.course; },
  get UNITS() { return VIEW.units; },
  get GLOSSARY() { return VIEW.glossary; },
  get PLAYGROUNDS() { return VIEW.playgrounds; },
  get ALL() { return VIEW.all; },
  get QUIZ_ITEMS() { return VIEW.quizItems; },
  get G_INDEX() { return VIEW.gIndex; },
  get FLASHCARDS() { return VIEW.flashcards; },
  get AUTHORED_FC() { return VIEW.authoredFc; },
  get GLOSSARY_FC() { return VIEW.glossaryFc; },
  get PLAYGROUNDS_LIST() { return VIEW.playgroundsList; },
  get I18N() { return I18N_DATA; },
  get LOCALES() { return LOCALES; },
  getLocale: () => VIEW.locale,
  setLocale, openLangPicker, t,
  I, NAV_TABS, ANIM_RUNNERS,
  fresh, encode, decode, restoreFrom, evalLogic, evalLogicTable, canWireGate,
  computeArithWork, diagnoseArithAnswer, buildMachineSvg, wireTerms, renderHome, renderCard,
  showHome, openTab, syncBottomNav, leaveLesson, leaveFlashcards, leavePlayground, openSidebar, closeSidebar, closePop,
  openConfirm, openShortcuts, closeDialog, cycleTheme, themeMode, applyTheme,
  startLesson, startReview, startFlashcards, startPlayground, flipCard, rateCard, auditSvgs, auditText, probeVizRoot, probePlayground,
};
`

function buildFrameHtml({
  course,
  units,
  glossary = [],
  playgrounds = [],
  languages = [],
  i18n = null,
  theme,
  blockStorage = false,
}) {
  const template = readFileSync(TEMPLATE_PATH, 'utf8')
  const block =
    '/* ===== COURSE CONTENT: component test fixture ===== */\n' +
    `const COURSE = ${jsVal(course)};\n\n` +
    `const UNITS = ${jsVal(units)};\n\n` +
    `const GLOSSARY = ${jsVal(glossary)};\n\n` +
    `const PLAYGROUNDS = ${jsVal(playgrounds)};\n` +
    (i18n ? `\nconst I18N = ${jsVal(i18n)};\n` : '')

  const langTags = languages
    .filter(n => /^[\w.+#-]+$/.test(n))
    .map(n => `<script src="/__cfl__/hljs/languages/${n}.min.js"></script>`)

  let html = template
    .replace(/\/\* ===== COURSE CONTENT[\s\S]*?(?=\/\* ===== END COURSE CONTENT ===== \*\/)/, () => block)
    .replace(/<link\b[^>]*href="https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|rsms\.me\/)[^"]*"[^>]*>\s*/gi, '')
    .replace(/<link\b[^>]*basecoat-css[^>]*>/i, '<link rel="stylesheet" href="/__cfl__/basecoat.css">')
    .replace(
      /<script\b[^>]*highlight\.min\.js[^>]*><\/script>/i,
      () => ['<script src="/__cfl__/highlight.min.js"></script>', ...langTags].join('\n')
    )

  const defLocaleCode = i18n?.defaultLocale || i18n?.locales?.[0]?.code || 'en'
  const defLocaleMeta = i18n?.locales?.find(l => l.code === defLocaleCode)
  const dirAttr = defLocaleMeta?.dir && defLocaleMeta.dir !== 'ltr' ? ` dir="${defLocaleMeta.dir}"` : ''
  const themeAttr = (theme === 'dark' || theme === 'light') ? ` data-theme="${theme}"` : ''
  html = html.replace(/<html\b[^>]*>/i, `<html lang="${defLocaleCode}"${dirAttr}${themeAttr}>`)

  if (blockStorage) {
    const shim = `<script>Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('Blocked by test','SecurityError')}});</script>\n`
    html = html.replace('<script>\n/* ===== COURSE CONTENT', `${shim}<script>\n/* ===== COURSE CONTENT`)
  }

  const endScript = html.lastIndexOf('</script>')
  return `${html.slice(0, endScript)}${CFL_BRIDGE}${html.slice(endScript)}`
}

function readJsonBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function serveSiteFile(res, urlPath) {
  const rel = urlPath.replace(/^\/__cfl__\/site\/?/, '') || 'index.html'
  const cleanRel = rel.endsWith('/') ? `${rel}index.html` : rel
  const abs = resolve(SITE_DIST_DIR, cleanRel)
  if (abs !== SITE_DIST_DIR && !abs.startsWith(SITE_DIST_DIR + sep)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }
  const target = existsSync(abs) ? abs : join(abs, 'index.html')
  if (!existsSync(target)) {
    res.statusCode = 404
    res.end('Not found')
    return
  }
  const ext = extname(target)
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-store')
  if (ext === '.html') {
    let html = readFileSync(target, 'utf8')
    html = html
      .replace(/<link\b[^>]*href="https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|rsms\.me\/)[^"]*"[^>]*>\s*/gi, '')
      .replace(/(href|src)="\/(_astro\/|favicon\.svg)/g, '$1="/__cfl__/site/$2')
    res.end(html)
    return
  }
  res.end(readFileSync(target))
}

export function cflTestPlugin() {
  const frames = new Map()
  let nextId = 1

  return {
    name: 'cfl-component-test-plugin',
    resolveId(id) {
      if (id === 'virtual:cfl-meta') return '\0virtual:cfl-meta'
      return null
    },
    load(id) {
      if (id === '\0virtual:cfl-meta') {
        const ready = existsSync(join(SITE_DIST_DIR, 'index.html'))
        return `export const siteDistReady = ${JSON.stringify(ready)};\n`
      }
      return null
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0]
        if (!url.startsWith('/__cfl__/')) return next()

        if (req.method === 'GET' && url === '/__cfl__/basecoat.css') {
          res.setHeader('Content-Type', MIME['.css'])
          res.setHeader('Cache-Control', 'no-store')
          res.end(readFileSync(BASECOAT_CSS))
          return
        }

        if (req.method === 'GET' && url === '/__cfl__/highlight.min.js') {
          res.setHeader('Content-Type', MIME['.js'])
          res.setHeader('Cache-Control', 'no-store')
          res.end(readFileSync(HLJS_JS))
          return
        }

        const langMatch = url.match(/^\/__cfl__\/hljs\/languages\/([\w.+#-]+)\.min\.js$/)
        if (req.method === 'GET' && langMatch) {
          const file = resolve(HLJS_LANGS_DIR, `${langMatch[1]}.min.js`)
          if (!file.startsWith(HLJS_LANGS_DIR + sep) || !existsSync(file)) {
            res.statusCode = 404
            res.end('Language not found')
            return
          }
          res.setHeader('Content-Type', MIME['.js'])
          res.setHeader('Cache-Control', 'no-store')
          res.end(readFileSync(file))
          return
        }

        if (req.method === 'POST' && url === '/__cfl__/mount') {
          try {
            const payload = await readJsonBody(req)
            const id = String(nextId++)
            frames.set(id, buildFrameHtml(payload))
            res.setHeader('Content-Type', MIME['.json'])
            res.end(JSON.stringify({ id, url: `/__cfl__/frame/${id}` }))
          } catch (e) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: e.message }))
          }
          return
        }

        const frameMatch = url.match(/^\/__cfl__\/frame\/(\d+)$/)
        if (frameMatch) {
          const id = frameMatch[1]
          if (req.method === 'DELETE') {
            frames.delete(id)
            res.statusCode = 204
            res.end()
            return
          }
          if (req.method === 'GET') {
            const html = frames.get(id)
            if (!html) {
              res.statusCode = 404
              res.end('Frame not found')
              return
            }
            res.setHeader('Content-Type', MIME['.html'])
            res.setHeader('Cache-Control', 'no-store')
            res.end(html)
            return
          }
        }

        if (req.method === 'GET' && (url === '/__cfl__/site' || url.startsWith('/__cfl__/site/'))) {
          serveSiteFile(res, url)
          return
        }

        res.statusCode = 404
        res.end('Not found')
      })
    },
  }
}
