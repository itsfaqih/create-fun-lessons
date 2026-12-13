# Rehearsal notes for the landing-page demos

The page demos run in Astro and vanilla TypeScript (`src/scripts/stage.ts`, `src/scripts/viz-tour.ts`, `src/scripts/hero-locales.ts`, `src/scripts/formula-lab.ts`). Animated stage demos (`DoneDemo` and `CoverageDemo`) play once on scroll, offer explicit jump/replay controls, and snap to their poster state under `prefers-reduced-motion`. `HowItWorks` tracks scroll progress on desktop and uses step pills on narrow screens. Interactive demos in `index.astro` mirror `skills/create-fun-lessons/template.html`.

| Demo | Component | Story | Poster |
| --- | --- | --- | --- |
| Hero player | `index.astro` | Playable 3-card mini-lesson (`fill`, `hotspot`, `challenge`, `done`) with Socratic Probe and live `EN`/`ID` language toggle | Interactive initial card |
| How it works | `HowItWorks.astro` | 4-step scrollytelling from prompt, level, and language calibration to a generated course map with live `EN`/`ID` switching | Step 4 course map |
| Card workbench | `index.astro` | 7-tab interactive showcase matching `template.html` cards, guided visual tour with manual takeover, flashcards, and Addition/Logic/Formula playgrounds | Active selected tab |
| Lesson complete | `DoneDemo.astro` | Trophy, tiles, rolling `6 -> 7` course counter, recap, and `Next lesson` | Finished screen |
| Coverage | `CoverageDemo.astro` | Build failure on missing `syllabus.md` row, row added, green build `OK` across locales | Green build run |

## Verification notes

- Built `site/dist` and tested across `1440px`, `834px`, `390px`, and `320px` in light and dark modes, plus `test/components/site.test.mjs`.
- Protected pitch lines remain verbatim in `index.astro` and `Progress.astro`.
