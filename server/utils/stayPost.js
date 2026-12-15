// A stay listing and its board post are one thing to the user: the listing form is the only way
// to post on the roomrent board, and it writes both the map listing and a generated board post.
// Filled/available is kept in sync both ways (stay status <-> post tradeStatus).
//
// Old stays written before this flow may point at a hand-written post through sourcePostId.
// Those posts get status sync only; their body is never overwritten (Post.stayId stays null).
const mongoose = require('mongoose');

const ROOMRENT_SLUG = 'roomrent';

// Expiry policy: ask the host after 30 days without a confirmation, close 15 days after that
// if they never answered. Recently closed stays stay listed (greyed) for 3 days.
const STAY_EXPIRY = {
  remindAfterDays: 30,
  closeAfterReminderDays: 15,
  recentClosedDays: 3,
};
const DAY_MS = 24 * 3600 * 1000;

// Korean labels for the generated post body (board posts are rendered as-is in every client).
const TYPE_KO = { minbak: '민박', roomrent: '룸렌트', homestay: '홈스테이', hasuk: '하숙' };
const COND_KO = {
  femaleOnly: '여성 전용', maleOnly: '남성 전용', anyGender: '남녀 무관', studentOnly: '학생 전용',
  privateRoom: '개인 방', sharedRoom: '공유 방', privateBath: '개인 화장실', sharedBath: '공용 화장실',
  mealIncluded: '식사 포함', cooking: '취사 가능', utilIncluded: '공과금 포함',
  furnished: '가구 포함', laundry: '세탁 가능', wifi: 'Wi-Fi 포함', parking: '주차 가능',
  noSmoking: '금연', petsOk: '반려동물 가능', immediate: '즉시 입주', shortTerm: '단기 가능',
};

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const money = (n) => `$${Number(n || 0).toLocaleString('en-US')}`;

function moveInText(v) {
  if (!v) return '';
  if (v === 'immediate') return '즉시 입주 가능';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? `${Number(m[2])}월 ${Number(m[3])}일부터` : v;
}

// Post.city uses the capitalised English city key ('Toronto'); stays have used both cases.
function postCityFor(city) {
  const c = String(city || '').trim();
  if (!c) return '';
  return c.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

// Pure: the fields of the board post generated from a stay.
function buildPostFromStay(stay) {
  const lines = [];
  const unit = stay.priceUnit === 'night' ? '박' : '월';
  const head = [`<b>${escapeHtml(TYPE_KO[stay.stayType] || '숙소')}</b>`, `${money(stay.price)}/${unit}`];
  if (stay.deposit > 0) head.push(`디파짓 ${money(stay.deposit)}`);
  lines.push(head.join(' · '));
  if (stay.neighborhood) lines.push(`📍 ${escapeHtml(stay.neighborhood)}`);
  const when = [moveInText(stay.moveInDate)];
  if (stay.availableUntil) when.push(`${moveInText(stay.availableUntil).replace('부터', '')}까지`);
  if (stay.minLeaseMonths > 0) when.push(`최소 ${stay.minLeaseMonths}개월`);
  const whenText = when.filter(Boolean).map(escapeHtml).join(' · ');
  if (whenText) lines.push(`📅 ${whenText}`);
  const conds = (stay.conditions || []).map((c) => COND_KO[c]).filter(Boolean);
  if (conds.length) lines.push(`✔️ ${conds.join(' · ')}`);
  if (stay.includes) lines.push(`포함: ${escapeHtml(stay.includes)}`);

  let html = lines.map((l) => `<p>${l}</p>`).join('');
  const desc = String(stay.description || '').trim();
  if (desc) {
    html += '<p><br></p>' + desc.split(/\n/).map((l) => `<p>${l.trim() ? escapeHtml(l) : '<br>'}</p>`).join('');
  }
  const images = (stay.images || []).filter((u) => typeof u === 'string' && /^https:\/\//.test(u)).slice(0, 8);
  html += images.map((u) => `<p><img src="${escapeHtml(u)}"></p>`).join('');

  return {
    title: String(stay.title || '').slice(0, 100),
    content: html,
    images,
    city: postCityFor(stay.city),
    prefix: 'offer',
    tradeStatus: stay.status === 'closed' ? 'sold' : 'selling',
  };
}

// Pure: filters for the expiry job.
function remindFilter(now = new Date()) {
  const cutoff = new Date(now.getTime() - STAY_EXPIRY.remindAfterDays * DAY_MS);
  return {
    status: 'active',
    remindedAt: null,
    $or: [
      { confirmedAt: { $lte: cutoff } },
      { confirmedAt: null, createdAt: { $lte: cutoff } },
    ],
  };
}
function autoCloseFilter(now = new Date()) {
  return {
    status: 'active',
    remindedAt: { $ne: null, $lte: new Date(now.getTime() - STAY_EXPIRY.closeAfterReminderDays * DAY_MS) },
  };
}
// Public list: active, plus anything closed in the last few days (shown greyed as "filled").
function listStatusFilter(includeRecentClosed, now = new Date()) {
  if (!includeRecentClosed) return { status: 'active' };
  return {
    $or: [
      { status: 'active' },
      { status: 'closed', closedAt: { $gte: new Date(now.getTime() - STAY_EXPIRY.recentClosedDays * DAY_MS) } },
    ],
  };
}

// ── DB helpers (lazy requires keep this module importable in unit tests) ──

async function roomrentBoardId() {
  const Board = require('../models/Board');
  const b = await Board.findOne({ slug: ROOMRENT_SLUG }).select('_id').lean();
  return b?._id || null;
}

// Create or refresh the generated post for a stay. A hand-written legacy post is never rewritten.
async function upsertPostForStay(stay) {
  const Post = require('../models/Post');
  const fields = buildPostFromStay(stay);
  if (stay.sourcePostId) {
    const existing = await Post.findById(stay.sourcePostId);
    if (!existing) return null;
    if (existing.stayId && String(existing.stayId) === String(stay._id)) {
      Object.assign(existing, fields);
      await existing.save();
    } else if (existing.tradeStatus !== fields.tradeStatus) {
      existing.tradeStatus = fields.tradeStatus;
      await existing.save();
    }
    return existing;
  }
  const boardId = await roomrentBoardId();
  if (!boardId) return null;
  const post = await Post.create({ ...fields, boardId, userId: stay.host, stayId: stay._id });
  stay.sourcePostId = post._id;
  await stay.save();
  return post;
}

// Change a stay's status and mirror it onto its post. `by` is 'host' | 'auto' | 'post'.
async function applyStayStatus(stay, status, by, now = new Date()) {
  const Post = require('../models/Post');
  stay.status = status === 'closed' ? 'closed' : 'active';
  if (stay.status === 'closed') {
    stay.closedAt = now;
    stay.closedBy = by;
  } else {
    stay.closedAt = null;
    stay.closedBy = '';
    stay.confirmedAt = now; // Reopening counts as "still available"
    stay.remindedAt = null;
  }
  await stay.save();
  if (by !== 'post' && stay.sourcePostId && mongoose.isValidObjectId(stay.sourcePostId)) {
    await Post.updateOne(
      { _id: stay.sourcePostId },
      { $set: { tradeStatus: stay.status === 'closed' ? 'sold' : 'selling' } },
    );
  }
  return stay;
}

module.exports = {
  ROOMRENT_SLUG,
  STAY_EXPIRY,
  TYPE_KO,
  COND_KO,
  escapeHtml,
  postCityFor,
  buildPostFromStay,
  remindFilter,
  autoCloseFilter,
  listStatusFilter,
  upsertPostForStay,
  applyStayStatus,
};
