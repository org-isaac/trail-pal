// ------------------------------------------------------------
// Trail Pal calculation logic.
//
// Pure functions only: no DOM access, so everything here can be unit tested
// in Node (see tests/). In the browser this file is loaded as a classic
// script and exposes `window.TrailPalCalc`; in Node it is a CommonJS module.
// It deliberately avoids ES module syntax so the app still works when
// index.html is opened directly from disk.
//
// The behaviour described here is specified in SPEC.md. The limits table in
// SPEC.md must match the constants below (tests/project.test.js checks it).
// ------------------------------------------------------------
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TrailPalCalc = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Assumption: one stair-stepper "floor" is 3.25 metres of vertical gain.
  const METRES_PER_FLOOR = 3.25;

  // Sanity limits. They catch typos (105 instead of 10.5) and keep results finite.
  const MIN_INCLINE_PERCENT = 1;
  const MAX_INCLINE_PERCENT = 20;
  const MAX_DISTANCE_KM = 1000;
  const MAX_FLOORS = 10000;

  // Target elevation gain for the "working backwards" calculators. 10,000 m is
  // a little more than Everest. It is also the climb that takes exactly
  // MAX_DISTANCE_KM at the gentlest incline (1%), so a treadmill answer can
  // never exceed the distance limit.
  const MIN_GAIN_METRES = 1;
  const MAX_GAIN_METRES = 10000;

  // Tolerance for floating point noise when rounding a floor count up.
  const FLOOR_ROUNDING_TOLERANCE = 1e-9;

  // The values offered by the incline drop-downs (whole percentages).
  const INCLINE_OPTIONS = Object.freeze(
    Array.from(
      { length: MAX_INCLINE_PERCENT - MIN_INCLINE_PERCENT + 1 },
      (_, index) => MIN_INCLINE_PERCENT + index
    )
  );

  const DECIMAL_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
  const WHOLE_NUMBER_PATTERN = /^\d+$/;

  function formatLimit(value) {
    return new Intl.NumberFormat('en-GB').format(value);
  }

  // Avoids "-0" appearing on screen when someone types "-0".
  function normaliseZero(value) {
    return value === 0 ? 0 : value;
  }

  // Each parser returns one of:
  //   { kind: 'empty' }                   nothing entered yet
  //   { kind: 'error', message }          something entered, but unusable
  //   { kind: 'ok', value }               a valid number
  const EMPTY = Object.freeze({ kind: 'empty' });

  function fail(message) {
    return { kind: 'error', message };
  }

  function parseDistanceKm(text) {
    const trimmed = String(text ?? '').trim();

    if (trimmed === '') {
      return EMPTY;
    }
    if (!DECIMAL_PATTERN.test(trimmed)) {
      return fail('Enter the distance as a number, for example 4.5.');
    }

    const value = Number(trimmed);

    if (value <= 0) {
      return fail('Distance must be greater than 0 km.');
    }
    if (value > MAX_DISTANCE_KM) {
      return fail(`Distance must be ${formatLimit(MAX_DISTANCE_KM)} km or less.`);
    }
    return { kind: 'ok', value };
  }

  function parseInclinePercent(text) {
    const trimmed = String(text ?? '').trim();

    if (trimmed === '') {
      return EMPTY;
    }
    if (!DECIMAL_PATTERN.test(trimmed)) {
      return fail('Choose an incline as a number, for example 5.');
    }

    const value = Number(trimmed);

    if (value < MIN_INCLINE_PERCENT || value > MAX_INCLINE_PERCENT) {
      return fail(`Incline must be between ${MIN_INCLINE_PERCENT}% and ${MAX_INCLINE_PERCENT}%.`);
    }
    return { kind: 'ok', value };
  }

  function parseFloors(text) {
    const trimmed = String(text ?? '').trim();

    if (trimmed === '') {
      return EMPTY;
    }
    if (!WHOLE_NUMBER_PATTERN.test(trimmed)) {
      return fail('Enter a whole number of floors (zero or more).');
    }

    const value = Number(trimmed);

    if (value > MAX_FLOORS) {
      return fail(`Floors must be ${formatLimit(MAX_FLOORS)} or fewer.`);
    }
    return { kind: 'ok', value: normaliseZero(value) };
  }

  // Target elevation gain in metres, shared by both "working backwards" tools.
  function parseTargetGainMetres(text) {
    const trimmed = String(text ?? '').trim();

    if (trimmed === '') {
      return EMPTY;
    }
    if (!DECIMAL_PATTERN.test(trimmed)) {
      return fail('Enter the target elevation as a number, for example 500.');
    }

    const value = Number(trimmed);

    if (value < MIN_GAIN_METRES) {
      return fail(`Target elevation must be at least ${MIN_GAIN_METRES} m.`);
    }
    if (value > MAX_GAIN_METRES) {
      return fail(`Target elevation must be ${formatLimit(MAX_GAIN_METRES)} m or less.`);
    }
    return { kind: 'ok', value };
  }

  // Treadmill: the incline is a percentage grade (5 means 5%, not 5 degrees).
  // Multiplying before dividing keeps common inputs exact in floating point
  // (10.5 km at 3% is exactly 315 m).
  function treadmillGainMetres(distanceKm, inclinePercent) {
    return (distanceKm * 1000 * inclinePercent) / 100;
  }

  // Treadmill, working backwards: the distance that climbs the target at the
  // given incline. This is the inverse of treadmillGainMetres.
  function treadmillDistanceKm(targetGainMetres, inclinePercent) {
    return targetGainMetres / (inclinePercent * 10);
  }

  function stairGainMetres(floors) {
    return floors * METRES_PER_FLOOR;
  }

  // Stair stepper, working backwards. Floors are whole, so the answer is
  // rounded up: it is the fewest floors that reach the target.
  //   exact   the fractional number of floors (target / metres per floor)
  //   whole   exact rounded up to a whole floor (never fewer than 1)
  //   isExact true when the target is a whole number of floors already
  // The tolerance stops floating point noise rounding an exact answer up by a
  // whole floor (with a 3.2 m floor, 3 floors is 9.600000000000001 m, which
  // would otherwise come back as 4 floors).
  function stairFloorsNeeded(targetGainMetres, metresPerFloor = METRES_PER_FLOOR) {
    const exact = targetGainMetres / metresPerFloor;
    const whole = Math.max(1, Math.ceil(exact - FLOOR_ROUNDING_TOLERANCE));

    return {
      exact,
      whole,
      isExact: Math.abs(whole - exact) <= FLOOR_ROUNDING_TOLERANCE,
    };
  }

  return {
    METRES_PER_FLOOR,
    MIN_INCLINE_PERCENT,
    MAX_INCLINE_PERCENT,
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
  };
}));
