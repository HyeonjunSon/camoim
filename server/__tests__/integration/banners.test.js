// Promo board (open to all, capped per day) and home banners (admin-picked, with counters).
jest.mock('../../utils/mailer', () => ({
  generateCode: () => '123456',
  sendVerificationEmail: jest.fn().mockResolvedValue(true),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../utils/push', () => ({
  sendPush: jest.fn().mockResolvedValue(true),
  calculateUnreadBadge: jest.fn().mockResolvedValue(0),
}));

const request = require('supertest');
const db = require('../helpers/db');
const { createUser, tokenFor } = require('../helpers/factories');

let app, Board, Post, AdBanner;
beforeAll(async () => {
  await db.connect();
  app = require('../../app');
  Board = require('../../models/Board');
  Post = require('../../models/Post');
  AdBanner = require('../../models/AdBanner');
});
afterEach(() => db.clear());
afterAll(() => db.close());

const auth = (u) => ({ Authorization: `Bearer ${tokenFor(u)}` });
const promoBoard = () => Board.create({ slug: 'promo', name: '광고·홍보' });
const write = (u, boardId, title = 'ad') =>
  request(app).post('/api/posts').set(auth(u)).send({ boardId: String(boardId), title, content: '<p>x</p>', prefix: 'discount' });

describe('promo board', () => {
  it('anyone can post, up to two a day; admins are exempt', async () => {
    const board = await promoBoard();
    const user = await createUser();
    await write(user, board._id, 'a').expect(201);
    const second = await write(user, board._id, 'b').expect(201);
    expect((await Post.findById(second.body.data.id ?? second.body.data._id).lean()).prefix).toBe('discount');
    const third = await write(user, board._id, 'c').expect(429);
    expect(third.body.code).toBe('PROMO_DAILY_LIMIT');

    const admin = await createUser({ role: 'admin' });
    for (const t of ['1', '2', '3']) await write(admin, board._id, t).expect(201);
  });
});

describe('banners', () => {
  jest.setTimeout(15000);
  async function setup() {
    const admin = await createUser({ role: 'admin' });
    const board = await promoBoard();
    const post = await Post.create({ boardId: board._id, userId: admin._id, title: '스키 리프트권 할인', content: 'x' });
    return { admin, post };
  }
  const create = (admin, body) => request(app).post('/api/admin/banners').set(auth(admin)).send(body);

  it('serves the live banner, counts views and clicks, and hides it when switched off', async () => {
    const { admin, post } = await setup();
    const res = await create(admin, { title: '스키', imageUrl: 'https://res.cloudinary.com/x/a.jpg', postId: String(post._id) }).expect(201);
    const id = res.body.data.id;

    const live = await request(app).get('/api/banners/active').expect(200);
    expect(live.body.data).toEqual({ id, title: '스키', imageUrl: 'https://res.cloudinary.com/x/a.jpg', postId: String(post._id) });

    await request(app).post(`/api/banners/${id}/view`).expect(200);
    await request(app).post(`/api/banners/${id}/click`).expect(200);
    // Counters are fire-and-forget: wait until both writes have landed
    let list;
    for (let i = 0; i < 40; i++) {
      list = await request(app).get('/api/admin/banners').set(auth(admin)).expect(200);
      if (list.body.data[0].views === 1 && list.body.data[0].clicks === 1) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(list.body.data[0]).toMatchObject({ views: 1, clicks: 1, live: true, postTitle: '스키 리프트권 할인' });

    await request(app).put(`/api/admin/banners/${id}`).set(auth(admin)).send({ active: false }).expect(200);
    expect((await request(app).get('/api/banners/active')).body.data).toBeNull();
  });

  it('respects the date window and skips a banner whose post was hidden', async () => {
    const { admin, post } = await setup();
    const day = 24 * 60 * 60 * 1000;
    await create(admin, { title: 'later', imageUrl: 'https://x/a.jpg', postId: String(post._id), startsAt: new Date(Date.now() + day) }).expect(201);
    await create(admin, { title: 'over', imageUrl: 'https://x/a.jpg', postId: String(post._id), endsAt: new Date(Date.now() - day) }).expect(201);
    expect((await request(app).get('/api/banners/active')).body.data).toBeNull();

    await create(admin, { title: 'now', imageUrl: 'https://x/a.jpg', postId: String(post._id) }).expect(201);
    expect((await request(app).get('/api/banners/active')).body.data.title).toBe('now');
    await Post.updateOne({ _id: post._id }, { hidden: true });
    expect((await request(app).get('/api/banners/active')).body.data).toBeNull();
  });

  it('validates input and is admin-only', async () => {
    const { admin, post } = await setup();
    await create(admin, { title: '', imageUrl: 'https://x/a.jpg', postId: String(post._id) }).expect(400);
    await create(admin, { title: 't', imageUrl: 'http://x/a.jpg', postId: String(post._id) }).expect(400);
    await create(admin, { title: 't', imageUrl: 'https://x/a.jpg', postId: 'nope' }).expect(400);
    await create(admin, { title: 't', imageUrl: 'https://x/a.jpg', postId: String(post._id), startsAt: '2027-02-01', endsAt: '2027-01-01' }).expect(400);
    const member = await createUser();
    await create(member, { title: 't', imageUrl: 'https://x/a.jpg', postId: String(post._id) }).expect(403);
    await request(app).get('/api/admin/banners').set(auth(member)).expect(403);
  });

  it('rotates among every live banner, and allows a text banner with no image', async () => {
    const { admin, post } = await setup();
    const a = (await create(admin, { title: 'A', imageUrl: 'https://x/a.jpg', postId: String(post._id) }).expect(201)).body.data.id;
    const b = (await create(admin, { title: 'B 텍스트 배너', postId: String(post._id) }).expect(201)).body.data.id;
    const seen = new Map();
    for (let i = 0; i < 40; i++) {
      const d = (await request(app).get('/api/banners/active')).body.data;
      seen.set(d.id, d);
    }
    expect([...seen.keys()].sort()).toEqual([a, b].sort());
    expect(seen.get(b).imageUrl).toBe('');
  });
});

describe('pickBanner', () => {
  const { pickBanner } = require('../../routes/banners');
  it('returns null for an empty pool and stays in range at the edges', () => {
    expect(pickBanner([])).toBeNull();
    expect(pickBanner(['x', 'y', 'z'], () => 0)).toBe('x');
    expect(pickBanner(['x', 'y', 'z'], () => 0.5)).toBe('y');
    expect(pickBanner(['x', 'y', 'z'], () => 0.9999999)).toBe('z');
    expect(pickBanner(['x', 'y', 'z'], () => 1)).toBe('z');
  });
});
