# AGENTS.md

Instructions for AI coding agents (and humans) working on Trail Pal. Read this first, then [SPEC.md](SPEC.md), which defines what the app must do.

## What this is

Trail Pal is a small static web app (a PWA) with two elevation calculators: a treadmill and a stair stepper, each working forwards (workout → elevation gain) and backwards (target elevation → distance or floors needed). Plain HTML, CSS and JavaScript. No framework, no dependencies, no build step.

## Commands

```bash
npm test          # runs node --test; needs Node 18+ and nothing installed
python3 -m http.server 8000   # or any static server, to try the app (service workers need localhost or https)
```

`npm test` must pass before you finish. If a test fails, fix the code or, if the test is wrong, fix the test and say why. Never weaken, skip or delete a test just to get a green run.

## File map

| File | Role |
| --- | --- |
| `calc.js` | **All calculation and validation logic.** Pure functions and the limit constants. No DOM. Loads as a classic script in the browser and as CommonJS in Node. |
| `app.js` | Tabs, reading inputs, calling `calc.js`, writing results. No maths or validation rules of its own. |
| `index.html` | Page structure. Two-level tabs: tool tabs, then sub-tabs per tool. |
| `styles.css` | Styling. Mobile first. Colours are CSS variables at the top. |
| `sw.js`, `pwa.js` | Service worker (offline) and its registration. |
| `manifest.webmanifest`, `icons/`, `favicon.*` | Installability and icons. |
| `tests/calc.test.js` | Unit tests for `calc.js`. |
| `tests/project.test.js` | Guards: service worker file list, tab and id wiring, spec limits table, docs. |
| `SPEC.md` | Behaviour specification (source of truth). |
| `README.md` | User-facing documentation. |
| `.github/workflows/static.yml` | Runs the tests, then deploys the site to GitHub Pages. |

## Rules

1. **No dependencies, build tools, frameworks or bundlers.** The test runner is Node's built-in one. Ask before adding anything.
2. **Keep `calc.js` pure.** No `document`, `window` (other than the export wrapper), `Intl` formatting of display text beyond the existing limit messages, or timers. It must stay loadable with a plain `<script>` tag (no ES module syntax) so the app works from `file://`.
3. **One home for every number.** Limits and assumptions are constants at the top of `calc.js`. `app.js` copies them into the form (`min`, `max`, drop-down options, the floor-height text). Never hard-code the same number in HTML, JS and docs by hand.
4. **Do not change a formula, assumption or limit unless asked.** They are specified in SPEC.md. If asked, change SPEC.md and the tests in the same change.
5. **Service worker cache.** If you change any file listed in `APP_SHELL` (in `sw.js`), increment the version in `CACHE_NAME` (`trail-pal-v3` becomes `trail-pal-v4`). If you add a file the app needs offline, add it to `APP_SHELL`. A path in `APP_SHELL` that does not exist makes the whole service worker fail to install; the tests check this.
6. **Tests are part of the change.** Every behaviour change needs unit tests in `tests/calc.test.js`, including the edge cases: empty input, zero, negatives, both limits (exactly on and just over), non-numeric text, and floating point. Put new logic in `calc.js` so it can be tested.
7. **Documentation is part of the change.** Update `SPEC.md` and `README.md` whenever behaviour, limits, files or commands change. The limits table in SPEC.md is checked against `calc.js` by the tests.
8. **Accessibility is not optional.** Keep the ARIA tabs pattern and arrow-key navigation, a visible label on every input, `role="alert"` on errors, 4.5:1 text contrast, and focus styles.
9. **Wording:** British English, sentence case, plain language. Errors say what is wrong and what to do.
10. **Keep diffs small and in the existing style** (2-space indent, single quotes, semicolons, `const` by default). Do not reformat files you are not changing.

## Adding or changing a calculator

1. Write or update the section in SPEC.md first (inputs, formula, limits, messages).
2. Add the constants, parser and maths to `calc.js`, then tests in `tests/calc.test.js`.
3. Add the markup to `index.html` (a sub-tab panel inside the tool's panel, each tab with `aria-controls` and each panel with `aria-labelledby`). Give every control a unique `id`.
4. Wire it up in `app.js`: read fields with `readField`, call `calc.js`, write results with `clearResult` and the format helpers, and add it to `refreshAllResults`.
5. Bump `CACHE_NAME`, update `README.md`, run `npm test`.

## Gotchas

- **Negative zero.** `Number('-0') * x` formats as "-0" with `Intl.NumberFormat`. Parsers normalise zero; `formatMetres` guards it.
- **Number inputs hide bad text.** A `type="number"` input's `.value` is `''` for unreadable text such as `1e`. `readField` checks `validity.badInput` so that is reported as an error, not treated as empty.
- **Rounding floors up.** `Math.ceil` alone mis-rounds exact answers when the floor height is not exact in binary (a 3.2 m floor: 3 floors is 9.600000000000001 m). `stairFloorsNeeded` uses a tolerance; keep it.
- **Testing the service worker.** Browsers reuse their HTTP cache, which can hide slow-network behaviour. Check offline behaviour by genuinely stopping the server, not by throttling.
- **The `?v=2` on the manifest link** is intentional. The service worker ignores query strings when matching its cache.

## Definition of done

- [ ] `npm test` passes
- [ ] New or changed behaviour has unit tests, including edge cases
- [ ] `SPEC.md` and `README.md` updated (limits table matches `calc.js`)
- [ ] `CACHE_NAME` bumped if any `APP_SHELL` file changed; new offline files added to `APP_SHELL`
- [ ] The app was tried in a browser: both tools, both sub-tabs, keyboard navigation, and offline reload if the service worker changed
- [ ] No new dependencies; `calc.js` still has no DOM access
