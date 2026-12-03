'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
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
} = require('../calc.js');

// Floating point helper: results should match to well within a millimetre.
function assertClose(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, message ?? `${actual} is not close to ${expected}`);
}

const ok = (value) => ({ kind: 'ok', value });
const EMPTY = { kind: 'empty' };

// ------------------------------------------------------------
// Treadmill maths: elevation gain
// ------------------------------------------------------------
test('treadmillGainMetres: the README example (10 km at 5% is 500 m)', () => {
  assert.equal(treadmillGainMetres(10, 5), 500);
});

test('treadmillGainMetres: decimal distances and decimal inclines', () => {
  assert.equal(treadmillGainMetres(4.5, 3), 135);
  assert.equal(treadmillGainMetres(10, 2.5), 250);
  assert.equal(treadmillGainMetres(0.5, 1), 5);
});

test('treadmillGainMetres: multiplying before dividing keeps common values exact', () => {
  assert.equal(treadmillGainMetres(10.5, 3), 315);
  assert.equal(treadmillGainMetres(7.7, 4), 308);
});

test('treadmillGainMetres: a flat treadmill gains nothing, and "0 m" is not "-0"', () => {
  assert.equal(treadmillGainMetres(10, 0), 0);
  assert.ok(Object.is(treadmillGainMetres(10, 0), 0));
});

test('treadmillGainMetres: scales linearly with distance and with incline', () => {
  assertClose(treadmillGainMetres(20, 5), 2 * treadmillGainMetres(10, 5));
  assertClose(treadmillGainMetres(10, 10), 2 * treadmillGainMetres(10, 5));
});

test('treadmillGainMetres: smallest and largest allowed inputs stay finite', () => {
  assertClose(treadmillGainMetres(0.01, MIN_INCLINE_PERCENT), 0.1);
  assert.equal(treadmillGainMetres(MAX_DISTANCE_KM, MAX_INCLINE_PERCENT), 200000);
});

// ------------------------------------------------------------
// Treadmill maths: distance needed (working backwards)
// ------------------------------------------------------------
test('treadmillDistanceKm: the README example (500 m at 5% takes 10 km)', () => {
  assert.equal(treadmillDistanceKm(500, 5), 10);
});

test('treadmillDistanceKm: other exact and inexact answers', () => {
  assert.equal(treadmillDistanceKm(315, 3), 10.5);
  assertClose(treadmillDistanceKm(100, 3), 100 / 30);
  assertClose(treadmillDistanceKm(MIN_GAIN_METRES, MAX_INCLINE_PERCENT), 0.005);
});

test('treadmillDistanceKm: a steeper incline needs less distance', () => {
  let previous = Infinity;
  for (const incline of INCLINE_OPTIONS) {
    const distance = treadmillDistanceKm(500, incline);
    assert.ok(distance < previous, `${incline}% should need less than the previous incline`);
    previous = distance;
  }
});

test('treadmillDistanceKm: doubling the target doubles the distance', () => {
  assertClose(treadmillDistanceKm(1000, 7), 2 * treadmillDistanceKm(500, 7));
});

test('treadmillDistanceKm: is the exact inverse of treadmillGainMetres', () => {
  for (const incline of INCLINE_OPTIONS) {
    for (const distance of [0.01, 0.5, 4.5, 10.5, 42.195, 999]) {
      const gain = treadmillGainMetres(distance, incline);
      assertClose(treadmillDistanceKm(gain, incline), distance, `${distance} km at ${incline}%`);
    }
  }
});

test('treadmillDistanceKm: the biggest allowed target never needs more than the distance limit', () => {
  // This is why MAX_GAIN_METRES is 10,000: it is exactly the climb for MAX_DISTANCE_KM at the gentlest incline.
  assert.equal(treadmillDistanceKm(MAX_GAIN_METRES, MIN_INCLINE_PERCENT), MAX_DISTANCE_KM);

  for (const incline of INCLINE_OPTIONS) {
    assert.ok(treadmillDistanceKm(MAX_GAIN_METRES, incline) <= MAX_DISTANCE_KM, `${incline}%`);
  }
});

// ------------------------------------------------------------
// Stair stepper maths: elevation gain
// ------------------------------------------------------------
test('stairGainMetres: 3.25 metres per floor', () => {
  assert.equal(METRES_PER_FLOOR, 3.25);
  assert.equal(stairGainMetres(1), 3.25);
  assert.equal(stairGainMetres(30), 97.5);
  assert.equal(stairGainMetres(100), 325);
});

test('stairGainMetres: zero floors is exactly zero', () => {
  assert.ok(Object.is(stairGainMetres(0), 0));
});

test('stairGainMetres: the largest allowed count stays finite', () => {
  assert.equal(stairGainMetres(MAX_FLOORS), 32500);
});

// ------------------------------------------------------------
// Stair stepper maths: floors needed (working backwards)
// ------------------------------------------------------------
test('stairFloorsNeeded: an exact number of floors is not rounded up', () => {
  assert.deepEqual(stairFloorsNeeded(97.5), { exact: 30, whole: 30, isExact: true });
  assert.deepEqual(stairFloorsNeeded(6.5), { exact: 2, whole: 2, isExact: true });
  assert.deepEqual(stairFloorsNeeded(METRES_PER_FLOOR), { exact: 1, whole: 1, isExact: true });
});

test('stairFloorsNeeded: anything between floors is rounded up to the next whole floor', () => {
  const result = stairFloorsNeeded(100);
  assertClose(result.exact, 100 / 3.25);
  assert.equal(result.whole, 31);
  assert.equal(result.isExact, false);

  assert.equal(stairFloorsNeeded(3.26).whole, 2);
  assert.equal(stairFloorsNeeded(97.51).whole, 31);
});

test('stairFloorsNeeded: a target smaller than one floor still needs one floor, never zero', () => {
  const result = stairFloorsNeeded(MIN_GAIN_METRES);
  assert.equal(result.whole, 1);
  assert.equal(result.isExact, false);
  assertClose(result.exact, 1 / 3.25);
});

test('stairFloorsNeeded: even a vanishingly small target needs one floor (the parser cannot send these, but the function must not return 0)', () => {
  for (const target of [0.0001, 1e-9, 1e-12, 0]) {
    const result = stairFloorsNeeded(target);
    assert.equal(result.whole, 1, String(target));
    assert.equal(result.isExact, false, String(target));
  }
});

test('stairFloorsNeeded: the answer is the fewest whole floors that reach the target', () => {
  const targets = [1, 1.5, 2.2, 7.7, 12.99, 13, 13.01, 99.9, 100, 1234.5, 8848.86, MAX_GAIN_METRES];

  for (const target of targets) {
    const { whole } = stairFloorsNeeded(target);
    assert.ok(stairGainMetres(whole) >= target - 1e-9, `${whole} floors should reach ${target} m`);
    assert.ok(stairGainMetres(whole - 1) < target, `${whole - 1} floors should fall short of ${target} m`);
  }
});

test('stairFloorsNeeded: the largest allowed target is well inside the floor limit', () => {
  assert.equal(stairFloorsNeeded(MAX_GAIN_METRES).whole, 3077);
  assert.ok(stairFloorsNeeded(MAX_GAIN_METRES).whole <= MAX_FLOORS);
});

test('stairFloorsNeeded: round-trips with stairGainMetres for every floor count', () => {
  for (let floors = 1; floors <= 3077; floors++) {
    const result = stairFloorsNeeded(stairGainMetres(floors));
    assert.equal(result.whole, floors);
    assert.equal(result.isExact, true);
  }
});

test('stairFloorsNeeded: just over a whole number of floors rounds up', () => {
  for (let floors = 1; floors <= 3000; floors += 7) {
    assert.equal(stairFloorsNeeded(stairGainMetres(floors) + 0.01).whole, floors + 1);
  }
});

test('stairFloorsNeeded: floating point noise cannot round an exact answer up by a whole floor', () => {
  // A 3.2 m floor is not exact in binary: 3 floors is 9.600000000000001 m and
  // 9.6 / 3.2 is 2.9999999999999996. A naive Math.ceil gets 200 of the first
  // 2000 floor counts wrong. The tolerance in stairFloorsNeeded must not.
  for (const metresPerFloor of [3.2, 2.7, 0.1, 3.3]) {
    for (let floors = 1; floors <= 2000; floors++) {
      const result = stairFloorsNeeded(floors * metresPerFloor, metresPerFloor);
      assert.equal(result.whole, floors, `${floors} floors of ${metresPerFloor} m`);
      assert.equal(result.isExact, true, `${floors} floors of ${metresPerFloor} m`);
    }
  }
});

// ------------------------------------------------------------
// parseDistanceKm
// ------------------------------------------------------------
test('parseDistanceKm: nothing entered counts as empty, not an error', () => {
  assert.deepEqual(parseDistanceKm(''), EMPTY);
  assert.deepEqual(parseDistanceKm('   '), EMPTY);
  assert.deepEqual(parseDistanceKm(undefined), EMPTY);
  assert.deepEqual(parseDistanceKm(null), EMPTY);
});

test('parseDistanceKm: whole numbers, decimals and surrounding whitespace', () => {
  assert.deepEqual(parseDistanceKm('10'), ok(10));
  assert.deepEqual(parseDistanceKm('10.5'), ok(10.5));
  assert.deepEqual(parseDistanceKm(' 7 '), ok(7));
  assert.deepEqual(parseDistanceKm('.5'), ok(0.5));
  assert.deepEqual(parseDistanceKm('4.'), ok(4));
  assert.deepEqual(parseDistanceKm('0.01'), ok(0.01));
});

test('parseDistanceKm: zero and negative distances are rejected', () => {
  for (const text of ['0', '0.0', '-3', '-0.5', '-0']) {
    const result = parseDistanceKm(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /greater than 0/, text);
  }
});

test('parseDistanceKm: the upper limit is inclusive', () => {
  assert.deepEqual(parseDistanceKm(String(MAX_DISTANCE_KM)), ok(MAX_DISTANCE_KM));

  const result = parseDistanceKm('1000.01');
  assert.equal(result.kind, 'error');
  assert.match(result.message, /1,000 km or less/);
});

test('parseDistanceKm: absurd values are rejected rather than shown as infinity', () => {
  assert.equal(parseDistanceKm('1e306').kind, 'error');
  assert.equal(parseDistanceKm('9'.repeat(400)).kind, 'error');
});

test('parseDistanceKm: text that is not a plain decimal number is rejected', () => {
  for (const text of ['abc', '1,5', '1 2', 'Infinity', 'NaN', '0x10', '1e3', '--5', '5km', '?', '.', '+', '-']) {
    const result = parseDistanceKm(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /as a number/, text);
  }
});

// ------------------------------------------------------------
// parseInclinePercent and the incline drop-down options
// ------------------------------------------------------------
test('INCLINE_OPTIONS: whole percentages from the minimum to the maximum, in order', () => {
  assert.equal(MIN_INCLINE_PERCENT, 1);
  assert.equal(MAX_INCLINE_PERCENT, 20);
  assert.equal(INCLINE_OPTIONS.length, 20);
  assert.equal(INCLINE_OPTIONS[0], MIN_INCLINE_PERCENT);
  assert.equal(INCLINE_OPTIONS.at(-1), MAX_INCLINE_PERCENT);

  INCLINE_OPTIONS.forEach((value, index) => {
    assert.ok(Number.isInteger(value));
    if (index > 0) assert.equal(value, INCLINE_OPTIONS[index - 1] + 1);
  });
});

test('INCLINE_OPTIONS: cannot be changed by other code', () => {
  assert.ok(Object.isFrozen(INCLINE_OPTIONS));
});

test('INCLINE_OPTIONS: every option the drop-down offers is accepted by the parser', () => {
  for (const option of INCLINE_OPTIONS) {
    assert.deepEqual(parseInclinePercent(String(option)), ok(option));
  }
});

test('parseInclinePercent: nothing entered (the drop-down placeholder) counts as empty', () => {
  assert.deepEqual(parseInclinePercent(''), EMPTY);
  assert.deepEqual(parseInclinePercent('  '), EMPTY);
  assert.deepEqual(parseInclinePercent(undefined), EMPTY);
});

test('parseInclinePercent: decimals inside the range are accepted', () => {
  assert.deepEqual(parseInclinePercent('2.5'), ok(2.5));
  assert.deepEqual(parseInclinePercent(' 7.5 '), ok(7.5));
});

test('parseInclinePercent: both limits are inclusive', () => {
  assert.deepEqual(parseInclinePercent('1'), ok(1));
  assert.deepEqual(parseInclinePercent('20'), ok(20));
});

test('parseInclinePercent: values outside the range are rejected with the range in the message', () => {
  for (const text of ['0', '0.5', '-0', '-1', '20.5', '21', '100']) {
    const result = parseInclinePercent(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /between 1% and 20%/, text);
  }
});

test('parseInclinePercent: text that is not a plain decimal number is rejected', () => {
  for (const text of ['abc', '5%', '1e1', 'Infinity', '5,5', '?']) {
    const result = parseInclinePercent(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /as a number/, text);
  }
});

// ------------------------------------------------------------
// parseFloors
// ------------------------------------------------------------
test('parseFloors: nothing entered counts as empty', () => {
  assert.deepEqual(parseFloors(''), EMPTY);
  assert.deepEqual(parseFloors('  '), EMPTY);
  assert.deepEqual(parseFloors(undefined), EMPTY);
});

test('parseFloors: whole numbers including zero and leading zeros', () => {
  assert.deepEqual(parseFloors('30'), ok(30));
  assert.deepEqual(parseFloors('0'), ok(0));
  assert.deepEqual(parseFloors(' 12 '), ok(12));
  assert.deepEqual(parseFloors('007'), ok(7));
});

test('parseFloors: decimals, negatives and non-numbers are rejected', () => {
  for (const text of ['2.5', '-1', '1e2', 'abc', '3 floors', '1,000', '?', '-0']) {
    const result = parseFloors(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /whole number of floors/, text);
  }
});

test('parseFloors: the upper limit is inclusive', () => {
  assert.deepEqual(parseFloors(String(MAX_FLOORS)), ok(MAX_FLOORS));

  const result = parseFloors(String(MAX_FLOORS + 1));
  assert.equal(result.kind, 'error');
  assert.match(result.message, /10,000 or fewer/);
});

test('parseFloors: a huge digit string is rejected, not turned into Infinity', () => {
  assert.equal(parseFloors('9'.repeat(400)).kind, 'error');
});

// ------------------------------------------------------------
// parseTargetGainMetres (shared by both working-backwards calculators)
// ------------------------------------------------------------
test('parseTargetGainMetres: nothing entered counts as empty', () => {
  assert.deepEqual(parseTargetGainMetres(''), EMPTY);
  assert.deepEqual(parseTargetGainMetres('   '), EMPTY);
  assert.deepEqual(parseTargetGainMetres(undefined), EMPTY);
  assert.deepEqual(parseTargetGainMetres(null), EMPTY);
});

test('parseTargetGainMetres: whole numbers, decimals and surrounding whitespace', () => {
  assert.deepEqual(parseTargetGainMetres('500'), ok(500));
  assert.deepEqual(parseTargetGainMetres(' 100.5 '), ok(100.5));
  assert.deepEqual(parseTargetGainMetres('8848.86'), ok(8848.86));
  assert.deepEqual(parseTargetGainMetres('1.'), ok(1));
});

test('parseTargetGainMetres: both limits are inclusive', () => {
  assert.equal(MIN_GAIN_METRES, 1);
  assert.equal(MAX_GAIN_METRES, 10000);
  assert.deepEqual(parseTargetGainMetres('1'), ok(MIN_GAIN_METRES));
  assert.deepEqual(parseTargetGainMetres('10000'), ok(MAX_GAIN_METRES));
});

test('parseTargetGainMetres: below the minimum (including zero and negatives) is rejected', () => {
  for (const text of ['0.99', '0.5', '0', '0.0', '-0', '-5']) {
    const result = parseTargetGainMetres(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /at least 1 m/, text);
  }
});

test('parseTargetGainMetres: above the maximum is rejected', () => {
  for (const text of ['10000.01', '10001', '1000000', '9'.repeat(400)]) {
    const result = parseTargetGainMetres(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /10,000 m or less/, text);
  }
});

test('parseTargetGainMetres: text that is not a plain decimal number is rejected', () => {
  for (const text of ['abc', '1,5', '500m', 'Infinity', 'NaN', '0x10', '1e3', '1e306', '?', '.', '-']) {
    const result = parseTargetGainMetres(text);
    assert.equal(result.kind, 'error', text);
    assert.match(result.message, /as a number/, text);
  }
});

// ------------------------------------------------------------
// Parsing and maths together: the flows the page performs
// ------------------------------------------------------------
test('end to end: typed text to elevation gain', () => {
  const distance = parseDistanceKm('10.5');
  const incline = parseInclinePercent('3');
  assert.equal(distance.kind, 'ok');
  assert.equal(incline.kind, 'ok');
  assert.equal(treadmillGainMetres(distance.value, incline.value), 315);

  const floors = parseFloors('30');
  assert.equal(floors.kind, 'ok');
  assert.equal(stairGainMetres(floors.value), 97.5);
});

test('end to end: typed text to distance needed and floors needed', () => {
  const incline = parseInclinePercent('5');
  const target = parseTargetGainMetres('500');
  assert.equal(incline.kind, 'ok');
  assert.equal(target.kind, 'ok');
  assert.equal(treadmillDistanceKm(target.value, incline.value), 10);

  const stairTarget = parseTargetGainMetres('100');
  assert.equal(stairTarget.kind, 'ok');
  assert.equal(stairFloorsNeeded(stairTarget.value).whole, 31);
});

test('end to end: working forwards then backwards gives back what you started with', () => {
  const gain = treadmillGainMetres(parseDistanceKm('12.5').value, parseInclinePercent('8').value);
  assert.equal(gain, 1000);
  assert.equal(treadmillDistanceKm(parseTargetGainMetres(String(gain)).value, 8), 12.5);

  const stairGain = stairGainMetres(parseFloors('42').value);
  assert.equal(stairFloorsNeeded(parseTargetGainMetres(String(stairGain)).value).whole, 42);
});
