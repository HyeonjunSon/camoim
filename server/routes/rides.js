// Ski carpool board inside a group — mounted at /api/groups/:groupId/rides.
// Only groups whose Group.features include 'rideshare' have one, and only active members see it.
const express = require('express');
const mongoose = require('mongoose');
const Group = require('../models/Group');
const GroupMembership = require('../models/GroupMembership');
const Ride = require('../models/Ride');
const { requireAuth } = require('../middleware/auth');
const { getBlockedUserIds } = require('../utils/blocks');
const { normalizeRide, rideListFilter, formatRide } = require('../utils/rides');
const { RIDE_STATUSES, RIDE_LIMITS } = require('../constants/rides');

const router = express.Router({ mergeParams: true });

const AUTHOR_FIELDS = 'nickname avatarUrl';

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

// Resolve the group + the viewer's membership for every route below
router.use(requireAuth, async (req, res, next) => {
  try {
    const { groupId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(groupId)) return fail(res, 404, '모임을 찾을 수 없어요.');
    const [group, membership] = await Promise.all([
      Group.findById(groupId).select('status features ownerId').lean(),
      GroupMembership.findOne({ groupId, userId: req.user.id, status: 'active' }).select('role').lean(),
    ]);
    if (!group || group.status !== 'active') return fail(res, 404, '모임을 찾을 수 없어요.');
    if (!(group.features || []).includes('rideshare')) return fail(res, 404, '카풀 기능이 없는 모임이에요.');
    const isAdmin = req.user.role === 'admin';
    if (!membership && !isAdmin) return fail(res, 403, '모임 멤버만 볼 수 있어요.');
    req.group = group;
    req.canModerate = isAdmin || membership?.role === 'owner' || membership?.role === 'manager';
    next();
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

async function findRide(req, res) {
  const { rideId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(rideId)) { fail(res, 404, '글을 찾을 수 없어요.'); return null; }
  const ride = await Ride.findOne({ _id: rideId, groupId: req.group._id });
  if (!ride) { fail(res, 404, '글을 찾을 수 없어요.'); return null; }
  return ride;
}

// ── GET / — upcoming trips ──
// ?role=driver|passenger &from=<area> &to=<resort> &after=<ISO> &before=<ISO> &page
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 30, 50);
    const skip = ((parseInt(req.query.page) || 1) - 1) * limit;
    const filter = rideListFilter(req.group._id, req.query);
    const blocked = await getBlockedUserIds(req.user.id);
    if (blocked.length) filter.userId = { $nin: blocked.map(id => new mongoose.Types.ObjectId(String(id))) };

    const [rides, total] = await Promise.all([
      Ride.find(filter).sort({ departAt: 1 }).skip(skip).limit(limit).populate('userId', AUTHOR_FIELDS).lean(),
      Ride.countDocuments(filter),
    ]);
    res.json({ success: true, data: { rides: rides.map(r => formatRide(r, req.user.id)), total } });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

// ── GET /:rideId ──
router.get('/:rideId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.rideId)) return fail(res, 404, '글을 찾을 수 없어요.');
    const ride = await Ride.findOne({ _id: req.params.rideId, groupId: req.group._id })
      .populate('userId', AUTHOR_FIELDS).lean();
    if (!ride) return fail(res, 404, '글을 찾을 수 없어요.');
    const data = formatRide(ride, req.user.id);
    data.canModerate = req.canModerate;
    res.json({ success: true, data });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

// ── POST / — create ──
router.post('/', async (req, res) => {
  try {
    const { value, error } = normalizeRide(req.body);
    if (error) return fail(res, 400, error);
    const openCount = await Ride.countDocuments({
      groupId: req.group._id, userId: req.user.id, status: { $ne: 'closed' }, departAt: { $gte: new Date() },
    });
    if (openCount >= RIDE_LIMITS.openPerUser) {
      return fail(res, 429, `진행 중인 카풀 글은 ${RIDE_LIMITS.openPerUser}개까지 올릴 수 있어요.`);
    }
    const ride = await Ride.create({ ...value, groupId: req.group._id, userId: req.user.id });
    await ride.populate('userId', AUTHOR_FIELDS);
    res.status(201).json({ success: true, data: formatRide(ride.toObject(), req.user.id) });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

// ── PUT /:rideId — edit (author only) ──
router.put('/:rideId', async (req, res) => {
  try {
    const ride = await findRide(req, res);
    if (!ride) return;
    if (String(ride.userId) !== String(req.user.id)) return fail(res, 403, '작성자만 수정할 수 있어요.');
    const { value, error } = normalizeRide(req.body);
    if (error) return fail(res, 400, error);
    Object.assign(ride, value);
    await ride.save();
    await ride.populate('userId', AUTHOR_FIELDS);
    res.json({ success: true, data: formatRide(ride.toObject(), req.user.id) });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

// ── PUT /:rideId/status { status: open|full|closed } — author, owner/manager, admin ──
router.put('/:rideId/status', async (req, res) => {
  try {
    const ride = await findRide(req, res);
    if (!ride) return;
    const isAuthor = String(ride.userId) === String(req.user.id);
    if (!isAuthor && !req.canModerate) return fail(res, 403, '권한이 없어요.');
    const { status } = req.body || {};
    if (!RIDE_STATUSES.includes(status)) return fail(res, 400, '잘못된 상태예요.');
    ride.status = status;
    await ride.save();
    res.json({ success: true, data: { status } });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

// ── DELETE /:rideId — author, owner/manager, admin ──
router.delete('/:rideId', async (req, res) => {
  try {
    const ride = await findRide(req, res);
    if (!ride) return;
    const isAuthor = String(ride.userId) === String(req.user.id);
    if (!isAuthor && !req.canModerate) return fail(res, 403, '권한이 없어요.');
    await ride.deleteOne();
    res.json({ success: true, data: { message: '삭제되었어요.' } });
  } catch (err) {
    console.error('[api]', req.method, req.originalUrl, err);
    fail(res, 500, '서버 오류');
  }
});

// Close a member's open trips when they leave or are removed — called from routes/groups.js
async function closeRidesOf(groupId, userId) {
  await Ride.updateMany({ groupId, userId, status: { $ne: 'closed' } }, { $set: { status: 'closed' } });
}

module.exports = router;
module.exports.closeRidesOf = closeRidesOf;
