import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  RIDE_AREAS, RIDE_RESORTS, RIDE_ROLES, RIDE_LIMITS, areaLabel, resortLabel,
  torontoInstant, torontoDateKey, torontoTime, addDaysToKey, dayKeyText, rideWhenText, rideApiQuery,
} from './rides.ts';

test('option keys match server/constants/rides.js', async () => {
  // @ts-expect-error -- plain CommonJS from the server, no type declarations
  const server = (await import('../../../server/constants/rides.js')).default;
  assert.deepEqual(RIDE_AREAS.map((a) => a.key).sort(), [...server.RIDE_AREAS].sort());
  assert.deepEqual(RIDE_RESORTS.map((r) => r.key).sort(), [...server.RIDE_RESORTS].sort());
  assert.deepEqual([...RIDE_ROLES], server.RIDE_ROLES);
  for (const [k, v] of Object.entries(RIDE_LIMITS)) assert.equal(v, (server.RIDE_LIMITS as Record<string, number>)[k], k);
});

test('labels fall back to the raw key', () => {
  assert.equal(areaLabel('north_york'), '노스욕');
  assert.equal(resortLabel('blue_mountain', 'en'), 'Blue Mountain');
  assert.equal(resortLabel('whistler', 'en'), 'whistler');
});

test('Toronto wall-clock times convert correctly in winter and summer', () => {
  // EST (UTC-5) in December, EDT (UTC-4) in July
  assert.equal(torontoInstant('2026-12-19', '07:00').toISOString(), '2026-12-19T12:00:00.000Z');
  assert.equal(torontoInstant('2026-07-04', '07:00').toISOString(), '2026-07-04T11:00:00.000Z');
  // Round trip, regardless of the process time zone
  const at = torontoInstant('2026-12-19', '23:30');
  assert.equal(torontoDateKey(at), '2026-12-19');
  assert.equal(torontoTime(at), '23:30');
});

test('a day range across the November DST change is 25 hours long', () => {
  const start = torontoInstant('2026-11-01');
  const end = torontoInstant(addDaysToKey('2026-11-01', 1));
  assert.equal((end.getTime() - start.getTime()) / 3600_000, 25);
});

test('date text in both languages', () => {
  assert.equal(dayKeyText('2026-12-19'), '12월 19일 (토)');
  assert.equal(dayKeyText('2026-12-19', 'en'), 'Sat, Dec 19');
  const departAt = torontoInstant('2026-12-19', '08:00').toISOString();
  assert.equal(rideWhenText({ departAt, flexible: false }), '12월 19일 (토) 08:00');
  assert.equal(rideWhenText({ departAt, flexible: true }, 'en'), 'Sat, Dec 19 · time flexible');
});

test('api query drops unknown filter values and turns a day into a range', () => {
  const q = new URLSearchParams(rideApiQuery({ role: 'driver', from: 'nowhere', to: 'horseshoe', day: '2026-12-19' }));
  assert.equal(q.get('role'), 'driver');
  assert.equal(q.get('from'), null);
  assert.equal(q.get('to'), 'horseshoe');
  assert.equal(q.get('after'), '2026-12-19T05:00:00.000Z');
  assert.equal(q.get('before'), '2026-12-20T05:00:00.000Z');
});

test('month grid pads to whole Sunday-first weeks', async () => {
  const { monthGrid, addMonths, monthTitle, countByDay } = await import('./rides.ts');
  const dec = monthGrid('2026-12'); // Dec 1 2026 is a Tuesday
  assert.deepEqual(dec[0].slice(0, 3), [null, null, '2026-12-01']);
  assert.equal(dec.flat().filter(Boolean).length, 31);
  assert.ok(dec.every((w) => w.length === 7));
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(monthTitle('2026-12'), '2026년 12월');
  assert.equal(monthTitle('2026-12', 'en'), 'Dec 2026');
  const counts = countByDay([
    { departAt: torontoInstant('2026-12-19', '07:00').toISOString() },
    { departAt: torontoInstant('2026-12-19', '23:30').toISOString() },
  ]);
  assert.deepEqual(counts, { '2026-12-19': 2 });
});
