// Pure helpers for the ski carpool board — no DB access, so they are unit-tested directly.
const { RIDE_AREAS, RIDE_RESORTS, RIDE_ROLES, RIDE_LIMITS } = require('../constants/rides');

const DAY_MS = 24 * 60 * 60 * 1000;
const FLEX_GRACE_MS = 12 * 60 * 60 * 1000;

function toInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
}

function toDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Validate and normalise a create/update body.
// Returns { value } on success or { error } with a user-facing (Korean) message.
function normalizeRide(body = {}, now = new Date()) {
  const role = body.role;
  if (!RIDE_ROLES.includes(role)) return { error: '차주/승객을 선택해주세요.' };
  if (!RIDE_AREAS.includes(body.fromArea)) return { error: '출발지를 선택해주세요.' };
  if (!RIDE_RESORTS.includes(body.toResort)) return { error: '목적지를 선택해주세요.' };

  const departAt = toDate(body.departAt);
  if (!departAt) return { error: '출발 날짜를 선택해주세요.' };
  const flexible = body.flexible === true;
  // A flexible trip has no real time — clients store it as noon of that day, so it stays
  // valid (and listed) for the rest of that day
  const cutoff = flexible ? now.getTime() - FLEX_GRACE_MS : now.getTime();
  if (departAt.getTime() < cutoff) return { error: '이미 지난 시간이에요.' };
  if (departAt.getTime() > now.getTime() + RIDE_LIMITS.daysAhead * DAY_MS) {
    return { error: `${RIDE_LIMITS.daysAhead}일 이내 일정만 올릴 수 있어요.` };
  }

  const returnAt = toDate(body.returnAt);
  if (returnAt === undefined) return { error: '돌아오는 시간이 올바르지 않아요.' };
  if (returnAt) {
    if (returnAt.getTime() <= departAt.getTime()) return { error: '돌아오는 시간은 출발 이후여야 해요.' };
    if (returnAt.getTime() > departAt.getTime() + RIDE_LIMITS.returnDaysMax * DAY_MS) {
      return { error: `돌아오는 일정은 출발 후 ${RIDE_LIMITS.returnDaysMax}일 이내여야 해요.` };
    }
  }

  const seats = toInt(body.seats);
  if (!seats || seats < 1 || seats > RIDE_LIMITS.seatsMax) {
    return { error: role === 'driver' ? '빈 좌석 수를 입력해주세요.' : '탑승 인원을 입력해주세요.' };
  }

  // Price is the driver's ask per seat. Passengers do not set one.
  let pricePerSeat = null;
  if (role === 'driver') {
    pricePerSeat = toInt(body.pricePerSeat);
    if (Number.isNaN(pricePerSeat) || (pricePerSeat !== null && (pricePerSeat < 0 || pricePerSeat > RIDE_LIMITS.priceMax))) {
      return { error: '1인당 비용이 올바르지 않아요.' };
    }
  }

  const skis = toInt(body.skis) ?? 0;
  const luggage = toInt(body.luggage) ?? 0;
  for (const n of [skis, luggage]) {
    if (Number.isNaN(n) || n < 0 || n > RIDE_LIMITS.gearMax) return { error: '장비/짐 개수가 올바르지 않아요.' };
  }

  return {
    value: {
      role,
      fromArea: body.fromArea,
      fromSpot: String(body.fromSpot || '').trim().slice(0, RIDE_LIMITS.spotMax),
      toResort: body.toResort,
      departAt,
      returnAt: returnAt || null,
      flexible,
      seats,
      pricePerSeat,
      skis,
      luggage,
      note: String(body.note || '').trim().slice(0, RIDE_LIMITS.noteMax),
    },
  };
}

// List filter from query params. `after`/`before` are ISO instants the client computes
// from its own calendar day, so the server never has to know the viewer's time zone.
function rideListFilter(groupId, query = {}, now = new Date()) {
  const filter = {
    groupId,
    status: { $ne: 'closed' },
    // Upcoming, plus today's flexible trips (stored at noon) for the rest of the day
    $or: [
      { departAt: { $gte: now } },
      { flexible: true, departAt: { $gte: new Date(now.getTime() - FLEX_GRACE_MS) } },
    ],
  };
  if (RIDE_ROLES.includes(query.role)) filter.role = query.role;
  if (RIDE_AREAS.includes(query.from)) filter.fromArea = query.from;
  if (RIDE_RESORTS.includes(query.to)) filter.toResort = query.to;
  const after = toDate(query.after);
  const before = toDate(query.before);
  if (after || before) {
    filter.departAt = {};
    if (after) filter.departAt.$gte = after;
    if (before) filter.departAt.$lt = before;
  }
  return filter;
}

function formatRide(r, viewerId) {
  const author = r.userId && typeof r.userId === 'object' && r.userId._id ? r.userId : null;
  const authorId = author ? author._id : r.userId;
  return {
    id: r._id,
    groupId: r.groupId,
    role: r.role,
    fromArea: r.fromArea,
    fromSpot: r.fromSpot || '',
    toResort: r.toResort,
    departAt: r.departAt,
    returnAt: r.returnAt || null,
    flexible: !!r.flexible,
    seats: r.seats,
    pricePerSeat: r.pricePerSeat ?? null,
    skis: r.skis || 0,
    luggage: r.luggage || 0,
    note: r.note || '',
    status: r.status,
    createdAt: r.createdAt,
    author: {
      id: authorId || null,
      nickname: author?.nickname || '탈퇴한 회원',
      avatarUrl: author?.avatarUrl || null,
    },
    isMine: !!viewerId && String(authorId) === String(viewerId),
  };
}

module.exports = { normalizeRide, rideListFilter, formatRide };
