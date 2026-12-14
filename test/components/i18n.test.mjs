import { describe, expect, test } from 'vitest'
import { UI_EN, UI_ID, resolveUiPack } from '../../skills/create-fun-lessons/scripts/i18n.mjs'
import { VIEWPORTS, encodeVizFigure, mountCourse } from './harness.mjs'

function buildArUi() {
  return {
    ...UI_EN,
    'shell.defaultTitle': 'الدورة',
    'shell.glossary': 'المسرد',
    'shell.closeGlossary': 'إغلاق المسرد',
    'shell.searchGlossaryPlaceholder': 'ابحث في المصطلحات...',
    'shell.cancel': 'إلغاء',
    'dlg.done': 'تم',
    'lang.dialogTitle': 'اللغة',
    'lang.dialogHint': 'اختر لغة العرض. سيبقى تقدمك محفوظًا.',
    'home.lessonsDone': '{done} / {total} دروس',
    'home.resetProgress': 'إعادة ضبط التقدم',
    'lesson.continue': 'متابعة',
    'lesson.check': 'تحقق',
    'lesson.lessonComplete': 'اكتمل الدرس',
    'lesson.courseComplete': 'اكتملت الدورة',
    'nav.learn': 'تعلّم',
    'nav.review': 'مراجعة',
    'nav.flashcards': 'بطاقات',
    'nav.playground': 'مختبر',
  }
}

const STEP_VIZ_SVG = `<svg viewBox="0 0 320 68" role="img" aria-label="Request cache flow">
  <g data-step="0"><rect class="box" x="12" y="16" width="84" height="34" rx="8"/><text x="54" y="33" dy=".35em" text-anchor="middle">Client</text></g>
  <path class="edge" d="M96 33H118"/>
  <g data-step="1"><rect class="box" x="118" y="16" width="84" height="34" rx="8"/><text x="160" y="33" dy=".35em" text-anchor="middle">Cache</text></g>
  <path class="edge" d="M202 33H224"/>
  <g data-step="2"><rect class="box" x="224" y="16" width="84" height="34" rx="8"/><text x="266" y="33" dy=".35em" text-anchor="middle">Origin</text></g>
</svg>`

function makeViz(steps) {
  return encodeVizFigure(
    { type: 'step', steps },
    { svg: STEP_VIZ_SVG }
  )
}

function buildMultilingualFixture({ includeArabic = false } = {}) {
  const enCourse = {
    title: 'HTTP Foundations',
    logoHtml: 'HTTP <span>Foundations</span>',
    heading: 'How HTTP works',
    subtitle: 'Requests, caching, and status codes.',
    lang: 'javascript',
  }

  const enGlossary = [
    ['Cache', 'Stores recent responses so repeated lookups stay fast.'],
    ['Status Code', 'A three-digit number describing the outcome of an HTTP request.'],
  ]

  const enUnits = [{
    id: 'u1',
    title: 'Unit 1: Core HTTP',
    blurb: 'Caching and responses.',
    color: '#1f9d6b',
    dark: '#157a52',
    lessons: [
      {
        id: 'u1l1',
        title: 'Caching & Requests',
        recap: 'Caches serve repeated responses quickly.',
        flashcards: [
          ['What does a cache store?', 'Recent responses for fast reuse.'],
          ['Which status code means Not Found?', '404 Not Found.'],
        ],
        cards: [
          {
            t: 'learn',
            h: 'Meet the cache',
            body: `<p>An HTTP <span class="g-term" data-term="Cache">cache</span> keeps hot responses nearby.</p><pre><code class="language-javascript">const hit = cache.get(key)</code></pre>${makeViz([
              { label: 'Send', caption: 'Client sends a request.' },
              { label: 'Lookup', caption: 'Cache checks for a match.' },
              { label: 'Origin', caption: 'Origin answers on a miss.' },
            ])}`,
          },
          {
            t: 'mcq',
            q: 'Which status code means a resource is missing?',
            o: ['200 OK', '404 Not Found', '500 Server Error'],
            a: 1,
            wrong: {
              0: '200 OK signals a successful response, not a missing route.',
              2: '500 indicates an unexpected server failure.',
            },
            hint: ['Client errors start with 4.'],
            why: '404 Not Found indicates the requested resource does not exist.',
          },
          {
            t: 'order',
            q: 'Order the cache lookup flow.',
            items: ['Receive request', 'Check cache', 'Send response'],
            why: 'Receive the request, check the cache, then return the response.',
          },
          {
            t: 'blanks',
            q: 'Complete the cache hit check.',
            lang: 'javascript',
            code: 'const hit = cache.____(key)\nif (hit ____ null) return hit',
            answers: ['get', '!=='],
            extra: ['set'],
            why: 'Use <code>get</code> and compare with <code>!==</code>.',
          },
          {
            t: 'type',
            q: 'Inspect headers only with curl.',
            lang: 'shell',
            accept: ['curl -I https://example.test'],
            hint: ['Use the <code>-I</code> flag.'],
            why: '<code>curl -I</code> sends a HEAD request for headers only.',
          },
          {
            t: 'match',
            q: 'Match each HTTP status code to its meaning.',
            pairs: [
              ['<code>200</code>', 'Request succeeded'],
              ['<code>304</code>', 'Cached copy is still fresh'],
              ['<code>404</code>', 'Resource was not found'],
            ],
            extra: ['Connection timed out'],
            hint: ['4xx codes indicate client-side errors.'],
            why: '200 signals success, 304 validates a cache entry, and 404 reports a missing resource.',
          },
        ],
      },
      {
        id: 'u1l2',
        title: 'Status Codes',
        recap: 'Status classes group outcomes by hundreds.',
        cards: [
          {
            t: 'learn',
            h: 'Status classes',
            body: '<p>Every response includes a <span class="g-term" data-term="Status Code">status code</span>.</p>',
          },
          {
            t: 'mcq',
            q: 'Which status code confirms success?',
            o: ['200 OK', '404 Not Found'],
            a: 0,
            why: '200 OK confirms the request succeeded.',
          },
        ],
      },
    ],
  }]

  const enPlaygrounds = [{
    id: 'pg-arith',
    title: 'Addition lab',
    unit: 'u1',
    summary: 'Practice stacked addition across bases.',
    spec: {
      kind: 'arithmetic',
      ops: ['+', '-'],
      bases: [10, 2],
      defaultBase: 10,
      maxDigits: 4,
      initial: { a: '47', b: '38', op: '+', base: 10 },
    },
  }]

  const idContent = {
    course: {
      title: 'Dasar HTTP',
      logoHtml: 'Dasar <span>HTTP</span>',
      heading: 'Cara kerja HTTP',
      subtitle: 'Permintaan, tembolok, dan kode status.',
    },
    glossary: [
      ['Tembolok', 'Menyimpan respons terbaru agar permintaan ulang tetap cepat.'],
      ['Kode Status', 'Angka tiga digit yang menjelaskan hasil permintaan HTTP.'],
    ],
    units: [{
      id: 'u1',
      title: 'Unit 1: Inti HTTP',
      blurb: 'Tembolok dan respons.',
      color: '#1f9d6b',
      dark: '#157a52',
      lessons: [
        {
          id: 'u1l1',
          title: 'Tembolok & Permintaan',
          recap: 'Tembolok menyajikan respons berulang dengan cepat.',
          flashcards: [
            ['Apa yang disimpan tembolok?', 'Respons terbaru agar cepat dipakai ulang.'],
            ['Kode status apa yang berarti Tidak Ditemukan?', '404 Not Found.'],
          ],
          cards: [
            {
              t: 'learn',
              h: 'Mengenal tembolok',
              body: `<p><span class="g-term" data-term="Tembolok">Tembolok</span> HTTP menyimpan respons populer lebih dekat.</p><pre><code class="language-javascript">const hit = cache.get(key)</code></pre>${makeViz([
                { label: 'Kirim', caption: 'Klien mengirim permintaan.' },
                { label: 'Periksa', caption: 'Tembolok memeriksa kecocokan.' },
                { label: 'Asal', caption: 'Server asal menjawab jika meleset.' },
              ])}`,
            },
            {
              t: 'mcq',
              q: 'Kode status mana yang berarti sumber daya tidak ditemukan?',
              o: ['200 OK', '404 Not Found', '500 Server Error'],
              a: 1,
              wrong: {
                0: '200 OK menandakan permintaan berhasil, bukan rute yang hilang.',
                2: '500 menandakan kegagalan tak terduga di server.',
              },
              hint: ['Galat klien dimulai dengan angka 4.'],
              why: '404 Not Found menandakan sumber daya yang diminta tidak tersedia.',
            },
            {
              t: 'order',
              q: 'Urutkan alur pemeriksaan tembolok.',
              items: ['Terima permintaan', 'Periksa tembolok', 'Kirim respons'],
              why: 'Terima permintaan, periksa tembolok, lalu kirim respons.',
            },
            {
              t: 'blanks',
              q: 'Lengkapi pengecekan tembolok.',
              lang: 'javascript',
              code: 'const hit = cache.____(key)\nif (hit ____ null) return hit',
              answers: ['get', '!=='],
              extra: ['set'],
              why: 'Gunakan <code>get</code> lalu bandingkan dengan <code>!==</code>.',
            },
            {
              t: 'type',
              q: 'Periksa header saja menggunakan curl.',
              lang: 'shell',
              accept: ['curl -I https://example.test'],
              hint: ['Gunakan opsi <code>-I</code>.'],
              why: '<code>curl -I</code> mengirim permintaan HEAD untuk header saja.',
            },
            {
              t: 'match',
              q: 'Pasangkan setiap kode status HTTP dengan artinya.',
              pairs: [
                ['<code>200</code>', 'Permintaan berhasil'],
                ['<code>304</code>', 'Salinan tembolok masih segar'],
                ['<code>404</code>', 'Sumber daya tidak ditemukan'],
              ],
              extra: ['Koneksi habis waktu'],
              hint: ['Kode 4xx menandakan galat di sisi klien.'],
              why: '200 menandakan berhasil, 304 memvalidasi tembolok, dan 404 melaporkan sumber daya hilang.',
            },
          ],
        },
        {
          id: 'u1l2',
          title: 'Kode Status',
          recap: 'Kelas status mengelompokkan hasil per ratusan.',
          cards: [
            {
              t: 'learn',
              h: 'Kelas status',
              body: '<p>Setiap respons memuat <span class="g-term" data-term="Kode Status">kode status</span>.</p>',
            },
            {
              t: 'mcq',
              q: 'Kode status mana yang menandakan berhasil?',
              o: ['200 OK', '404 Not Found'],
              a: 0,
              why: '200 OK menandakan permintaan berhasil.',
            },
          ],
        },
      ],
    }],
    playgrounds: [{
      id: 'pg-arith',
      title: 'Lab Penjumlahan',
      unit: 'u1',
      summary: 'Latih penjumlahan bersusun lintas basis.',
      spec: {
        kind: 'arithmetic',
        ops: ['+', '-'],
        bases: [10, 2],
        defaultBase: 10,
        maxDigits: 4,
        initial: { a: '47', b: '38', op: '+', base: 10 },
      },
    }],
  }

  const locales = [
    { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
    { code: 'id', label: 'Bahasa Indonesia', short: 'ID', dir: 'ltr' },
  ]
  const ui = {
    en: resolveUiPack('en').ui,
    id: resolveUiPack('id').ui,
  }
  const content = { id: idContent }

  if (includeArabic) {
    locales.push({ code: 'ar', label: 'العربية', short: 'AR', dir: 'rtl' })
    ui.ar = buildArUi()
    content.ar = {
      course: {
        title: 'أساسيات HTTP',
        logoHtml: 'أساسيات <span>HTTP</span>',
        heading: 'كيف يعمل HTTP',
        subtitle: 'الطلبات والتخزين المؤقت ورموز الحالة.',
      },
      glossary: [
        ['الذاكرة المؤقتة', 'تخزن الاستجابات الحديثة لتسريع الطلبات المتكررة.'],
        ['رمز الحالة', 'رقم من ثلاثة أرقام يصف نتيجة طلب HTTP.'],
      ],
      units: [{
        id: 'u1',
        title: 'الوحدة 1: أساسيات HTTP',
        blurb: 'التخزين المؤقت والاستجابات.',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [
          {
            id: 'u1l1',
            title: 'التخزين المؤقت والطلبات',
            recap: 'الذاكرة المؤقتة تعيد الاستجابات بسرعة.',
            flashcards: [
              ['ماذا تخزن الذاكرة المؤقتة؟', 'الاستجابات الحديثة لإعادة الاستخدام السريع.'],
              ['أي رمز حالة يعني غير موجود؟', '404 Not Found.'],
            ],
            cards: [
              {
                t: 'learn',
                h: 'تعرّف على الذاكرة المؤقتة',
                body: `<p>تحفظ <span class="g-term" data-term="الذاكرة المؤقتة">الذاكرة المؤقتة</span> الاستجابات المتكررة.</p><pre><code class="language-javascript">const hit = cache.get(key)</code></pre>`,
              },
              {
                t: 'mcq',
                q: 'أي رمز حالة يعني أن المورد غير موجود؟',
                o: ['200 OK', '404 Not Found', '500 Server Error'],
                a: 1,
                wrong: { 0: '200 OK يعني نجاح الطلب.' },
                hint: ['تبدأ أخطاء العميل بالرقم 4.'],
                why: '404 Not Found يعني عدم وجود المورد.',
              },
              {
                t: 'order',
                q: 'رتّب خطوات فحص الذاكرة المؤقتة.',
                items: ['استلام الطلب', 'فحص الذاكرة المؤقتة', 'إرسال الاستجابة'],
                why: 'استلم الطلب ثم افحص الذاكرة المؤقتة ثم أرسل الاستجابة.',
              },
              {
                t: 'blanks',
                q: 'أكمل فحص الذاكرة المؤقتة.',
                lang: 'javascript',
                code: 'const hit = cache.____(key)\nif (hit ____ null) return hit',
                answers: ['get', '!=='],
                extra: ['set'],
                why: 'استخدم <code>get</code> و <code>!==</code>.',
              },
              {
                t: 'type',
                q: 'اعرض الترويسات فقط باستخدام curl.',
                lang: 'shell',
                accept: ['curl -I https://example.test'],
                why: 'يرسل <code>curl -I</code> طلب HEAD.',
              },
              {
                t: 'match',
                q: 'طابق كل رمز حالة HTTP مع معناه.',
                pairs: [
                  ['<code>200</code>', 'نجح الطلب'],
                  ['<code>304</code>', 'النسخة المخزنة لا تزال صالحة'],
                  ['<code>404</code>', 'المورد غير موجود'],
                ],
                extra: ['انتهت مهلة الاتصال'],
                hint: ['رموز 4xx تشير إلى أخطاء العميل.'],
                why: '200 للنجاح و304 للتخزين المؤقت و404 للمورد المفقود.',
              },
            ],
          },
          {
            id: 'u1l2',
            title: 'رموز الحالة',
            recap: 'تصنّف رموز الحالة النتائج.',
            cards: [
              {
                t: 'learn',
                h: 'فئات الحالة',
                body: '<p>تتضمن كل استجابة <span class="g-term" data-term="رمز الحالة">رمز حالة</span>.</p>',
              },
              {
                t: 'mcq',
                q: 'أي رمز حالة يؤكد النجاح؟',
                o: ['200 OK', '404 Not Found'],
                a: 0,
                why: '200 OK يؤكد نجاح الطلب.',
              },
            ],
          },
        ],
      }],
      playgrounds: [{
        id: 'pg-arith',
        title: 'مختبر الجمع',
        unit: 'u1',
        summary: 'تدرّب على الجمع العمودي.',
        spec: {
          kind: 'arithmetic',
          ops: ['+', '-'],
          bases: [10, 2],
          defaultBase: 10,
          maxDigits: 4,
          initial: { a: '47', b: '38', op: '+', base: 10 },
        },
      }],
    }
  }

  return {
    course: enCourse,
    units: enUnits,
    glossary: enGlossary,
    playgrounds: enPlaygrounds,
    languages: ['javascript', 'bash'],
    i18n: {
      defaultLocale: 'en',
      locales,
      ui,
      content,
    },
  }
}

describe('i18n global language switching, state preservation, RTL, WebMCP, and layout', () => {
  test('single-language courses render zero switcher chrome and monolingual Indonesian renders Indonesian UI', async () => {
    const enOnly = await mountCourse({
      glossary: [['Route', 'Maps a path to a handler.']],
      playgrounds: [{
        id: 'pg-1',
        title: 'Lab',
        unit: 'u1',
        summary: 'Practice.',
        spec: { kind: 'arithmetic', ops: ['+'], bases: [10], defaultBase: 10, maxDigits: 3, initial: { a: '12', b: '34', op: '+', base: 10 } },
      }],
    })
    expect(enOnly.q('#lang-toggle')).toBeNull()
    expect(enOnly.doc.documentElement.lang).toBe('en')
    expect(enOnly.doc.documentElement.dir).toBe('ltr')
    enOnly.cfl.startLesson('u1l1')
    expect(enOnly.q('#lang-toggle')).toBeNull()
    expect(enOnly.errors).toEqual([])
    await enOnly.unmount()

    const idOnly = await mountCourse({
      course: {
        title: 'Dasar Jaringan',
        logoHtml: 'Dasar <span>Jaringan</span>',
        heading: 'Belajar jaringan',
        subtitle: 'Pengantar singkat.',
      },
      glossary: [['Rute', 'Memetakan jalur ke penangan.']],
      units: [{
        id: 'u1',
        title: 'Unit 1',
        blurb: 'Dasar',
        color: '#1f9d6b',
        dark: '#157a52',
        lessons: [{
          id: 'u1l1',
          title: 'Pengenalan',
          recap: 'Ringkasan.',
          cards: [
            { t: 'learn', h: 'Halo', body: '<p>Materi pengantar.</p>' },
            { t: 'mcq', q: 'Pilih jawaban benar.', o: ['Benar', 'Salah'], a: 0, why: 'Benar.' },
          ],
        }],
      }],
      i18n: {
        defaultLocale: 'id',
        locales: [{ code: 'id', label: 'Bahasa Indonesia', short: 'ID', dir: 'ltr' }],
        ui: { id: UI_ID },
      },
    })

    expect(idOnly.q('#lang-toggle')).toBeNull()
    expect(idOnly.doc.documentElement.lang).toBe('id')
    expect(idOnly.doc.documentElement.dir).toBe('ltr')
    expect(idOnly.qa('#bnav .bnav-lbl').map(b => b.textContent.trim())).toEqual([
      'Belajar',
      'Kuis Ulasan',
      'Kartu Kilas',
      'Lab Interaktif',
    ])
    expect(idOnly.q('#g-open').textContent.trim()).toBe('Glosarium')
    idOnly.cfl.startLesson('u1l1')
    expect(idOnly.q('#lang-toggle')).toBeNull()
    expect(idOnly.errors).toEqual([])
  })

  test('2-locale one-tap switcher appears across views, preserves focus, persists across reload and reset, and obeys ?lang= override', async () => {
    const fixture = buildMultilingualFixture()
    const c = await mountCourse(fixture)

    const toggle = c.q('#lang-toggle')
    expect(toggle).not.toBeNull()
    expect(toggle.dataset.langMode).toBe('toggle')
    expect(toggle.textContent.trim()).toBe('EN')
    expect(c.doc.documentElement.lang).toBe('en')
    expect(c.doc.title).toBe('HTTP Foundations')

    toggle.focus()
    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.doc.documentElement.dir).toBe('ltr')
    expect(c.doc.title).toBe('Dasar HTTP')
    expect(c.q('.hero h1').textContent).toBe('Cara kerja HTTP')
    expect(c.qa('#bnav .bnav-lbl').map(b => b.textContent.trim())).toEqual([
      'Belajar',
      'Kuis Ulasan',
      'Kartu Kilas',
      'Lab Interaktif',
    ])
    expect(c.q('#lang-toggle').textContent.trim()).toBe('ID')
    expect(c.doc.activeElement).toBe(c.q('#lang-toggle'))
    expect(window.localStorage.getItem(`${c.storageKey}:locale`)).toBe('id')

    c.click('[data-lesson="u1l2"]')
    expect(c.q('#lang-toggle')).not.toBeNull()
    expect(c.q('.panel h3').textContent).toBe('Kelas status')
    c.click('#cta')
    c.click('.opt[data-i="0"]')
    c.click('#cta')
    c.click('#cta')
    expect(c.q('.done h2').textContent).toBe('Pelajaran selesai')
    expect(c.q('#lang-toggle')).not.toBeNull()

    c.cfl.showHome()
    c.click('[data-nav="review"]')
    expect(c.q('#lang-toggle')).not.toBeNull()
    c.click('[data-nav="flashcards"]')
    expect(c.q('#lang-toggle')).not.toBeNull()
    c.click('[data-nav="playground"]')
    expect(c.q('#lang-toggle')).not.toBeNull()

    await c.reload()
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.doc.title).toBe('Dasar HTTP')
    expect(c.q('#lang-toggle').textContent.trim()).toBe('ID')

    c.click('#reset')
    expect(c.q('#cfl-dialog').open).toBe(true)
    c.click('#cfl-dlg-ok')
    expect(c.state().S.done).toEqual({})
    expect(c.doc.documentElement.lang).toBe('id')
    expect(window.localStorage.getItem(`${c.storageKey}:locale`)).toBe('id')
    expect(c.errors).toEqual([])
    await c.unmount()

    const viaQuery = await mountCourse({ ...fixture, locale: 'en', query: '?lang=id' })
    expect(viaQuery.doc.documentElement.lang).toBe('id')
    expect(viaQuery.doc.title).toBe('Dasar HTTP')
    expect(viaQuery.q('#lang-toggle').textContent.trim()).toBe('ID')
    expect(viaQuery.errors).toEqual([])
  })

  test('3+ locale dialog picker lists native autonyms, switches to RTL Arabic with LTR-isolated code, and Escape restores focus', async () => {
    const c = await mountCourse(buildMultilingualFixture({ includeArabic: true }))

    const toggle = c.q('#lang-toggle')
    expect(toggle.dataset.langMode).toBe('picker')
    expect(toggle.getAttribute('aria-haspopup')).toBe('dialog')
    expect(toggle.hasAttribute('data-agent-confirm')).toBe(false)

    toggle.focus()
    c.click('#lang-toggle')
    expect(c.q('#cfl-dialog').open).toBe(true)
    expect(c.q('#cfl-dlg-body ui-radio-group')).not.toBeNull()
    const opts = c.qa('#cfl-dlg-body .lang-opt')
    expect(opts.map(el => el.querySelector('span').textContent.trim())).toEqual([
      'English',
      'Bahasa Indonesia',
      'العربية',
    ])
    expect(opts.every(el => !el.hasAttribute('data-agent-confirm'))).toBe(true)
    expect(c.q('#cfl-dlg-ok').hasAttribute('data-agent-confirm')).toBe(false)

    c.press('Escape', { target: c.q('#cfl-dialog-content') })
    await c.waitForFrame()
    expect(c.q('#cfl-dialog').open).toBe(false)
    expect(c.doc.documentElement.lang).toBe('en')
    expect(c.doc.documentElement.dir).toBe('ltr')
    expect(c.doc.activeElement).toBe(c.q('#lang-toggle'))

    c.click('#lang-toggle')
    c.click('.lang-opt[data-lang-code="ar"]')
    await c.waitForFrame()
    expect(c.q('#cfl-dialog').open).toBe(false)
    expect(c.doc.documentElement.lang).toBe('ar')
    expect(c.doc.documentElement.dir).toBe('rtl')
    expect(c.doc.title).toBe('أساسيات HTTP')
    expect(c.qa('#bnav .bnav-lbl').map(b => b.textContent.trim())).toEqual([
      'تعلّم',
      'مراجعة',
      'بطاقات',
      'مختبر',
    ])
    expect(c.doc.activeElement).toBe(c.q('#lang-toggle'))

    c.click('[data-lesson="u1l1"]')
    const pre = c.q('.panel pre')
    const code = c.q('.panel pre code')
    expect(pre).not.toBeNull()
    expect(c.win.getComputedStyle(pre).direction).toBe('ltr')
    expect(c.win.getComputedStyle(code).direction).toBe('ltr')
    expect(c.errors).toEqual([])
  })

  test('live switch preserves mid-lesson selection, hint, probe, feedback, order, blanks, type input, and completion without double side effects', async () => {
    const c = await mountCourse(buildMultilingualFixture())

    c.click('[data-lesson="u1l1"]')
    c.click('#cta')

    c.click('#hintbtn')
    expect(c.q('#hints').textContent).toContain('Client errors start with 4.')
    c.click('.opt[data-i="0"]')
    expect(c.q('.opt[data-i="0"]').getAttribute('aria-checked')).toBe('true')

    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.state().L.pos).toBe(1)
    expect(c.q('.panel h3').textContent).toContain('sumber daya tidak ditemukan')
    expect(c.q('.opt[data-i="0"]').getAttribute('aria-checked')).toBe('true')
    expect(c.q('#hints').textContent).toContain('Galat klien dimulai dengan angka 4.')

    c.click('#lang-toggle')
    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')
    expect(c.q('#fb').textContent).toContain('200 OK signals a successful response')

    c.click('#lang-toggle')
    expect(c.state().L.phase).toBe('probe')
    expect(c.q('#fb').textContent).toContain('Coba pikirkan lagi')
    expect(c.q('#fb').textContent).toContain('200 OK menandakan permintaan berhasil')
    expect(c.q('.opt[data-i="0"]').disabled).toBe(true)

    c.click('.opt[data-i="1"]')
    c.click('#cta')
    expect(c.state().L.phase).toBe('feedback')
    const srBeforeSwitch = JSON.stringify(c.state().S.sr)
    const queueLenBeforeSwitch = c.state().L.queue.length
    expect(c.q('#fb').textContent).toContain('Benar di percobaan kedua')

    c.click('#lang-toggle')
    expect(c.state().L.phase).toBe('feedback')
    expect(c.q('#fb').textContent).toContain('Right on the second try')
    expect(JSON.stringify(c.state().S.sr)).toBe(srBeforeSwitch)
    expect(c.state().L.queue.length).toBe(queueLenBeforeSwitch)

    c.click('#cta')
    const firstOrderChip = c.qa('#bank .chip')[0].dataset.i
    const secondOrderChip = c.qa('#bank .chip')[1].dataset.i
    c.click(`#bank .chip[data-i="${firstOrderChip}"]`)
    c.click(`#bank .chip[data-i="${secondOrderChip}"]`)
    const placedBefore = c.qa('#slots .chip').map(el => el.dataset.i)

    c.click('#lang-toggle')
    expect(c.qa('#slots .chip').map(el => el.dataset.i)).toEqual(placedBefore)
    expect(c.q('.panel h3').textContent).toContain('Urutkan alur pemeriksaan tembolok')
    const remainingOrderChip = c.q('#bank .chip').dataset.i
    c.click(`#bank .chip[data-i="${remainingOrderChip}"]`)
    const finalOrder = c.qa('#slots .chip').map(el => +el.dataset.i)
    while (finalOrder.join(',') !== '0,1,2') {
      c.click('#slots .chip [data-ord-act="rm"]')
      if (!c.qa('#slots .chip').length) break
    }
    if (c.qa('#slots .chip').length === 0) {
      c.click('#bank .chip[data-i="0"]')
      c.click('#bank .chip[data-i="1"]')
      c.click('#bank .chip[data-i="2"]')
    }
    c.click('#cta')
    c.click('#cta')

    c.click('#lang-toggle')
    const pool = [...c.state().L.queue[c.state().L.pos].answers, ...c.state().L.queue[c.state().L.pos].extra]
    const getIdx = pool.indexOf('get')
    const neqIdx = pool.indexOf('!==')
    c.click(`#bank .chip[data-i="${getIdx}"]`)
    expect(c.q('#cloze .slot[data-b="0"]').textContent).toBe('get')

    c.click('#lang-toggle')
    expect(c.q('.panel h3').textContent).toContain('Lengkapi pengecekan tembolok')
    expect(c.q('#cloze .slot[data-b="0"]').textContent).toBe('get')
    c.click(`#bank .chip[data-i="${neqIdx}"]`)
    c.click('#cta')
    c.click('#cta')

    c.click('#lang-toggle')
    c.type('#entry', 'curl -I https://example.test')
    c.click('#lang-toggle')
    expect(c.q('.panel h3').textContent).toContain('Periksa header saja')
    expect(c.q('#entry').value).toBe('curl -I https://example.test')
    c.click('#cta')
    c.click('#cta')

    // Match card (card index 5): preserve right-column order, pairings, hints, and probe across live locale switch
    const matchOrderId = c.qa('.match-right').map(el => +el.dataset.j)
    c.click('.match-left[data-i="0"]')
    c.click('.match-right[data-j="0"]')
    c.click('.match-left[data-i="1"]')
    c.click('.match-right[data-j="2"]')
    c.click('.match-left[data-i="2"]')
    c.click('.match-right[data-j="1"]')
    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('en')
    expect(c.qa('.match-right').map(el => +el.dataset.j)).toEqual(matchOrderId)
    expect(c.state().L.matches).toEqual([0, 2, 1])

    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')
    expect(c.q('#fb').textContent).toContain('4xx codes indicate client-side errors.')
    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.state().L.phase).toBe('probe')
    expect(c.q('#fb').textContent).toContain('Kode 4xx menandakan galat di sisi klien.')
    expect(c.q('.match-left[data-i="1"]').classList.contains('wrong')).toBe(true)
    expect(c.q('#cta').disabled).toBe(true)

    c.click('#hintbtn')
    expect(c.q('.match-left[data-i="0"]').classList.contains('given')).toBe(true)
    c.click('#lang-toggle')
    expect(c.q('.match-left[data-i="0"]').classList.contains('given')).toBe(true)
    expect(c.q('.match-left[data-i="0"]').disabled).toBe(true)
    c.click('#lang-toggle')

    for (const [li, rj] of [[1, 1], [2, 2]]) {
      c.click(`.match-left[data-i="${li}"]`)
      if (!c.state().L.matchPick) c.click(`.match-left[data-i="${li}"]`)
      c.click(`.match-right[data-j="${rj}"]`)
    }
    c.click('#cta')
    expect(c.q('#footer').classList.contains('ok')).toBe(true)
    c.click('#cta')

    expect(c.q('.done h2').textContent).toBe('Pelajaran selesai')
    expect(c.q('#cta').textContent).toBe('Berikutnya: Kode Status')
    const doneSnapshot = JSON.stringify(c.state().S.done)

    c.click('#lang-toggle')
    expect(c.q('.done h2').textContent).toBe('Lesson complete')
    expect(c.q('#cta').textContent).toBe('Next: Status Codes')
    expect(JSON.stringify(c.state().S.done)).toBe(doneSnapshot)

    c.click('#lang-toggle')
    expect(c.q('.done h2').textContent).toBe('Pelajaran selesai')
    expect(JSON.stringify(c.state().S.done)).toBe(doneSnapshot)
    expect(c.errors).toEqual([])
  })

  test('live switch preserves canonical SR/FC identity, flipped flashcard, bilingual glossary search, and playground draft', async () => {
    const c = await mountCourse(buildMultilingualFixture())

    c.click('[data-lesson="u1l2"]')
    c.click('#cta')
    c.click('.opt[data-i="0"]')
    c.click('#cta')
    c.click('#cta')
    c.cfl.showHome()

    c.click('[data-nav="review"]')
    if (c.q('#sr-alt')) c.click('#sr-alt')
    const revCard = c.state().L.queue[c.state().L.pos]
    c.click(`.opt[data-i="${revCard.a}"]`)
    c.click('#cta')
    const srKeysEn = Object.keys(c.state().S.sr).sort()
    const srBefore = JSON.stringify(c.state().S.sr)
    expect(srKeysEn.length).toBeGreaterThan(0)

    c.click('[data-nav="flashcards"]')
    c.click('#fc-flip')
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(true)
    expect(c.q('.fc-back').textContent).toContain('Recent responses for fast reuse.')

    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.q('#fc-card').classList.contains('is-flipped')).toBe(true)
    expect(c.q('.fc-back').textContent).toContain('Respons terbaru agar cepat dipakai ulang.')

    c.click('#fc-good')
    const fcKeysId = Object.keys(c.state().S.fc).sort()
    const fcBefore = JSON.stringify(c.state().S.fc)
    const dueCountId = c.cfl.FLASHCARDS.filter(item => {
      const rec = c.state().S.fc[item.id]
      return !rec || rec[1] <= Math.floor(Date.now() / 86400000)
    }).length

    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('en')
    expect(Object.keys(c.state().S.sr).sort()).toEqual(srKeysEn)
    expect(JSON.stringify(c.state().S.sr)).toBe(srBefore)
    expect(Object.keys(c.state().S.fc).sort()).toEqual(fcKeysId)
    expect(JSON.stringify(c.state().S.fc)).toBe(fcBefore)
    const dueCountEn = c.cfl.FLASHCARDS.filter(item => {
      const rec = c.state().S.fc[item.id]
      return !rec || rec[1] <= Math.floor(Date.now() / 86400000)
    }).length
    expect(dueCountEn).toBe(dueCountId)

    c.click('#lang-toggle')
    c.click('#g-open')
    c.type('#g-search', 'Cache')
    expect(c.q('#g-list').textContent).toContain('Tembolok')
    c.click('#g-close')

    c.cfl.showHome()
    c.click('#lang-toggle')
    c.click('[data-nav="playground"]')
    c.type('[data-pg-a]', '52')
    c.type('[data-pg-ans]', '75')
    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.q('.pg-top-title').textContent).toBe('Lab Interaktif')
    expect(c.q('.panel h3').textContent).toContain('Lab Penjumlahan')
    expect(c.q('[data-pg-a]').value).toBe('52')
    expect(c.q('[data-pg-ans]').value).toBe('75')
    expect(c.errors).toEqual([])
  })

  test('inline glossary popover stays open and translates when switching language via #lang-toggle', async () => {
    const c = await mountCourse(buildMultilingualFixture())

    c.click('[data-lesson="u1l1"]')
    c.click('.panel .g-term')
    expect(c.q('#g-pop').hidden).toBe(false)
    expect(c.q('#g-pop').textContent).toContain('Cache')

    c.click('#lang-toggle')
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.q('#g-pop').hidden).toBe(false)
    expect(c.q('#g-pop').textContent).toContain('Tembolok')
    expect(c.q('#g-pop').textContent).toContain('Menyimpan respons terbaru')
    expect(c.errors).toEqual([])
  })

  test('WebMCP agent allows language switching without confirmation while reset controls stay confirm-gated', async () => {
    const c = await mountCourse(buildMultilingualFixture({ includeArabic: true }))

    c.cfl.setS({ done: { u1l1: true }, cur: null })
    c.cfl.renderHome()

    expect(c.q('#lang-toggle').hasAttribute('data-agent-confirm')).toBe(false)
    expect(c.q('#reset').hasAttribute('data-agent-confirm')).toBe(true)

    c.click('#lang-toggle')
    await c.waitForFrame()
    expect(c.q('#cfl-dialog').open).toBe(true)
    const snap = c.win.agent.snapshot()
    const radioEntry = snap.find(x => x.component === 'radio' || x.component === 'radio-group')
    expect(radioEntry, JSON.stringify(snap)).toBeDefined()
    const allowed = await c.win.agent.act({
      steps: [{ ref: radioEntry.ref, action: 'setValue', args: ['id'] }],
    })
    expect(allowed.ok, JSON.stringify(allowed)).toBe(true)
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.q('#cfl-dialog').open).toBe(false)

    c.click('#reset')
    expect(c.q('#cfl-dialog').open).toBe(true)
    const dlgEntry = c.win.agent.snapshot().find(x => x.component === 'dialog' && x.open)
    expect(dlgEntry?.buttons).toContain('Atur ulang semua')
    const denied = await c.win.agent.act({
      steps: [{ ref: dlgEntry.ref, action: 'press', args: ['Atur ulang semua'] }],
    })
    expect(denied.ok).toBe(false)
    expect(c.q('#cfl-dialog').open).toBe(true)
    expect(c.state().S.done).toEqual({ u1l1: true })
    c.click('#cfl-dlg-cancel')
    expect(c.errors).toEqual([])
  })

  test('responsive and theme layout audits pass in Indonesian and English across narrow, mobile, and desktop viewports', async () => {
    const c = await mountCourse(buildMultilingualFixture())
    const combos = [
      ['narrow', VIEWPORTS.narrow, 'light'],
      ['narrow', VIEWPORTS.narrow, 'dark'],
      ['mobile', VIEWPORTS.mobile, 'light'],
      ['mobile', VIEWPORTS.mobile, 'dark'],
      ['desktop', VIEWPORTS.desktop, 'light'],
      ['desktop', VIEWPORTS.desktop, 'dark'],
    ]

    const assertLangToggleUsable = () => {
      const btn = c.q('#lang-toggle')
      expect(btn).not.toBeNull()
      const rect = btn.getBoundingClientRect()
      const vw = c.doc.documentElement.clientWidth
      expect(rect.width).toBeGreaterThanOrEqual(32)
      expect(rect.height).toBeGreaterThanOrEqual(32)
      expect(rect.left).toBeGreaterThanOrEqual(0)
      expect(rect.right).toBeLessThanOrEqual(vw + 1)
      const hit = c.hitAtCenter('#lang-toggle')
      expect(hit.el && (hit.el === btn || btn.contains(hit.el))).toBe(true)
    }

    const qId = c.cfl.QUIZ_ITEMS[0].id
    c.cfl.setS({ done: { u1l2: true }, cur: null, sr: { [qId]: [0, 0] } })

    for (const locale of ['id', 'en']) {
      if (c.cfl.getLocale().code !== locale) c.cfl.setLocale(locale, { persist: false })

      c.cfl.showHome()
      for (const [, vp, theme] of combos) {
        c.setViewport(vp)
        c.setTheme(theme)
        expect(c.auditLayout()).toEqual([])
        assertLangToggleUsable()
      }

      c.cfl.startLesson('u1l2', { restart: true })
      c.click('#cta')
      c.click('#skipbtn')
      c.click('#cta')
      expect(c.state().L.queue[c.state().L.pos]._retry).toBe(true)
      for (const [, vp, theme] of combos) {
        c.setViewport(vp)
        c.setTheme(theme)
        expect(c.auditLayout()).toEqual([])
        assertLangToggleUsable()
      }

      c.cfl.showHome()
      c.click('[data-nav="review"]')
      if (c.q('#sr-alt')) c.click('#sr-alt')
      for (const [, vp, theme] of combos) {
        c.setViewport(vp)
        c.setTheme(theme)
        expect(c.auditLayout()).toEqual([])
        assertLangToggleUsable()
      }

      c.click('[data-nav="flashcards"]')
      for (const [, vp, theme] of combos) {
        c.setViewport(vp)
        c.setTheme(theme)
        expect(c.auditLayout()).toEqual([])
        assertLangToggleUsable()
      }

      c.click('[data-nav="playground"]')
      for (const [, vp, theme] of combos) {
        c.setViewport(vp)
        c.setTheme(theme)
        expect(c.auditLayout()).toEqual([])
        assertLangToggleUsable()
      }
    }

    expect(c.errors).toEqual([])
  })

  test('match card preserves pairings, right order, hint locks, probe state, RTL alignment, and layout across EN, ID, and AR switches', async () => {
    const c = await mountCourse(buildMultilingualFixture({ includeArabic: true }), { viewport: VIEWPORTS.mobile })
    c.cfl.startLesson('u1l1', { restart: true, cardIdx: 5 })
    await c.waitForFrame()

    const enOrder = c.qa('.match-right').map(el => +el.dataset.j)
    expect(enOrder).not.toEqual([0, 1, 2, 3])
    expect(c.auditLayout()).toEqual([])

    // Pair (0->0) and pick left 1
    c.click('.match-left[data-i="0"]')
    c.click('.match-right[data-j="0"]')
    c.click('.match-left[data-i="1"]')
    expect(c.state().L.matchPick).toEqual({ side: 'left', idx: 1 })

    // Switch EN -> AR (RTL)
    c.cfl.setLocale('ar', { persist: false })
    expect(c.doc.documentElement.lang).toBe('ar')
    expect(c.doc.documentElement.dir).toBe('rtl')
    expect(c.qa('.match-right').map(el => +el.dataset.j)).toEqual(enOrder)
    expect(c.state().L.matches).toEqual([0, null, null])
    expect(c.state().L.matchPick).toEqual({ side: 'left', idx: 1 })
    expect(c.q('.match-left[data-i="1"]').classList.contains('is-pick')).toBe(true)
    expect(c.win.getComputedStyle(c.q('.match-left[data-i="0"]')).textAlign).toBe('right')
    expect(c.auditLayout()).toEqual([])

    // Finish pairing wrong to enter probe in AR, then take givePair hint and switch AR -> ID -> EN
    c.click('.match-right[data-j="2"]')
    c.click('.match-left[data-i="2"]')
    c.click('.match-right[data-j="1"]')
    c.click('#cta')
    expect(c.state().L.phase).toBe('probe')
    expect(c.auditLayout()).toEqual([])

    c.click('#hintbtn')
    expect(c.q('.match-left[data-i="0"]').classList.contains('given')).toBe(true)

    c.cfl.setLocale('id', { persist: false })
    expect(c.doc.documentElement.lang).toBe('id')
    expect(c.doc.documentElement.dir).toBe('ltr')
    expect(c.qa('.match-right').map(el => +el.dataset.j)).toEqual(enOrder)
    expect(c.state().L.phase).toBe('probe')
    expect(c.q('.match-left[data-i="0"]').classList.contains('given')).toBe(true)
    expect(c.q('.match-left[data-i="1"]').classList.contains('wrong')).toBe(true)
    expect(c.auditLayout()).toEqual([])

    c.cfl.setLocale('ar', { persist: false })
    expect(c.doc.documentElement.dir).toBe('rtl')
    expect(c.q('.match-left[data-i="0"]').classList.contains('given')).toBe(true)
    expect(c.auditLayout()).toEqual([])
    expect(c.errors).toEqual([])
  })
})
