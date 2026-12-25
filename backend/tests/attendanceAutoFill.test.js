import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextISTNoon,
  getPreviousISTDateString
} from '../utils/attendanceAutoFill.js';

test('attendance auto-fill uses the previous calendar date in IST', () => {
  assert.equal(getPreviousISTDateString('2026-12-26'), '2026-12-25');
  assert.equal(getPreviousISTDateString('2026-01-01'), '2025-12-31');
  assert.equal(getPreviousISTDateString('2026-12/26'), null);
});

test('attendance scheduler chooses 12 PM IST today or tomorrow', () => {
  const beforeNoon = new Date('2026-12-25T06:29:59.000Z');
  const atNoon = new Date('2026-12-25T06:30:00.000Z');
  const afterNoon = new Date('2026-12-25T06:30:01.000Z');

  assert.equal(getNextISTNoon(beforeNoon).toISOString(), '2026-12-25T06:30:00.000Z');
  assert.equal(getNextISTNoon(atNoon).toISOString(), '2026-12-26T06:30:00.000Z');
  assert.equal(getNextISTNoon(afterNoon).toISOString(), '2026-12-26T06:30:00.000Z');
});
