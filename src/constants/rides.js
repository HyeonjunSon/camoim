// Ski carpool board — option lists and formatters shared by the list, detail and form screens.
// Keys must match server/constants/rides.js (src/constants/__tests__/rides.test.js checks).
// Values sent to the API are always the keys; labels are display only.

// Role badge colours — fixed across themes, readable on both light and dark cards
export const RIDE_ROLE_COLORS = {
  driver: { fg: '#047857', bg: '#10B98122' },
  passenger: { fg: '#B45309', bg: '#F59E0B22' },
};

export const RIDE_AREA_GROUPS = [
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
export const RIDE_AREAS = RIDE_AREA_GROUPS.flatMap((g) => g.areas);

export const RIDE_RESORTS = [
  { key: 'blue_mountain', ko: '블루마운틴', en: 'Blue Mountain' },
  { key: 'horseshoe', ko: '홀스슈', en: 'Horseshoe' },
  { key: 'mount_st_louis', ko: '마운트 세인트루이스', en: 'Mount St. Louis Moonstone' },
  { key: 'snow_valley', ko: '스노우밸리', en: 'Snow Valley' },
  { key: 'lakeridge', ko: '레이크리지', en: 'Lakeridge' },
  { key: 'tremblant', ko: '몽트랑블랑', en: 'Tremblant' },
  { key: 'mont_sainte_anne', ko: '몽생탄', en: 'Mont-Sainte-Anne' },
];

export const RIDE_ROLES = ['driver', 'passenger'];
export const RIDE_LIMITS = { seatsMax: 8, gearMax: 8, priceMax: 999, noteMax: 500, spotMax: 100 };

function labelOf(list, key, lang) {
  const item = list.find((i) => i.key === key);
  if (!item) return key || '';
  return lang === 'en' ? item.en : item.ko;
}
export const areaLabel = (key, lang) => labelOf(RIDE_AREAS, key, lang);
export const resortLabel = (key, lang) => labelOf(RIDE_RESORTS, key, lang);

// ── Dates — device-local calendar (users are in Canada, so this is their own day) ──
const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n) => String(n).padStart(2, '0');

export function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// "12월 19일 (토)" / "Sat, Dec 19"
export function dayText(date, lang) {
  const d = new Date(date);
  return lang === 'en'
    ? `${WEEKDAYS_EN[d.getDay()]}, ${MONTHS_EN[d.getMonth()]} ${d.getDate()}`
    : `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS_KO[d.getDay()]})`;
}
export function timeText(date) {
  const d = new Date(date);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// Card line: "12월 19일 (토) 08:00" or, for a flexible trip, "12월 19일 (토) · 시간 협의"
export function rideWhenText(ride, lang) {
  const day = dayText(ride.departAt, lang);
  if (ride.flexible) return `${day} · ${lang === 'en' ? 'time flexible' : '시간 협의'}`;
  return `${day} ${timeText(ride.departAt)}`;
}

// Next `count` days starting today, for the date chip row
export function upcomingDays(count = 60, now = new Date()) {
  const today = startOfDay(now);
  return Array.from({ length: count }, (_, i) => addDays(today, i));
}

// Combine a calendar day with "HH:MM" into one Date in device time
export function combineDayTime(day, hhmm) {
  const [h, m] = String(hhmm || '08:00').split(':').map(Number);
  const d = startOfDay(day);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

// Half-hour slots 04:00–23:30 — ski trips leave early
export const RIDE_TIME_SLOTS = Array.from({ length: 40 }, (_, i) => {
  const mins = 4 * 60 + i * 30;
  return `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
});

// List filter → query params. A chosen day is sent as a [start, next day) instant range
export function rideQuery({ role, from, to, day } = {}) {
  const q = {};
  if (role) q.role = role;
  if (from) q.from = from;
  if (to) q.to = to;
  if (day) {
    const start = startOfDay(day);
    q.after = start.toISOString();
    q.before = addDays(start, 1).toISOString();
  }
  return q;
}

// ── Month calendar (device-local days) ──
export function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// Weeks (Sun–Sat) of Dates for the month containing `anchor`; null pads the edges
export function monthMatrix(anchor) {
  const a = new Date(anchor);
  const y = a.getFullYear();
  const m = a.getMonth();
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cells = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(y, m, d));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function monthTitle(anchor, lang) {
  const d = new Date(anchor);
  return lang === 'en' ? `${MONTHS_EN[d.getMonth()]} ${d.getFullYear()}` : `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
}

export const WEEKDAY_HEADERS = { ko: WEEKDAYS_KO, en: WEEKDAYS_EN.map((w) => w.slice(0, 2)) };

// Trips per local day, for the calendar dots
export function countByDay(rides) {
  const out = {};
  for (const r of rides) {
    const k = dayKey(r.departAt);
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}
