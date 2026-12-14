// UI string registry, locale config normalization, and message formatting
// shared across build/validation scripts and stamped into template.html.

export const RTL_LOCALES = new Set(['ar', 'fa', 'he', 'iw', 'ps', 'sd', 'ug', 'ur', 'yi'])

const BCP47_RE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i
const PLURAL_KEYS = new Set(['zero', 'one', 'two', 'few', 'many', 'other'])
const PLACEHOLDER_RE = /\{([A-Za-z_]\w*)\}/g
const isPlainObj = v => v && typeof v === 'object' && !Array.isArray(v)
const nonEmptyStr = v => typeof v === 'string' && v.trim().length > 0

export function primarySubtag(code) {
  return String(code ?? '').trim().toLowerCase().split('-')[0]
}

export const UI_EN = {
  // 1. Static shell
  'shell.defaultTitle': 'Course',
  'shell.courseNavAria': 'Course navigation',
  'shell.glossary': 'Glossary',
  'shell.closeGlossary': 'Close glossary',
  'shell.searchGlossaryPlaceholder': 'Search terms or definitions...',
  'shell.searchGlossaryAria': 'Search glossary',
  'shell.termDefAria': 'Term definition',
  'shell.closeDialog': 'Close dialog',
  'shell.cancel': 'Cancel',

  // 2. Global controls
  'theme.auto': 'Auto',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.aria': 'Theme: {label}. Switch theme',
  'theme.title': 'Theme: {label}',
  'shortcuts.aria': 'Keyboard shortcuts',
  'shortcuts.tooltip': 'Keyboard shortcuts (?)',
  'copy.copied': 'Copied',
  'copy.copiedSr': 'Copied.',
  'copy.selectToCopy': 'Select to copy',
  'copy.selectToCopySr': 'Select the code and copy it.',
  'copy.codeAria': 'Copy code',
  'copy.copy': 'Copy',
  'glossary.openAria': 'Open glossary',
  'lang.switchTo': 'Language: {current}. Switch to {next}',
  'lang.choose': 'Language: {current}. Choose language',
  'lang.switched': 'Language changed to {label}.',
  'lang.dialogTitle': 'Language',
  'lang.dialogHint': 'Choose a display language. Your progress stays saved.',

  // 3. Dialogs
  'dlg.confirm': 'Confirm',
  'dlg.done': 'Done',
  'shortcuts.title': 'Keyboard shortcuts',
  'shortcuts.descPg': 'Playground shortcuts work anywhere outside text boxes.',
  'shortcuts.descBase': 'Use these keys anywhere outside text fields.',
  'shortcuts.pgRandom': 'New random problem',
  'shortcuts.pgToggleInput': 'Toggle Logic input 1–4',
  'shortcuts.pgVerify': 'Verify circuit',
  'shortcuts.pgUndo': 'Undo circuit edit',
  'shortcuts.pickOption': 'Pick an option or diagram target',
  'shortcuts.checkOrContinue': 'Check answer or continue',
  'shortcuts.reorderItem': 'Reorder or return focused item',
  'shortcuts.flipFlashcard': 'Flip flashcard',
  'shortcuts.rateFlashcard': 'Rate flashcard (Again / Got it)',
  'shortcuts.moveTabs': 'Move between bottom tabs',
  'shortcuts.closeOverlay': 'Close dialog, sidebar, or probe',
  'reset.allAgentConfirm': 'Reset all progress',
  'reset.allTitle': 'Reset all progress?',
  'reset.allDesc': 'Clears every completed lesson, active resume point, review schedule, and flashcard interval on this device.',
  'reset.allConfirm': 'Reset all',
  'reset.lessonAgentConfirm': 'Reset {title}',
  'reset.lessonTitle': 'Reset "{title}"?',
  'reset.lessonDesc': 'Clears completion, resume state, and spaced-repetition intervals for this lesson. Other lessons stay saved.',
  'reset.lessonConfirm': 'Reset lesson',
  'reset.unitAgentConfirm': 'Reset Unit {n}',
  'reset.unitTitle': 'Reset Unit {n}?',
  'reset.unitDesc': {
    one: 'Clears {n} lesson and review intervals in <b>{title}</b>. Other units stay saved.',
    other: 'Clears {n} lessons and review intervals in <b>{title}</b>. Other units stay saved.',
  },
  'reset.unitConfirm': 'Reset unit',
  'reset.srAgentConfirm': 'Reset review schedule',
  'reset.srTitle': 'Reset review schedule?',
  'reset.srDesc': 'Resets spaced-repetition boxes for every quiz question. Completed lessons stay marked done.',
  'reset.srConfirm': 'Reset schedule',
  'reset.fcAgentConfirm': 'Reset flashcard deck',
  'reset.fcTitle': 'Reset flashcard deck?',
  'reset.fcDesc': 'Resets Leitner intervals so every flashcard starts due again. Completed lessons stay marked done.',
  'reset.fcConfirm': 'Reset deck',

  // 4. Glossary UI
  'glossary.countFiltered': {
    one: '{shown} of {n} term',
    other: '{shown} of {n} terms',
  },
  'glossary.countAll': {
    one: '{n} term',
    other: '{n} terms',
  },
  'glossary.empty': 'No matching terms.',
  'glossary.openInSidebar': 'Open in Glossary →',
  'glossary.closeDef': 'Close definition',

  // 5. Home / Map & Backup
  'home.savedOk': 'Progress saves automatically on this device, even mid-lesson.',
  'home.savedWarnWithUrl': 'This viewer blocks saving, so progress lasts only until you close it. <a href="{url}" target="_blank" rel="noopener">Open the course in your browser</a> to save automatically, or copy your progress code below.',
  'home.savedWarnNoUrl': 'This viewer blocks saving, so progress lasts only until you close it. Open the page in a normal browser tab to save automatically, or copy your progress code below.',
  'home.unitCount': { one: '{n} unit', other: '{n} units' },
  'home.lessonCount': { one: '{n} lesson', other: '{n} lessons' },
  'home.courseProgressAria': 'Course progress',
  'home.lessonsDone': '{done} / {total} lessons',
  'home.unitLabSingle': 'Open lab',
  'home.unitLabs': '{n} labs',
  'home.unitHide': 'Hide',
  'home.unitShow': 'Show',
  'home.resetUnit': 'Reset unit',
  'home.unitLabel': 'Unit {n}',
  'home.tagResume': 'Resume',
  'home.tagStart': 'Start',
  'home.lessonDoneAria': '{title} (done)',
  'home.resetLessonAria': 'Reset lesson: {title}',
  'home.resetLessonTitle': 'Reset lesson',
  'home.progressCode': 'Progress code',
  'home.exportHeading': '1. Export code',
  'home.copyCode': 'Copy code',
  'home.exportHint': 'Copy this code to keep your progress or move it to another device.',
  'home.progressCodeAria': 'Your progress code',
  'home.progressCodeCopied': 'Progress code copied.',
  'home.restoreHeading': '2. Restore from another device',
  'home.pastePlaceholder': 'Paste a progress code',
  'home.restoreBtn': 'Restore',
  'home.restoreInvalid': 'That code is not valid.',
  'home.resetProgress': 'Reset progress',
  'home.resumeHeading': 'Continue where you left off',
  'home.cardOf': 'Card {pos} of {total}',

  // 6. Lesson / Review runner, hints, probe & feedback
  'sr.filterAria': 'Review filter',
  'sr.tabDue': 'Due',
  'sr.tabWeak': 'Weak',
  'sr.tabLearned': 'Learned',
  'sr.tabAll': 'All',
  'sr.emptyCaughtUp': 'All caught up',
  'sr.emptyNoDue': 'No reviews due yet',
  'sr.emptyNoWeak': 'No weak questions left',
  'sr.emptyNone': 'No questions here',
  'sr.emptyCaughtUpDesc': {
    one: 'Every completed lesson quiz is scheduled ahead. Next review in {n} day.',
    other: 'Every completed lesson quiz is scheduled ahead. Next review in {n} days.',
  },
  'sr.emptyNoDueDesc': 'Complete a lesson to schedule its quizzes, or practice all quizzes now.',
  'sr.emptyNoWeakDesc': 'Every completed quiz is above Box 0.',
  'sr.emptyNoneDesc': 'Try another filter above or return to the map.',
  'sr.practiceLearned': 'Practice learned quizzes',
  'sr.practiceAll': 'Practice all quizzes',
  'sr.resetSchedule': 'Reset review schedule',
  'sr.boxLabel': 'Box {n}',
  'sr.retryPrefix': 'Try again · ',
  'lesson.kickerLearn': 'New concept',
  'lesson.kickerFill': 'Fill the blank',
  'lesson.kickerQuickCheck': 'Quick check',
  'lesson.kickerRetry': 'Try again',
  'lesson.kickerOrder': 'Put in order',
  'lesson.kickerBlanks': 'Fill the blanks',
  'lesson.kickerType': 'Type the answer',
  'lesson.kickerHotspot': 'Tap the diagram',
  'lesson.kickerChallenge': 'Interactive challenge',
  'lesson.kickerMatch': 'Match the pairs',
  'lesson.choicesAria': 'Answer choices',
  'lesson.yourAnswerAria': 'Your answer',
  'lesson.hint': 'Hint',
  'lesson.noMoreHints': 'No more hints',
  'lesson.skip': 'Skip',
  'lesson.showAnswer': 'Show answer',
  'lesson.continue': 'Continue',
  'lesson.check': 'Check',
  'lesson.gotIt': 'Got it',
  'lesson.retryBadge': 'Retry',
  'lesson.shuffleRemaining': 'Shuffle remaining',
  'lesson.backToMap': 'Back to map',
  'lesson.quitLesson': 'Quit lesson',
  'lesson.prevCard': 'Previous card',
  'lesson.reviewProgressAria': 'Review progress',
  'lesson.lessonProgressAria': 'Lesson progress',
  'lesson.hotspotExpect': {
    one: 'Tap {n} part in the diagram.',
    other: 'Tap {n} parts in the diagram.',
  },
  'lesson.hotspotSelected': '{label} selected.',
  'lesson.hotspotRemoved': '{label} removed.',
  'lesson.challengeExpectMachine': 'Trigger the events to reach the target state.',
  'lesson.challengeExpectParam': 'Adjust the controls to match the goal.',
  'lesson.orderHelp': 'Arrow keys move a placed item; Enter sends it back.',
  'lesson.orderEmpty': 'Tap or drag the items below into order',
  'lesson.orderStepAria': 'Step {pos}: {label}',
  'lesson.orderMoveEarlier': 'Move {label} earlier',
  'lesson.orderMoveLater': 'Move {label} later',
  'lesson.orderRemove': 'Remove {label}',
  'lesson.orderReturned': '{label} returned to items.',
  'lesson.orderMoved': 'Moved to step {pos} of {total}.',
  'lesson.orderPlaced': 'Placed at step {pos} of {total}.',
  'lesson.blanksExpectExact': 'Fill all {count} blanks; each chip fits one. Every chip is used. Tap a filled blank to send its chip back.',
  'lesson.blanksExpectSpare': {
    one: 'Fill all {count} blanks; each chip fits one. {n} chip is spare. Tap a filled blank to send its chip back.',
    other: 'Fill all {count} blanks; each chip fits one. {n} chips are spare. Tap a filled blank to send its chip back.',
  },
  'lesson.blanksSlotEmptySelected': 'Blank {pos}, empty, selected',
  'lesson.blanksSlotEmptyTap': 'Blank {pos}, empty, tap to target',
  'lesson.blanksSlotFilledHint': 'Blank {pos}: {value} (from a hint)',
  'lesson.blanksSlotFilledTap': 'Blank {pos}: {value}, tap to remove',
  'lesson.blanksPlaced': '{value} in blank {pos}.',
  'lesson.blanksSelected': 'Blank {pos} selected.',
  'lesson.blanksReturned': '{value} back in the bank.',
  'lesson.matchExpectExact': 'Tap a card on one side, then its match on the other. Tap a paired card to unpair it.',
  'lesson.matchExpectSpare': {
    one: 'Match all {count} items; {n} item on the other side is spare. Tap a paired card to unpair it.',
    other: 'Match all {count} items; {n} items on the other side are spare. Tap a paired card to unpair it.',
  },
  'lesson.matchLeftColAria': 'Left cards',
  'lesson.matchRightColAria': 'Right cards',
  'lesson.matchPicked': '{label} selected. Choose its match on the other side.',
  'lesson.matchPaired': 'Paired {left} with {right} (pair {n}).',
  'lesson.matchUnpaired': 'Unpaired {label}.',
  'lesson.matchItemPairedAria': '{label}, paired with {partner}, pair {n}',
  'lesson.matchItemLockedAria': '{label}, matched with {partner} (from a hint)',
  'lesson.expectShell': 'One command.',
  'lesson.expectCode': 'One line of code.',
  'lesson.expectShort': 'A short answer.',
  'lesson.expectRuleShell': '{what} Spacing and a leading <code>$</code> are ignored; capitals count.',
  'lesson.expectRuleOther': '{what} Spacing is ignored; capitals count.',
  'lesson.hintStartsWith': 'It starts with <code>{prefix}</code>…',
  'lesson.hintRuledOut': 'Ruled out by a hint',
  'lesson.hintSetParam': 'Hint set <code>{label}</code> to <code>{value}</code>.',
  'lesson.hintTriggered': 'Hint triggered <code>{label}</code>.',
  'lesson.probePickAnother': 'Pick another choice',
  'lesson.probeEditAnswer': 'Edit answer to retry',
  'lesson.probeAdjustAnswer': 'Adjust answer to retry',
  'lesson.probeNoteChoice': 'Try another option or reveal',
  'lesson.probeNoteOther': 'Adjust answer or reveal',
  'lesson.probeHeading': 'Think again',
  'lesson.probeDismissAria': 'Dismiss hint',
  'lesson.verdictSecondTry': 'Right on the second try',
  'lesson.verdictWithHint': 'Right, with a hint',
  'lesson.verdictNice': 'Nice!',
  'lesson.verdictSkipped': 'Skipped',
  'lesson.verdictNotQuite': 'Not quite',
  'lesson.revealAnswer': 'Answer:',
  'lesson.revealCorrectFill': 'Correct fill:',
  'lesson.revealCorrectOrder': 'Correct order:',
  'lesson.revealCorrectMatches': 'Correct matches:',
  'lesson.revisitReviewNote': 'A card you went back to: this answer does not change your schedule.',
  'lesson.revisitLessonNote': 'A card you went back to: this answer does not change your score.',
  'lesson.srNextReview': {
    one: 'Next review in {n} day (Box {box}).',
    other: 'Next review in {n} days (Box {box}).',
  },
  'lesson.srResetBox': 'Reset to Box 0 for review.',
  'lesson.srResetBoxAgain': 'Reset to Box 0 for review. You will see this one again at the end.',
  'lesson.seeAgainNote': 'You will see this one again at the end.',
  'lesson.repeatLesson': 'Repeat lesson: {title}',
  'lesson.courseComplete': 'Course complete',
  'lesson.lessonComplete': 'Lesson complete',
  'lesson.allLessonsFinished': {
    one: 'All {n} lesson finished · {title}',
    other: 'All {n} lessons finished · {title}',
  },
  'lesson.nextLessonCta': 'Next: {title}',
  'lesson.firstTry': 'First try',
  'lesson.courseTile': 'Course',
  'lesson.remember': 'Remember',
  'sr.completeHeading': 'Review complete',
  'sr.reviewedCount': {
    one: '{n} question reviewed',
    other: '{n} questions reviewed',
  },
  'sr.dueNow': 'Due now',
  'sr.lessonsToRevisit': 'Lessons to revisit',
  'sr.repeatShort': 'Repeat: {title}',
  'sr.practiceAgain': 'Practice again',

  // 7. Interactive visuals
  'viz.pauseSteps': 'Pause steps',
  'viz.replaySteps': 'Replay steps',
  'viz.playSteps': 'Play steps',
  'viz.replayAnimAria': 'Replay animation',
  'viz.replay': 'Replay',
  'viz.prev': 'Prev',
  'viz.next': 'Next',
  'viz.stepAria': 'Step {n}',
  'viz.inspectHint': 'Tap a highlighted part to inspect it.',
  'viz.interactiveVisualAria': 'Interactive visual',
  'viz.toggleOn': 'on',
  'viz.toggleOff': 'off',
  'viz.decreaseAria': 'Decrease {label}',
  'viz.increaseAria': 'Increase {label}',
  'viz.stateMachineAria': 'State machine diagram',
  'viz.reset': 'Reset',
  'viz.resetView': 'Reset view',
  'viz.tourAuto': 'Auto · {n} / {total}',
  'viz.tourPaused': 'Paused · {n} / {total}',
  'viz.tourManual': 'Your controls',
  'viz.tourPlay': 'Play guided tour',
  'viz.tourPause': 'Pause guided tour',
  'viz.tourManualNote': 'Adjust any control below, or resume the guided tour.',
  'viz.machineStep': 'step {n}',
  'viz.machineBlockedAria': '{event} (blocked in {state}; tap to inspect)',
  'viz.machineBlockedTitle': 'Blocked in {state}; tap to inspect',
  'viz.machineNoEffect': '<code>{event}</code> has no effect in <b>{state}</b>.',
  'viz.machineMoved': 'Moved to <b>{state}</b>.',
  'viz.machineStarted': 'Started in <b>{state}</b>.',
  'viz.arithDiagramAria': 'Stacked arithmetic diagram',
  'viz.widgetError': 'Interactive visual error: {message}',

  // 8. Playgrounds
  'pg.gateHint.AND': 'AND: outputs 1 only when both inputs are 1',
  'pg.gateHint.OR': 'OR: outputs 1 when at least one input is 1',
  'pg.gateHint.NOT': 'NOT: flips 0 to 1 and 1 to 0',
  'pg.gateHint.NAND': 'NAND: outputs 0 only when both inputs are 1',
  'pg.gateHint.NOR': 'NOR: outputs 1 only when both inputs are 0',
  'pg.gateHint.XOR': 'XOR: outputs 1 when inputs differ',
  'pg.gateHint.XNOR': 'XNOR: outputs 1 when inputs match',
  'pg.gateHint.BUF': 'BUF: passes the input bit through unchanged',
  'pg.kind.arithmetic': 'Arithmetic',
  'pg.kind.logic': 'Logic',
  'pg.kind.formula': 'Formula',
  'pg.kind.custom': 'Sandbox',
  'pg.kindLab': '{kind} lab',
  'pg.baseLabel': 'Base {base}',
  'pg.solvedAria': 'Solved',
  'pg.presetsAria': 'Presets',
  'pg.random': 'Random',
  'pg.workedSolutionTitle': 'Worked solution',
  'pg.arith.place0': 'ones',
  'pg.arith.place1': 'tens',
  'pg.arith.place2': 'hundreds',
  'pg.arith.place3': 'thousands',
  'pg.arith.place4': 'ten-thousands',
  'pg.arith.place5': 'hundred-thousands',
  'pg.arith.place6': 'millions',
  'pg.arith.place10Pow': '10^{col} place',
  'pg.arith.placeBit': 'bit {col} (2^{col})',
  'pg.arith.placeCol': 'column {col} ({base}^{col})',
  'pg.arith.enterTitle': 'Enter an answer',
  'pg.arith.enterDetail': 'Type your result before checking.',
  'pg.arith.negDisabledTitle': 'Negative answers disabled',
  'pg.arith.negDisabledDetail': 'Check the digits or set the top number at least as large as the bottom.',
  'pg.arith.invalidDigitsTitle': 'Invalid base-{base} digits',
  'pg.arith.invalidDigitsDetail': 'Use valid base-{base} digits only.',
  'pg.arith.correctTitle': 'Correct!',
  'pg.arith.inBase10': ' (<code>{val}</code> in base 10)',
  'pg.arith.signTitle': 'Check the sign',
  'pg.arith.signDetail': 'The digits match, but <code>{a} − {b}</code> is {sign}.',
  'pg.arith.negative': 'negative',
  'pg.arith.positive': 'positive',
  'pg.arith.missedCarryTitle': 'Missed carry',
  'pg.arith.missedCarryDetail': 'Check the {place} column: add the carry <code>{carry}</code> from the previous column.',
  'pg.arith.rolloverTitle': 'Check rollover & carry',
  'pg.arith.rolloverDetail': 'In the {place} column, <code>{expr}</code> reaches <code>{base}</code> or more: write <code>{digit}</code> and carry left.',
  'pg.arith.missedBorrowTitle': 'Missed borrow',
  'pg.arith.missedBorrowDetail': 'Check the {place} column: top digit is smaller, so borrow <code>1</code> from the left column first.',
  'pg.arith.updateBorrowTitle': 'Update borrowed column',
  'pg.arith.updateBorrowDetail': 'Check the {place} column: remember it lent <code>1</code> to the column on its right.',
  'pg.arith.mismatchDetail': 'Mismatch starts at the {place} column from the right.',
  'pg.arith.doubleCheckDetail': 'Double-check each column from right to left.',
  'pg.arith.diagramAria': 'Stacked arithmetic playground',
  'pg.arith.baseAria': 'Number base',
  'pg.arith.allowedDigitsAria': 'Allowed digits',
  'pg.arith.firstNumAria': 'First number',
  'pg.arith.operatorAria': 'Operator',
  'pg.arith.secondNumAria': 'Second number',
  'pg.arith.answerPlaceholder': 'Base-{base} answer',
  'pg.arith.base10Ref': 'Base 10: {a} {op} {b}',
  'pg.arith.negativeLabel': '(negative)',
  'pg.arith.subRuleSvg': 'For subtraction, set top >= bottom',
  'pg.arith.enterDigitsSvg': 'Enter valid base-{base} digits (1–{max} digits)',
  'pg.arith.swapBtn': 'Swap {b} and {a}',
  'pg.arith.nextRandom': 'Next random',
  'pg.arith.showWorked': 'Show worked solution',
  'pg.arith.stepRightLeft': 'Step right → left',
  'pg.arith.prevStep': 'Prev step',
  'pg.arith.stepCounter': 'Step {pos}/{total}',
  'pg.arith.nextStep': 'Next step',
  'pg.arith.showAll': 'Show all',
  'pg.arith.invalidInputTitle': 'Invalid base-{base} input',
  'pg.arith.invalidInputDetail': 'Both operands need 1–{max} valid base-{base} digits.',
  'pg.arith.keepTopTitle': 'Keep top >= bottom',
  'pg.arith.keepTopDetail': 'Increase the top number or swap operands for non-negative subtraction.',
  'pg.logic.unwired': 'unwired',
  'pg.logic.unwiredOpt': 'Unwired',
  'pg.logic.limitGates': 'Uses {used} gates; limit is {max}.',
  'pg.logic.gateNotAllowed': 'Gate {id} ({type}) is not allowed; use {allowed}.',
  'pg.logic.diagramAria': 'Logic diagram with {inputs}, {gates}, and {outputs}',
  'pg.logic.inputCount': { one: '{n} input', other: '{n} inputs' },
  'pg.logic.gateCount': { one: '{n} gate', other: '{n} gates' },
  'pg.logic.outputCount': { one: '{n} output', other: '{n} outputs' },
  'pg.logic.toggleInputAria': 'Toggle input {pin} (currently {val})',
  'pg.logic.selectGateAria': 'Select gate {id} ({type}), output {val}',
  'pg.logic.wireOutputAria': 'Wire output {out} (currently {val})',
  'pg.logic.goalsAria': 'Circuit goals',
  'pg.logic.freeBuild': 'Free build',
  'pg.logic.playgroundAria': 'Logic gate playground',
  'pg.logic.workspaceAria': 'Circuit workspace',
  'pg.logic.wireGates': 'Wire gates',
  'pg.logic.truthTable': 'Truth table',
  'pg.logic.wideHint': 'Circuit + Truth table',
  'pg.logic.freeBuildNote': 'Free build mode: add gates, connect inputs and outputs, and inspect the truth table.',
  'pg.logic.undoTitle': 'Undo last edit (⌘Z)',
  'pg.logic.undo': 'Undo',
  'pg.logic.clear': 'Clear',
  'pg.logic.verify': 'Verify',
  'pg.logic.clearedTitle': 'Circuit cleared',
  'pg.logic.clearedDetail': 'Add a gate below or restore your previous circuit.',
  'pg.logic.constraintTitle': 'Constraint not met',
  'pg.logic.incompleteTitle': 'Circuit incomplete',
  'pg.logic.incompleteDetail': 'Connect every gate input and wire the target output before verifying.',
  'pg.logic.verifiedTitle': 'Verified ({passed}/{total} rows)',
  'pg.logic.verifiedDetail': 'Matches <b>{label}</b> across all input combinations.',
  'pg.logic.partialTitle': '{passed} of {total} rows match',
  'pg.logic.partialDetail': 'Fails at {cond}: expected {want}, got {got}.',
  'pg.logic.stepAddGate': '1. Add gate',
  'pg.logic.goalLimitSuffix': ' · goal limit',
  'pg.logic.gateDisallowedHint': '{gate}: not allowed in this goal',
  'pg.logic.selectLabel': 'Select',
  'pg.logic.noGatesHint': 'No gates placed yet. Add a gate above or wire an input directly to an output below.',
  'pg.logic.stepEditGate': '2. Edit gate <b>{id}</b>',
  'pg.logic.gateTypeAria': 'Gate type for {id}',
  'pg.logic.in1': 'In 1',
  'pg.logic.in2': 'In 2',
  'pg.logic.gateInputAria': '{id} input {n}',
  'pg.logic.remove': 'Remove',
  'pg.logic.stepWireOutputs': '3. Wire outputs',
  'pg.logic.outputSourceAria': 'Source for output {out}',
  'pg.logic.testFailingCase': 'Test failing case',
  'pg.logic.nextGoal': 'Next goal: {label} →',
  'pg.logic.thGoal': 'Goal',
  'pg.logic.thMatch': 'Match',
  'pg.logic.mismatch': 'Mismatch',
  'pg.logic.ttMatchMeta': '{passed}/{total} match',
  'pg.logic.ttGotExpected': ' · got (expected)',
  'pg.logic.ttRowHint': 'Tap or press Enter on any row to test those inputs',
  'pg.logic.jumpMismatch': 'Jump to mismatch (#{n})',
  'pg.formula.wholeNumber': 'Whole number',
  'pg.formula.exactText': 'Exact text',
  'pg.formula.withinTol': 'Within ±{tol}{suffix}',
  'pg.formula.percent': 'Percent (%)',
  'pg.formula.number': 'Number',
  'pg.formula.showWorkedSteps': 'Show worked steps',
  'pg.formula.tryAnother': 'Try another',
  'pg.formula.answerDetail': 'Answer: <code>{val}</code>{unit}.',
  'pg.formula.toggleOn': 'On',
  'pg.formula.toggleOff': 'Off',
  'pg.formula.customProblem': 'Custom problem',
  'pg.formula.answerLabel': 'Answer',
  'pg.formula.answerPlaceholder': 'Your answer',
  'pg.formula.enterDetail': 'Type your answer before checking.',
  'pg.formula.matchesDetail': 'Matches <code>{val}</code>{unit}.',
  'pg.formula.wrongTextDetail': 'Check your calculation and try again, or reveal the worked steps.',
  'pg.formula.enterNumberTitle': 'Enter a number',
  'pg.formula.enterNumberDetail': 'Provide a numeric value.',
  'pg.formula.wrongNumDetail': 'Re-check the formula steps or reveal the worked solution.',
  'pg.custom.aria': 'Interactive playground',
  'pg.custom.expected': 'Expected:',
  'pg.custom.verified': 'Verified',
  'pg.custom.error': 'Playground error: {message}',
  'pg.custom.reloadLab': 'Reload lab',
  'pg.labsAria': 'Playground labs',
  'pg.labOfAria': 'Lab {pos} of {total}',
  'pg.labCounter': 'Lab {pos} / {total}',
  'pg.title': 'Playground',

  // 9. Flashcards
  'fc.masteryAria': 'Mastery box {box} of 5',
  'fc.boxOf5Title': 'Box {box} of 5',
  'fc.deckFilterAria': 'Deck filter',
  'fc.progressAria': 'Flashcards progress',
  'fc.emptyNone': 'No flashcards here',
  'fc.emptyCaughtUpDesc': {
    one: 'Every card is scheduled ahead. Next review in {n} day.',
    other: 'Every card is scheduled ahead. Next review in {n} days.',
  },
  'fc.practiceAll': 'Practice all cards',
  'fc.resetDeck': 'Reset deck',
  'fc.completeHeading': 'Deck complete',
  'fc.reviewedCount': {
    one: '{n} card reviewed',
    other: '{n} cards reviewed',
  },
  'fc.mastered': 'Mastered',
  'fc.practiceAllAgain': 'Practice all again',
  'fc.again': 'Again',
  'fc.thisSession': 'This session',
  'fc.nextDays': 'Next: {days}d',
  'fc.cardAria': 'Flashcard: {front}. Tap or press Space to flip.',
  'fc.tapToFlip': 'Tap <span class="kbd-hint">or press <kbd class="kbd kbd-cue">Space</kbd> </span>to flip',
  'fc.answerHeading': 'Answer',
  'fc.rateBelow': 'Rate recall below',

  // 10. Bottom navigation & empty views
  'nav.learn': 'Learn',
  'nav.review': 'Review Quiz',
  'nav.flashcards': 'Flashcards',
  'nav.playground': 'Playground',
  'nav.dueBadgeAria': '{n} due',
  'nav.noneInCourse': 'none in this course',
  'empty.openInline': 'Open →',
  'empty.inlineLabsHeading': 'Interactive labs inside lessons',
  'empty.inlineLabsDesc': 'This course weaves interactive sandboxes directly into its lessons.',
  'empty.continueLesson': 'Continue: {title}',
  'empty.backToLearn': 'Back to Learn',
  'empty.reviewHeading': 'No review quizzes in this course',
  'empty.reviewDesc': 'This course has read-only cards and no quiz questions to schedule.',
  'empty.flashcardsHeading': 'No flashcards in this course',
  'empty.flashcardsDesc': 'Add flashcards or glossary terms to build a spaced-repetition deck.',
  'empty.playgroundHeading': 'No playgrounds in this course',
  'empty.playgroundDesc': 'This course does not include standalone interactive labs.',
}

export const UI_ID = {
  // 1. Static shell
  'shell.defaultTitle': 'Kursus',
  'shell.courseNavAria': 'Navigasi kursus',
  'shell.glossary': 'Glosarium',
  'shell.closeGlossary': 'Tutup glosarium',
  'shell.searchGlossaryPlaceholder': 'Cari istilah atau definisi...',
  'shell.searchGlossaryAria': 'Cari glosarium',
  'shell.termDefAria': 'Definisi istilah',
  'shell.closeDialog': 'Tutup dialog',
  'shell.cancel': 'Batal',

  // 2. Global controls
  'theme.auto': 'Otomatis',
  'theme.light': 'Terang',
  'theme.dark': 'Gelap',
  'theme.aria': 'Tema: {label}. Ganti tema',
  'theme.title': 'Tema: {label}',
  'shortcuts.aria': 'Pintasan papan ketik',
  'shortcuts.tooltip': 'Pintasan papan ketik (?)',
  'copy.copied': 'Disalin',
  'copy.copiedSr': 'Disalin.',
  'copy.selectToCopy': 'Pilih untuk menyalin',
  'copy.selectToCopySr': 'Pilih kode lalu salin.',
  'copy.codeAria': 'Salin kode',
  'copy.copy': 'Salin',
  'glossary.openAria': 'Buka glosarium',
  'lang.switchTo': 'Bahasa: {current}. Ganti ke {next}',
  'lang.choose': 'Bahasa: {current}. Pilih bahasa',
  'lang.switched': 'Bahasa diganti ke {label}.',
  'lang.dialogTitle': 'Bahasa',
  'lang.dialogHint': 'Pilih bahasa tampilan. Progres Anda tetap tersimpan.',

  // 3. Dialogs
  'dlg.confirm': 'Konfirmasi',
  'dlg.done': 'Selesai',
  'shortcuts.title': 'Pintasan papan ketik',
  'shortcuts.descPg': 'Pintasan lab berfungsi di mana saja di luar kolom teks.',
  'shortcuts.descBase': 'Gunakan tombol ini di mana saja di luar kolom teks.',
  'shortcuts.pgRandom': 'Soal acak baru',
  'shortcuts.pgToggleInput': 'Ubah input Logika 1–4',
  'shortcuts.pgVerify': 'Verifikasi rangkaian',
  'shortcuts.pgUndo': 'Urungkan edit rangkaian',
  'shortcuts.pickOption': 'Pilih opsi atau bagian diagram',
  'shortcuts.checkOrContinue': 'Periksa jawaban atau lanjut',
  'shortcuts.reorderItem': 'Geser atau kembalikan item aktif',
  'shortcuts.flipFlashcard': 'Balik kartu kilas',
  'shortcuts.rateFlashcard': 'Nilai kartu kilas (Ulangi / Paham)',
  'shortcuts.moveTabs': 'Pindah antar tab bawah',
  'shortcuts.closeOverlay': 'Tutup dialog, bilah sisi, atau petunjuk',
  'reset.allAgentConfirm': 'Atur ulang semua progres',
  'reset.allTitle': 'Atur ulang semua progres?',
  'reset.allDesc': 'Menghapus semua pelajaran selesai, titik lanjutkan, jadwal ulasan, dan interval kartu kilas di perangkat ini.',
  'reset.allConfirm': 'Atur ulang semua',
  'reset.lessonAgentConfirm': 'Atur ulang {title}',
  'reset.lessonTitle': 'Atur ulang "{title}"?',
  'reset.lessonDesc': 'Menghapus status selesai, titik lanjutkan, dan jadwal ulasan pelajaran ini. Pelajaran lain tetap tersimpan.',
  'reset.lessonConfirm': 'Atur ulang pelajaran',
  'reset.unitAgentConfirm': 'Atur ulang Unit {n}',
  'reset.unitTitle': 'Atur ulang Unit {n}?',
  'reset.unitDesc': {
    other: 'Menghapus {n} pelajaran dan jadwal ulasan di <b>{title}</b>. Unit lain tetap tersimpan.',
  },
  'reset.unitConfirm': 'Atur ulang unit',
  'reset.srAgentConfirm': 'Atur ulang jadwal ulasan',
  'reset.srTitle': 'Atur ulang jadwal ulasan?',
  'reset.srDesc': 'Mengatur ulang kotak pengulangan berjarak untuk semua soal kuis. Pelajaran yang sudah selesai tetap ditandai selesai.',
  'reset.srConfirm': 'Atur ulang jadwal',
  'reset.fcAgentConfirm': 'Atur ulang dek kartu kilas',
  'reset.fcTitle': 'Atur ulang dek kartu kilas?',
  'reset.fcDesc': 'Mengatur ulang interval Leitner agar semua kartu kilas kembali jatuh tempo. Pelajaran selesai tetap ditandai selesai.',
  'reset.fcConfirm': 'Atur ulang dek',

  // 4. Glossary UI
  'glossary.countFiltered': {
    other: '{shown} dari {n} istilah',
  },
  'glossary.countAll': {
    other: '{n} istilah',
  },
  'glossary.empty': 'Tidak ada istilah yang cocok.',
  'glossary.openInSidebar': 'Buka di Glosarium →',
  'glossary.closeDef': 'Tutup definisi',

  // 5. Home / Map & Backup
  'home.savedOk': 'Progres tersimpan otomatis di perangkat ini, termasuk di tengah pelajaran.',
  'home.savedWarnWithUrl': 'Penampil ini memblokir penyimpanan, jadi progres hanya bertahan sampai Anda menutupnya. <a href="{url}" target="_blank" rel="noopener">Buka kursus di peramban Anda</a> agar tersimpan otomatis, atau salin kode progres di bawah.',
  'home.savedWarnNoUrl': 'Penampil ini memblokir penyimpanan, jadi progres hanya bertahan sampai Anda menutupnya. Buka halaman ini di tab peramban biasa agar tersimpan otomatis, atau salin kode progres di bawah.',
  'home.unitCount': { other: '{n} unit' },
  'home.lessonCount': { other: '{n} pelajaran' },
  'home.courseProgressAria': 'Progres kursus',
  'home.lessonsDone': '{done} / {total} pelajaran',
  'home.unitLabSingle': 'Buka lab',
  'home.unitLabs': '{n} lab',
  'home.unitHide': 'Sembunyikan',
  'home.unitShow': 'Tampilkan',
  'home.resetUnit': 'Atur ulang unit',
  'home.unitLabel': 'Unit {n}',
  'home.tagResume': 'Lanjutkan',
  'home.tagStart': 'Mulai',
  'home.lessonDoneAria': '{title} (selesai)',
  'home.resetLessonAria': 'Atur ulang pelajaran: {title}',
  'home.resetLessonTitle': 'Atur ulang pelajaran',
  'home.progressCode': 'Kode progres',
  'home.exportHeading': '1. Ekspor kode',
  'home.copyCode': 'Salin kode',
  'home.exportHint': 'Salin kode ini untuk mencadangkan progres atau memindahkannya ke perangkat lain.',
  'home.progressCodeAria': 'Kode progres Anda',
  'home.progressCodeCopied': 'Kode progres disalin.',
  'home.restoreHeading': '2. Pulihkan dari perangkat lain',
  'home.pastePlaceholder': 'Tempel kode progres',
  'home.restoreBtn': 'Pulihkan',
  'home.restoreInvalid': 'Kode tersebut tidak valid.',
  'home.resetProgress': 'Atur ulang progres',
  'home.resumeHeading': 'Lanjutkan dari bagian terakhir',
  'home.cardOf': 'Kartu {pos} dari {total}',

  // 6. Lesson / Review runner, hints, probe & feedback
  'sr.filterAria': 'Filter ulasan',
  'sr.tabDue': 'Jatuh tempo',
  'sr.tabWeak': 'Lemah',
  'sr.tabLearned': 'Dipelajari',
  'sr.tabAll': 'Semua',
  'sr.emptyCaughtUp': 'Semua sudah diulas',
  'sr.emptyNoDue': 'Belum ada ulasan jatuh tempo',
  'sr.emptyNoWeak': 'Tidak ada soal lemah tersisa',
  'sr.emptyNone': 'Tidak ada soal di sini',
  'sr.emptyCaughtUpDesc': {
    other: 'Semua kuis dari pelajaran yang selesai sudah terjadwal. Ulasan berikutnya dalam {n} hari.',
  },
  'sr.emptyNoDueDesc': 'Selesaikan satu pelajaran untuk menjadwalkan kuisnya, atau latih semua kuis sekarang.',
  'sr.emptyNoWeakDesc': 'Semua kuis yang selesai sudah berada di atas Kotak 0.',
  'sr.emptyNoneDesc': 'Coba filter lain di atas atau kembali ke peta kursus.',
  'sr.practiceLearned': 'Latih kuis yang sudah dipelajari',
  'sr.practiceAll': 'Latih semua kuis',
  'sr.resetSchedule': 'Atur ulang jadwal ulasan',
  'sr.boxLabel': 'Kotak {n}',
  'sr.retryPrefix': 'Coba lagi · ',
  'lesson.kickerLearn': 'Konsep baru',
  'lesson.kickerFill': 'Isi bagian kosong',
  'lesson.kickerQuickCheck': 'Cek cepat',
  'lesson.kickerRetry': 'Coba lagi',
  'lesson.kickerOrder': 'Susun urutan',
  'lesson.kickerBlanks': 'Lengkapi bagian kosong',
  'lesson.kickerType': 'Ketik jawaban',
  'lesson.kickerHotspot': 'Ketuk diagram',
  'lesson.kickerChallenge': 'Tantangan interaktif',
  'lesson.kickerMatch': 'Pasangkan kartu',
  'lesson.choicesAria': 'Pilihan jawaban',
  'lesson.yourAnswerAria': 'Jawaban Anda',
  'lesson.hint': 'Petunjuk',
  'lesson.noMoreHints': 'Petunjuk habis',
  'lesson.skip': 'Lewati',
  'lesson.showAnswer': 'Lihat jawaban',
  'lesson.continue': 'Lanjut',
  'lesson.check': 'Periksa',
  'lesson.gotIt': 'Paham',
  'lesson.retryBadge': 'Ulang',
  'lesson.shuffleRemaining': 'Acak sisa soal',
  'lesson.backToMap': 'Kembali ke peta',
  'lesson.quitLesson': 'Keluar dari pelajaran',
  'lesson.prevCard': 'Kartu sebelumnya',
  'lesson.reviewProgressAria': 'Progres ulasan',
  'lesson.lessonProgressAria': 'Progres pelajaran',
  'lesson.hotspotExpect': {
    other: 'Ketuk {n} bagian pada diagram.',
  },
  'lesson.hotspotSelected': '{label} dipilih.',
  'lesson.hotspotRemoved': '{label} dibatalkan.',
  'lesson.challengeExpectMachine': 'Picu peristiwa untuk mencapai status tujuan.',
  'lesson.challengeExpectParam': 'Sesuaikan kontrol hingga sesuai dengan tujuan.',
  'lesson.orderHelp': 'Tombol panah memindahkan item terpasang; Enter mengembalikannya.',
  'lesson.orderEmpty': 'Ketuk atau seret item di bawah sesuai urutan',
  'lesson.orderStepAria': 'Langkah {pos}: {label}',
  'lesson.orderMoveEarlier': 'Pindahkan {label} ke atas',
  'lesson.orderMoveLater': 'Pindahkan {label} ke bawah',
  'lesson.orderRemove': 'Hapus {label}',
  'lesson.orderReturned': '{label} dikembalikan ke daftar.',
  'lesson.orderMoved': 'Dipindah ke langkah {pos} dari {total}.',
  'lesson.orderPlaced': 'Ditempatkan di langkah {pos} dari {total}.',
  'lesson.blanksExpectExact': 'Isi semua {count} bagian kosong; setiap keping masuk ke satu kotak. Semua keping dipakai. Ketuk kotak terisi untuk mengembalikan kepingnya.',
  'lesson.blanksExpectSpare': {
    other: 'Isi semua {count} bagian kosong; setiap keping masuk ke satu kotak. Ada {n} keping pengecoh. Ketuk kotak terisi untuk mengembalikan kepingnya.',
  },
  'lesson.blanksSlotEmptySelected': 'Bagian kosong {pos}, belum terisi, aktif',
  'lesson.blanksSlotEmptyTap': 'Bagian kosong {pos}, belum terisi, ketuk untuk memilih',
  'lesson.blanksSlotFilledHint': 'Bagian kosong {pos}: {value} (dari petunjuk)',
  'lesson.blanksSlotFilledTap': 'Bagian kosong {pos}: {value}, ketuk untuk melepas',
  'lesson.blanksPlaced': '{value} di bagian kosong {pos}.',
  'lesson.blanksSelected': 'Bagian kosong {pos} dipilih.',
  'lesson.blanksReturned': '{value} dikembalikan ke pilihan.',
  'lesson.matchExpectExact': 'Ketuk kartu di satu sisi, lalu ketuk pasangannya di sisi lain. Ketuk kartu terpasang untuk melepasnya.',
  'lesson.matchExpectSpare': {
    other: 'Pasangkan semua {count} item; ada {n} item pengecoh di sisi lain. Ketuk kartu terpasang untuk melepasnya.',
  },
  'lesson.matchLeftColAria': 'Kartu kiri',
  'lesson.matchRightColAria': 'Kartu kanan',
  'lesson.matchPicked': '{label} dipilih. Pilih pasangannya di sisi lain.',
  'lesson.matchPaired': 'Dipasangkan {left} dengan {right} (pasangan {n}).',
  'lesson.matchUnpaired': 'Pasangan {label} dilepas.',
  'lesson.matchItemPairedAria': '{label}, dipasangkan dengan {partner}, pasangan {n}',
  'lesson.matchItemLockedAria': '{label}, dipasangkan dengan {partner} (dari petunjuk)',
  'lesson.expectShell': 'Satu perintah.',
  'lesson.expectCode': 'Satu baris kode.',
  'lesson.expectShort': 'Jawaban singkat.',
  'lesson.expectRuleShell': '{what} Spasi dan awalan <code>$</code> diabaikan; huruf besar-kecil berpengaruh.',
  'lesson.expectRuleOther': '{what} Spasi diabaikan; huruf besar-kecil berpengaruh.',
  'lesson.hintStartsWith': 'Dimulai dengan <code>{prefix}</code>…',
  'lesson.hintRuledOut': 'Dieliminasi oleh petunjuk',
  'lesson.hintSetParam': 'Petunjuk mengatur <code>{label}</code> ke <code>{value}</code>.',
  'lesson.hintTriggered': 'Petunjuk memicu <code>{label}</code>.',
  'lesson.probePickAnother': 'Pilih jawaban lain',
  'lesson.probeEditAnswer': 'Ubah jawaban untuk mencoba lagi',
  'lesson.probeAdjustAnswer': 'Sesuaikan jawaban untuk mencoba lagi',
  'lesson.probeNoteChoice': 'Coba opsi lain atau lihat jawaban',
  'lesson.probeNoteOther': 'Sesuaikan jawaban atau lihat jawaban',
  'lesson.probeHeading': 'Coba pikirkan lagi',
  'lesson.probeDismissAria': 'Tutup petunjuk',
  'lesson.verdictSecondTry': 'Benar di percobaan kedua',
  'lesson.verdictWithHint': 'Benar, dengan petunjuk',
  'lesson.verdictNice': 'Tepat!',
  'lesson.verdictSkipped': 'Dilewati',
  'lesson.verdictNotQuite': 'Belum tepat',
  'lesson.revealAnswer': 'Jawaban:',
  'lesson.revealCorrectFill': 'Isian yang benar:',
  'lesson.revealCorrectOrder': 'Urutan yang benar:',
  'lesson.revealCorrectMatches': 'Pasangan yang benar:',
  'lesson.revisitReviewNote': 'Kartu ini Anda buka kembali: jawaban ini tidak mengubah jadwal ulasan.',
  'lesson.revisitLessonNote': 'Kartu ini Anda buka kembali: jawaban ini tidak mengubah skor.',
  'lesson.srNextReview': {
    other: 'Ulasan berikutnya dalam {n} hari (Kotak {box}).',
  },
  'lesson.srResetBox': 'Diatur ulang ke Kotak 0 untuk diulas.',
  'lesson.srResetBoxAgain': 'Diatur ulang ke Kotak 0 untuk diulas. Soal ini akan muncul lagi di akhir.',
  'lesson.seeAgainNote': 'Soal ini akan muncul lagi di akhir.',
  'lesson.repeatLesson': 'Ulangi pelajaran: {title}',
  'lesson.courseComplete': 'Kursus selesai',
  'lesson.lessonComplete': 'Pelajaran selesai',
  'lesson.allLessonsFinished': {
    other: 'Semua {n} pelajaran selesai · {title}',
  },
  'lesson.nextLessonCta': 'Berikutnya: {title}',
  'lesson.firstTry': 'Percobaan pertama',
  'lesson.courseTile': 'Kursus',
  'lesson.remember': 'Ingat',
  'sr.completeHeading': 'Ulasan selesai',
  'sr.reviewedCount': {
    other: '{n} soal diulas',
  },
  'sr.dueNow': 'Jatuh tempo kini',
  'sr.lessonsToRevisit': 'Pelajaran untuk diulang',
  'sr.repeatShort': 'Ulangi: {title}',
  'sr.practiceAgain': 'Latih lagi',

  // 7. Interactive visuals
  'viz.pauseSteps': 'Jeda langkah',
  'viz.replaySteps': 'Putar ulang langkah',
  'viz.playSteps': 'Putar langkah',
  'viz.replayAnimAria': 'Putar ulang animasi',
  'viz.replay': 'Putar ulang',
  'viz.prev': 'Sebelumnya',
  'viz.next': 'Berikutnya',
  'viz.stepAria': 'Langkah {n}',
  'viz.inspectHint': 'Ketuk bagian yang disorot untuk memeriksanya.',
  'viz.interactiveVisualAria': 'Visual interaktif',
  'viz.toggleOn': 'aktif',
  'viz.toggleOff': 'nonaktif',
  'viz.decreaseAria': 'Kurangi {label}',
  'viz.increaseAria': 'Tambah {label}',
  'viz.stateMachineAria': 'Diagram mesin status',
  'viz.reset': 'Atur ulang',
  'viz.resetView': 'Reset posisi',
  'viz.tourAuto': 'Otomatis · {n} / {total}',
  'viz.tourPaused': 'Dijeda · {n} / {total}',
  'viz.tourManual': 'Kontrolmu',
  'viz.tourPlay': 'Putar tur otomatis',
  'viz.tourPause': 'Jeda tur otomatis',
  'viz.tourManualNote': 'Ubah kontrol di bawah sesukamu, atau ketuk tombol putar untuk melihat tur otomatis.',
  'viz.machineStep': 'langkah {n}',
  'viz.machineBlockedAria': '{event} (diblokir di {state}; ketuk untuk melihat detail)',
  'viz.machineBlockedTitle': 'Diblokir di {state}; ketuk untuk melihat detail',
  'viz.machineNoEffect': '<code>{event}</code> tidak berpengaruh pada status <b>{state}</b>.',
  'viz.machineMoved': 'Berpindah ke <b>{state}</b>.',
  'viz.machineStarted': 'Dimulai pada <b>{state}</b>.',
  'viz.arithDiagramAria': 'Diagram aritmetika bersusun',
  'viz.widgetError': 'Kesalahan visual interaktif: {message}',

  // 8. Playgrounds
  'pg.gateHint.AND': 'AND: menghasilkan 1 hanya jika kedua input bernilai 1',
  'pg.gateHint.OR': 'OR: menghasilkan 1 jika minimal satu input bernilai 1',
  'pg.gateHint.NOT': 'NOT: membalik 0 menjadi 1 dan 1 menjadi 0',
  'pg.gateHint.NAND': 'NAND: menghasilkan 0 hanya jika kedua input bernilai 1',
  'pg.gateHint.NOR': 'NOR: menghasilkan 1 hanya jika kedua input bernilai 0',
  'pg.gateHint.XOR': 'XOR: menghasilkan 1 jika kedua input berbeda',
  'pg.gateHint.XNOR': 'XNOR: menghasilkan 1 jika kedua input sama',
  'pg.gateHint.BUF': 'BUF: meneruskan bit input tanpa mengubah nilainya',
  'pg.kind.arithmetic': 'Aritmetika',
  'pg.kind.logic': 'Logika',
  'pg.kind.formula': 'Rumus',
  'pg.kind.custom': 'Eksperimen',
  'pg.kindLab': 'Lab {kind}',
  'pg.baseLabel': 'Basis {base}',
  'pg.solvedAria': 'Selesai',
  'pg.presetsAria': 'Contoh cepat',
  'pg.random': 'Acak',
  'pg.workedSolutionTitle': 'Langkah penyelesaian',
  'pg.arith.place0': 'satuan',
  'pg.arith.place1': 'puluhan',
  'pg.arith.place2': 'ratusan',
  'pg.arith.place3': 'ribuan',
  'pg.arith.place4': 'puluh ribuan',
  'pg.arith.place5': 'ratus ribuan',
  'pg.arith.place6': 'jutaan',
  'pg.arith.place10Pow': 'nilai tempat 10^{col}',
  'pg.arith.placeBit': 'bit {col} (2^{col})',
  'pg.arith.placeCol': 'kolom {col} ({base}^{col})',
  'pg.arith.enterTitle': 'Masukkan jawaban',
  'pg.arith.enterDetail': 'Ketik hasil Anda sebelum memeriksa.',
  'pg.arith.negDisabledTitle': 'Jawaban negatif tidak diizinkan',
  'pg.arith.negDisabledDetail': 'Periksa angkanya atau pastikan bilangan atas minimal sebesar bilangan bawah.',
  'pg.arith.invalidDigitsTitle': 'Digit basis {base} tidak valid',
  'pg.arith.invalidDigitsDetail': 'Gunakan digit basis {base} yang valid saja.',
  'pg.arith.correctTitle': 'Benar!',
  'pg.arith.inBase10': ' (<code>{val}</code> dalam basis 10)',
  'pg.arith.signTitle': 'Periksa tanda',
  'pg.arith.signDetail': 'Angkanya sudah cocok, tetapi <code>{a} − {b}</code> bernilai {sign}.',
  'pg.arith.negative': 'negatif',
  'pg.arith.positive': 'positif',
  'pg.arith.missedCarryTitle': 'Simpanan terlewat',
  'pg.arith.missedCarryDetail': 'Periksa kolom {place}: tambahkan simpanan <code>{carry}</code> dari kolom sebelumnya.',
  'pg.arith.rolloverTitle': 'Periksa batas & simpanan',
  'pg.arith.rolloverDetail': 'Di kolom {place}, <code>{expr}</code> mencapai <code>{base}</code> atau lebih: tulis <code>{digit}</code> dan simpan ke kiri.',
  'pg.arith.missedBorrowTitle': 'Pinjaman terlewat',
  'pg.arith.missedBorrowDetail': 'Periksa kolom {place}: digit atas lebih kecil, jadi pinjam <code>1</code> dari kolom sebelah kiri dulu.',
  'pg.arith.updateBorrowTitle': 'Perbarui kolom yang dipinjam',
  'pg.arith.updateBorrowDetail': 'Periksa kolom {place}: ingat kolom ini meminjamkan <code>1</code> ke kolom di kanannya.',
  'pg.arith.mismatchDetail': 'Perbedaan mulai muncul di kolom {place} dari kanan.',
  'pg.arith.doubleCheckDetail': 'Periksa kembali setiap kolom dari kanan ke kiri.',
  'pg.arith.diagramAria': 'Lab aritmetika bersusun',
  'pg.arith.baseAria': 'Basis bilangan',
  'pg.arith.allowedDigitsAria': 'Digit yang diizinkan',
  'pg.arith.firstNumAria': 'Bilangan pertama',
  'pg.arith.operatorAria': 'Operator',
  'pg.arith.secondNumAria': 'Bilangan kedua',
  'pg.arith.answerPlaceholder': 'Jawaban basis {base}',
  'pg.arith.base10Ref': 'Basis 10: {a} {op} {b}',
  'pg.arith.negativeLabel': '(negatif)',
  'pg.arith.subRuleSvg': 'Untuk pengurangan, buat angka atas >= bawah',
  'pg.arith.enterDigitsSvg': 'Masukkan digit basis {base} yang valid (1–{max} digit)',
  'pg.arith.swapBtn': 'Tukar {b} dan {a}',
  'pg.arith.nextRandom': 'Soal acak berikutnya',
  'pg.arith.showWorked': 'Lihat langkah pengerjaan',
  'pg.arith.stepRightLeft': 'Langkah kanan → kiri',
  'pg.arith.prevStep': 'Langkah sebelumnya',
  'pg.arith.stepCounter': 'Langkah {pos}/{total}',
  'pg.arith.nextStep': 'Langkah berikutnya',
  'pg.arith.showAll': 'Tampilkan semua',
  'pg.arith.invalidInputTitle': 'Input basis {base} tidak valid',
  'pg.arith.invalidInputDetail': 'Kedua operan memerlukan 1–{max} digit basis {base} yang valid.',
  'pg.arith.keepTopTitle': 'Pastikan atas >= bawah',
  'pg.arith.keepTopDetail': 'Perbesar bilangan atas atau tukar operan untuk pengurangan non-negatif.',
  'pg.logic.unwired': 'belum terhubung',
  'pg.logic.unwiredOpt': 'Belum terhubung',
  'pg.logic.limitGates': 'Menggunakan {used} gerbang; batasnya {max}.',
  'pg.logic.gateNotAllowed': 'Gerbang {id} ({type}) tidak diizinkan; gunakan {allowed}.',
  'pg.logic.diagramAria': 'Diagram logika dengan {inputs}, {gates}, dan {outputs}',
  'pg.logic.inputCount': { other: '{n} input' },
  'pg.logic.gateCount': { other: '{n} gerbang' },
  'pg.logic.outputCount': { other: '{n} output' },
  'pg.logic.toggleInputAria': 'Ubah input {pin} (saat ini {val})',
  'pg.logic.selectGateAria': 'Pilih gerbang {id} ({type}), output {val}',
  'pg.logic.wireOutputAria': 'Hubungkan output {out} (saat ini {val})',
  'pg.logic.goalsAria': 'Target rangkaian',
  'pg.logic.freeBuild': 'Rakit bebas',
  'pg.logic.playgroundAria': 'Lab gerbang logika',
  'pg.logic.workspaceAria': 'Area kerja rangkaian',
  'pg.logic.wireGates': 'Hubungkan gerbang',
  'pg.logic.truthTable': 'Tabel kebenaran',
  'pg.logic.wideHint': 'Rangkaian + Tabel kebenaran',
  'pg.logic.freeBuildNote': 'Mode rakit bebas: tambahkan gerbang, hubungkan input dan output, lalu periksa tabel kebenaran.',
  'pg.logic.undoTitle': 'Urungkan edit terakhir (⌘Z)',
  'pg.logic.undo': 'Urungkan',
  'pg.logic.clear': 'Bersihkan',
  'pg.logic.verify': 'Verifikasi',
  'pg.logic.clearedTitle': 'Rangkaian dibersihkan',
  'pg.logic.clearedDetail': 'Tambahkan gerbang di bawah atau pulihkan rangkaian sebelumnya.',
  'pg.logic.constraintTitle': 'Batasan belum terpenuhi',
  'pg.logic.incompleteTitle': 'Rangkaian belum lengkap',
  'pg.logic.incompleteDetail': 'Hubungkan semua input gerbang dan kabelkan output target sebelum memverifikasi.',
  'pg.logic.verifiedTitle': 'Terverifikasi ({passed}/{total} baris)',
  'pg.logic.verifiedDetail': 'Cocok dengan <b>{label}</b> pada semua kombinasi input.',
  'pg.logic.partialTitle': '{passed} dari {total} baris cocok',
  'pg.logic.partialDetail': 'Gagal pada {cond}: seharusnya {want}, hasilnya {got}.',
  'pg.logic.stepAddGate': '1. Tambah gerbang',
  'pg.logic.goalLimitSuffix': ' · batas target',
  'pg.logic.gateDisallowedHint': '{gate}: tidak diizinkan pada target ini',
  'pg.logic.selectLabel': 'Pilih',
  'pg.logic.noGatesHint': 'Belum ada gerbang. Tambahkan gerbang di atas atau hubungkan input langsung ke output di bawah.',
  'pg.logic.stepEditGate': '2. Edit gerbang <b>{id}</b>',
  'pg.logic.gateTypeAria': 'Jenis gerbang untuk {id}',
  'pg.logic.in1': 'In 1',
  'pg.logic.in2': 'In 2',
  'pg.logic.gateInputAria': 'Input {n} untuk {id}',
  'pg.logic.remove': 'Hapus',
  'pg.logic.stepWireOutputs': '3. Hubungkan output',
  'pg.logic.outputSourceAria': 'Sumber untuk output {out}',
  'pg.logic.testFailingCase': 'Uji kasus yang gagal',
  'pg.logic.nextGoal': 'Target berikutnya: {label} →',
  'pg.logic.thGoal': 'Target',
  'pg.logic.thMatch': 'Cocok',
  'pg.logic.mismatch': 'Tidak cocok',
  'pg.logic.ttMatchMeta': '{passed}/{total} cocok',
  'pg.logic.ttGotExpected': ' · hasil (seharusnya)',
  'pg.logic.ttRowHint': 'Ketuk atau tekan Enter pada baris mana pun untuk menguji inputnya',
  'pg.logic.jumpMismatch': 'Lompat ke baris salah (#{n})',
  'pg.formula.wholeNumber': 'Bilangan bulat',
  'pg.formula.exactText': 'Teks persis',
  'pg.formula.withinTol': 'Toleransi ±{tol}{suffix}',
  'pg.formula.percent': 'Persen (%)',
  'pg.formula.number': 'Angka',
  'pg.formula.showWorkedSteps': 'Lihat langkah hitung',
  'pg.formula.tryAnother': 'Coba soal lain',
  'pg.formula.answerDetail': 'Jawaban: <code>{val}</code>{unit}.',
  'pg.formula.toggleOn': 'Aktif',
  'pg.formula.toggleOff': 'Nonaktif',
  'pg.formula.customProblem': 'Soal khusus',
  'pg.formula.answerLabel': 'Jawaban',
  'pg.formula.answerPlaceholder': 'Jawaban Anda',
  'pg.formula.enterDetail': 'Ketik jawaban Anda sebelum memeriksa.',
  'pg.formula.matchesDetail': 'Cocok dengan <code>{val}</code>{unit}.',
  'pg.formula.wrongTextDetail': 'Periksa kembali perhitungan Anda lalu coba lagi, atau buka langkah hitung.',
  'pg.formula.enterNumberTitle': 'Masukkan angka',
  'pg.formula.enterNumberDetail': 'Berikan nilai berupa angka.',
  'pg.formula.wrongNumDetail': 'Periksa kembali langkah rumus atau buka penyelesaiannya.',
  'pg.custom.aria': 'Lab interaktif',
  'pg.custom.expected': 'Seharusnya:',
  'pg.custom.verified': 'Terverifikasi',
  'pg.custom.error': 'Kesalahan lab: {message}',
  'pg.custom.reloadLab': 'Muat ulang lab',
  'pg.labsAria': 'Daftar lab interaktif',
  'pg.labOfAria': 'Lab {pos} dari {total}',
  'pg.labCounter': 'Lab {pos} / {total}',
  'pg.title': 'Lab Interaktif',

  // 9. Flashcards
  'fc.masteryAria': 'Kotak penguasaan {box} dari 5',
  'fc.boxOf5Title': 'Kotak {box} dari 5',
  'fc.deckFilterAria': 'Filter dek',
  'fc.progressAria': 'Progres kartu kilas',
  'fc.emptyNone': 'Tidak ada kartu kilas di sini',
  'fc.emptyCaughtUpDesc': {
    other: 'Semua kartu sudah terjadwal. Ulasan berikutnya dalam {n} hari.',
  },
  'fc.practiceAll': 'Latih semua kartu',
  'fc.resetDeck': 'Atur ulang dek',
  'fc.completeHeading': 'Dek selesai',
  'fc.reviewedCount': {
    other: '{n} kartu diulas',
  },
  'fc.mastered': 'Dikuasai',
  'fc.practiceAllAgain': 'Latih semua lagi',
  'fc.again': 'Ulangi',
  'fc.thisSession': 'Sesi ini',
  'fc.nextDays': 'Berikutnya: {days}h',
  'fc.cardAria': 'Kartu kilas: {front}. Ketuk atau tekan Space untuk membalik.',
  'fc.tapToFlip': 'Ketuk <span class="kbd-hint">atau tekan <kbd class="kbd kbd-cue">Space</kbd> </span>untuk membalik',
  'fc.answerHeading': 'Jawaban',
  'fc.rateBelow': 'Nilai ingatan Anda di bawah',

  // 10. Bottom navigation & empty views
  'nav.learn': 'Belajar',
  'nav.review': 'Kuis Ulasan',
  'nav.flashcards': 'Kartu Kilas',
  'nav.playground': 'Lab Interaktif',
  'nav.dueBadgeAria': '{n} jatuh tempo',
  'nav.noneInCourse': 'tidak tersedia di kursus ini',
  'empty.openInline': 'Buka →',
  'empty.inlineLabsHeading': 'Lab interaktif di dalam pelajaran',
  'empty.inlineLabsDesc': 'Kursus ini menyisipkan lab interaktif langsung di dalam pelajarannya.',
  'empty.continueLesson': 'Lanjutkan: {title}',
  'empty.backToLearn': 'Kembali ke Belajar',
  'empty.reviewHeading': 'Belum ada kuis ulasan di kursus ini',
  'empty.reviewDesc': 'Kursus ini hanya berisi kartu bacaan tanpa soal kuis untuk dijadwalkan.',
  'empty.flashcardsHeading': 'Belum ada kartu kilas di kursus ini',
  'empty.flashcardsDesc': 'Tambahkan kartu kilas atau istilah glosarium untuk membuat dek pengulangan berjarak.',
  'empty.playgroundHeading': 'Belum ada lab interaktif di kursus ini',
  'empty.playgroundDesc': 'Kursus ini tidak menyertakan lab interaktif mandiri.',
}

export const UI_PACKS = {
  en: UI_EN,
  id: UI_ID,
}

export function extractPlaceholders(msg) {
  const out = new Set()
  const scan = s => {
    if (typeof s !== 'string') return
    for (const m of s.matchAll(PLACEHOLDER_RE)) out.add(m[1])
  }
  if (typeof msg === 'string') scan(msg)
  else if (isPlainObj(msg)) {
    for (const v of Object.values(msg)) scan(v)
  }
  return [...out].sort()
}

export function formatUiMessage(pack, fallbackPack, locale, key, vars = {}) {
  const entry = (pack && Object.prototype.hasOwnProperty.call(pack, key) ? pack[key] : undefined)
    ?? (fallbackPack && Object.prototype.hasOwnProperty.call(fallbackPack, key) ? fallbackPack[key] : undefined)
  if (entry === undefined) return key
  let tpl = entry
  if (isPlainObj(entry)) {
    const n = Number(vars.n)
    let cat = 'other'
    if (Number.isFinite(n)) {
      if (n === 0 && typeof entry.zero === 'string') cat = 'zero'
      else {
        try { cat = new Intl.PluralRules(locale || 'en').select(n) }
        catch { cat = n === 1 ? 'one' : 'other' }
      }
    }
    tpl = entry[cat] ?? entry.other ?? ''
  }
  return String(tpl).replace(PLACEHOLDER_RE, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m))
}

function sameList(a, b) {
  return a.length === b.length && a.every((x, i) => x === b[i])
}

function validateUiValue(key, val, ref, problems) {
  const want = extractPlaceholders(ref)
  if (typeof val === 'string') {
    if (!val.trim()) { problems.push(`ui["${key}"] must be a non-empty string`); return false }
    const got = extractPlaceholders(val)
    if (!sameList(got, want)) {
      problems.push(`ui["${key}"] placeholders {${got.join(', ')}} do not match required {${want.join(', ')}}`)
      return false
    }
    return true
  }
  if (isPlainObj(val)) {
    const keys = Object.keys(val)
    let ok = true
    if (!keys.length) { problems.push(`ui["${key}"] plural map must not be empty`); return false }
    for (const pk of keys) {
      if (!PLURAL_KEYS.has(pk)) {
        problems.push(`ui["${key}"].${pk} is not a valid plural category (use zero, one, two, few, many, or other)`)
        ok = false
      } else if (!nonEmptyStr(val[pk])) {
        problems.push(`ui["${key}"].${pk} must be a non-empty string`)
        ok = false
      } else {
        const branchVars = extractPlaceholders(val[pk])
        const extra = branchVars.filter(v => !want.includes(v))
        if (extra.length) {
          problems.push(`ui["${key}"].${pk} uses unknown placeholder(s) {${extra.join(', ')}}`)
          ok = false
        }
      }
    }
    if (!nonEmptyStr(val.other)) {
      problems.push(`ui["${key}"] plural map must include a non-empty "other" form`)
      ok = false
    }
    const got = extractPlaceholders(val)
    if (ok && !sameList(got, want)) {
      problems.push(`ui["${key}"] placeholders {${got.join(', ')}} do not match required {${want.join(', ')}}`)
      ok = false
    }
    return ok
  }
  problems.push(`ui["${key}"] must be a non-empty string or plural map`)
  return false
}

export function findBuiltInUiPack(code) {
  const low = String(code ?? '').trim().toLowerCase()
  if (!low) return null
  return UI_PACKS[low] ?? UI_PACKS[primarySubtag(low)] ?? null
}

export function resolveUiPack(code, overrides = {}) {
  const problems = []
  const base = findBuiltInUiPack(code)
  const validOverrides = {}
  if (overrides !== undefined && overrides !== null) {
    if (!isPlainObj(overrides)) {
      problems.push('ui overrides must be an object mapping UI keys to strings or plural maps')
    } else {
      for (const [k, v] of Object.entries(overrides)) {
        if (!Object.prototype.hasOwnProperty.call(UI_EN, k)) {
          problems.push(`unknown UI key "${k}"`)
          continue
        }
        if (validateUiValue(k, v, UI_EN[k], problems)) validOverrides[k] = v
      }
    }
  }
  const ui = base ? { ...base, ...validOverrides } : { ...validOverrides }
  if (!base) {
    const missing = Object.keys(UI_EN).filter(k => !Object.prototype.hasOwnProperty.call(ui, k))
    if (missing.length) {
      const sample = missing.slice(0, 8).join(', ')
      const more = missing.length > 8 ? ` (+${missing.length - 8} more)` : ''
      problems.push(`locale "${code}" has no built-in UI pack in scripts/i18n.mjs; provide all ${Object.keys(UI_EN).length} UI keys in "ui" (missing ${missing.length}: ${sample}${more})`)
    }
  }
  return { ui, problems }
}

export function diffUiOverrides(code, ui) {
  if (!isPlainObj(ui)) return null
  const base = findBuiltInUiPack(code)
  if (!base) return { ...ui }
  const out = {}
  for (const [k, v] of Object.entries(ui)) {
    if (!Object.prototype.hasOwnProperty.call(UI_EN, k)) continue
    if (JSON.stringify(v) !== JSON.stringify(base[k])) out[k] = v
  }
  return Object.keys(out).length ? out : null
}

export function normalizeI18nConfig(rawI18n, { allowCompiled = false } = {}) {
  if (rawI18n === undefined) return { config: null, problems: [] }
  const problems = []
  if (!isPlainObj(rawI18n)) {
    return { config: null, problems: ['i18n must be an object with defaultLocale and locales'] }
  }
  const allowedTop = allowCompiled
    ? new Set(['defaultLocale', 'locales', 'ui', 'content'])
    : new Set(['defaultLocale', 'locales', 'ui'])
  for (const k of Object.keys(rawI18n)) {
    if (!allowedTop.has(k)) problems.push(`unknown i18n field "${k}"`)
  }
  const locales = []
  const seen = new Set()
  if (!Array.isArray(rawI18n.locales) || !rawI18n.locales.length) {
    problems.push('i18n.locales must be a non-empty array of { code, label, short?, dir? }')
  } else {
    rawI18n.locales.forEach((raw, idx) => {
      const pfx = `i18n.locales[${idx}]`
      if (!isPlainObj(raw)) { problems.push(`${pfx} must be an object`); return }
      for (const k of Object.keys(raw)) {
        if (!['code', 'label', 'short', 'dir'].includes(k)) problems.push(`${pfx} has unknown field "${k}"`)
      }
      if (!nonEmptyStr(raw.code) || !BCP47_RE.test(raw.code.trim())) {
        problems.push(`${pfx}.code must be a valid BCP 47 language tag (such as "en", "id", or "pt-br")`)
        return
      }
      const code = raw.code.trim().toLowerCase()
      if (seen.has(code)) {
        problems.push(`${pfx}.code "${code}" is duplicated`)
        return
      }
      seen.add(code)
      if (!nonEmptyStr(raw.label)) problems.push(`${pfx}.label must be a non-empty string`)
      const label = nonEmptyStr(raw.label) ? raw.label.trim() : code
      let short
      if (raw.short === undefined) {
        short = primarySubtag(code).toUpperCase().slice(0, 4)
      } else if (typeof raw.short !== 'string' || !raw.short.trim() || raw.short.trim().length > 4) {
        problems.push(`${pfx}.short must be a 1–4 character string`)
        short = primarySubtag(code).toUpperCase().slice(0, 4)
      } else {
        short = raw.short.trim().toUpperCase()
      }
      let dir
      if (raw.dir === undefined) {
        dir = RTL_LOCALES.has(primarySubtag(code)) ? 'rtl' : 'ltr'
      } else if (raw.dir !== 'ltr' && raw.dir !== 'rtl') {
        problems.push(`${pfx}.dir must be "ltr" or "rtl"`)
        dir = 'ltr'
      } else {
        dir = raw.dir
      }
      locales.push({ code, label, short, dir })
    })
  }

  let defaultLocale = null
  if (!nonEmptyStr(rawI18n.defaultLocale)) {
    problems.push('i18n.defaultLocale must be a non-empty language tag string')
  } else {
    defaultLocale = rawI18n.defaultLocale.trim().toLowerCase()
    if (locales.length && !seen.has(defaultLocale)) {
      problems.push(`i18n.defaultLocale "${defaultLocale}" is not listed in i18n.locales`)
    }
  }

  let ui
  if (!allowCompiled && rawI18n.ui !== undefined) {
    if (!isPlainObj(rawI18n.ui)) {
      problems.push('i18n.ui must be an object mapping UI keys to strings or plural maps')
    } else {
      ui = rawI18n.ui
      if (defaultLocale) {
        const res = resolveUiPack(defaultLocale, rawI18n.ui)
        for (const p of res.problems) problems.push(`i18n.${p}`)
      } else {
        for (const [k, v] of Object.entries(rawI18n.ui)) {
          if (!Object.prototype.hasOwnProperty.call(UI_EN, k)) problems.push(`i18n.ui: unknown UI key "${k}"`)
          else validateUiValue(k, v, UI_EN[k], problems)
        }
      }
    }
  } else if (!allowCompiled && defaultLocale && seen.has(defaultLocale) && !findBuiltInUiPack(defaultLocale)) {
    const res = resolveUiPack(defaultLocale, {})
    for (const p of res.problems) problems.push(`i18n.${p}`)
  }

  return {
    config: defaultLocale && locales.length ? { defaultLocale, locales, ...(ui !== undefined ? { ui } : {}) } : null,
    problems,
  }
}

export function serializeUiDefault() {
  return JSON.stringify(UI_EN, null, 1)
}
