// Custom links on a group's community card: owners/managers save them, the detail returns them.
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

let app, Group, GroupMembership;
beforeAll(async () => {
  await db.connect();
  app = require('../../app');
  Group = require('../../models/Group');
  GroupMembership = require('../../models/GroupMembership');
});
afterEach(() => db.clear());
afterAll(() => db.close());

const auth = (u) => ({ Authorization: `Bearer ${tokenFor(u)}` });

async function setup() {
  const owner = await createUser();
  const member = await createUser();
  const group = await Group.create({ name: 'Ski', ownerId: owner._id, status: 'active' });
  await GroupMembership.create({ groupId: group._id, userId: owner._id, role: 'owner' });
  await GroupMembership.create({ groupId: group._id, userId: member._id, role: 'member' });
  return { owner, member, group };
}

it('saves extra links for the owner and returns them on the detail', async () => {
  const { owner, group } = await setup();
  await request(app).put(`/api/groups/${group._id}/community`).set(auth(owner))
    .send({ extraLinks: [{ label: '🎟️ 스키 티켓 할인', url: 'open.kakao.com/o/abc' }, { label: '', url: 'x.com' }] })
    .expect(200);
  const res = await request(app).get(`/api/groups/${group._id}`).set(auth(owner)).expect(200);
  expect(res.body.data.community.extraLinks).toEqual([{ label: '🎟️ 스키 티켓 할인', url: 'https://open.kakao.com/o/abc' }]);
});

it('leaves extra links alone when a save does not mention them, and refuses plain members', async () => {
  const { owner, member, group } = await setup();
  await request(app).put(`/api/groups/${group._id}/community`).set(auth(owner))
    .send({ extraLinks: [{ label: 'A', url: 'a.com' }] }).expect(200);
  await request(app).put(`/api/groups/${group._id}/community`).set(auth(owner)).send({ notice: 'hi' }).expect(200);
  await request(app).put(`/api/groups/${group._id}/community`).set(auth(member))
    .send({ extraLinks: [] }).expect(403);
  const res = await request(app).get(`/api/groups/${group._id}`).set(auth(owner)).expect(200);
  expect(res.body.data.community.extraLinks).toHaveLength(1);
  expect(res.body.data.community.notice).toBe('hi');
});

it('returns an empty list for a group that never set any', async () => {
  const { owner, group } = await setup();
  const res = await request(app).get(`/api/groups/${group._id}`).set(auth(owner)).expect(200);
  expect(res.body.data.community.extraLinks).toEqual([]);
});
