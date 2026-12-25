import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getISTDateString,
  isAttendanceDateEditable,
  isAttendanceWindowOpen
} from '../routes/attendanceRoutes.js';

test('attendance can only be edited for the current date', () => {
  const today = '2026-12-26';

  assert.equal(isAttendanceDateEditable(today, today), true);
  assert.equal(isAttendanceDateEditable('2026-12-25', today), false);
  assert.equal(isAttendanceDateEditable('2026-12-27', today), false);
  assert.equal(isAttendanceDateEditable('2026/12/25', today), false);
});

test('attendance date follows IST when the server is still on the previous UTC date', () => {
  const afterMidnightIST = new Date('2026-12-25T20:01:00.000Z');

  assert.equal(getISTDateString(afterMidnightIST), '2026-12-26');
  assert.equal(isAttendanceDateEditable('2026-12-26', getISTDateString(afterMidnightIST)), true);
});

test('attendance window honors the configured IST start and end minutes', () => {
  assert.equal(isAttendanceWindowOpen(new Date('2026-12-26T14:29:00.000Z')), false);
  assert.equal(isAttendanceWindowOpen(new Date('2026-12-26T14:30:00.000Z')), true);
  assert.equal(isAttendanceWindowOpen(new Date('2026-12-26T18:29:00.000Z')), true);
  assert.equal(isAttendanceWindowOpen(new Date('2026-12-26T18:30:00.000Z')), false);
});
