// The roomrent board is driven by the stay listing form: one submission makes both the map
// listing and the board post, filled/available syncs both ways, and stale listings expire.
jest.mock('../../utils/mailer', () => ({
  generateCode: () => '123456',
  sendVerificationEmail: jest.fn().mockResolvedValue(true),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../utils/push', () => ({
  sendPush: jest.fn().mockResolvedValue(true),
  calculateUnreadBadge: jest.fn().mockResolvedValue(0),
}));
jest.mock('../../utils/geocode', () => ({
  geocodeAddress: jest.fn().mockResolvedValue({ lat: 43.78, lng: -79.41 }),
}));

const request = require('supertest');
const db = require('../helpers/db');
const { createUser, tokenFor } = require('../helpers/factories');

let app, Board, Post, StayListing, Notification, runStayExpiry;

beforeAll(async () => {
  await db.connect();
  app = require('../../app');
  Board = require('../../models/Board');
  Post = require('../../models/Post');
  StayListing = require('../../models/StayListing');
  Notification = require('../../models/Notification');
  ({ runStayExpiry } = require('../../utils/stayExpiry'));
});
afterEach(() => db.clear());
afterAll(() => db.close());

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
const roomrentBoard = () => Board.create({ slug: 'roomrent', name: '룸랜트·민박·하숙' });
const stayBody = (o = {}) => ({
  title: '핀치역 개인실', stayType: 'roomrent', price: 950, address: '5 Finch Ave W, Toronto',
  city: 'toronto', conditions: ['femaleOnly'], description: '조용한 집', ...o,
});

async function createStay(host) {
  const res = await request(app).post('/api/stays').set(auth(host)).send(stayBody()).expect(201);
  return res.body.data;
}

describe('posting', () => {
  it('creates the board post together with the listing', async () => {
    const board = await roomrentBoard();
    const host = await createUser();
    const stay = await createStay(host);

    const post = await Post.findOne({ stayId: stay.id });
    expect(post).toBeTruthy();
    expect(String(post.boardId)).toBe(String(board._id));
    expect(post.title).toBe('핀치역 개인실');
    expect(post.city).toBe('Toronto');
    expect(post.content).toContain('여성 전용');
    expect(String(stay.postId)).toBe(String(post._id));

    const detail = await request(app).get(`/api/posts/${post._id}`).expect(200);
    expect(String(detail.body.data.stayId)).toBe(String(stay.id));
    expect(detail.body.data.stayGenerated).toBe(true);
  });

  it('rejects free-form posts on the roomrent board', async () => {
    const board = await roomrentBoard();
    const user = await createUser();
    const res = await request(app).post('/api/posts').set(auth(user))
      .send({ boardId: String(board._id), title: '방 있어요', content: '<p>연락주세요</p>' })
      .expect(400);
    expect(res.body.code).toBe('USE_STAY_FORM');
  });

  it('rewrites the generated post when the listing is edited', async () => {
    await roomrentBoard();
    const host = await createUser();
    const stay = await createStay(host);
    await request(app).put(`/api/stays/${stay.id}`).set(auth(host)).send({ title: '새 제목', price: 1000 }).expect(200);
    const post = await Post.findOne({ stayId: stay.id });
    expect(post.title).toBe('새 제목');
    expect(post.content).toContain('$1,000/월');
  });
});

describe('filled status sync', () => {
  it('closing the listing marks the post filled, and the reverse', async () => {
    await roomrentBoard();
    const host = await createUser();
    const stay = await createStay(host);
    const post = await Post.findOne({ stayId: stay.id });

    await request(app).put(`/api/stays/${stay.id}/status`).set(auth(host)).send({ status: 'closed' }).expect(200);
    expect((await Post.findById(post._id)).tradeStatus).toBe('sold');
    const closed = await StayListing.findById(stay.id);
    expect(closed.closedAt).toBeTruthy();
    expect(closed.closedBy).toBe('host');

    await request(app).put(`/api/posts/${post._id}/trade-status`).set(auth(host)).send({ status: 'selling' }).expect(200);
    expect((await StayListing.findById(stay.id)).status).toBe('active');
  });

  it('keeps recently filled stays on the board list only', async () => {
    await roomrentBoard();
    const host = await createUser();
    const stay = await createStay(host);
    await request(app).put(`/api/stays/${stay.id}/status`).set(auth(host)).send({ status: 'closed' }).expect(200);

    const board = await request(app).get('/api/stays?recentClosed=1').expect(200);
    expect(board.body.data.map((s) => s.status)).toEqual(['closed']);
    const map = await request(app).get('/api/stays').expect(200);
    expect(map.body.data).toHaveLength(0);
    // Filled listings stay viewable by anyone
    await request(app).get(`/api/stays/${stay.id}`).expect(200);
  });

  it('deleting either side removes both', async () => {
    await roomrentBoard();
    const host = await createUser();
    const a = await createStay(host);
    await request(app).delete(`/api/stays/${a.id}`).set(auth(host)).expect(200);
    expect(await Post.countDocuments({ stayId: a.id })).toBe(0);

    const b = await createStay(host);
    const post = await Post.findOne({ stayId: b.id });
    await request(app).delete(`/api/posts/${post._id}`).set(auth(host)).expect(200);
    expect(await StayListing.findById(b.id)).toBeNull();
  });
});

describe('expiry', () => {
  const day = 24 * 3600 * 1000;

  it('reminds after 30 days, auto-closes 15 days later, and a confirmation resets it', async () => {
    await roomrentBoard();
    const host = await createUser();
    const stay = await createStay(host);
    const t0 = Date.now();

    expect(await runStayExpiry(new Date(t0 + 29 * day))).toEqual({ reminded: 0, closed: 0 });
    expect(await runStayExpiry(new Date(t0 + 31 * day))).toEqual({ reminded: 1, closed: 0 });
    expect(await Notification.countDocuments({ userId: host._id, type: 'stay_expiry' })).toBe(1);

    const mine = await request(app).get(`/api/stays/${stay.id}`).set(auth(host)).expect(200);
    expect(mine.body.data.needsConfirm).toBe(true);

    // Not answered → closed 15 days after the reminder, post filled too
    const res = await runStayExpiry(new Date(Date.now() + 47 * day));
    expect(res.closed).toBe(1);
    const closed = await StayListing.findById(stay.id);
    expect(closed.status).toBe('closed');
    expect(closed.closedBy).toBe('auto');
    expect((await Post.findOne({ stayId: stay.id })).tradeStatus).toBe('sold');

    // Host says "still available" → reopened, clock reset
    await request(app).post(`/api/stays/${stay.id}/confirm`).set(auth(host)).expect(200);
    const reopened = await StayListing.findById(stay.id);
    expect(reopened.status).toBe('active');
    expect(reopened.remindedAt).toBeNull();
    expect((await Post.findOne({ stayId: stay.id })).tradeStatus).toBe('selling');
  });

  it('only the host can confirm', async () => {
    await roomrentBoard();
    const host = await createUser();
    const other = await createUser();
    const stay = await createStay(host);
    await request(app).post(`/api/stays/${stay.id}/confirm`).set(auth(other)).expect(403);
  });
});
