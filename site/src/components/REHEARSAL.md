# Rehearsal notes for the landing-page demos

The page demos run in Astro and vanilla TypeScript (`src/scripts/stage.ts`). Animated stage demos play once on scroll (`HowItWorks` and `DoneDemo`) or loop with a pause toggle (`CoverageDemo`), reset off-screen, and snap to their poster state under `prefers-reduced-motion`. Interactive demos in `index.astro` mirror `skills/create-fun-lessons/template.html`.

| Demo | Component | Story | Poster |
| --- | --- | --- | --- |
| Hero player | `index.astro` | Playable 3-card mini-lesson (`fill`, `hotspot`, `challenge`, `done`) with Socratic Probe | Interactive initial card |
| How it works | `HowItWorks.astro` | 4-step scrollytelling from prompt and level calibration to generated course map | Step 4 course map |
| Card workbench | `index.astro` | 7-tab interactive showcase matching `template.html` cards, flashcards, and playgrounds | Active selected tab |
| Lesson complete | `DoneDemo.astro` | Trophy, tiles, rolling `6 -> 7` course counter, recap, and `Next lesson` | Finished screen |
| Coverage | `CoverageDemo.astro` | Build failure on missing `syllabus.md` row, row added, green build `OK` | Green build run |

## Verification notes

- Built `site/dist` and tested across `1440px`, `834px`, `390px`, and `320px` in light and dark modes, plus `test/components/site.test.mjs`.
- Protected pitch lines remain verbatim in `index.astro` and `Progress.astro`.
