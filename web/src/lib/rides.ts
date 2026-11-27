// Ski carpool board. Keys mirror server/constants/rides.js and src/constants/rides.js
// (rides.test.ts compares against the server). Only keys go to the API; labels are display.
//
// Times are always read and written in Toronto time. The pages render on Vercel, which
// runs in UTC, so leaning on the process time zone would shift a 7am departure to noon.
import type { Lang } from './i18n/lang';

export const RIDE_TZ = 'America/Toronto';

type Option = { key: string; ko: string; en: string };

export const RIDE_AREA_GROUPS: { key: string; ko: string; en: string; areas: Option[] }[] = [
  {
    key: 'gta', ko: '토론토·GTA', en: 'Toronto & GTA',
    areas: [
      { key: 'downtown_toronto', ko: '다운타운', en: 'Downtown Toronto' },
      { key: 'north_york', ko: '노스욕', en: 'North York' },
      { key: 'richmond_hill', ko: '리치몬드힐', en: 'Richmond Hill' },
      { key: 'markham', ko: '마캄', en: 'Markham' },
      { key: 'vaughan', ko: '본', en: 'Vaughan' },
      { key: 'scarborough', ko: '스카보로', en: 'Scarborough' },
      { key: 'mississauga', ko: '미시사가', en: 'Mississauga' },
      { key: 'oakville', ko: '오크빌', en: 'Oakville' },
      { key: 'etobicoke', ko: '에토비코', en: 'Etobicoke' },
      { key: 'milton', ko: '밀턴', en: 'Milton' },
      { key: 'newmarket', ko: '뉴마켓', en: 'Newmarket' },
      { key: 'aurora', ko: '오로라', en: 'Aurora' },
    ],
  },
  {
    key: 'nearby', ko: '근교 도시', en: 'Nearby cities',
    areas: [
      { key: 'waterloo', ko: '워터루', en: 'Waterloo' },
      { key: 'hamilton', ko: '해밀턴', en: 'Hamilton' },
      { key: 'barrie', ko: '배리', en: 'Barrie' },
      { key: 'london', ko: '런던', en: 'London' },
    ],
  },
];
export const RIDE_AREAS: Option[] = RIDE_AREA_GROUPS.flatMap((g) => g.areas);

export const RIDE_RESORTS: Option[] = [
  { key: 'blue_mountain', ko: '블루마운틴', en: 'Blue Mountain' },
  { key: 'horseshoe', ko: '홀스슈', en: 'Horseshoe' },
  { key: 'mount_st_louis', ko: '마운트 세인트루이스', en: 'Mount St. Louis Moonstone' },
  { key: 'snow_valley', ko: '스노우밸리', en: 'Snow Valley' },
  { key: 'lakeridge', ko: '레이크리지', en: 'Lakeridge' },
  { key: 'tremblant', ko: '몽트랑블랑', en: 'Tremblant' },
  { key: 'mont_sainte_anne', ko: '몽생탄', en: 'Mont-Sainte-Anne' },
];

export const RIDE_ROLES = ['driver', 'passenger'] as const;
export type RideRole = (typeof RIDE_ROLES)[number];
export const RIDE_LIMITS = { seatsMax: 8, gearMax: 8, priceMax: 999, noteMax: 500, spotMax: 100 };

export type Ride = {
  id: string;
  groupId: string;
  role: RideRole;
  fromArea: string;
  fromSpot: string;
  toResort: string;
  departAt: string;
  returnAt: string | null;
  flexible: boolean;
  seats: number;
  pricePerSeat: number | null;
  skis: number;
  luggage: number;
  note: string;
  status: 'open' | 'full' | 'closed';
  createdAt: string;
  author: { id: string | null; nickname: string; avatarUrl: string | null };
  isMine: boolean;
  canModerate?: boolean;
};

export const isArea = (k: string | undefined): k is string => !!k && RIDE_AREAS.some((a) => a.key === k);
export const isResort = (k: string | undefined): k is string => !!k && RIDE_RESORTS.some((r) => r.key === k);

const pick = (o: Option | undefined, key: string, lang: Lang) => (o ? (lang === 'en' ? o.en : o.ko) : key);
export const areaLabel = (key: string, lang: Lang = 'ko') => pick(RIDE_AREAS.find((a) => a.key === key), key, lang);
export const resortLabel = (key: string, lang: Lang = 'ko') => pick(RIDE_RESORTS.find((r) => r.key === key), key, lang);

// ── Toronto calendar helpers ──
const pad2 = (n: number) => String(n).padStart(2, '0');

function torontoParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: RIDE_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute') };
}

/** 'YYYY-MM-DD' of the Toronto calendar day this instant falls on. */
export function torontoDateKey(date: Date | string): string {
  const { y, mo, d } = torontoParts(new Date(date));
  return `${y}-${pad2(mo)}-${pad2(d)}`;
}

export function torontoTime(date: Date | string): string {
  const { h, mi } = torontoParts(new Date(date));
  return `${pad2(h)}:${pad2(mi)}`;
}

/** The instant a Toronto wall-clock time ('YYYY-MM-DD', 'HH:MM') refers to. DST-safe. */
export function torontoInstant(dateKey: string, hhmm = '00:00'): Date {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // Guess with the offset at that moment, then correct once (handles the DST edge)
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const p = torontoParts(new Date(guess));
    const seen = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
    guess += wall - seen;
  }
  return new Date(guess);
}

export function addDaysToKey(dateKey: string, n: number): string {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const x = new Date(Date.UTC(y, mo - 1, d + n));
  return `${x.getUTCFullYear()}-${pad2(x.getUTCMonth() + 1)}-${pad2(x.getUTCDate())}`;
}

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12월 19일 (토)" / "Sat, Dec 19" for a date key. */
export function dayKeyText(dateKey: string, lang: Lang = 'ko'): string {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return lang === 'en'
    ? `${WEEKDAYS_EN[wd]}, ${MONTHS_EN[mo - 1]} ${d}`
    : `${mo}월 ${d}일 (${WEEKDAYS_KO[wd]})`;
}

export function rideWhenText(ride: Pick<Ride, 'departAt' | 'flexible'>, lang: Lang = 'ko'): string {
  const day = dayKeyText(torontoDateKey(ride.departAt), lang);
  if (ride.flexible) return `${day} · ${lang === 'en' ? 'time flexible' : '시간 협의'}`;
  return `${day} ${torontoTime(ride.departAt)}`;
}

/** Half-hour slots 04:00–23:30 — ski trips leave early. */
export const RIDE_TIME_SLOTS = Array.from({ length: 40 }, (_, i) => {
  const mins = 4 * 60 + i * 30;
  return `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
});

/** Query string for GET /groups/:id/rides from the page's own filters. */
export function rideApiQuery(f: { role?: string; from?: string; to?: string; day?: string }): string {
  const q = new URLSearchParams({ limit: '50' });
  if (f.role === 'driver' || f.role === 'passenger') q.set('role', f.role);
  if (isArea(f.from)) q.set('from', f.from);
  if (isResort(f.to)) q.set('to', f.to);
  if (f.day && /^\d{4}-\d{2}-\d{2}$/.test(f.day)) {
    q.set('after', torontoInstant(f.day).toISOString());
    q.set('before', torontoInstant(addDaysToKey(f.day, 1)).toISOString());
  }
  return q.toString();
}

// ── Month calendar (Toronto calendar days as 'YYYY-MM-DD' keys) ──

/** 'YYYY-MM' shifted by n months. */
export function addMonths(monthKey: string, n: number): string {
  const [y, mo] = monthKey.split('-').map(Number);
  const x = new Date(Date.UTC(y, mo - 1 + n, 1));
  return `${x.getUTCFullYear()}-${pad2(x.getUTCMonth() + 1)}`;
}

/** Weeks (Sun–Sat) of day keys for a month; null pads the first and last week. */
export function monthGrid(monthKey: string): (string | null)[][] {
  const [y, mo] = monthKey.split('-').map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${monthKey}-${pad2(d)}`);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function monthTitle(monthKey: string, lang: Lang = 'ko'): string {
  const [y, mo] = monthKey.split('-').map(Number);
  return lang === 'en' ? `${MONTHS_EN[mo - 1]} ${y}` : `${y}년 ${mo}월`;
}

export const WEEKDAY_HEADERS = { ko: WEEKDAYS_KO, en: WEEKDAYS_EN.map((d) => d.slice(0, 2)) };

/** Number of trips departing on each Toronto day. */
export function countByDay(rides: Pick<Ride, 'departAt'>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rides) {
    const k = torontoDateKey(r.departAt);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
