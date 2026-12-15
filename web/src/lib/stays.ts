import type { Stay } from './types';
// .ts extension: the Node test runner loads this file directly (allowImportingTsExtensions)
import { torontoDateKey } from './rides.ts';

// Mirrors STAY_TYPES in src/constants/stays.js.
export const STAY_TYPE_LABELS: Record<string, string> = {
  minbak: '민박',
  roomrent: '룸렌트',
  homestay: '홈스테이',
  hasuk: '하숙',
};

const STAY_TYPE_LABELS_EN: Record<string, string> = {
  minbak: 'Minbak',
  roomrent: 'Room Rent',
  homestay: 'Homestay',
  hasuk: 'Boarding',
};

export function stayTypeLabel(type: string, lang: 'ko' | 'en' = 'ko'): string {
  return (lang === 'en' ? STAY_TYPE_LABELS_EN[type] : STAY_TYPE_LABELS[type]) ?? (lang === 'en' ? 'Stay' : '숙소');
}

export const STAY_TYPE_COLORS: Record<string, string> = {
  minbak: '#1D4ED8',
  roomrent: '#047857',
  homestay: '#C2410C',
  hasuk: '#6D28D9',
};

export function stayPrice(price?: number, unit?: string, lang: 'ko' | 'en' = 'ko'): string {
  if (price === undefined || price === null) return '';
  const per = lang === 'en' ? (unit === 'night' ? 'night' : 'mo') : unit === 'night' ? '박' : '월';
  return `$${price.toLocaleString('en-CA')}/${per}`;
}

/**
 * Amenity keys, mirroring STAY_CONDITIONS in server/models/StayListing.js, with
 * the Korean labels the app shows (src/lib/i18n.js, stay.c*).
 */
export const STAY_CONDITIONS: { key: string; label: string; labelEn?: string }[] = [
  { key: 'femaleOnly', label: '여성 전용', labelEn: 'Women only' },
  { key: 'maleOnly', label: '남성 전용', labelEn: 'Men only' },
  { key: 'anyGender', label: '남녀 무관', labelEn: 'Any gender' },
  { key: 'studentOnly', label: '학생 전용', labelEn: 'Students only' },
  { key: 'privateRoom', label: '개인 방', labelEn: 'Private room' },
  { key: 'sharedRoom', label: '공유 방', labelEn: 'Shared room' },
  { key: 'privateBath', label: '개인 화장실', labelEn: 'Private bath' },
  { key: 'sharedBath', label: '공용 화장실', labelEn: 'Shared bath' },
  { key: 'mealIncluded', label: '식사 포함', labelEn: 'Meals included' },
  { key: 'cooking', label: '취사 가능', labelEn: 'Kitchen use' },
  { key: 'utilIncluded', label: '공과금 포함', labelEn: 'Utilities included' },
  { key: 'furnished', label: '가구 포함', labelEn: 'Furnished' },
  { key: 'laundry', label: '세탁 가능', labelEn: 'Laundry' },
  { key: 'wifi', label: 'Wi-Fi 포함', labelEn: 'Wi-Fi' },
  { key: 'parking', label: '주차 가능', labelEn: 'Parking' },
  { key: 'noSmoking', label: '금연', labelEn: 'No smoking' },
  { key: 'petsOk', label: '반려동물 가능', labelEn: 'Pets OK' },
  { key: 'immediate', label: '즉시 입주', labelEn: 'Move-in now' },
  { key: 'shortTerm', label: '단기 가능', labelEn: 'Short-term OK' },
];


export function conditionLabel(key: string, lang: 'ko' | 'en' = 'ko'): string {
  const c = STAY_CONDITIONS.find((x) => x.key === key);
  if (!c) return key;
  return lang === 'en' && c.labelEn ? c.labelEn : c.label;
}

export const STAY_TYPE_OPTIONS = [
  { key: 'roomrent', label: '룸렌트', labelEn: 'Room Rent' },
  { key: 'homestay', label: '홈스테이', labelEn: 'Homestay' },
  { key: 'hasuk', label: '하숙', labelEn: 'Boarding' },
  { key: 'minbak', label: '민박', labelEn: 'Minbak' },
] as const;

/** Reasons the stay report endpoint accepts. */
export const STAY_REPORT_REASONS = [
  { value: 'taken', label: '이미 나간 방이에요', labelEn: 'Room is already taken' },
  { value: 'info', label: '정보가 사실과 달라요', labelEn: 'Info is inaccurate' },
  { value: 'spam', label: '스팸·중복 등록이에요', labelEn: 'Spam or duplicate' },
] as const;

// ── Stay board (the roomrent board shows listings) ──
// Mirrors filterStays in src/constants/stays.js. The board is a few dozen listings,
// so one fetch is filtered here on the server render.

export const PRICE_STEPS = [800, 1000, 1300] as const;
export const GENDER_FILTERS = ['female', 'male'] as const;
export const MOVE_IN_FILTERS = ['now', 'thisMonth', 'nextMonth'] as const;

export type StayFilters = { city: string; type: string; maxPrice: number; gender: string; moveIn: string };

/**
 * StayListing.city is meant to be 'Toronto' (src/constants/cities.js), but older rows
 * carry 'toronto'. Fold both to the capitalised key so a city chip catches every row.
 */
export function stayCityKey(city?: string): string {
  const c = (city ?? '').trim();
  return c ? c.charAt(0).toUpperCase() + c.slice(1).toLowerCase() : '';
}

/** Cities that have open listings, most listings first — the board's city chips. */
export function stayCityCounts(list: Stay[]): { city: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of list) {
    if (s.status !== 'active') continue;
    const k = stayCityKey(s.city);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Latest move-in date (YYYY-MM-DD, Toronto) a move-in filter accepts. Vercel renders in UTC. */
export function moveInLimit(key: string, now: Date = new Date()): string | null {
  const today = torontoDateKey(now);
  if (key === 'now') return today;
  const [y, mo] = today.split('-').map(Number);
  const endOf = (year: number, month0: number) => {
    const d = new Date(Date.UTC(year, month0 + 1, 0));
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  };
  if (key === 'thisMonth') return endOf(y, mo - 1);
  if (key === 'nextMonth') return endOf(y, mo);
  return null;
}

/** Nightly prices compare as a 30-night month. */
export const monthlyPrice = (s: Pick<Stay, 'price' | 'priceUnit'>) => (s.priceUnit === 'night' ? s.price * 30 : s.price);

export function filterStays(list: Stay[], f: Partial<StayFilters>, now: Date = new Date()): Stay[] {
  const limit = moveInLimit(f.moveIn ?? '', now);
  return list
    .filter((s) => {
      if (f.city && stayCityKey(s.city) !== f.city) return false;
      if (f.type && s.stayType !== f.type) return false;
      if (f.maxPrice && monthlyPrice(s) > f.maxPrice) return false;
      const conds = s.conditions ?? [];
      if (f.gender === 'female' && conds.includes('maleOnly')) return false;
      if (f.gender === 'male' && conds.includes('femaleOnly')) return false;
      if (limit) {
        const v = s.moveInDate ?? '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v > limit) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''));
    });
}

/** '2027-01-05' → '1월 5일' / 'Jan 5'; 'immediate' and legacy free text pass through the caller. */
export function moveInText(v: string | undefined, lang: 'ko' | 'en', immediate: string): string {
  if (!v) return '';
  if (v === 'immediate') return immediate;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (lang === 'en') return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${d}`;
  return `${mo}월 ${d}일`;
}
