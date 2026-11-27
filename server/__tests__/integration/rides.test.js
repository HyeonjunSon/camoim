// Ski carpool board inside a group. Covers who can see and change trips, that the board only
// exists on groups with the 'rideshare' feature, and that leaving a group closes your trips.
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

let app, Group, GroupMembership, Ride, Block;

beforeAll(async () => {
  await db.connect();
  app = require('../../app');
  Group = require('../../models/Group');
  GroupMembership = require('../../models/GroupMembership');
  Ride = require('../../models/Ride');
  Block = require('../../models/Block');
});
afterEach(() => db.clear());
afterAll(() => db.close());

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
const tomorrow = () => new Date(Date.now() + 24 * 3600_000).toISOString();

async function makeGroup({ features = ['rideshare'] } = {}) {
  const owner = await createUser();
  const group = await Group.create({ name: 'Toronto Ski', ownerId: owner._id, status: 'active', features });
  await GroupMembership.create({ groupId: group._id, userId: owner._id, role: 'owner' });
  return { owner, group };
}
async function addMember(group, overrides = {}) {
  const user = await createUser();
  await GroupMembership.create({ groupId: group._id, userId: user._id, role: 'member', ...overrides });
  return user;
}
function rideBody(overrides = {}) {
  return { role: 'driver', fromArea: 'north_york', toResort: 'blue_mountain', departAt: tomorrow(), seats: 3, pricePerSeat: 25, ...overrides };
}

describe('access', () => {
  it('404s on a group without the rideshare feature', async () => {
    const { owner, group } = await makeGroup({ features: [] });
    await request(app).get(`/api/groups/${group._id}/rides`).set(auth(owner)).expect(404);
  });

  it('403s for non-members and pending members', async () => {
    const { group } = await makeGroup();
    const outsider = await createUser();
    const pending = await addMember(group, { status: 'pending' });
    await request(app).get(`/api/groups/${group._id}/rides`).set(auth(outsider)).expect(403);
    await request(app).post(`/api/groups/${group._id}/rides`).set(auth(pending)).send(rideBody()).expect(403);
  });

  it('exposes features on the group detail so clients know to show the board', async () => {
    const { owner, group } = await makeGroup();
    const res = await request(app).get(`/api/groups/${group._id}`).set(auth(owner)).expect(200);
    expect(res.body.data.features).toEqual(['rideshare']);
  });
});

describe('create + list', () => {
  it('lets a member post and lists upcoming trips in departure order with filters', async () => {
    const { owner, group } = await makeGroup();
    const later = new Date(Date.now() + 72 * 3600_000).toISOString();
    await request(app).post(`/api/groups/${group._id}/rides`).set(auth(owner)).send(rideBody({ departAt: later })).expect(201);
    const created = await request(app).post(`/api/groups/${group._id}/rides`).set(auth(owner))
      .send(rideBody({ role: 'passenger', seats: 1, skis: 1 })).expect(201);
    expect(created.body.data.isMine).toBe(true);
    expect(created.body.data.pricePerSeat).toBeNull();

    const all = await request(app).get(`/api/groups/${group._id}/rides`).set(auth(owner)).expect(200);
    expect(all.body.data.rides.map(r => r.role)).toEqual(['passenger', 'driver']);

    const drivers = await request(app).get(`/api/groups/${group._id}/rides?role=driver`).set(auth(owner)).expect(200);
    expect(drivers.body.data.total).toBe(1);
  });

  it('rejects an invalid body with 400', async () => {
    const { owner, group } = await makeGroup();
    const res = await request(app).post(`/api/groups/${group._id}/rides`).set(auth(owner))
      .send(rideBody({ toResort: 'Whistler' })).expect(400);
    expect(res.body.success).toBe(false);
  });

  it('hides past, closed and blocked users\' trips', async () => {
    const { owner, group } = await makeGroup();
    const blocked = await addMember(group);
    await Ride.create({ ...rideBody(), departAt: new Date(Date.now() - 3600_000), groupId: group._id, userId: owner._id });
    await Ride.create({ ...rideBody(), status: 'closed', groupId: group._id, userId: owner._id });
    await Ride.create({ ...rideBody(), groupId: group._id, userId: blocked._id });
    await Block.create({ blockerId: owner._id, blockedId: blocked._id });
    const res = await request(app).get(`/api/groups/${group._id}/rides`).set(auth(owner)).expect(200);
    expect(res.body.data.rides).toHaveLength(0);
  });
});

describe('edit / status / delete permissions', () => {
  it('only the author edits; managers may close or delete others\' trips', async () => {
    const { owner, group } = await makeGroup();
    const author = await addMember(group);
    const other = await addMember(group);
    const created = await request(app).post(`/api/groups/${group._id}/rides`).set(auth(author)).send(rideBody()).expect(201);
    const url = `/api/groups/${group._id}/rides/${created.body.data.id}`;

    await request(app).put(url).set(auth(other)).send(rideBody({ seats: 1 })).expect(403);
    await request(app).put(url).set(auth(owner)).send(rideBody({ seats: 1 })).expect(403);
    const edited = await request(app).put(url).set(auth(author)).send(rideBody({ seats: 2 })).expect(200);
    expect(edited.body.data.seats).toBe(2);

    await request(app).put(`${url}/status`).set(auth(other)).send({ status: 'full' }).expect(403);
    await request(app).put(`${url}/status`).set(auth(author)).send({ status: 'full' }).expect(200);

    await request(app).delete(url).set(auth(other)).expect(403);
    await request(app).delete(url).set(auth(owner)).expect(200);
    expect(await Ride.countDocuments()).toBe(0);
  });

  it('does not reach a trip through a different group', async () => {
    const a = await makeGroup();
    const b = await makeGroup();
    const ride = await Ride.create({ ...rideBody(), groupId: a.group._id, userId: a.owner._id });
    await request(app).delete(`/api/groups/${b.group._id}/rides/${ride._id}`).set(auth(b.owner)).expect(404);
  });
});

describe('leaving the group', () => {
  it('closes the leaver\'s open trips', async () => {
    const { group } = await makeGroup();
    const member = await addMember(group);
    await request(app).post(`/api/groups/${group._id}/rides`).set(auth(member)).send(rideBody()).expect(201);
    await request(app).delete(`/api/groups/${group._id}/leave`).set(auth(member)).expect(200);
    expect(await Ride.countDocuments({ status: 'closed' })).toBe(1);
  });
});
