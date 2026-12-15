import { filterStays, moveInLimit, monthlyPrice, stayCityKey, stayCityCounts } from '../stays';

const now = new Date(2027, 0, 15); // Jan 15 2027, local
const s = (o) => ({ stayType: 'roomrent', price: 900, priceUnit: 'month', conditions: [], moveInDate: '', status: 'active', createdAt: '2027-01-01', ...o });

describe('moveInLimit', () => {
  it('maps the move-in filters to a last date', () => {
    expect(moveInLimit('now', now)).toBe('2027-01-15');
    expect(moveInLimit('thisMonth', now)).toBe('2027-01-31');
    expect(moveInLimit('nextMonth', now)).toBe('2027-02-28');
    expect(moveInLimit('', now)).toBeNull();
  });
});

describe('filterStays', () => {
  it('filters by type and price (nightly as 30 nights)', () => {
    const list = [s({ id: 1 }), s({ id: 2, stayType: 'minbak' }), s({ id: 3, price: 1200 }), s({ id: 4, price: 40, priceUnit: 'night' })];
    expect(filterStays(list, { type: 'minbak' }, now).map((x) => x.id)).toEqual([2]);
    expect(filterStays(list, { maxPrice: 1000 }, now).map((x) => x.id).sort()).toEqual([1, 2]);
    expect(monthlyPrice(list[3])).toBe(1200);
  });

  it('filters by gender restrictions', () => {
    const list = [s({ id: 1, conditions: ['femaleOnly'] }), s({ id: 2, conditions: ['maleOnly'] }), s({ id: 3 })];
    expect(filterStays(list, { gender: 'female' }, now).map((x) => x.id).sort()).toEqual([1, 3]);
    expect(filterStays(list, { gender: 'male' }, now).map((x) => x.id).sort()).toEqual([2, 3]);
  });

  it('filters by move-in date, keeping immediate and legacy text', () => {
    const list = [
      s({ id: 1, moveInDate: 'immediate' }), s({ id: 2, moveInDate: '2027-01-20' }),
      s({ id: 3, moveInDate: '2027-02-10' }), s({ id: 4, moveInDate: '3월 초' }),
    ];
    expect(filterStays(list, { moveIn: 'now' }, now).map((x) => x.id).sort()).toEqual([1, 4]);
    expect(filterStays(list, { moveIn: 'thisMonth' }, now).map((x) => x.id).sort()).toEqual([1, 2, 4]);
  });

  it('puts open listings before taken ones, newest first', () => {
    const list = [
      s({ id: 1, status: 'closed', createdAt: '2027-01-10' }),
      s({ id: 2, createdAt: '2027-01-02' }),
      s({ id: 3, createdAt: '2027-01-05' }),
    ];
    expect(filterStays(list, {}, now).map((x) => x.id)).toEqual([3, 2, 1]);
  });
});

describe('city', () => {
  const list = [
    s({ id: 'a', city: 'Toronto' }),
    s({ id: 'b', city: 'toronto' }),
    s({ id: 'c', city: 'Vancouver' }),
    s({ id: 'd', city: 'Toronto', status: 'closed' }),
    s({ id: 'e', city: '' }),
  ];
  it('folds legacy lowercase cities into one key', () => {
    expect(stayCityKey('toronto')).toBe('Toronto');
    expect(stayCityKey(undefined)).toBe('');
    expect(filterStays(list, { city: 'Toronto' }, now).map((x) => x.id)).toEqual(['a', 'b', 'd']);
    expect(filterStays(list, {}, now)).toHaveLength(5);
  });
  it('counts open listings per city, busiest first', () => {
    expect(stayCityCounts(list)).toEqual([{ city: 'Toronto', count: 2 }, { city: 'Vancouver', count: 1 }]);
  });
});
