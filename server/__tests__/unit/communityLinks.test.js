const { normalizeExtraLinks, normalizeUrl } = require('../../utils/communityLinks');

describe('normalizeExtraLinks', () => {
  it('keeps labelled links, adds https and caps at three', () => {
    const out = normalizeExtraLinks([
      { label: ' 🎟️ 스키 티켓 할인 ', url: 'open.kakao.com/o/s7r5TR5h' },
      { label: 'B', url: 'https://b.example' },
      { label: 'C', url: 'c.example' },
      { label: 'D', url: 'd.example' },
    ]);
    expect(out).toEqual([
      { label: '🎟️ 스키 티켓 할인', url: 'https://open.kakao.com/o/s7r5TR5h' },
      { label: 'B', url: 'https://b.example' },
      { label: 'C', url: 'https://c.example' },
    ]);
  });

  it('drops entries missing a label or a URL, and non-arrays', () => {
    expect(normalizeExtraLinks([{ label: '', url: 'a.com' }, { label: 'x', url: ' ' }, null, 'str'])).toEqual([]);
    expect(normalizeExtraLinks('nope')).toEqual([]);
  });

  it('never yields a script URL', () => {
    expect(normalizeUrl('javascript:alert(1)')).toMatch(/^https:\/\//);
  });

  it('trims long labels to 20 characters', () => {
    expect(normalizeExtraLinks([{ label: 'x'.repeat(40), url: 'a.com' }])[0].label).toHaveLength(20);
  });
});
