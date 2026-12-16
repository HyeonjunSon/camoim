// POST /api/admin/push — a dry run must report the real reach without sending,
// and a real send must reach exactly that many people.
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
const { sendPush } = require('../../utils/push');

let app, User, Post, Board;

beforeAll(async () => {
  await db.connect();
  app = require('../../app');
  User = require('../../models/User');
  Post = require('../../models/Post');
  Board = require('../../models/Board');
});
afterEach(async () => {
  await db.clear();
  sendPush.mockClear();
});
afterAll(() => db.close());

async function seed() {
  const admin = await createUser({ role: 'admin' });
  await createUser({ pushToken: 'ExponentPushToken[a]', city: 'Toronto' });
  await createUser({ pushToken: 'ExponentPushToken[b]', city: 'Vancouver' });
  await createUser({ pushToken: '' }); // no device
  await createUser({ pushToken: 'ExponentPushToken[c]', notificationSettings: { enabled: false } });
  await createUser({ pushToken: 'ExponentPushToken[d]', status: 'deleted' });
  // An account from before the field had a default
  await User.collection.insertOne({ email: 'old@test.local', nickname: 'old', passwordHash: 'x' });
  return tokenFor(admin);
}

const push = (token, body) =>
  request(app).post('/api/admin/push').set('Authorization', `Bearer ${token}`).send(body);

describe('admin push', () => {
  it('dry run counts only reachable accounts and sends nothing', async () => {
    const token = await seed();
    const res = await push(token, { title: 't', body: 'b', dryRun: true }).expect(200);
    expect(res.body.data.count).toBe(2);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('a real send reaches the same accounts the dry run counted', async () => {
    const token = await seed();
    const res = await push(token, { title: 't', body: 'b' }).expect(200);
    expect(res.body.data.sent).toBe(2);
    expect(sendPush).toHaveBeenCalledTimes(2);
  });

  it('narrows by city', async () => {
    const token = await seed();
    const res = await push(token, { title: 't', body: 'b', dryRun: true, target: { city: 'Toronto' } }).expect(200);
    expect(res.body.data.count).toBe(1);
  });

  it('ignores an operator smuggled into the target', async () => {
    const token = await seed();
    const res = await push(token, { title: 't', body: 'b', dryRun: true, target: { city: { $ne: 'x' } } }).expect(200);
    expect(res.body.data.count).toBe(2);
  });

  it('rejects an over-long message and a non-admin', async () => {
    const token = await seed();
    await push(token, { title: 'x'.repeat(61), body: 'b', dryRun: true }).expect(400);
    const member = await createUser();
    await push(tokenFor(member), { title: 't', body: 'b', dryRun: true }).expect(403);
  });

  it('links a public post: the dry run names it and every push carries its id', async () => {
    const token = await seed();
    const author = await createUser();
    const board = await Board.create({ slug: 'free', name: '자유' });
    const post = await Post.create({ boardId: board._id, userId: author._id, title: '이번 주 인기글', content: 'x' });
    const dry = await push(token, { title: 't', body: 'b', dryRun: true, postId: String(post._id) }).expect(200);
    expect(dry.body.data.post).toEqual({ id: String(post._id), title: '이번 주 인기글' });
    await push(token, { title: 't', body: 'b', postId: String(post._id) }).expect(200);
    expect(sendPush).toHaveBeenCalledTimes(2);
    for (const call of sendPush.mock.calls) expect(call[3]).toEqual({ type: 'admin_broadcast', postId: String(post._id) });
  });

  it('refuses posts not everyone can open, and sends nothing', async () => {
    const token = await seed();
    const author = await createUser();
    const board = await Board.create({ slug: 'free', name: '자유' });
    const school = await Board.create({ slug: 'uoft-free', name: 'UofT', isUniversityBoard: true, university: 'UofT' });
    const hidden = await Post.create({ boardId: board._id, userId: author._id, title: 'h', content: 'x', hidden: true });
    const schoolPost = await Post.create({ boardId: school._id, userId: author._id, title: 's', content: 'x' });
    await push(token, { title: 't', body: 'b', postId: String(hidden._id) }).expect(400);
    await push(token, { title: 't', body: 'b', postId: String(schoolPost._id) }).expect(400);
    await push(token, { title: 't', body: 'b', postId: 'not-an-id' }).expect(400);
    await push(token, { title: 't', body: 'b', postId: '0123456789abcdef01234567' }).expect(400);
    expect(sendPush).not.toHaveBeenCalled();
  });
});
