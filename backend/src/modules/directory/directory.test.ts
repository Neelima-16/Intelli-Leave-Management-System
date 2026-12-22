import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Directory CRUD routes', () => {
  const app = createApp();
  const createdEmpId = '9901';
  const createdUserId = 'usr-9901';
  const pendingId = 'MISSING-ID-KOTI-BABU';
  const pendingActivatedUserId = 'usr-9902';

  let facultyToken = '';
  let hodToken = '';
  let principalToken = '';

  beforeAll(async () => {
    const [fac, hod, pri] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ identifier: '2159', password: 'CSE@2159' }),
      request(app).post('/api/v1/auth/login').send({ identifier: '1382', password: 'CSE@1382' }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'MIC-PRI-001', password: 'Principal@123' }),
    ]);
    facultyToken = fac.body.accessToken;
    hodToken = hod.body.accessToken;
    principalToken = pri.body.accessToken;
  });

  afterAll(async () => {
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: [createdUserId, pendingActivatedUserId, 'usr-cse-2159', 'usr-hod-1382', 'usr-pri-001'] } },
    });
    await prisma.facultyDirectory.deleteMany({ where: { id: createdEmpId } });
    await prisma.user.deleteMany({ where: { id: { in: [createdUserId, pendingActivatedUserId] } } });
    // Restore pending member fixture
    await prisma.facultyDirectory.update({
      where: { id: pendingId },
      data: {
        authAccountId: null,
        employeeId: '',
        email: 'Not assigned (Missing ID)',
        accountStatus: 'Pending Employee ID',
        employmentStatus: 'Pending ID',
        hasMissingEmployeeId: true,
        deletedAt: null,
      },
    });
    await prisma.$disconnect();
  });

  it('requires auth and lists role-scoped directory members', async () => {
    const unauth = await request(app).get('/api/v1/directory');
    expect(unauth.status).toBe(401);

    const list = await request(app)
      .get('/api/v1/directory')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(list.status).toBe(200);
    expect(list.body.length).toBe(38);
  });

  it('enforces RBAC on create (blocks Faculty, HOD cross-dept, HOD creating HOD)', async () => {
    const facRes = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        employeeId: '9910',
        name: 'Denied User',
        email: 'denied.9910@mictech.edu.in',
        department: 'Computer Science and Engineering',
        password: 'Strong@2026',
      });
    expect(facRes.status).toBe(403);

    const crossDept = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '9911',
        name: 'Other Dept',
        email: 'other.9911@mictech.edu.in',
        department: 'Electronics and Communication Engineering',
        password: 'Strong@2026',
      });
    expect(crossDept.status).toBe(403);
    expect(crossDept.body.code).toBe('DEPARTMENT_SCOPE_FORBIDDEN');

    const hodCreateHod = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '9912',
        name: 'New HOD',
        email: 'hod.9912@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'HOD',
        password: 'Strong@2026',
      });
    expect(hodCreateHod.status).toBe(403);
    expect(hodCreateHod.body.code).toBe('ROLE_SCOPE_FORBIDDEN');
  });

  it('creates linked user + directory row, rejects duplicate, and allows login', async () => {
    const created = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: createdEmpId,
        name: 'Dr. Test Faculty',
        email: 'test.9901@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'Faculty',
        assignedSubjects: ['Operating Systems (OS)'],
        assignedSections: ['CSE III-A'],
        password: 'Strong@2026',
      });
    expect(created.status).toBe(201);
    expect(created.body.employeeId).toBe(createdEmpId);

    const dup = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: createdEmpId,
        name: 'Dup Faculty',
        email: 'test.9901@mictech.edu.in',
        department: 'Computer Science and Engineering',
        password: 'Strong@2026',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_ACCOUNT');

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: createdEmpId, password: 'Strong@2026' });
    expect(login.status).toBe(200);
  });

  it('updates profile and activates Pending Employee ID member', async () => {
    const updated = await request(app)
      .patch(`/api/v1/directory/${pendingId}`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '9902',
        email: 'kotibabu.9902@mictech.edu.in',
        password: 'Strong@2026',
      });
    expect(updated.status).toBe(200);
    expect(updated.body.hasMissingEmployeeId).toBe(false);
    expect(updated.body.accountStatus).toBe('Active');
    expect(updated.body.authAccountId).toBe(pendingActivatedUserId);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9902', password: 'Strong@2026' });
    expect(login.status).toBe(200);
  });

  it('blocks deleting protected primary accounts and caller self', async () => {
    const delPrincipal = await request(app)
      .delete('/api/v1/directory/usr-pri-001')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(delPrincipal.status).toBe(403);
    expect(delPrincipal.body.code).toBe('PROTECTED_ACCOUNT');

    const delHod = await request(app)
      .delete('/api/v1/directory/1382')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(delHod.status).toBe(403);
    expect(delHod.body.code).toBe('PROTECTED_ACCOUNT');

    const delSelf = await request(app)
      .delete('/api/v1/directory/1382')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(delSelf.status).toBe(403);
    expect(delSelf.body.code).toBe('PROTECTED_ACCOUNT');
  });

  it('resets member password, soft-deletes, hides deleted, and restores', async () => {
    const loginBefore = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: createdEmpId, password: 'Strong@2026' });
    const oldRefresh = loginBefore.body.refreshToken;

    const pwRes = await request(app)
      .patch(`/api/v1/directory/${createdEmpId}/password`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ newPassword: 'Updated@2027' });
    expect(pwRes.status).toBe(200);
    expect(pwRes.body.accountId).toBe(createdUserId);
    expect(pwRes.body.employeeId).toBe(createdEmpId);

    const oldRefreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(oldRefreshRes.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: createdEmpId, password: 'Updated@2027' });
    expect(newLogin.status).toBe(200);

    const delRes = await request(app)
      .delete(`/api/v1/directory/${createdEmpId}`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(delRes.status).toBe(200);

    const listDefault = await request(app)
      .get('/api/v1/directory')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(listDefault.body.some((m: { id: string }) => m.id === createdEmpId)).toBe(false);

    const listWithDeleted = await request(app)
      .get('/api/v1/directory?includeDeleted=true')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(listWithDeleted.body.some((m: { id: string }) => m.id === createdEmpId)).toBe(true);

    const restoreRes = await request(app)
      .post('/api/v1/directory/restore')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({});
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.restoredCount).toBeGreaterThanOrEqual(1);

    const loginAfterRestore = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: createdEmpId, password: 'Updated@2027' });
    expect(loginAfterRestore.status).toBe(200);
  });
});
