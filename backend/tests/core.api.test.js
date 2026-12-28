'use strict';

const request = require('supertest');
const {
  setupTestEnvironment,
  clearMongoCollections,
  teardownTestEnvironment,
} = require('./helpers/testApp');
const { User } = require('../src/models');
const { ROLES, ACCOUNT_STATUS } = require('../src/constants');

let app;

const futureDate = (daysAhead) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().split('T')[0];
};

describe('ShareCycle Lean Core API Integration Suite', () => {
  beforeAll(async () => {
    app = await setupTestEnvironment();
  });
  afterEach(async () => {
    await clearMongoCollections();
  });
  afterAll(async () => {
    await teardownTestEnvironment();
  });

  async function register(overrides = {}) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Test Student',
        email: 'student@aurora.edu.in',
        password: 'Password@123',
        institutionCode: 'AURORA',
        departmentCode: 'AIML',
        ...overrides,
      });
    return { res, token: res.body?.data?.token, user: res.body?.data?.user };
  }

  async function createAdmin() {
    const password = 'AdminPassword@123';
    await User.create({
      fullName: 'Admin User',
      email: 'admin@campus.edu',
      passwordHash: await User.hashPassword(password),
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      institutionCode: 'AURORA',
      isInstitutionVerified: true,
    });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@campus.edu', password });
    return login.body.data.token;
  }

  test('health check reports MongoDB & SQLite connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.databases.mongodb.status).toBe('connected');
    expect(res.body.databases.sqlite.status).toBe('connected');
  });

  test('auth, SQLite verification, role-escalation block, and token revocation', async () => {
    const first = await register({ fullName: 'Ananya', email: 'ananya.aiml@aurora.edu.in' });
    expect(first.res.status).toBe(201);
    expect(first.user.role).toBe('STUDENT');
    expect(first.user.isInstitutionVerified).toBe(true);
    expect(first.user.passwordHash).toBeUndefined();

    const dup = await register({ email: 'ananya.aiml@aurora.edu.in' });
    expect(dup.res.status).toBe(409);

    const escalation = await request(app).post('/api/auth/register').send({
      fullName: 'Evil',
      email: 'evil@campus.edu',
      password: 'Password@123',
      role: 'ADMIN',
    });
    expect(escalation.status).toBe(400);

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${first.token}`);
    expect(logout.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${first.token}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.code).toBe('TOKEN_REVOKED');
  });

  test('item CRUD, search/filter/sort, and ownership enforcement', async () => {
    const owner = await register({ email: 'owner@campus.edu' });
    const other = await register({ email: 'other@campus.edu' });

    const created = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Casio FX-991EX Calculator',
        description: 'Scientific calculator in excellent condition for exams.',
        category: 'Academic Equipment',
        condition: 'LIKE_NEW',
      });
    expect(created.status).toBe(201);
    const itemId = created.body.data.item._id;

    const search = await request(app).get('/api/items?search=Casio&sort=title_asc');
    expect(search.status).toBe(200);
    expect(search.body.data.items).toHaveLength(1);

    const forbiddenEdit = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ title: 'Hijacked' });
    expect(forbiddenEdit.status).toBe(403);
  });

  test('borrow/return lifecycle, overlap prevention, and admin RBAC + CSV stream', async () => {
    const owner = await register({ email: 'lender@campus.edu' });
    const b1 = await register({ email: 'b1@campus.edu' });
    const b2 = await register({ email: 'b2@campus.edu' });
    const adminToken = await createAdmin();

    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Arduino Uno Kit',
        description: 'Complete electronics kit with jumper wires and sensors.',
        category: 'Electronics',
        condition: 'GOOD',
      });
    const itemId = itemRes.body.data.item._id;

    const req1 = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${b1.token}`)
      .send({ itemId, startDate: futureDate(1), endDate: futureDate(5) });
    expect(req1.status).toBe(201);

    const req2 = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${b2.token}`)
      .send({ itemId, startDate: futureDate(3), endDate: futureDate(7) });
    expect(req2.status).toBe(201);

    // Approving without owner mobile number must fail validation
    const missingPhone = await request(app)
      .patch(`/api/borrow-requests/${req1.body.data.borrowRequest._id}/approve`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send();
    expect(missingPhone.status).toBe(400);

    // Owner approves and securely shares mobile number with approved borrower
    const ownerPhone = '9876543210';
    const approve = await request(app)
      .patch(`/api/borrow-requests/${req1.body.data.borrowRequest._id}/approve`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ ownerPhone });
    expect(approve.status).toBe(200);
    expect(approve.body.data.autoRejectedConflicts).toBe(1);
    const txnId = approve.body.data.transaction._id;

    // Approved borrower sees owner's mobile number on sent requests & active transaction
    const b1Sent = await request(app).get('/api/borrow-requests/sent').set('Authorization', `Bearer ${b1.token}`);
    expect(b1Sent.status).toBe(200);
    expect(b1Sent.body.data.requests[0].ownerContactPhone).toBe(ownerPhone);

    const b1Txn = await request(app).get(`/api/transactions/${txnId}`).set('Authorization', `Bearer ${b1.token}`);
    expect(b1Txn.status).toBe(200);
    expect(b1Txn.body.data.transaction.ownerContactPhone).toBe(ownerPhone);

    // Rejected borrower (b2) must NOT see owner's mobile number
    const b2Sent = await request(app).get('/api/borrow-requests/sent').set('Authorization', `Bearer ${b2.token}`);
    expect(b2Sent.status).toBe(200);
    expect(b2Sent.body.data.requests[0].ownerContactPhone).toBeUndefined();

    // Non-participant (b2) is blocked from reading b1's transaction
    const b2Txn = await request(app).get(`/api/transactions/${txnId}`).set('Authorization', `Bearer ${b2.token}`);
    expect(b2Txn.status).toBe(403);

    // Overlap blocked
    const overlap = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${b2.token}`)
      .send({ itemId, startDate: futureDate(2), endDate: futureDate(4) });
    expect(overlap.status).toBe(409);

    // Invalid jump blocked
    const invalidJump = await request(app)
      .patch(`/api/transactions/${txnId}/confirm-return`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ conditionAtReturn: 'GOOD' });
    expect(invalidJump.status).toBe(409);

    // Valid lifecycle
    expect(
      (await request(app).patch(`/api/transactions/${txnId}/hand-over`).set('Authorization', `Bearer ${owner.token}`).send({ conditionAtHandover: 'GOOD' })).status
    ).toBe(200);
    expect(
      (await request(app).patch(`/api/transactions/${txnId}/request-return`).set('Authorization', `Bearer ${b1.token}`).send()).status
    ).toBe(200);
    expect(
      (await request(app).patch(`/api/transactions/${txnId}/confirm-return`).set('Authorization', `Bearer ${owner.token}`).send({ conditionAtReturn: 'GOOD' })).status
    ).toBe(200);

    // Privacy: once returned, owner mobile number is no longer exposed on the transaction
    const b1ReturnedTxn = await request(app).get(`/api/transactions/${txnId}`).set('Authorization', `Bearer ${b1.token}`);
    expect(b1ReturnedTxn.status).toBe(200);
    expect(b1ReturnedTxn.body.data.transaction.ownerContactPhone).toBeUndefined();

    // Student blocked from admin endpoints
    expect(
      (await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${owner.token}`)).status
    ).toBe(403);

    // Admin CSV stream works
    const csv = await request(app)
      .get('/api/admin/reports/transactions.csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Transaction ID,Item Title');
    expect(csv.text).toContain('Arduino Uno Kit');
  });
});
