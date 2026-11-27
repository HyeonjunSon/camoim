import {
  RIDE_AREAS, RIDE_RESORTS, RIDE_ROLES, RIDE_LIMITS, areaLabel, resortLabel,
  dayText, rideWhenText, combineDayTime, rideQuery, upcomingDays, RIDE_TIME_SLOTS,
  monthMatrix, monthTitle, countByDay, dayKey,
} from '../rides';

const server = require('../../../server/constants/rides');

describe('ride option lists stay in sync with the server', () => {
  it('areas, resorts and roles match server/constants/rides.js', () => {
    expect(RIDE_AREAS.map((a) => a.key).sort()).toEqual([...server.RIDE_AREAS].sort());
    expect(RIDE_RESORTS.map((r) => r.key).sort()).toEqual([...server.RIDE_RESORTS].sort());
    expect(RIDE_ROLES).toEqual(server.RIDE_ROLES);
  });

  it('client limits do not exceed what the server accepts', () => {
    for (const k of Object.keys(RIDE_LIMITS)) expect(RIDE_LIMITS[k]).toBe(server.RIDE_LIMITS[k]);
  });
});

describe('labels', () => {
  it('maps keys to Korean or English and falls back to the key', () => {
    expect(areaLabel('north_york', 'ko')).toBe('노스욕');
    expect(resortLabel('blue_mountain', 'en')).toBe('Blue Mountain');
    expect(resortLabel('whistler', 'ko')).toBe('whistler');
  });
});

describe('dates', () => {
  const sat = new Date(2026, 11, 19, 8, 0); // Sat Dec 19 2026, 08:00 local

  it('formats the day in both languages', () => {
    expect(dayText(sat, 'ko')).toBe('12월 19일 (토)');
    expect(dayText(sat, 'en')).toBe('Sat, Dec 19');
  });

  it('shows the time unless the trip is flexible', () => {
    expect(rideWhenText({ departAt: sat }, 'ko')).toBe('12월 19일 (토) 08:00');
    expect(rideWhenText({ departAt: sat, flexible: true }, 'en')).toBe('Sat, Dec 19 · time flexible');
  });

  it('combines a day and a slot in local time', () => {
    const d = combineDayTime(new Date(2026, 11, 19, 23, 59), '06:30');
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([19, 6, 30]);
  });

  it('turns a picked day into a one-day instant range', () => {
    const q = rideQuery({ role: 'driver', day: sat });
    expect(q.role).toBe('driver');
    expect(new Date(q.before) - new Date(q.after)).toBeGreaterThanOrEqual(23 * 3600_000);
    expect(new Date(q.after).getHours()).toBe(0);
  });

  it('starts the date row today and offers early-morning slots', () => {
    const days = upcomingDays(3, sat);
    expect(days[0].getDate()).toBe(19);
    expect(days[2].getDate()).toBe(21);
    expect(RIDE_TIME_SLOTS[0]).toBe('04:00');
    expect(RIDE_TIME_SLOTS).toContain('07:30');
  });
});

describe('month calendar', () => {
  it('pads December 2026 (starts on a Tuesday) to whole weeks', () => {
    const weeks = monthMatrix(new Date(2026, 11, 15));
    expect(weeks[0].slice(0, 2)).toEqual([null, null]);
    expect(weeks[0][2].getDate()).toBe(1);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('titles and counts in local days', () => {
    expect(monthTitle(new Date(2026, 11, 1), 'ko')).toBe('2026년 12월');
    expect(monthTitle(new Date(2026, 11, 1), 'en')).toBe('Dec 2026');
    const counts = countByDay([
      { departAt: new Date(2026, 11, 19, 7) },
      { departAt: new Date(2026, 11, 19, 23, 30) },
      { departAt: new Date(2026, 11, 20, 6) },
    ]);
    expect(counts).toEqual({ '2026-12-19': 2, '2026-12-20': 1 });
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
