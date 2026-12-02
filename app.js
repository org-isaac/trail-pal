// ------------------------------------------------------------
// Tabs: show one panel at a time. The same code drives the main tool tabs
// (Treadmill / Stair stepper) and the sub-tabs inside each tool
// (Elevation gain / Distance or floors needed). Each tablist works on its
// own tabs only, so nested tablists never interfere with each other.
// ------------------------------------------------------------
function setUpTabs(tablist) {
  const tabs = Array.from(tablist.querySelectorAll(':scope > [role="tab"]'));

  function activateTab(activeTab, moveFocus = false) {
    tabs.forEach((tab) => {
      const isActive = tab === activeTab;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));

      tab.setAttribute('aria-selected', String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      panel.hidden = !isActive;
    });

    if (moveFocus) {
      activeTab.focus();
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => activateTab(tab));

    // Support left/right arrows and Home/End for keyboard users.
    tab.addEventListener('keydown', (event) => {
      const currentIndex = tabs.indexOf(tab);
      let nextIndex = currentIndex;

      if (event.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = tabs.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      activateTab(tabs[nextIndex], true);
    });
  });
}

document.querySelectorAll('[role="tablist"]').forEach(setUpTabs);

// ------------------------------------------------------------
// Shared helpers for displaying results and validation messages.
// The calculation and validation rules live in calc.js (and are unit tested);
// this file only reads the inputs and updates the page.
// ------------------------------------------------------------
const {
  METRES_PER_FLOOR,
  MAX_DISTANCE_KM,
  MAX_FLOORS,
  MIN_GAIN_METRES,
  MAX_GAIN_METRES,
  INCLINE_OPTIONS,
  parseDistanceKm,
  parseInclinePercent,
  parseFloors,
  parseTargetGainMetres,
  treadmillGainMetres,
  treadmillDistanceKm,
  stairGainMetres,
  stairFloorsNeeded,
} = window.TrailPalCalc;

function showError(element, message) {
  element.textContent = message;
  element.hidden = message.length === 0;
}

function clearResult(resultElement, noteElement, note) {
  resultElement.textContent = '—';
  noteElement.textContent = note;
}

function formatNumber(value, maximumFractionDigits) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits }).format(value);
}

function formatMetres(metres, decimalPlaces = 1) {
  // `metres === 0 ? 0 : metres` stops a negative zero being shown as "-0 m".
  return `${formatNumber(metres === 0 ? 0 : metres, decimalPlaces)} m`;
}

function formatFloors(count) {
  return `${formatNumber(count, 0)} ${count === 1 ? 'floor' : 'floors'}`;
}

// A number input reports '' both when it is empty and when it holds text the
// browser cannot read as a number (for example "1e"). badInput tells the two
// apart, so unreadable text is reported rather than treated as "nothing yet".
function readField(input) {
  return input.validity.badInput ? '?' : input.value;
}

// Wires a calculator's inputs to its update function.
// 'input' updates as the user types; 'change' covers drop-downs, spinners and paste.
function onFieldChange(fields, update) {
  fields.forEach((field) => {
    field.addEventListener('input', update);
    field.addEventListener('change', update);
  });
}

// ------------------------------------------------------------
// Treadmill: elevation gain.
// Assumption: incline is a percentage grade (e.g. 5 = 5%). The drop-downs are
// filled from calc.js so the choices always match the validation limits.
// ------------------------------------------------------------
const inclineInput = document.getElementById('incline-level');
const distanceInput = document.getElementById('distance-km');
const treadmillError = document.getElementById('treadmill-error');
const treadmillResult = document.getElementById('treadmill-result');
const treadmillNote = document.getElementById('treadmill-note');

const reverseInclineInput = document.getElementById('reverse-incline-level');
const targetGainTreadmillInput = document.getElementById('target-gain-treadmill');
const treadmillReverseError = document.getElementById('treadmill-reverse-error');
const treadmillReverseResult = document.getElementById('treadmill-reverse-result');
const treadmillReverseNote = document.getElementById('treadmill-reverse-note');

[inclineInput, reverseInclineInput].forEach((select) => {
  INCLINE_OPTIONS.forEach((percent) => {
    const option = document.createElement('option');
    option.value = String(percent);
    option.textContent = `${percent}%`;
    select.appendChild(option);
  });
});

// Limits come from calc.js so the form and the validation always agree.
distanceInput.max = MAX_DISTANCE_KM;

function updateTreadmillResult() {
  showError(treadmillError, '');

  const incline = parseInclinePercent(readField(inclineInput));
  const distance = parseDistanceKm(readField(distanceInput));

  // Report a problem only once a value has actually been entered. Leaving the
  // other field empty is not an error, just a prompt for the next step.
  const problem = [distance, incline].find((field) => field.kind === 'error');
  if (problem) {
    clearResult(treadmillResult, treadmillNote, 'Check your entries to calculate your climb.');
    showError(treadmillError, problem.message);
    return;
  }

  if (incline.kind === 'empty' && distance.kind === 'empty') {
    clearResult(
      treadmillResult,
      treadmillNote,
      'Enter your incline and distance to see your climb.'
    );
    return;
  }

  if (incline.kind === 'empty') {
    clearResult(treadmillResult, treadmillNote, 'Choose an incline to complete the calculation.');
    return;
  }

  if (distance.kind === 'empty') {
    clearResult(treadmillResult, treadmillNote, 'Now enter your distance in kilometres.');
    return;
  }

  const elevationGain = treadmillGainMetres(distance.value, incline.value);

  treadmillResult.textContent = formatMetres(elevationGain, 1);
  // Show the numbers exactly as used in the calculation (no hidden rounding).
  treadmillNote.textContent =
    `${formatNumber(distance.value, 20)} km at ${formatNumber(incline.value, 20)}% incline.`;
}

onFieldChange([inclineInput, distanceInput], updateTreadmillResult);

// ------------------------------------------------------------
// Treadmill: distance needed for a target elevation gain.
// ------------------------------------------------------------
targetGainTreadmillInput.min = MIN_GAIN_METRES;
targetGainTreadmillInput.max = MAX_GAIN_METRES;

function updateTreadmillReverseResult() {
  showError(treadmillReverseError, '');

  const incline = parseInclinePercent(readField(reverseInclineInput));
  const target = parseTargetGainMetres(readField(targetGainTreadmillInput));

  const problem = [target, incline].find((field) => field.kind === 'error');
  if (problem) {
    clearResult(
      treadmillReverseResult,
      treadmillReverseNote,
      'Check your entries to calculate the distance.'
    );
    showError(treadmillReverseError, problem.message);
    return;
  }

  if (incline.kind === 'empty' && target.kind === 'empty') {
    clearResult(
      treadmillReverseResult,
      treadmillReverseNote,
      'Enter your target elevation and incline to see the distance.'
    );
    return;
  }

  if (incline.kind === 'empty') {
    clearResult(
      treadmillReverseResult,
      treadmillReverseNote,
      'Choose an incline to complete the calculation.'
    );
    return;
  }

  if (target.kind === 'empty') {
    clearResult(
      treadmillReverseResult,
      treadmillReverseNote,
      'Now enter your target elevation in metres.'
    );
    return;
  }

  const distanceKm = treadmillDistanceKm(target.value, incline.value);

  treadmillReverseResult.textContent = `${formatNumber(distanceKm, 2)} km`;
  treadmillReverseNote.textContent =
    `${formatNumber(target.value, 20)} m at ${formatNumber(incline.value, 20)}% incline.`;
}

onFieldChange([reverseInclineInput, targetGainTreadmillInput], updateTreadmillReverseResult);

// ------------------------------------------------------------
// Stair stepper: elevation gain.
// ------------------------------------------------------------
const floorInput = document.getElementById('floor-count');
const stairsError = document.getElementById('stairs-error');
const stairsResult = document.getElementById('stairs-result');
const stairsNote = document.getElementById('stairs-note');

floorInput.max = MAX_FLOORS;

// The floor height is written in the page text too; fill it from the constant
// so the wording can never drift from the calculation.
document.querySelectorAll('[data-floor-height]').forEach((element) => {
  element.textContent = formatNumber(METRES_PER_FLOOR, 2);
});

function updateStairsResult() {
  showError(stairsError, '');

  const floors = parseFloors(readField(floorInput));

  // Keep the default prompt until the user enters something.
  if (floors.kind === 'empty') {
    clearResult(stairsResult, stairsNote, 'Enter your floors to see your climb.');
    return;
  }

  if (floors.kind === 'error') {
    clearResult(stairsResult, stairsNote, 'Enter a whole number of floors to calculate your climb.');
    showError(stairsError, floors.message);
    return;
  }

  const elevationGain = stairGainMetres(floors.value);

  stairsResult.textContent = formatMetres(elevationGain, 2);
  stairsNote.textContent =
    `${formatFloors(floors.value)} × ${formatNumber(METRES_PER_FLOOR, 2)} m per floor.`;
}

onFieldChange([floorInput], updateStairsResult);

// ------------------------------------------------------------
// Stair stepper: floors needed for a target elevation gain.
// Floors are whole, so the answer is rounded up to reach the target.
// ------------------------------------------------------------
const targetGainStairsInput = document.getElementById('target-gain-stairs');
const stairsReverseError = document.getElementById('stairs-reverse-error');
const stairsReverseResult = document.getElementById('stairs-reverse-result');
const stairsReverseNote = document.getElementById('stairs-reverse-note');

targetGainStairsInput.min = MIN_GAIN_METRES;
targetGainStairsInput.max = MAX_GAIN_METRES;

function updateStairsReverseResult() {
  showError(stairsReverseError, '');

  const target = parseTargetGainMetres(readField(targetGainStairsInput));

  if (target.kind === 'empty') {
    clearResult(
      stairsReverseResult,
      stairsReverseNote,
      'Enter your target elevation to see the floors needed.'
    );
    return;
  }

  if (target.kind === 'error') {
    clearResult(
      stairsReverseResult,
      stairsReverseNote,
      'Enter a target elevation in metres to calculate the floors needed.'
    );
    showError(stairsReverseError, target.message);
    return;
  }

  const { exact, whole, isExact } = stairFloorsNeeded(target.value);
  const workings = `${formatNumber(target.value, 20)} m ÷ ${formatNumber(METRES_PER_FLOOR, 2)} m per floor`;

  stairsReverseResult.textContent = formatFloors(whole);
  stairsReverseNote.textContent = isExact
    ? `${workings} = exactly ${formatFloors(whole)}.`
    : `${workings} ≈ ${formatNumber(exact, 2)}, rounded up to ${formatFloors(whole)} (${formatMetres(stairGainMetres(whole), 2)}).`;
}

onFieldChange([targetGainStairsInput], updateStairsReverseResult);

// ------------------------------------------------------------
// Start-up: browsers can restore previously typed values on reload or when
// navigating back without firing any input event, so work out the results
// once now (and again if the page is restored from the back/forward cache).
// ------------------------------------------------------------
function refreshAllResults() {
  updateTreadmillResult();
  updateTreadmillReverseResult();
  updateStairsResult();
  updateStairsReverseResult();
}

refreshAllResults();
window.addEventListener('pageshow', refreshAllResults);
