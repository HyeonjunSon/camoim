// Home banners. Public: the live banner + view/click counters. Admin: CRUD with stats.
const express = require('express');
const mongoose = require('mongoose');
const AdBanner = require('../models/AdBanner');
const Post = require('../models/Post');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { logAdmin } = require('../utils/adminLog');
const { findPublicPost } = require('../utils/publicPost');

const publicRouter = express.Router();
const adminRouter = express.Router();

/** Live now: switched on and inside its window (either end may be open). */
function liveFilter(now = new Date()) {
  return {
    active: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
    ],
  };
}

const publicShape = (b) => ({ id: String(b._id), title: b.title, imageUrl: b.imageUrl || '', postId: String(b.postId) });

/**
 * Picks one banner from the live pool. Several paid/free ads share the slot, so each request
 * draws one at random — over many home loads every banner gets about the same share.
 */
function pickBanner(pool, rand = Math.random) {
  if (!pool.length) return null;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

// ── GET /api/banners/active ── one live banner (rotating among all of them), or null
publicRouter.get('/active', async (req, res) => {
  try {
    const live = await AdBanner.find(liveFilter()).sort({ createdAt: -1 }).limit(50).lean();
    if (!live.length) return res.json({ success: true, data: null });
    // A banner whose post was deleted or hidden would open a dead page — drop it (one query)
    const visible = await Post.find({
      _id: { $in: live.map((b) => b.postId) },
      hidden: { $ne: true },
      autoHidden: { $ne: true },
    }).select('_id').lean();
    const ok = new Set(visible.map((p) => String(p._id)));
    const picked = pickBanner(live.filter((b) => ok.has(String(b.postId))));
    res.json({ success: true, data: picked ? publicShape(picked) : null });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    res.status(500).json({ success: false, message: '서버 오류' });
  }
});

// ── POST /api/banners/:id/view | /click ── counters (no auth: the web home is public)
for (const kind of ['view', 'click']) {
  publicRouter.post(`/:id/${kind}`, async (req, res) => {
    // Always a small JSON 200: the web BFF proxy parses every upstream body
    if (!mongoose.isValidObjectId(req.params.id)) return res.json({ success: true });
    AdBanner.updateOne({ _id: req.params.id }, { $inc: { [kind === 'view' ? 'views' : 'clicks']: 1 } }).catch(() => {});
    res.json({ success: true });
  });
}

// ── Admin ──
adminRouter.use(requireAuth, requireRole('admin'));

function parseDate(v) {
  if (v === null || v === '' || v === undefined) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Validates a create/update body. Returns { fields } or { error }. */
async function readBody(body, partial) {
  const fields = {};
  if (!partial || body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 60) return { error: '배너 이름은 1~60자로 적어주세요.' };
    fields.title = title;
  }
  if (!partial || body.imageUrl !== undefined) {
    // Optional: without an image the apps draw the title as a text banner
    const url = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    if (url && !/^https:\/\//.test(url)) return { error: '이미지 주소가 올바르지 않아요.' };
    fields.imageUrl = url;
  }
  if (!partial || body.postId !== undefined) {
    const { post, error } = await findPublicPost(body.postId);
    if (error) return { error };
    fields.postId = post._id;
  }
  for (const k of ['startsAt', 'endsAt']) {
    if (body[k] === undefined) continue;
    const d = parseDate(body[k]);
    if (d === undefined) return { error: '날짜 형식이 올바르지 않아요.' };
    fields[k] = d;
  }
  if (body.active !== undefined) fields.active = body.active === true;
  if (fields.startsAt && fields.endsAt && fields.endsAt <= fields.startsAt) {
    return { error: '끝나는 날이 시작일보다 뒤여야 해요.' };
  }
  return { fields };
}

async function adminList() {
  const list = await AdBanner.find().sort({ createdAt: -1 }).populate('postId', 'title').lean();
  const now = new Date();
  return list.map((b) => ({
    id: String(b._id),
    title: b.title,
    imageUrl: b.imageUrl,
    postId: b.postId ? String(b.postId._id) : null,
    postTitle: b.postId?.title ?? null,
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    active: b.active,
    live: b.active && (!b.startsAt || b.startsAt <= now) && (!b.endsAt || b.endsAt > now) && !!b.postId,
    views: b.views,
    clicks: b.clicks,
    createdAt: b.createdAt,
  }));
}

adminRouter.get('/', async (req, res) => {
  try {
    res.json({ success: true, data: await adminList() });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    res.status(500).json({ success: false, message: '서버 오류' });
  }
});

adminRouter.post('/', async (req, res) => {
  try {
    const { fields, error } = await readBody(req.body || {}, false);
    if (error) return res.status(400).json({ success: false, message: error });
    const b = await AdBanner.create(fields);
    logAdmin(req, 'banner.create', { targetType: 'system', targetId: b._id, meta: { title: b.title } });
    res.status(201).json({ success: true, data: { id: String(b._id) } });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    res.status(500).json({ success: false, message: '서버 오류' });
  }
});

adminRouter.put('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '배너를 찾을 수 없어요.' });
    const { fields, error } = await readBody(req.body || {}, true);
    if (error) return res.status(400).json({ success: false, message: error });
    const b = await AdBanner.findByIdAndUpdate(req.params.id, { $set: fields }, { new: true });
    if (!b) return res.status(404).json({ success: false, message: '배너를 찾을 수 없어요.' });
    logAdmin(req, 'banner.update', { targetType: 'system', targetId: b._id, meta: { fields: Object.keys(fields) } });
    res.json({ success: true, data: { id: String(b._id) } });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    res.status(500).json({ success: false, message: '서버 오류' });
  }
});

adminRouter.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '배너를 찾을 수 없어요.' });
    const b = await AdBanner.findByIdAndDelete(req.params.id);
    if (!b) return res.status(404).json({ success: false, message: '배너를 찾을 수 없어요.' });
    logAdmin(req, 'banner.delete', { targetType: 'system', targetId: b._id, meta: { title: b.title } });
    res.json({ success: true });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    res.status(500).json({ success: false, message: '서버 오류' });
  }
});

module.exports = { publicRouter, adminRouter, liveFilter, pickBanner };
