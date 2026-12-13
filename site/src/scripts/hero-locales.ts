export type HeroLocale = 'en' | 'id'
export type Card1Choice = 'forget' | 'highlight' | 're-read'
export type SlideIndex = 0 | 1 | 2 | 3
export type ProbeReason = 'c1-highlight' | 'c1-reread' | 'c2-passive' | 'c3-below-goal'
export type GradedReason =
  | 'c1-answer'
  | 'c1-skipped'
  | 'c1-revealed'
  | 'c2-answer'
  | 'c2-skipped'
  | 'c2-revealed'
  | 'c3-answer'
  | 'c3-skipped'
  | 'c3-revealed'

export type HeroFeedback =
  | { readonly kind: 'none' }
  | { readonly kind: 'probe'; readonly reason: ProbeReason }
  | { readonly kind: 'graded'; readonly ok: boolean; readonly reason: GradedReason; readonly withHint: boolean }

export interface HeroLocaleBundle {
  readonly code: 'EN' | 'ID'
  readonly langSwitchAria: string
  readonly langSwitched: string
  readonly liveTry: string
  readonly liveInteractive: string
  readonly liveCompleted: string
  readonly stepLabel: (cardNum: number) => string
  readonly stepComplete: string
  readonly progressAria: string
  readonly reset: string
  readonly resetAria: string
  readonly hint: string
  readonly skip: string
  readonly check: string
  readonly continue: string
  readonly finish: string
  readonly kbdHint: string
  readonly kbdCheck: string
  readonly probeHeading: string
  readonly probeDismissAria: string
  readonly showAnswer: string
  readonly verdicts: {
    readonly right: string
    readonly withHint: string
    readonly notQuite: string
    readonly keepAdjusting: string
    readonly skipped: string
    readonly answer: string
  }
  readonly c1: {
    readonly kicker: string
    readonly question: string
    readonly clozeBefore: string
    readonly clozeAfter: string
    readonly choicesAria: string
    readonly choices: Readonly<Record<Card1Choice, string>>
    readonly hint: string
  }
  readonly c2: {
    readonly kicker: string
    readonly question: string
    readonly vizTop: string
    readonly svgAria: string
    readonly cells: readonly [string, string, string, string, string]
    readonly crit: string
    readonly selected: (n: number) => string
    readonly matched: (n: number) => string
    readonly hint: string
  }
  readonly c3: {
    readonly kicker: string
    readonly question: string
    readonly day1: string
    readonly day7: string
    readonly day14: string
    readonly recallLabel: string
    readonly goalLabel: string
    readonly reviewsLabel: string
    readonly gapLabel: string
    readonly decReviewsAria: string
    readonly incReviewsAria: string
    readonly decGapAria: string
    readonly incGapAria: string
    readonly output: (reviews: number, gap: number, d14: number) => string
    readonly hint: string
  }
  readonly probes: Readonly<Record<ProbeReason, string>>
  readonly gradedDetails: Readonly<Record<GradedReason, { readonly ok: string; readonly no: string }>>
  readonly done: {
    readonly heading: string
    readonly sub: string
    readonly firstTry: string
    readonly miniLesson: string
    readonly remember: string
    readonly recap: string
    readonly explore: string
    readonly replay: string
  }
}

export const HERO_LOCALES: Record<HeroLocale, HeroLocaleBundle> = {
  en: {
    code: 'EN',
    langSwitchAria: 'Language: English. Switch to Bahasa Indonesia',
    langSwitched: 'Language changed to English.',
    liveTry: 'Try it live',
    liveInteractive: 'Interactive',
    liveCompleted: 'Completed',
    stepLabel: (n) => `Card ${n} of 3`,
    stepComplete: 'Complete',
    progressAria: 'Mini lesson progress',
    reset: 'Reset',
    resetAria: 'Restart mini lesson',
    hint: 'Hint',
    skip: 'Skip',
    check: 'Check',
    continue: 'Continue',
    finish: 'Finish',
    kbdHint: 'hint',
    kbdCheck: 'check',
    probeHeading: 'Think again',
    probeDismissAria: 'Dismiss hint',
    showAnswer: 'Show answer',
    verdicts: {
      right: 'Right',
      withHint: 'Right, with a hint',
      notQuite: 'Not quite',
      keepAdjusting: 'Keep adjusting',
      skipped: 'Skipped',
      answer: 'Answer',
    },
    c1: {
      kicker: 'Fill the blank',
      question: 'Complete the core rule behind spaced repetition',
      clozeBefore: 'Review an idea right before you ',
      clozeAfter: 'it.',
      choicesAria: 'Answer choices',
      choices: {
        forget: 'forget',
        highlight: 'highlight',
        're-read': 're-read',
      },
      hint: 'Pulling an answer from memory right before you forget makes it stick.',
    },
    c2: {
      kicker: 'Interactive diagram',
      question: 'Pick the 2 habits that move facts into long-term memory',
      vizTop: 'Study habits',
      svgAria: 'Five study habits',
      cells: ['Skim', 'Recall', 'Space', 'Cram', 'Copy'],
      crit: 'Pick 2 habits above',
      selected: (n) => `${n} / 2 selected`,
      matched: (n) => `${n} / 2 matched`,
      hint: 'Testing yourself from memory and spacing sessions apart beat passive reading.',
    },
    c3: {
      kicker: 'Interactive challenge',
      question: 'Adjust reviews and spacing to reach at least 85% recall on day 14',
      day1: 'Day 1',
      day7: 'Day 7',
      day14: 'Day 14',
      recallLabel: 'Day-14 recall',
      goalLabel: 'Goal 85%',
      reviewsLabel: 'reviews',
      gapLabel: 'days apart',
      decReviewsAria: 'Decrease reviews',
      incReviewsAria: 'Increase reviews',
      decGapAria: 'Decrease days apart',
      incGapAria: 'Increase days apart',
      output: (reviews, gap, d14) =>
        `${reviews} ${reviews === 1 ? 'review' : 'reviews'}, ${gap} ${gap === 1 ? 'day' : 'days'} apart gives ${d14}% recall on day 14`,
      hint: 'Try at least 3 reviews spaced 3 to 5 days apart.',
    },
    probes: {
      'c1-highlight': 'Highlighting keeps the answer in front of you, so you never practice recalling it.',
      'c1-reread': 'Re-reading builds familiarity, not the ability to pull the answer from memory.',
      'c2-passive': 'Skimming, cramming, and copying are passive. Pick the two habits that test recall over time.',
      'c3-below-goal': 'Not at 85% yet. Raise reviews to at least 3 and space them 3 to 5 days apart.',
    },
    gradedDetails: {
      'c1-answer': {
        ok: 'Pulling an answer from memory right before you forget builds stronger recall than re-reading.',
        no: 'Pulling an answer from memory right before you forget builds stronger recall than re-reading.',
      },
      'c1-skipped': {
        ok: 'Pulling an answer from memory right before you forget builds stronger recall than re-reading.',
        no: 'Pulling an answer from memory right before you forget builds stronger recall than re-reading.',
      },
      'c1-revealed': {
        ok: 'Pulling an answer from memory right before you forget builds stronger recall than re-reading.',
        no: 'Pulling an answer from memory right before you forget builds stronger recall than re-reading.',
      },
      'c2-answer': {
        ok: 'Recall and Space beat passive skimming, copying, or cramming.',
        no: 'Recall and Space beat passive skimming, copying, or cramming.',
      },
      'c2-skipped': {
        ok: 'Recall and Space move facts into long-term memory.',
        no: 'Recall and Space move facts into long-term memory.',
      },
      'c2-revealed': {
        ok: 'Recall and Space move facts into long-term memory.',
        no: 'Recall and Space move facts into long-term memory.',
      },
      'c3-answer': {
        ok: 'Spreading 3 or more reviews across two weeks keeps day-14 recall above 85%.',
        no: 'Increase reviews to at least 3 and space them 3 to 5 days apart.',
      },
      'c3-skipped': {
        ok: '3 reviews spaced 4 days apart reaches 88% recall on day 14.',
        no: '3 reviews spaced 4 days apart reaches 88% recall on day 14.',
      },
      'c3-revealed': {
        ok: '3 reviews spaced 4 days apart reaches 88% recall on day 14.',
        no: '3 reviews spaced 4 days apart reaches 88% recall on day 14.',
      },
    },
    done: {
      heading: 'Lesson complete',
      sub: 'How Memory Works',
      firstTry: 'First try',
      miniLesson: 'Mini lesson',
      remember: 'Remember',
      recap: 'Every course uses this same player inside one offline HTML file.',
      explore: 'Explore 7 formats',
      replay: 'Play again',
    },
  },
  id: {
    code: 'ID',
    langSwitchAria: 'Bahasa: Bahasa Indonesia. Ganti ke English',
    langSwitched: 'Bahasa diganti ke Bahasa Indonesia.',
    liveTry: 'Coba langsung',
    liveInteractive: 'Interaktif',
    liveCompleted: 'Selesai',
    stepLabel: (n) => `Kartu ${n} dari 3`,
    stepComplete: 'Selesai',
    progressAria: 'Progres pelajaran mini',
    reset: 'Ulang',
    resetAria: 'Ulangi pelajaran mini',
    hint: 'Petunjuk',
    skip: 'Lewati',
    check: 'Periksa',
    continue: 'Lanjut',
    finish: 'Selesai',
    kbdHint: 'petunjuk',
    kbdCheck: 'periksa',
    probeHeading: 'Coba pikir lagi',
    probeDismissAria: 'Tutup petunjuk',
    showAnswer: 'Tampilkan jawaban',
    verdicts: {
      right: 'Benar',
      withHint: 'Benar, dengan petunjuk',
      notQuite: 'Belum tepat',
      keepAdjusting: 'Terus sesuaikan',
      skipped: 'Dilewati',
      answer: 'Jawaban',
    },
    c1: {
      kicker: 'Isi bagian kosong',
      question: 'Lengkapi aturan inti pengulangan berjarak',
      clozeBefore: 'Ulas satu konsep tepat sebelum kamu ',
      clozeAfter: 'konsep itu.',
      choicesAria: 'Pilihan jawaban',
      choices: {
        forget: 'lupa',
        highlight: 'menyorot',
        're-read': 'baca ulang',
      },
      hint: 'Mengingat jawaban tepat sebelum lupa membuatnya bertahan lama.',
    },
    c2: {
      kicker: 'Diagram interaktif',
      question: 'Pilih 2 kebiasaan yang menguatkan ingatan jangka panjang',
      vizTop: 'Kebiasaan belajar',
      svgAria: 'Lima kebiasaan belajar',
      cells: ['Pindai', 'Ingat', 'Jeda', 'Kebut', 'Salin'],
      crit: 'Pilih 2 kebiasaan di atas',
      selected: (n) => `${n} / 2 dipilih`,
      matched: (n) => `${n} / 2 cocok`,
      hint: 'Menguji diri dari ingatan dan memberi jeda mengalahkan membaca pasif.',
    },
    c3: {
      kicker: 'Tantangan interaktif',
      question: 'Atur ulasan dan jeda untuk mencapai minimal 85% ingatan pada hari ke-14',
      day1: 'Hari 1',
      day7: 'Hari 7',
      day14: 'Hari 14',
      recallLabel: 'Ingatan hari 14',
      goalLabel: 'Target 85%',
      reviewsLabel: 'ulasan',
      gapLabel: 'jeda hari',
      decReviewsAria: 'Kurangi ulasan',
      incReviewsAria: 'Tambah ulasan',
      decGapAria: 'Kurangi jeda hari',
      incGapAria: 'Tambah jeda hari',
      output: (reviews, gap, d14) =>
        `${reviews} ulasan dengan jeda ${gap} hari memberi ${d14}% ingatan pada hari ke-14`,
      hint: 'Coba minimal 3 ulasan dengan jeda 3 sampai 5 hari.',
    },
    probes: {
      'c1-highlight': 'Menyorot membuat jawaban tetap terlihat, jadi kamu tidak berlatih mengingatnya.',
      'c1-reread': 'Membaca ulang membangun rasa akrab, bukan kemampuan menarik jawaban dari ingatan.',
      'c2-passive': 'Memindai, mengebut, dan menyalin bersifat pasif. Pilih dua kebiasaan yang melatih ingatan berjeda.',
      'c3-below-goal': 'Belum mencapai 85%. Naikkan ulasan minimal 3 kali dengan jeda 3 sampai 5 hari.',
    },
    gradedDetails: {
      'c1-answer': {
        ok: 'Menarik jawaban dari ingatan tepat sebelum lupa membangun ingatan lebih kuat daripada membaca ulang.',
        no: 'Menarik jawaban dari ingatan tepat sebelum lupa membangun ingatan lebih kuat daripada membaca ulang.',
      },
      'c1-skipped': {
        ok: 'Menarik jawaban dari ingatan tepat sebelum lupa membangun ingatan lebih kuat daripada membaca ulang.',
        no: 'Menarik jawaban dari ingatan tepat sebelum lupa membangun ingatan lebih kuat daripada membaca ulang.',
      },
      'c1-revealed': {
        ok: 'Menarik jawaban dari ingatan tepat sebelum lupa membangun ingatan lebih kuat daripada membaca ulang.',
        no: 'Menarik jawaban dari ingatan tepat sebelum lupa membangun ingatan lebih kuat daripada membaca ulang.',
      },
      'c2-answer': {
        ok: 'Ingat dan Jeda mengalahkan memindai, menyalin, atau mengebut.',
        no: 'Ingat dan Jeda mengalahkan memindai, menyalin, atau mengebut.',
      },
      'c2-skipped': {
        ok: 'Ingat dan Jeda memindahkan konsep ke ingatan jangka panjang.',
        no: 'Ingat dan Jeda memindahkan konsep ke ingatan jangka panjang.',
      },
      'c2-revealed': {
        ok: 'Ingat dan Jeda memindahkan konsep ke ingatan jangka panjang.',
        no: 'Ingat dan Jeda memindahkan konsep ke ingatan jangka panjang.',
      },
      'c3-answer': {
        ok: 'Menyebar 3 ulasan atau lebih dalam dua minggu menjaga ingatan hari ke-14 di atas 85%.',
        no: 'Naikkan ulasan minimal 3 kali dengan jeda 3 sampai 5 hari.',
      },
      'c3-skipped': {
        ok: '3 ulasan dengan jeda 4 hari mencapai 88% ingatan pada hari ke-14.',
        no: '3 ulasan dengan jeda 4 hari mencapai 88% ingatan pada hari ke-14.',
      },
      'c3-revealed': {
        ok: '3 ulasan dengan jeda 4 hari mencapai 88% ingatan pada hari ke-14.',
        no: '3 ulasan dengan jeda 4 hari mencapai 88% ingatan pada hari ke-14.',
      },
    },
    done: {
      heading: 'Pelajaran selesai',
      sub: 'Cara Kerja Memori',
      firstTry: 'Percobaan pertama',
      miniLesson: 'Pelajaran mini',
      remember: 'Ingat',
      recap: 'Setiap kursus memakai pemutar yang sama di dalam satu file HTML luring.',
      explore: 'Jelajahi 7 format',
      replay: 'Main lagi',
    },
  },
}

export function resolveGradedTitle(
  bundle: HeroLocaleBundle,
  feedback: Extract<HeroFeedback, { kind: 'graded' }>,
): string {
  if (feedback.reason.endsWith('-skipped')) return bundle.verdicts.skipped
  if (feedback.reason.endsWith('-revealed')) return bundle.verdicts.answer
  if (feedback.ok) return feedback.withHint ? bundle.verdicts.withHint : bundle.verdicts.right
  return feedback.reason === 'c3-answer' ? bundle.verdicts.keepAdjusting : bundle.verdicts.notQuite
}
