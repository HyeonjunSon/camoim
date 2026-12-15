// Group notifications carry the group id (refId) so tapping one opens that group.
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

it('join request and approval notifications point at the group', async () => {
  const owner = await createUser();
  const joiner = await createUser();
  const group = await Group.create({ name: 'Ski', ownerId: owner._id, status: 'active', joinPolicy: 'approval' });
  await GroupMembership.create({ groupId: group._id, userId: owner._id, role: 'owner' });

  await request(app).post(`/api/groups/${group._id}/join`).set(auth(joiner)).expect(201);
  const ownerList = await request(app).get('/api/notifications').set(auth(owner)).expect(200);
  const req = ownerList.body.data.find((n) => n.type === 'group_join_request');
  expect(String(req.refId)).toBe(String(group._id));

  await request(app).put(`/api/groups/${group._id}/members/${joiner._id}/approve`).set(auth(owner)).expect(200);
  const joinerList = await request(app).get('/api/notifications').set(auth(joiner)).expect(200);
  const ok = joinerList.body.data.find((n) => n.type === 'group_approved');
  expect(String(ok.refId)).toBe(String(group._id));
});
