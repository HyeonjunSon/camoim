// The board post generated from a stay listing, and the expiry rules behind the stay board.
const {
  buildPostFromStay, postCityFor, remindFilter, autoCloseFilter, listStatusFilter, STAY_EXPIRY,
} = require('../../utils/stayPost');

const base = {
  title: '노스욕 개인실', stayType: 'roomrent', price: 950, priceUnit: 'month', deposit: 950,
  neighborhood: 'Finch역 도보 5분', moveInDate: '2027-01-01', conditions: ['femaleOnly', 'furnished', 'bogus'],
  description: '조용한 집이에요\n\n<script>alert(1)</script>', images: ['https://res.cloudinary.com/x/a.jpg', 'javascript:alert(1)'],
  city: 'toronto', status: 'active',
};

describe('buildPostFromStay', () => {
  it('summarises the listing as the post body', () => {
    const p = buildPostFromStay(base);
    expect(p.title).toBe('노스욕 개인실');
    expect(p.content).toContain('<b>룸렌트</b> · $950/월 · 디파짓 $950');
    expect(p.content).toContain('📍 Finch역 도보 5분');
    expect(p.content).toContain('1월 1일부터');
    expect(p.content).toContain('여성 전용 · 가구 포함');
    expect(p.content).not.toContain('bogus');
    expect(p.prefix).toBe('offer');
    expect(p.tradeStatus).toBe('selling');
  });

  it('escapes user text and keeps only https images', () => {
    const p = buildPostFromStay(base);
    expect(p.content).not.toContain('<script>');
    expect(p.content).toContain('&lt;script&gt;');
    expect(p.images).toEqual(['https://res.cloudinary.com/x/a.jpg']);
    expect(p.content).not.toContain('javascript:');
  });

  it('reflects nightly pricing, immediate move-in and a closed listing', () => {
    const p = buildPostFromStay({ ...base, priceUnit: 'night', deposit: 0, moveInDate: 'immediate', status: 'closed' });
    expect(p.content).toContain('$950/박');
    expect(p.content).not.toContain('디파짓');
    expect(p.content).toContain('즉시 입주 가능');
    expect(p.tradeStatus).toBe('sold');
  });
});

describe('postCityFor', () => {
  it('normalises to the capitalised city key posts use', () => {
    expect(postCityFor('toronto')).toBe('Toronto');
    expect(postCityFor('Vancouver')).toBe('Vancouver');
    expect(postCityFor('')).toBe('');
  });
});

describe('expiry filters', () => {
  const now = new Date('2027-03-01T00:00:00Z');
  const day = 24 * 3600 * 1000;

  it('reminds open stays unconfirmed for 30 days, falling back to createdAt', () => {
    const f = remindFilter(now);
    const cutoff = new Date(now - STAY_EXPIRY.remindAfterDays * day);
    expect(f.status).toBe('active');
    expect(f.remindedAt).toBeNull();
    expect(f.$or).toEqual([
      { confirmedAt: { $lte: cutoff } },
      { confirmedAt: null, createdAt: { $lte: cutoff } },
    ]);
  });

  it('auto-closes 15 days after the reminder', () => {
    const f = autoCloseFilter(now);
    expect(f.remindedAt.$lte).toEqual(new Date(now - 15 * day));
  });

  it('lists recently closed stays only when asked', () => {
    expect(listStatusFilter(false, now)).toEqual({ status: 'active' });
    expect(listStatusFilter(true, now).$or[1].closedAt.$gte).toEqual(new Date(now - 3 * day));
  });
});
