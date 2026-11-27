const { normalizeRide, rideListFilter } = require('../../utils/rides');

const NOW = new Date('2026-12-01T12:00:00Z');
const inHours = (h) => new Date(NOW.getTime() + h * 3600_000).toISOString();

function body(overrides = {}) {
  return {
    role: 'driver', fromArea: 'downtown_toronto', toResort: 'blue_mountain',
    departAt: inHours(24), seats: 3, pricePerSeat: 30, ...overrides,
  };
}

describe('normalizeRide', () => {
  it('accepts a complete driver post and fills defaults', () => {
    const { value, error } = normalizeRide(body(), NOW);
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ role: 'driver', seats: 3, pricePerSeat: 30, skis: 0, luggage: 0, returnAt: null, flexible: false });
  });

  it('rejects unknown areas and resorts — stored values are slugs, never labels', () => {
    expect(normalizeRide(body({ fromArea: 'Downtown Toronto' }), NOW).error).toBeTruthy();
    expect(normalizeRide(body({ toResort: '블루마운틴' }), NOW).error).toBeTruthy();
  });

  it('rejects a departure in the past or too far ahead', () => {
    expect(normalizeRide(body({ departAt: inHours(-1) }), NOW).error).toBeTruthy();
    expect(normalizeRide(body({ departAt: inHours(24 * 181) }), NOW).error).toBeTruthy();
  });

  it('requires the return trip to come after departure', () => {
    expect(normalizeRide(body({ returnAt: inHours(23) }), NOW).error).toBeTruthy();
    expect(normalizeRide(body({ returnAt: inHours(34) }), NOW).value.returnAt).toBeInstanceOf(Date);
  });

  it('drops a price sent with a passenger post', () => {
    const { value } = normalizeRide(body({ role: 'passenger', pricePerSeat: 50, seats: 1, skis: 1 }), NOW);
    expect(value.pricePerSeat).toBeNull();
    expect(value.skis).toBe(1);
  });

  it('rejects out-of-range or non-integer counts', () => {
    expect(normalizeRide(body({ seats: 0 }), NOW).error).toBeTruthy();
    expect(normalizeRide(body({ seats: 9 }), NOW).error).toBeTruthy();
    expect(normalizeRide(body({ skis: 1.5 }), NOW).error).toBeTruthy();
    expect(normalizeRide(body({ pricePerSeat: -5 }), NOW).error).toBeTruthy();
  });

  it('lets a flexible trip stored at noon today stay valid into the afternoon', () => {
    expect(normalizeRide(body({ departAt: inHours(-3), flexible: true }), NOW).error).toBeUndefined();
    expect(normalizeRide(body({ departAt: inHours(-3) }), NOW).error).toBeTruthy();
  });

  it('only treats flexible as true when it is literally true', () => {
    expect(normalizeRide(body({ flexible: 'false' }), NOW).value.flexible).toBe(false);
    expect(normalizeRide(body({ flexible: true }), NOW).value.flexible).toBe(true);
  });
});

describe('rideListFilter', () => {
  it('always hides closed and past trips, keeping today\'s flexible ones', () => {
    const f = rideListFilter('g1', {}, NOW);
    expect(f.status).toEqual({ $ne: 'closed' });
    expect(f.$or[0].departAt.$gte).toEqual(NOW);
    expect(f.$or[1]).toEqual({ flexible: true, departAt: { $gte: new Date(inHours(-12)) } });
  });

  it('applies known filters and ignores unknown values', () => {
    const f = rideListFilter('g1', { role: 'driver', from: 'markham', to: 'nowhere' }, NOW);
    expect(f.role).toBe('driver');
    expect(f.fromArea).toBe('markham');
    expect(f.toResort).toBeUndefined();
  });

  it('narrows to a day range on top of the upcoming rule', () => {
    const f = rideListFilter('g1', { after: inHours(-5), before: inHours(19) }, NOW);
    expect(f.departAt).toEqual({ $gte: new Date(inHours(-5)), $lt: new Date(inHours(19)) });
    expect(f.$or).toHaveLength(2);
  });
});
