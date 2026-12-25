import test from 'node:test';
import assert from 'node:assert/strict';
import LostFoundItem from '../models/LostFoundItem.js';
import LostFoundResponse from '../models/LostFoundResponse.js';

test('lost and found posts require details and default to open', () => {
  const item = new LostFoundItem({
    type: 'Lost',
    title: 'Blue notebook',
    description: 'A blue notebook with a name written inside.',
    location: 'Library',
    dateOccurred: '2026-12-24',
    posterId: '507f1f77bcf86cd799439011',
    posterName: 'Test Student'
  });

  assert.equal(item.status, 'Open');
  assert.equal(item.category, 'Other');
  assert.equal(item.returnResponseId, null);
  assert.equal(item.returnConfirmedById, null);
  assert.equal(item.validateSync(), undefined);
});

test('lost and found posts reject invalid types and statuses', () => {
  const item = new LostFoundItem({
    type: 'Missing',
    title: 'Notebook',
    description: 'Blue notebook',
    location: 'Library',
    dateOccurred: '2026-12-24',
    status: 'Pending',
    posterId: '507f1f77bcf86cd799439011',
    posterName: 'Test Student'
  });

  const error = item.validateSync();
  assert.ok(error.errors.type);
  assert.ok(error.errors.status);
});

test('lost and found responses default to pending and require a message', () => {
  const response = new LostFoundResponse({
    itemId: '507f1f77bcf86cd799439011',
    responderId: '507f1f77bcf86cd799439012',
    message: 'I found the notebook near the library.'
  });

  assert.equal(response.status, 'Pending');
  assert.equal(response.shareContact, false);
  assert.equal(response.contactEmail, '');
  assert.equal(response.validateSync(), undefined);
});
