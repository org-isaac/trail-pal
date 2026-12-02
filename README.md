# Trail Pal ⛰️

**Your pocket-sized partner in uphill crime.**

Trail Pal is a lightweight, mobile-first collection of training and outdoor calculators. It is built with plain HTML, CSS and JavaScript, so it runs directly in the browser with no framework, package manager, build step or application backend.

Trail Pal is also a **Progressive Web App (PWA)**. Once it has been opened successfully while online, its app shell is cached so the calculators can continue working offline. It can also be installed on supported phones and desktop browsers.

## Available tools

Each tool has two sub-tabs: one works **forwards** from your workout to elevation gain, the other works **backwards** from an elevation target to the effort needed. Results update automatically as you type.

### Treadmill

**Elevation gain.** Estimate elevation gain from treadmill distance and incline.

- Choose an incline from 1% to 20% in the drop-down.
- Enter a distance in kilometres, up to 1,000 km. Decimal values are supported.

```text
Elevation gain (m) = Distance (km) × 1,000 × (Incline (%) ÷ 100)
```

For example, 10 km at a 5% incline gives an estimated elevation gain of 500 m.

**Distance needed.** Work out how far to go to climb a target.

- Choose the incline you will use.
- Enter the target elevation gain in metres, from 1 to 10,000.

```text
Distance (km) = Target elevation (m) ÷ (Incline (%) × 10)
```

For example, climbing 500 m at a 5% incline takes approximately 10 km. The treadmill version solves for distance because that is the effort you can vary once you have picked an incline.

> The incline value is treated as a percentage grade: an incline level of 5 means 5%, not 5 degrees. This is an estimate based on a constant incline and does not account for changes in the treadmill's gradient during a session.

### Stair stepper

**Elevation gain.** Estimate elevation gain from the number of floors completed.

- Enter a whole number of floors, from 0 to 10,000.

```text
Elevation gain (m) = Number of floors × 3.25
```

**Floors needed.** Work out how many floors reach a target.

- Enter the target elevation gain in metres, from 1 to 10,000.
- The answer is rounded **up** to a whole floor, so you always reach your target. For example, 100 m is 30.77 floors, so you need 31 floors (100.75 m). A target that is exactly a whole number of floors, such as 97.5 m (30 floors), is not rounded up.

```text
Floors needed = Target elevation (m) ÷ 3.25, rounded up to a whole floor
```

The calculators assume each floor represents 3.25 metres of vertical gain. The value lives in one place (`METRES_PER_FLOOR` in `calc.js`) and the wording on the page is filled in from it.

The upper limits exist to catch typos (such as 105 instead of 10.5). They are constants at the top of `calc.js` and are listed in `SPEC.md`.

## Getting started

No installation or build process is needed for development.

1. Download or clone this project.
2. Keep the application files together in the same directory.
3. Run the directory through a local web server, such as VS Code Live Server, or use another basic static web server.
4. Open the local server URL in a modern browser.

> Opening `index.html` directly as a `file://` URL is fine for trying the calculators, but browsers do not enable service workers in that context. Use `localhost` to test PWA installation and offline behaviour.

## Running the tests

The calculation and validation rules live in `calc.js`, which has no browser dependencies, so they are covered by unit tests that run on Node's built-in test runner. There is nothing to install; you just need Node 18 or later.

```bash
npm test
```

(`npm test` simply runs `node --test`.) The tests in `tests/` cover:

- the calculations in both directions, including the round trip (work forwards, then backwards, and you get back what you started with);
- input validation and its edge cases: empty input, zero, negatives, each limit exactly on and just over, non-numeric text, negative zero and floating point rounding;
- project-wide guards: every file in the service worker's `APP_SHELL` exists and every local file used by `index.html` is cached; every element id used by `app.js` exists in the page; every tab controls a real panel and the initial tab state is consistent; the limits table and validation messages in `SPEC.md` match `calc.js`; the README mentions every shipped file; and the deploy workflow gates on the tests and keeps the docs and tests out of the published site.

The same tests run in GitHub Actions on every push and pull request.

## Installing Trail Pal

Trail Pal must be served over **HTTPS** for PWA installation and service workers to work, with `localhost` being the exception for local development. GitHub Pages provides HTTPS automatically.

- **Android / desktop Chrome and Edge:** open the deployed website and use the browser's Install app option (the wording and location vary by browser).
- **iPhone / iPad:** open the website in Safari, tap Share, then choose **Add to Home Screen**. iOS manages web app installation through this share-sheet option.

After installation, Trail Pal opens in its own app-style window rather than a regular browser tab. The cached calculators also work without an internet connection after the first successful visit and service-worker installation.

## Project structure

```text
trail-pal/
├── index.html                  # Page structure: tool tabs, sub-tabs, calculator inputs and results
├── styles.css                  # Mobile-first layout, styling and responsive rules
├── calc.js                     # Calculations and input validation (pure functions, unit tested)
├── app.js                      # Tabs, and wiring between the inputs, calc.js and the page
├── pwa.js                      # Registers the service worker
├── sw.js                       # Caches the app shell and provides offline fallback
├── manifest.webmanifest        # PWA name, icons, colours and launch settings
├── favicon.ico                 # Browser tab icon (16, 32 and 48 px)
├── favicon.png                 # Small PNG favicon (96 × 96)
├── icons/
│   ├── icon-192.png            # PWA install icon (192 × 192)
│   ├── icon-512.png            # PWA install icon (512 × 512)
│   ├── icon-maskable-512.png   # Android adaptive/maskable icon
│   └── apple-touch-icon.png    # iOS home-screen icon (180 × 180)
├── tests/
│   ├── calc.test.js            # Unit tests for calc.js
│   └── project.test.js         # Guards for the service worker, page wiring, spec limits and docs
├── package.json                # Defines `npm test` (no dependencies)
├── SPEC.md                     # Behaviour specification: formulas, limits, messages, navigation, offline, accessibility
├── AGENTS.md                   # Instructions and checklist for AI coding agents (and people)
├── CLAUDE.md                   # One line, `@AGENTS.md`, so Claude Code reads AGENTS.md
├── .github/workflows/static.yml  # Runs the tests, then deploys to GitHub Pages
└── README.md                   # Project documentation
```

## How it works

- **HTML** defines the two tool panels, each containing two sub-tab panels (forwards and backwards) with their input and result elements.
- **CSS** provides the visual styling and responsive layout, with a mobile-first approach.
- **JavaScript** is split in two. `calc.js` validates the values and performs the calculations; `app.js` drives the tabs, fills the incline drop-downs, listens for input changes and updates the displayed results. `calc.js` is a classic script (not an ES module) so the app still works when `index.html` is opened straight from disk.
- **Web app manifest** tells the browser the app's name, launch URL, display mode, colours and available icons.
- **Service worker** caches the app shell during installation. Afterwards it answers from the cache straight away, so the app opens instantly even on a weak signal, and refreshes each file from the network in the background. A changed file therefore appears on the visit after it is deployed. Query strings are ignored when matching the cache.

All calculations happen locally in the browser. Trail Pal does not send entered values to a server or store them between visits.

## Updating the offline cache

The service worker cache is named near the top of `sw.js`:

```javascript
const CACHE_PREFIX = 'trail-pal';
const CACHE_NAME = `${CACHE_PREFIX}-v3`;
```

Whenever you change a file in the app shell (or add one to `APP_SHELL`), increment the version, for example to `-v4`. The browser then installs a fresh copy of the whole shell and the activation step deletes every older cache whose name starts with `trail-pal`, including the unversioned `trail-pal` cache from earlier releases. Even without a bump, changed files are refreshed in the background and appear on the next visit, but bumping the version updates everything together.

The large install-time icons in `icons/` are deliberately not in `APP_SHELL`: the browser fetches them itself when the app is installed, so caching them would only slow the first visit.

## Accessibility and usability

- The tool selector and the sub-tabs inside each tool use tab semantics and support keyboard navigation with the left and right arrow keys, Home and End. Each set of tabs works independently, and switching tabs keeps what you have typed.
- Inputs have associated labels and mobile-friendly input modes.
- Results are announced through live regions so assistive technologies can detect updates.
- Validation messages are displayed when values are invalid. Leaving the other field empty is treated as a prompt rather than an error.
- Muted text meets the WCAG AA contrast ratio (4.5:1) on every background it is used on.
- The interface respects the user's reduced-motion preference.

## Specification and AI coding agents

- [`SPEC.md`](SPEC.md) is the source of truth for behaviour: the formulas, limits, validation messages, input states, navigation, offline behaviour and accessibility requirements. When behaviour needs to change, change the spec first.
- [`AGENTS.md`](AGENTS.md) holds instructions for AI coding agents, and doubles as a checklist for people: the commands, a file map, the rules to follow (keep `calc.js` pure, bump the cache version, update tests and docs) and a definition of done. `CLAUDE.md` contains only `@AGENTS.md`, so Claude Code reads the same instructions; other agents read `AGENTS.md` directly.

None of these files is published with the site.

## Adding another tool or calculation

Start by describing it in `SPEC.md` (inputs, formula, limits, messages). A new calculator can then be added as another tool panel in `index.html`, with a matching tab that points to it through `aria-controls`; a new calculation within an existing tool is another sub-tab panel inside that tool's panel. Add its inputs, result area and validation message, then wire up its input event listeners in `app.js` and add it to `refreshAllResults`. Reuse the existing styling classes where possible to keep the interface consistent.

Put the calculation and validation rules in `calc.js` (as pure functions that take plain values and return results) and add tests for them in `tests/calc.test.js`, including the edge cases: empty input, zero, negatives, the limits and non-numeric text. Keeping the DOM out of `calc.js` is what makes it testable and keeps the tools independent. If you add a constant, add it to the limits table in `SPEC.md`; the tests check that the two agree.

If you add new files or icons that must be available offline immediately, add their relative paths to the `APP_SHELL` list in `sw.js`, and bump the cache version whenever any file in that list changes. `npm test` fails if a file in `APP_SHELL` does not exist or a local file used by `index.html` is missing from it.

## Deployment

Trail Pal is a static website and can be hosted by any static web hosting provider, such as GitHub Pages, Cloudflare Pages or Netlify. Deploy the site files together, preserving their directory structure. The relative asset paths and `./` manifest and service-worker URLs allow it to work from a project subdirectory, such as `https://username.github.io/trail-pal/`.

The included GitHub Actions workflow (`.github/workflows/static.yml`) runs the tests first and deploys only if they pass. It publishes just the site files (the `tests/` folder, `package.json`, the README, `SPEC.md`, `AGENTS.md`, `CLAUDE.md` and the workflow itself are left out), and pull requests run the tests without deploying. New files are published automatically; to keep something out of the site, add it to the exclude list in the "Collect the site files" step.

## Disclaimer

The figures are estimates intended for personal training reference. Actual vertical gain can vary depending on treadmill calibration, incline behaviour and the stair stepper's definition of a floor. The treadmill figures multiply distance by the incline percentage (and the "distance needed" figure divides by it). That is within about 1% of the slope-corrected value up to a 15% incline, but at 20% it overstates the climb, and so understates the distance needed, by about 2%, because a treadmill's distance is measured along the sloping belt.


### Refreshing an installed app icon

Browsers and phone launchers can retain an installed web app's icon separately from the website cache. When changing the app artwork, update the icon filenames in `manifest.webmanifest` and the HTML icon links, then increment the service-worker cache version. After deployment, remove the old Trail Pal shortcut/app from the device and install it again from the updated website if the old artwork remains.
