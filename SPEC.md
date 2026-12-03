# Trail Pal specification

This is the source of truth for what Trail Pal does. If code and this document disagree, one of them is wrong: decide which, and fix it in the same change. Rules for *how* to work on the project are in [AGENTS.md](AGENTS.md); user-facing documentation is in [README.md](README.md).

Words like **must** and **must not** are requirements. The calculation and validation rules are covered by unit tests in `tests/`.

## 1. Purpose and scope

Trail Pal is a small, offline-capable web app that converts between gym-machine workouts and elevation gain, for hikers training indoors.

- It runs entirely in the browser. It has **no** accounts, backend, analytics, network requests of its own, or stored data.
- It has **no** dependencies and **no** build step. It must also work when `index.html` is opened directly from disk.
- It is an estimator for personal training reference, not a measuring instrument.

## 2. Calculators

There are two tools, each with two directions ("sub-tabs"):

| Tool | Elevation gain (forwards) | Working backwards |
| --- | --- | --- |
| Treadmill | distance + incline → elevation gain | target elevation + incline → distance needed |
| Stair stepper | floors → elevation gain | target elevation → floors needed |

Every result recalculates immediately whenever an input changes. There is no submit button.

### 2.1 Assumptions

- **Incline** is a percentage grade: 5 means 5%, not 5 degrees.
- **Treadmill gain** = distance × incline. This treats the distance as the horizontal distance. A treadmill actually measures distance along the sloping belt, so the figure is slightly high: about 1% at 15% incline and about 2% at 20%. This is accepted and documented, not a bug.
- **A floor** is a fixed `METRES_PER_FLOOR` of vertical gain (see Limits). The value is defined once, in `calc.js`.

### 2.2 Treadmill: elevation gain

Inputs:

- **Incline level**: a drop-down offering every whole percentage from `MIN_INCLINE_PERCENT` to `MAX_INCLINE_PERCENT`, plus a disabled placeholder ("Choose incline") selected initially.
- **Distance (km)**: a decimal number greater than 0 and at most `MAX_DISTANCE_KM`.

Result: `distance_km × 1000 × incline ÷ 100` metres, shown with at most 1 decimal place, e.g. `500 m`. The note beneath it repeats the inputs exactly as used: `10 km at 5% incline.`

### 2.3 Treadmill: distance needed

Inputs:

- **Incline level**: the same drop-down as above (a separate control, so each sub-tab keeps its own state).
- **Target elevation gain (m)**: a decimal number from `MIN_GAIN_METRES` to `MAX_GAIN_METRES`.

Result: `target_metres ÷ (incline × 10)` kilometres, shown with at most 2 decimal places, e.g. `10 km` or `3.33 km`. The note repeats the inputs: `500 m at 5% incline.`

This is the exact inverse of 2.2. It must never exceed `MAX_DISTANCE_KM`, because `MAX_GAIN_METRES` is the climb that takes exactly `MAX_DISTANCE_KM` at `MIN_INCLINE_PERCENT`.

### 2.4 Stair stepper: elevation gain

Input: **Number of floors**, a whole number from 0 to `MAX_FLOORS`.

Result: `floors × METRES_PER_FLOOR` metres, at most 2 decimal places, e.g. `97.5 m`. The note: `30 floors × 3.25 m per floor.` (`1 floor` in the singular.)

### 2.5 Stair stepper: floors needed

Input: **Target elevation gain (m)**: a decimal number from `MIN_GAIN_METRES` to `MAX_GAIN_METRES`.

Result: the **fewest whole floors that reach the target**, i.e. `target ÷ METRES_PER_FLOOR` rounded **up**, and never fewer than 1. Examples: 97.5 m → `30 floors` (exact); 100 m → `31 floors`; 1 m → `1 floor`.

Rounding must tolerate floating point noise: an answer that is mathematically a whole number of floors must not be rounded up to the next one, whatever the floor height.

The note shows the working. When the answer is exact: `97.5 m ÷ 3.25 m per floor = exactly 30 floors.` Otherwise: `100 m ÷ 3.25 m per floor ≈ 30.77, rounded up to 31 floors (100.75 m).`

### 2.6 Input states and messages

All four calculators follow the same rules. A field that is *empty* is a prompt, never an error. A field with a *bad value* shows one error message (the first of: the number field, then the drop-down) and clears the result to `—`.

| Situation | Result | Error shown | Note shown |
| --- | --- | --- | --- |
| Everything empty | `—` | no | Prompt to enter the values |
| One of two fields filled, the other empty | `—` | no | Prompt for the missing field |
| A field holds an invalid value | `—` | yes, the message from the table below | "Check your entries…" |
| Everything valid | the answer | no | The workings, as described above |

Unreadable text in a number field (for example `1e`, which the browser reports as an empty value) must be treated as an invalid value, not as empty.

Validation messages (produced by `calc.js`; numbers come from the Limits table):

| Field | Problem | Message |
| --- | --- | --- |
| Distance | not a plain decimal | `Enter the distance as a number, for example 4.5.` |
| Distance | 0 or negative | `Distance must be greater than 0 km.` |
| Distance | over the limit | `Distance must be 1,000 km or less.` |
| Incline | not a number | `Choose an incline as a number, for example 5.` |
| Incline | outside the range | `Incline must be between 1% and 20%.` |
| Floors | not a whole number | `Enter a whole number of floors (zero or more).` |
| Floors | over the limit | `Floors must be 10,000 or fewer.` |
| Target elevation | not a plain decimal | `Enter the target elevation as a number, for example 500.` |
| Target elevation | below the minimum | `Target elevation must be at least 1 m.` |
| Target elevation | over the limit | `Target elevation must be 10,000 m or less.` |

"Plain decimal" means digits with an optional sign and optional decimal point. Exponents (`1e3`), hexadecimal, `Infinity`, thousands separators and units are rejected.

### 2.7 Number display

- Numbers are formatted with the visitor's locale (`Intl.NumberFormat`).
- A result must never display as `-0`, and an input value must never be rounded for display in the note (the note shows the number actually used).
- Results are shown to the precision stated in 2.2 to 2.5.

## 3. Limits

These constants live in `calc.js`. The table below **must** match them exactly; `tests/project.test.js` fails if it does not, and fails if a constant is added to `calc.js` without a row here. HTML limits (`min`, `max`, the drop-down options) are filled in from these constants by `app.js`, never written by hand.

| Constant | Value | Meaning |
| --- | --- | --- |
| `METRES_PER_FLOOR` | 3.25 | Vertical metres in one stair-stepper floor |
| `MIN_INCLINE_PERCENT` | 1 | Lowest treadmill incline offered |
| `MAX_INCLINE_PERCENT` | 20 | Highest treadmill incline offered |
| `MAX_DISTANCE_KM` | 1000 | Largest treadmill distance accepted |
| `MAX_FLOORS` | 10000 | Largest floor count accepted |
| `MIN_GAIN_METRES` | 1 | Smallest target elevation accepted |
| `MAX_GAIN_METRES` | 10000 | Largest target elevation accepted |

The limits exist to catch typos (105 instead of 10.5) and to keep results finite.

## 4. Navigation and layout

- Two levels of tabs. The **tool tabs** (Treadmill, Stair stepper) switch between tools; inside each tool, **sub-tabs** switch between the two directions.
- Treadmill and its "Elevation gain" sub-tab are selected on first load.
- Switching tabs must not clear anything the user has typed. Each tab keeps its own inputs and result.
- Tabs follow the WAI-ARIA tabs pattern: `role="tablist"`, `role="tab"` with `aria-selected` and `aria-controls`, `role="tabpanel"` with `aria-labelledby`. Only the selected tab is in the tab order. Left and right arrows move between tabs (wrapping), and Home and End jump to the first and last. Each tablist behaves independently of the others.
- Mobile first: the layout works from 320 px wide and uses a two-column field grid only on wider screens. Text must not be blocked from zooming.

## 5. Offline and installation

- The service worker precaches the app shell listed in `APP_SHELL` in `sw.js`: the page, stylesheet, scripts, manifest and favicons. The install-time icons are deliberately excluded.
- Behaviour: **stale-while-revalidate**. Cached files are served immediately and refreshed from the network in the background. With nothing cached, the network is used; offline navigations fall back to the cached `index.html`, and other offline requests receive a plain `503` response.
- Only same-origin `GET` requests are handled. Only complete (`200`), same-origin responses are cached. Query strings are ignored when matching the cache. A failed cache write must never break a response.
- Caches are versioned (`trail-pal-vN`). Activating a new version deletes every older cache whose name starts with `trail-pal`, including the legacy unversioned `trail-pal`.
- **Whenever any file in `APP_SHELL` changes, the version must be incremented.**
- The app must be installable (valid manifest, icons including a maskable icon, registered service worker) and must not lock screen orientation.

## 6. Accessibility

- Every input has a visible label. Error messages use `role="alert"`; results sit in a polite live region so changes are announced.
- All interactive elements are reachable and operable by keyboard, with a visible focus indicator.
- Text meets WCAG AA contrast (4.5:1), including muted text and inactive tab labels.
- Motion respects `prefers-reduced-motion`.

## 7. Language and tone

- British English ("metres", "colour"), sentence case, plain language. The page language is `en-GB`.
- Error messages say what is wrong and what to do about it.

## 8. Non-goals

Accounts, saving or syncing results, history, social features, imperial units, decline (negative incline), step-count input for stair steppers, and any network dependency at runtime. If one of these is wanted, change this document first.
