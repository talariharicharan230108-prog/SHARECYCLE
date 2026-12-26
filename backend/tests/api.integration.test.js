'use strict';

const request = require('supertest');
const {
  setupTestEnvironment,
  clearMongoCollections,
  teardownTestEnvironment,
} = require('./helpers/testApp');
const { User, Transaction } = require('../src/models');
const { runOverdueScan } = require('../src/services/overdueService');
const { ROLES, ACCOUNT_STATUS } = require('../src/constants');

let app;

const futureDate = (daysAhead) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().split('T')[0];
};

describe('ShareCycle Full API Integration Suite', () => {
  beforeAll(async () => {
    app = await setupTestEnvironment();
  });

  afterEach(async () => {
    await clearMongoCollections();
  });

  afterAll(async () => {
    await teardownTestEnvironment();
  });

  async function registerAndLogin(overrides = {}) {
    const payload = {
      fullName: 'Test Student',
      email: 'student@campus.edu',
      password: 'Password@123',
      institutionCode: 'DEMO_ENG',
      departmentCode: 'AIML',
      ...overrides,
    };
    const res = await request(app).post('/api/auth/register').send(payload);
    return { res, token: res.body?.data?.token, user: res.body?.data?.user };
  }

  async function createAdmin() {
    const password = 'AdminPassword@123';
    const user = await User.create({
      fullName: 'Admin User',
      email: 'admin@campus.edu',
      passwordHash: await User.hashPassword(password),
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      institutionCode: 'DEMO_ENG',
      isInstitutionVerified: true,
    });
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@campus.edu', password });
    return { user, token: loginRes.body.data.token };
  }

  test('health endpoint reports both MongoDB and SQLite connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.databases.mongodb.status).toBe('connected');
    expect(res.body.databases.sqlite.status).toBe('connected');
  });

  test('registration, SQLite verification, duplicate block, and role escalation block', async () => {
    const first = await registerAndLogin({
      fullName: 'Ananya Sharma',
      email: 'ananya.aiml@campus.edu',
    });
    expect(first.res.status).toBe(201);
    expect(first.user.role).toBe('STUDENT');
    expect(first.user.isInstitutionVerified).toBe(true);
    expect(first.user.passwordHash).toBeUndefined();

    // Duplicate email rejected
    const dup = await registerAndLogin({
      fullName: 'Ananya Clone',
      email: 'ananya.aiml@campus.edu',
    });
    expect(dup.res.status).toBe(409);

    // Client-supplied role must be rejected
    const escalate = await request(app).post('/api/auth/register').send({
      fullName: 'Sneaky User',
      email: 'sneaky@campus.edu',
      password: 'Password@123',
      role: 'ADMIN',
    });
    expect(escalate.res.status).toBe(400);
  });

  test('login, invalid password, missing token, invalid JWT, and logout revocation', async () => {
    const { token } = await registerAndLogin({ email: 'rohan.aiml@campus.edu' });

    // Wrong password
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'rohan.aiml@campus.edu', password: 'WrongPassword@1' });
    expect(badLogin.status).toBe(401);

    // Missing token
    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    // Invalid JWT
    const badJwt = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(badJwt.status).toBe(401);

    // Valid logout revokes existing token immediately via tokenVersion increment
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.code).toBe('TOKEN_REVOKED');
  });

  test('item creation, search/filter, non-owner edit/delete rejection', async () => {
    const owner = await registerAndLogin({ email: 'owner@campus.edu', fullName: 'Owner Student' });
    const other = await registerAndLogin({ email: 'other@campus.edu', fullName: 'Other Student' });

    const createRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Casio FX-991EX Scientific Calculator',
        description: 'Clean scientific calculator ready for university exams.',
        category: 'Academic Equipment',
        condition: 'LIKE_NEW',
        maxBorrowDays: 14,
        tags: 'casio,calculator',
      });

    expect(createRes.status).toBe(201);
    const itemId = createRes.body.data.item._id;

    // Search works
    const searchRes = await request(app).get('/api/items?search=Casio&category=Academic%20Equipment');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.items).toHaveLength(1);

    // Non-owner modification rejected
    const forbiddenEdit = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ title: 'Hijacked Title' });
    expect(forbiddenEdit.status).toBe(403);

    // Non-owner delete rejected
    const forbiddenDel = await request(app)
      .delete(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(forbiddenDel.status).toBe(403);
  });

  test('complete borrowing lifecycle, overlap prevention, invalid transitions, review & trust recalculation', async () => {
    const owner = await registerAndLogin({ email: 'lender@campus.edu', fullName: 'Lender One' });
    const borrower1 = await registerAndLogin({ email: 'b1@campus.edu', fullName: 'Borrower One' });
    const borrower2 = await registerAndLogin({ email: 'b2@campus.edu', fullName: 'Borrower Two' });

    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Arduino Uno R3 Kit',
        description: 'Complete electronics kit with jumper wires and sensors.',
        category: 'Electronics',
        condition: 'GOOD',
        maxBorrowDays: 15,
      });
    const itemId = itemRes.body.data.item._id;

    // Self-borrow rejected
    const selfReq = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ itemId, startDate: futureDate(1), endDate: futureDate(3) });
    expect(selfReq.status).toBe(400);

    // Borrower 1 & Borrower 2 submit overlapping requests
    const req1 = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${borrower1.token}`)
      .send({ itemId, startDate: futureDate(1), endDate: futureDate(5), message: 'Need for lab' });
    expect(req1.status).toBe(201);
    const req1Id = req1.body.data.borrowRequest._id;

    const req2 = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${borrower2.token}`)
      .send({ itemId, startDate: futureDate(3), endDate: futureDate(7) });
    expect(req2.status).toBe(201);

    // Duplicate pending request from borrower1 rejected
    const dupReq = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${borrower1.token}`)
      .send({ itemId, startDate: futureDate(10), endDate: futureDate(12) });
    expect(dupReq.status).toBe(409);

    // Owner approves req1 -> creates transaction and auto-rejects conflicting req2
    const approveRes = await request(app)
      .patch(`/api/borrow-requests/${req1Id}/approve`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ decisionNote: 'Meet at lab reception' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.autoRejectedConflicts).toBe(1);
    const txnId = approveRes.body.data.transaction._id;

    // Overlapping new booking attempt rejected
    const overlapAttempt = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${borrower2.token}`)
      .send({ itemId, startDate: futureDate(2), endDate: futureDate(4) });
    expect(overlapAttempt.status).toBe(409);

    // Invalid transition: confirm return before handover
    const badTransition = await request(app)
      .patch(`/api/transactions/${txnId}/confirm-return`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ conditionAtReturn: 'GOOD' });
    expect(badTransition.status).toBe(409);

    // Valid lifecycle: hand-over -> request-return -> confirm-return
    const handover = await request(app)
      .patch(`/api/transactions/${txnId}/hand-over`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ conditionAtHandover: 'GOOD' });
    expect(handover.status).toBe(200);

    const reqReturn = await request(app)
      .patch(`/api/transactions/${txnId}/request-return`)
      .set('Authorization', `Bearer ${borrower1.token}`)
      .send({ returnNotes: 'All parts intact' });
    expect(reqReturn.status).toBe(200);

    const confirmReturn = await request(app)
      .patch(`/api/transactions/${txnId}/confirm-return`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ conditionAtReturn: 'GOOD' });
    expect(confirmReturn.status).toBe(200);
    expect(confirmReturn.body.data.transaction.status).toBe('RETURNED');

    // Review validation: valid review succeeds, duplicate fails
    const rev1 = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ transactionId: txnId, rating: 5, comment: 'Returned on time in great condition!' });
    expect(rev1.status).toBe(201);
    expect(rev1.body.data.revieweeTrustScore).toBeGreaterThan(50);

    const revDup = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ transactionId: txnId, rating: 4 });
    expect(revDup.status).toBe(409);

    // Outsider cannot submit review
    const outsiderRev = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${borrower2.token}`)
      .send({ transactionId: txnId, rating: 1 });
    expect(outsiderRev.status).toBe(403);
  });

  test('automatic overdue detection job marks expired BORROWED transactions idempotently', async () => {
    const owner = await registerAndLogin({ email: 'od-owner@campus.edu' });
    const borrower = await registerAndLogin({ email: 'od-borrower@campus.edu' });

    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Tripod Stand',
        description: 'Camera tripod for student project presentations.',
        category: 'Accessories',
        condition: 'GOOD',
      });
    const reqRes = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${borrower.token}`)
      .send({ itemId: itemRes.body.data.item._id, startDate: futureDate(1), endDate: futureDate(2) });
    const appRes = await request(app)
      .patch(`/api/borrow-requests/${reqRes.body.data.borrowRequest._id}/approve`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send();
    const txnId = appRes.body.data.transaction._id;

    await request(app)
      .patch(`/api/transactions/${txnId}/hand-over`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ conditionAtHandover: 'GOOD' });

    // Simulate due date in the past
    await Transaction.updateOne(
      { _id: txnId },
      { $set: { startDate: new Date(Date.now() - 5 * 86400000), expectedReturnDate: new Date(Date.now() - 86400000) } }
    );

    const firstScan = await runOverdueScan();
    expect(firstScan.markedOverdueCount).toBe(1);

    const secondScan = await runOverdueScan();
    expect(secondScan.markedOverdueCount).toBe(0);

    const updatedTxn = await Transaction.findById(txnId).lean();
    expect(updatedTxn.status).toBe('OVERDUE');
  });

  test('dispute authorization, admin-only endpoints, and CSV stream export', async () => {
    const owner = await registerAndLogin({ email: 'd-owner@campus.edu' });
    const borrower = await registerAndLogin({ email: 'd-borrower@campus.edu' });
    const admin = await createAdmin();

    // Student blocked from admin endpoints
    const studentAdminAttempt = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(studentAdminAttempt.status).toBe(403);

    // Admin allowed on dashboard and CSV streaming export
    const dashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.users.total).toBe(3);

    const csvRes = await request(app)
      .get('/api/admin/reports/transactions.csv')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Transaction ID,Item Title');

    // Create completed txn & dispute
    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Digital Caliper',
        description: 'Precision caliper for workshop labs.',
        category: 'Academic Equipment',
        condition: 'NEW',
      });
    const reqRes = await request(app)
      .post('/api/borrow-requests')
      .set('Authorization', `Bearer ${borrower.token}`)
      .send({ itemId: itemRes.body.data.item._id, startDate: futureDate(1), endDate: futureDate(3) });
    const appRes = await request(app)
      .patch(`/api/borrow-requests/${reqRes.body.data.borrowRequest._id}/approve`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send();
    const txnId = appRes.body.data.transaction._id;
    await request(app)
      .patch(`/api/transactions/${txnId}/hand-over`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ conditionAtHandover: 'NEW' });

    const dispRes = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        transactionId: txnId,
        reason: 'DAMAGED_ITEM',
        description: 'Returned with cracked LCD display screen.',
      });
    expect(dispRes.status).toBe(201);
    const disputeId = dispRes.body.data.dispute._id;

    // Student cannot resolve dispute
    const studentResolve = await request(app)
      .patch(`/api/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ resolutionNotes: 'Self approving' });
    expect(studentResolve.status).toBe(403);

    // Admin resolves dispute against borrower -> lowers trust score
    const adminResolve = await request(app)
      .patch(`/api/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        status: 'RESOLVED',
        outcome: 'UPHELD_AGAINST_BORROWER',
        resolutionNotes: 'Verified damage evidence.',
        transactionStatus: 'RETURNED',
      });
    expect(adminResolve.status).toBe(200);

    const updatedBorrower = await User.findById(borrower.user._id).lean();
    expect(updatedBorrower.trustScore).toBeLessThan(50);
  });
});
