import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterStays, moveInLimit, moveInText, stayCityCounts, stayCityKey } from './stays.ts';
import type { Stay } from './types.ts';

// 2027-01-31 23:00 in Toronto is already Feb 1 in UTC — the board must use Toronto's date.
const lateJan = new Date('2027-02-01T04:00:00Z');

const s = (o: Partial<Stay>): Stay => ({
  id: '1', title: 't', stayType: 'roomrent', price: 900, priceUnit: 'month', images: [],
  status: 'active', lat: null, lng: null, conditions: [], moveInDate: '', createdAt: '2027-01-01', ...o,
});

test('move-in limits use the Toronto date', () => {
  assert.equal(moveInLimit('now', lateJan), '2027-01-31');
  assert.equal(moveInLimit('thisMonth', lateJan), '2027-01-31');
  assert.equal(moveInLimit('nextMonth', lateJan), '2027-02-28');
  assert.equal(moveInLimit('', lateJan), null);
});

test('filters by type, monthly price, gender and move-in', () => {
  const list = [
    s({ id: 'a' }),
    s({ id: 'b', stayType: 'minbak', price: 50, priceUnit: 'night' }),
    s({ id: 'c', price: 1200, conditions: ['femaleOnly'] }),
    s({ id: 'd', conditions: ['maleOnly'], moveInDate: '2027-03-01' }),
  ];
  assert.deepEqual(filterStays(list, { type: 'minbak' }, lateJan).map((x) => x.id), ['b']);
  assert.deepEqual(filterStays(list, { maxPrice: 1000 }, lateJan).map((x) => x.id).sort(), ['a', 'd']);
  assert.deepEqual(filterStays(list, { gender: 'male' }, lateJan).map((x) => x.id).sort(), ['a', 'b', 'd']);
  assert.deepEqual(filterStays(list, { moveIn: 'nextMonth' }, lateJan).map((x) => x.id).sort(), ['a', 'b', 'c']);
});

test('open listings come first, newest first', () => {
  const list = [s({ id: 'x', status: 'closed', createdAt: '2027-01-20' }), s({ id: 'y', createdAt: '2027-01-02' }), s({ id: 'z', createdAt: '2027-01-09' })];
  assert.deepEqual(filterStays(list, {}, lateJan).map((x) => x.id), ['z', 'y', 'x']);
});

test('move-in text', () => {
  assert.equal(moveInText('2027-01-05', 'ko', '즉시'), '1월 5일');
  assert.equal(moveInText('2027-01-05', 'en', 'Now'), 'Jan 5');
  assert.equal(moveInText('immediate', 'ko', '즉시 입주'), '즉시 입주');
  assert.equal(moveInText('3월 초', 'ko', '즉시'), '3월 초');
});

test('city filter folds legacy lowercase cities into the chip key', () => {
  const list = [
    s({ id: 'a', city: 'Toronto' }),
    s({ id: 'b', city: 'toronto' }),
    s({ id: 'c', city: 'Vancouver' }),
    s({ id: 'd', city: 'Toronto', status: 'closed' }),
    s({ id: 'e', city: '' }),
  ];
  assert.equal(stayCityKey('toronto'), 'Toronto');
  assert.equal(stayCityKey(undefined), '');
  assert.deepEqual(filterStays(list, { city: 'Toronto' }, lateJan).map((x) => x.id), ['a', 'b', 'd']);
  assert.equal(filterStays(list, { city: '' }, lateJan).length, 5);
  // Counts are open listings only, busiest city first; city-less rows are left out
  assert.deepEqual(stayCityCounts(list), [{ city: 'Toronto', count: 2 }, { city: 'Vancouver', count: 1 }]);
});
