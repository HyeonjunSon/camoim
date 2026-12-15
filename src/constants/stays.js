// Stay map — shared constants (the map, detail and create screens all import from here)
// Map cities match the business map (BUSINESS_CITIES is reused). Type colours are fixed regardless of theme.
import { BUSINESS_CITIES } from './businesses';

// Stay brand colours (pins, prices, emphasis) — same family as board.study in colors.js
export const STAY_ACCENT = '#3B82F6';
export const STAY_ACCENT_SOFT = '#EFF6FF';

// The four stay types — label is the Korean fallback for admins, labelKey is the i18n key
export const STAY_TYPES = [
  { key: 'minbak',   label: '민박',    labelKey: 'stay.tMinbak',   ion: 'bed',        color: '#3B82F6', soft: '#EFF6FF' },
  { key: 'roomrent', label: '룸렌트',  labelKey: 'stay.tRoomrent', ion: 'home',       color: '#10B981', soft: '#ECFDF5' },
  { key: 'homestay', label: '홈스테이',labelKey: 'stay.tHomestay', ion: 'people',     color: '#F97316', soft: '#FFF7ED' },
  { key: 'hasuk',    label: '하숙',    labelKey: 'stay.tHasuk',    ion: 'restaurant', color: '#8B5CF6', soft: '#F5F3FF' },
];

// Stay condition presets — kept in sync with the server's STAY_CONDITIONS keys
export const STAY_CONDITIONS = [
  { key: 'femaleOnly',   labelKey: 'stay.cFemaleOnly' },
  { key: 'maleOnly',     labelKey: 'stay.cMaleOnly' },
  { key: 'anyGender',    labelKey: 'stay.cAnyGender' },
  { key: 'studentOnly',  labelKey: 'stay.cStudentOnly' },
  { key: 'privateRoom',  labelKey: 'stay.cPrivateRoom' },
  { key: 'sharedRoom',   labelKey: 'stay.cSharedRoom' },
  { key: 'privateBath',  labelKey: 'stay.cPrivateBath' },
  { key: 'sharedBath',   labelKey: 'stay.cSharedBath' },
  { key: 'mealIncluded', labelKey: 'stay.cMealIncluded' },
  { key: 'cooking',      labelKey: 'stay.cCooking' },
  { key: 'utilIncluded', labelKey: 'stay.cUtilIncluded' },
  { key: 'furnished',    labelKey: 'stay.cFurnished' },
  { key: 'laundry',      labelKey: 'stay.cLaundry' },
  { key: 'wifi',         labelKey: 'stay.cWifi' },
  { key: 'parking',      labelKey: 'stay.cParking' },
  { key: 'noSmoking',    labelKey: 'stay.cNoSmoking' },
  { key: 'petsOk',       labelKey: 'stay.cPetsOk' },
  { key: 'immediate',    labelKey: 'stay.cImmediate' },
  { key: 'shortTerm',    labelKey: 'stay.cShortTerm' },
];

// Price unit — per month / per night
export const PRICE_UNITS = [
  { key: 'month', labelKey: 'stay.unitMonth' },
  { key: 'night', labelKey: 'stay.unitNight' },
];
export const priceUnitKey = (unit) => (unit === 'night' ? 'stay.perNight' : 'stay.perMonth');

// Reasons for reporting a stay (mapped to the server's reason keys)
export const STAY_REPORT_REASONS = [
  { key: 'taken', label: '이미 나간 방이에요',   labelKey: 'stay.reasonTaken' },
  { key: 'info',  label: '정보가 사실과 달라요', labelKey: 'stay.reasonInfo' },
  { key: 'spam',  label: '스팸·중복 등록이에요', labelKey: 'stay.reasonSpam' },
];

const TYPE_MAP = Object.fromEntries(STAY_TYPES.map((t) => [t.key, t]));
const COND_MAP = Object.fromEntries(STAY_CONDITIONS.map((c) => [c.key, c]));

export const stayTypeOf = (key) => TYPE_MAP[key] || STAY_TYPES[0];
export const stayCondOf = (key) => COND_MAP[key] || null;

export { BUSINESS_CITIES as STAY_CITIES };

// Rent display: $950/month. Only the currency symbol, regardless of locale (amounts are Canadian dollars)
export function formatPrice(n) {
  if (n == null || !Number.isFinite(n)) return '';
  return `$${Number(n).toLocaleString('en-CA')}`;
}

// Move-in date display — stored as 'YYYY-MM-DD' (picked from the calendar) or 'immediate'.
// Older free-text values are shown as-is, for backward compatibility.
export function formatMoveIn(v, lang, t) {
  if (!v) return '';
  if (v === 'immediate') return t ? t('stay.moveInNow') : '즉시 입주';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v; // Legacy free text
  const [, y, mo, d] = m;
  const mn = Number(mo), dn = Number(d);
  if (lang === 'en') {
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${MON[mn - 1]} ${dn}, ${y}`;
  }
  return `${y}년 ${mn}월 ${dn}일`;
}

// Rich editor HTML to plain text (strips </p> and friends when a board post becomes a stay description)
export function htmlToPlain(html) {
  if (!html) return '';
  let s = String(html);
  s = s.replace(/<\s*br\s*\/?>/gi, '\n');
  s = s.replace(/<\/(p|div|h[1-6]|li)\s*>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
  return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ── Stay board (the roomrent board shows listings) ──
// Filters run client-side over one fetch: the whole board is a few dozen listings.
export const PRICE_STEPS = [800, 1000, 1300];
export const GENDER_FILTERS = [
  { key: 'female', labelKey: 'stay.genderFemale' },
  { key: 'male', labelKey: 'stay.genderMale' },
];
export const MOVE_IN_FILTERS = [
  { key: 'now', labelKey: 'stay.moveNow' },
  { key: 'thisMonth', labelKey: 'stay.moveThisMonth' },
  { key: 'nextMonth', labelKey: 'stay.moveNextMonth' },
];

const pad2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// Latest move-in date (YYYY-MM-DD) that satisfies a move-in filter, in local time
export function moveInLimit(key, now = new Date()) {
  if (key === 'now') return ymd(now);
  if (key === 'thisMonth') return ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  if (key === 'nextMonth') return ymd(new Date(now.getFullYear(), now.getMonth() + 2, 0));
  return null;
}

// Nightly prices are compared as a 30-night month
export const monthlyPrice = (s) => (s.priceUnit === 'night' ? s.price * 30 : s.price);

// StayListing.city should be 'Toronto' (constants/cities.js) but older rows carry 'toronto'.
// Fold both so a city chip catches every row. Mirrors stayCityKey in web/src/lib/stays.ts.
export function stayCityKey(city) {
  const c = String(city || '').trim();
  return c ? c.charAt(0).toUpperCase() + c.slice(1).toLowerCase() : '';
}

// Cities with open listings, busiest first — the board's city chips.
export function stayCityCounts(list) {
  const counts = new Map();
  for (const s of list || []) {
    if (s.status !== 'active') continue;
    const k = stayCityKey(s.city);
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts].map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

export function filterStays(list, { city = '', type = '', maxPrice = 0, gender = '', moveIn = '' } = {}, now = new Date()) {
  const limit = moveInLimit(moveIn, now);
  const out = (list || []).filter((s) => {
    if (city && stayCityKey(s.city) !== city) return false;
    if (type && s.stayType !== type) return false;
    if (maxPrice && monthlyPrice(s) > maxPrice) return false;
    const conds = s.conditions || [];
    if (gender === 'female' && conds.includes('maleOnly')) return false;
    if (gender === 'male' && conds.includes('femaleOnly')) return false;
    if (limit) {
      const v = s.moveInDate || '';
      // 'immediate' always qualifies; unparseable legacy text is kept rather than hidden
      if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v > limit) return false;
    }
    return true;
  });
  // Open listings first (newest first), then recently taken ones
  return out.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}
