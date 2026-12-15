// Stay map — list, detail, create, edit, bookmark, report (a user-run marketplace)
// Privacy: the exact address and exact coordinates never enter a response (approx only).
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const StayListing = require('../models/StayListing');
const StayBookmark = require('../models/StayBookmark');
const Report = require('../models/Report');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { geocodeAddress } = require('../utils/geocode');
const { containsBannedWord } = require('../middleware/systemGuard');
const Post = require('../models/Post');
const { listStatusFilter, upsertPostForStay, applyStayStatus } = require('../utils/stayPost');

const router = express.Router();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'camoim/stays',
    allowed_formats: ['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp'],
    transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

const { STAY_TYPES, STAY_CITIES, STAY_CONDITIONS } = StayListing;

const REPORT_REASONS = {
  taken:  { reason: 'etc',  label: '이미 나간 방이에요' },
  info:   { reason: 'etc',  label: '정보가 사실과 달라요' },
  spam:   { reason: 'spam', label: '스팸·중복 등록이에요' },
};

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Exact location is exposed by product decision: location (exact coords) + address, falling back to approxLocation.
function formatStay(s, bookmarkedSet, viewer) {
  const coords = s.location?.coordinates || s.approxLocation?.coordinates;
  const host = s.host && typeof s.host === 'object' ? s.host : null;
  return {
    id: s._id,
    title: s.title,
    stayType: s.stayType,
    city: s.city,
    price: s.price,
    priceUnit: s.priceUnit || 'month',
    deposit: s.deposit || 0,
    conditions: Array.isArray(s.conditions) ? s.conditions : [],
    description: s.description || '',
    images: s.images || [],
    lat: Array.isArray(coords) ? coords[1] : null,
    lng: Array.isArray(coords) ? coords[0] : null,
    address: s.address || '',
    neighborhood: s.neighborhood || '',
    moveInDate: s.moveInDate || '',
    availableUntil: s.availableUntil || '',
    minLeaseMonths: s.minLeaseMonths || 0,
    includes: s.includes || '',
    host: host
      ? { id: host._id, nickname: host.nickname || s.hostNickname || '', verified: !!host.verified }
      : { id: s.host, nickname: s.hostNickname || '', verified: false },
    isMine: viewer ? String(s.host?._id || s.host) === String(viewer) : false,
    status: s.status,
    closedAt: s.closedAt || null,
    // The board post this listing lives in (generated, or a hand-written legacy post)
    postId: s.sourcePostId || null,
    // Host-only: we asked "still available?" and they have not answered yet
    needsConfirm: !!(viewer && String(s.host?._id || s.host) === String(viewer) && s.status === 'active' && s.remindedAt),
    bookmarkCount: s.bookmarkCount || 0,
    reportCount: s.reportCount || 0,
    createdAt: s.createdAt,
    bookmarked: bookmarkedSet ? bookmarkedSet.has(String(s._id)) : false,
  };
}

async function bookmarkedSetFor(userId) {
  if (!userId) return null;
  const bms = await StayBookmark.find({ userId }).select('stayId').lean();
  return new Set(bms.map((b) => String(b.stayId)));
}

function sanitizeConditions(input) {
  if (!Array.isArray(input)) return [];
  return input.filter((c) => STAY_CONDITIONS.includes(c)).slice(0, 12);
}

// ── GET /api/stays?city=&type=&near=lng,lat ── active stays (approx coords only) ──
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { city, type, near } = req.query;
    // recentClosed=1 (stay board): also return stays filled in the last few days, shown greyed.
    // Without it (the map, older clients) only open stays come back.
    const filter = listStatusFilter(req.query.recentClosed === '1');
    if (city) filter.city = city;
    if (type && STAY_TYPES.includes(type)) filter.stayType = type;

    const list = await StayListing.find(filter)
      .sort({ createdAt: -1 }).limit(1000)
      .populate('host', 'nickname verified').lean();
    const bmSet = await bookmarkedSetFor(req.user?.id);
    let formatted = list.map((s) => formatStay(s, bmSet, req.user?.id));

    if (near) {
      const [lng, lat] = String(near).split(',').map(Number);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        formatted.forEach((f) => {
          f.distanceKm = f.lat != null && f.lng != null ? haversineKm(lat, lng, f.lat, f.lng) : null;
        });
        formatted.sort(
          (a, b) => (a.distanceKm == null ? Infinity : a.distanceKm) - (b.distanceKm == null ? Infinity : b.distanceKm)
        );
      }
    }

    res.json({ success: true, data: formatted });
  } catch (err) {
    console.error('GET /stays', err);
    res.status(500).json({ success: false, message: '숙소 목록을 불러오지 못했습니다.' });
  }
});

// ── GET /api/stays/mine ── stays I posted (for managing and editing) ──
router.get('/mine', requireAuth, async (req, res) => {
  try {
    const list = await StayListing.find({ host: req.user.id })
      .sort({ createdAt: -1 }).populate('host', 'nickname verified').lean();
    res.json({ success: true, data: list.map((s) => formatStay(s, null, req.user.id)) });
  } catch (err) {
    console.error('GET /stays/mine', err);
    res.status(500).json({ success: false, message: '내 숙소를 불러오지 못했습니다.' });
  }
});

router.post('/upload-image', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: '이미지가 없습니다.' });
  res.json({ success: true, url: req.file.path });
});

// ── GET /api/stays/by-post/:postId ── returns my stay id for this post, if one exists (drives the button state) ──
router.get('/by-post/:postId', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.postId)) return res.json({ success: true, stayId: null });
    const stay = await StayListing.findOne({ sourcePostId: req.params.postId, host: req.user.id }).select('_id').lean();
    res.json({ success: true, stayId: stay ? stay._id : null });
  } catch (err) {
    console.error('GET /stays/by-post', err);
    res.json({ success: true, stayId: null });
  }
});

// ── POST /api/stays ── create a stay (the host is the caller) ──
router.post('/', requireAuth, async (req, res) => {
  try {
    const { title, stayType, address } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ success: false, message: '숙소 이름을 입력해주세요.' });
    if (!STAY_TYPES.includes(stayType)) return res.status(400).json({ success: false, message: '숙소 유형을 선택해주세요.' });
    if (!address || !address.trim()) return res.status(400).json({ success: false, message: '주소를 입력해주세요.' });
    const price = Number(req.body.price);
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ success: false, message: '월세를 입력해주세요.' });
    const banned = await containsBannedWord(`${title} ${req.body.description || ''}`);
    if (banned) return res.status(400).json({ success: false, code: 'BANNED_WORD', message: `금지어가 포함되어 있어요: ${banned}` });

    const images = Array.isArray(req.body.images) ? req.body.images.filter((u) => typeof u === 'string').slice(0, 8) : [];
    const doc = {
      title: title.trim(),
      stayType,
      city: (req.body.city || '').trim(), // Optional display label
      price,
      priceUnit: req.body.priceUnit === 'night' ? 'night' : 'month',
      deposit: Number.isFinite(Number(req.body.deposit)) ? Math.max(0, Number(req.body.deposit)) : 0,
      conditions: sanitizeConditions(req.body.conditions),
      description: (req.body.description || '').trim(),
      images,
      address: address.trim(),
      neighborhood: (req.body.neighborhood || '').trim(),
      moveInDate: (req.body.moveInDate || '').trim(),
      availableUntil: (req.body.availableUntil || '').trim(),
      minLeaseMonths: Number.isFinite(Number(req.body.minLeaseMonths)) ? Math.max(0, Number(req.body.minLeaseMonths)) : 0,
      includes: (req.body.includes || '').trim(),
      host: req.user.id,
      hostNickname: req.user.nickname || '',
      status: 'active',
      confirmedAt: new Date(),
    };
    // Link back to the source roomrent post, to keep the filled status in sync
    if (req.body.sourcePostId && mongoose.isValidObjectId(req.body.sourcePostId)) {
      doc.sourcePostId = req.body.sourcePostId;
    }

    // Address to exact coords (server-only) to approx coords (public). Saving proceeds on failure; only the map pin is missing
    // Geocode the full address with no city hint (anywhere in Canada)
    const geo = await geocodeAddress(doc.address, doc.city || null);
    if (geo) {
      doc.location = { type: 'Point', coordinates: [geo.lng, geo.lat] };
      doc.approxLocation = { type: 'Point', coordinates: StayListing.jitter(geo.lng, geo.lat) };
    }

    const created = await StayListing.create(doc);
    // The listing is also a roomrent board post (generated unless it came from a hand-written one).
    // A failure here must not lose the listing the host just filled in.
    try { await upsertPostForStay(created); } catch (e) { console.error('POST /stays post sync', e); }
    const full = await StayListing.findById(created._id).populate('host', 'nickname verified').lean();
    res.status(201).json({ success: true, data: formatStay(full, null, req.user.id), located: !!geo });
  } catch (err) {
    console.error('POST /stays', err);
    res.status(500).json({ success: false, message: '숙소 등록에 실패했습니다.' });
  }
});

// ── GET /api/stays/:id ── detail (the exact address is still withheld) ──
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const s = await StayListing.findById(req.params.id).populate('host', 'nickname verified').lean();
    if (!s) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });

    // Filled stays stay viewable (shown as filled) so links from the board and old chats still work
    const bmSet = await bookmarkedSetFor(req.user?.id);
    res.json({ success: true, data: formatStay(s, bmSet, req.user?.id) });
  } catch (err) {
    console.error('GET /stays/:id', err);
    res.status(500).json({ success: false, message: '숙소 정보를 불러오지 못했습니다.' });
  }
});

// ── PUT /api/stays/:id ── edit (host only) ──
router.put('/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const s = await StayListing.findById(req.params.id);
    if (!s) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    if (String(s.host) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: '수정 권한이 없습니다.' });
    }

    const b = req.body;
    const banned = await containsBannedWord(`${b.title || ''} ${b.description || ''}`);
    if (banned) return res.status(400).json({ success: false, code: 'BANNED_WORD', message: `금지어가 포함되어 있어요: ${banned}` });
    if (b.title != null) s.title = String(b.title).trim().slice(0, 100);
    if (STAY_TYPES.includes(b.stayType)) s.stayType = b.stayType;
    if (Number.isFinite(Number(b.price))) s.price = Math.max(0, Number(b.price));
    if (b.priceUnit === 'month' || b.priceUnit === 'night') s.priceUnit = b.priceUnit;
    if (Number.isFinite(Number(b.deposit))) s.deposit = Math.max(0, Number(b.deposit));
    if (b.conditions != null) s.conditions = sanitizeConditions(b.conditions);
    if (b.description != null) s.description = String(b.description).trim().slice(0, 2000);
    if (Array.isArray(b.images)) s.images = b.images.filter((u) => typeof u === 'string').slice(0, 8);
    if (b.neighborhood != null) s.neighborhood = String(b.neighborhood).trim().slice(0, 80);
    if (b.moveInDate != null) s.moveInDate = String(b.moveInDate).trim().slice(0, 40);
    if (b.availableUntil != null) s.availableUntil = String(b.availableUntil).trim().slice(0, 40);
    if (Number.isFinite(Number(b.minLeaseMonths))) s.minLeaseMonths = Math.max(0, Number(b.minLeaseMonths));
    if (b.includes != null) s.includes = String(b.includes).trim().slice(0, 200);

    // Re-geocode only when the address changed (refreshes both exact and approx)
    if (b.address != null && String(b.address).trim() && String(b.address).trim() !== s.address) {
      s.address = String(b.address).trim().slice(0, 200);
      const geo = await geocodeAddress(s.address, s.city);
      if (geo) {
        s.location = { type: 'Point', coordinates: [geo.lng, geo.lat] };
        s.approxLocation = { type: 'Point', coordinates: StayListing.jitter(geo.lng, geo.lat) };
      }
    }

    s.confirmedAt = new Date(); // Editing counts as "still current"
    s.remindedAt = null;
    await s.save();
    try { await upsertPostForStay(s); } catch (e) { console.error('PUT /stays post sync', e); }
    const full = await StayListing.findById(s._id).populate('host', 'nickname verified').lean();
    res.json({ success: true, data: formatStay(full, null, req.user.id) });
  } catch (err) {
    console.error('PUT /stays/:id', err);
    res.status(500).json({ success: false, message: '숙소 수정에 실패했습니다.' });
  }
});

// ── PUT /api/stays/:id/status ── toggle available/filled (host only) ──
router.put('/:id/status', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const s = await StayListing.findById(req.params.id);
    if (!s) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    if (String(s.host) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: '권한이 없습니다.' });
    }
    const next = req.body.status === 'closed' ? 'closed' : 'active';
    await applyStayStatus(s, next, 'host');
    res.json({ success: true, status: next });
  } catch (err) {
    console.error('PUT /stays/:id/status', err);
    res.status(500).json({ success: false, message: '상태 변경에 실패했습니다.' });
  }
});

// ── POST /api/stays/:id/confirm ── host answers "still available" (resets the expiry clock) ──
router.post('/:id/confirm', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const s = await StayListing.findById(req.params.id);
    if (!s) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    if (String(s.host) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: '권한이 없습니다.' });
    }
    if (s.status !== 'active') {
      await applyStayStatus(s, 'active', 'host'); // Confirming a closed stay reopens it
    } else {
      s.confirmedAt = new Date();
      s.remindedAt = null;
      await s.save();
    }
    res.json({ success: true, status: 'active' });
  } catch (err) {
    console.error('POST /stays/:id/confirm', err);
    res.status(500).json({ success: false, message: '확인 처리에 실패했습니다.' });
  }
});

// ── DELETE /api/stays/:id ── delete (host or admin) ──
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const s = await StayListing.findById(req.params.id).select('host');
    if (!s) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    if (String(s.host) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: '삭제 권한이 없습니다.' });
    }
    // The generated board post goes with it (a hand-written legacy post is left alone)
    await Post.deleteMany({ stayId: s._id });
    await StayBookmark.deleteMany({ stayId: s._id });
    await Report.deleteMany({ targetType: 'stay', targetId: s._id });
    await s.deleteOne();
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /stays/:id', err);
    res.status(500).json({ success: false, message: '숙소 삭제에 실패했습니다.' });
  }
});

// ── POST /api/stays/:id/bookmark ── toggle the bookmark ──
router.post('/:id/bookmark', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const stay = await StayListing.findById(req.params.id).select('_id').lean();
    if (!stay) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });

    const existing = await StayBookmark.findOne({ userId: req.user.id, stayId: stay._id });
    let bookmarked;
    if (existing) {
      await existing.deleteOne();
      await StayListing.updateOne({ _id: stay._id }, { $inc: { bookmarkCount: -1 } });
      bookmarked = false;
    } else {
      try {
        await StayBookmark.create({ userId: req.user.id, stayId: stay._id });
        await StayListing.updateOne({ _id: stay._id }, { $inc: { bookmarkCount: 1 } });
        bookmarked = true;
      } catch (e) {
        if (e.code === 11000) bookmarked = true;
        else throw e;
      }
    }
    const fresh = await StayListing.findById(stay._id).select('bookmarkCount').lean();
    res.json({ success: true, bookmarked, bookmarkCount: Math.max(0, fresh?.bookmarkCount || 0) });
  } catch (err) {
    console.error('POST /stays/:id/bookmark', err);
    res.status(500).json({ success: false, message: '즐겨찾기 처리에 실패했습니다.' });
  }
});

// ── POST /api/stays/:id/report ── report ──
router.post('/:id/report', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });
    const stay = await StayListing.findById(req.params.id).select('_id').lean();
    if (!stay) return res.status(404).json({ success: false, message: '숙소를 찾을 수 없습니다.' });

    const mapped = REPORT_REASONS[req.body.reason] || REPORT_REASONS.info;
    try {
      await Report.create({
        reporterId: req.user.id,
        targetType: 'stay',
        targetId: stay._id,
        reason: mapped.reason,
        detail: mapped.label,
      });
      await StayListing.updateOne({ _id: stay._id }, { $inc: { reportCount: 1 } });
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
    res.json({ success: true, message: '신고가 접수되었어요.' });
  } catch (err) {
    console.error('POST /stays/:id/report', err);
    res.status(500).json({ success: false, message: '신고에 실패했습니다.' });
  }
});

module.exports = router;
