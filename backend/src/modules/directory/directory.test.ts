import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { sha256 } from '../auth/auth.utils.js';
import { subscribeWorkspaceEvents, type WorkspaceEvent } from '../events/events.hub.js';

describe('Directory CRUD routes', () => {
  const app = createApp();
  const createdEmpId = '9901';
  const createdUserId = 'usr-9901';
  const eceEmpId = '9920';
  const eceUserId = 'usr-9920';
  const peerHodEmpId = '9921';
  const peerHodUserId = 'usr-9921';
  const pendingId = 'MISSING-ID-KOTI-BABU';
  const pendingActivatedUserId = 'usr-9902';
  const pendingPwActivatedUserId = 'usr-9903';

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
      where: {
        userId: {
          in: [
            createdUserId,
            eceUserId,
            peerHodUserId,
            pendingActivatedUserId,
            pendingPwActivatedUserId,
            'usr-cse-2159',
            'usr-hod-1382',
            'usr-pri-001',
          ],
        },
      },
    });
    await prisma.facultyDirectory.deleteMany({
      where: { id: { in: [createdEmpId, eceEmpId, peerHodEmpId] } },
    });
    await prisma.user.deleteMany({
      where: {
        id: {
          in: [
            createdUserId,
            eceUserId,
            peerHodUserId,
            pendingActivatedUserId,
            pendingPwActivatedUserId,
          ],
        },
      },
    });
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

    // Ensure pending cover requests targeting soft-deleted substitute are declined automatically
    const pendingCover = await prisma.coverRequest.create({
      data: {
        id: 'TEST-CR-DEL-SUB',
        leaveApplicationId: 'LV-2026-044',
        classSlotId: 'LV-2026-044::2026-12-16-P1-09:00-CSEIII-B',
        leaveDate: '2026-12-16',
        period: 1,
        startTime: '09:00',
        endTime: '10:00',
        className: 'CSE III-B',
        subject: 'OS',
        department: 'Computer Science and Engineering',
        requesterId: '2159',
        requesterName: 'Ms. Ch. Sai Sirisha',
        substituteId: createdEmpId,
        substituteName: 'Dr. Test Faculty',
        status: 'Pending',
      },
    });

    const delRes = await request(app)
      .delete(`/api/v1/directory/${createdEmpId}`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(delRes.status).toBe(200);

    const updatedCr = await prisma.coverRequest.findUnique({ where: { id: pendingCover.id } });
    expect(updatedCr?.status).toBe('Declined');
    await prisma.coverRequest.deleteMany({ where: { id: pendingCover.id } });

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

  it('rejects weak password on create with 400 WEAK_PASSWORD', async () => {
    const res = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: '9919',
        name: 'Weak Pw User',
        email: 'weak.9919@mictech.edu.in',
        department: 'Computer Science and Engineering',
        password: 'weak',
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('WEAK_PASSWORD');
  });

  it('blocks HOD from PATCH/DELETE cross-dept member and peer HOD', async () => {
    const ece = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: eceEmpId,
        name: 'ECE Faculty',
        email: 'ece.9920@mictech.edu.in',
        department: 'Electronics and Communication Engineering',
        role: 'Faculty',
        password: 'Strong@2026',
      });
    expect(ece.status).toBe(201);

    const peerHod = await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: peerHodEmpId,
        name: 'Peer CSE HOD',
        email: 'hod.9921@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'HOD',
        password: 'Strong@2026',
      });
    expect(peerHod.status).toBe(201);

    const patchCross = await request(app)
      .patch(`/api/v1/directory/${eceEmpId}`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ designation: 'Blocked' });
    expect(patchCross.status).toBe(403);
    expect(patchCross.body.code).toBe('DEPARTMENT_SCOPE_FORBIDDEN');

    const delCross = await request(app)
      .delete(`/api/v1/directory/${eceEmpId}`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(delCross.status).toBe(403);
    expect(delCross.body.code).toBe('DEPARTMENT_SCOPE_FORBIDDEN');

    const patchHod = await request(app)
      .patch(`/api/v1/directory/${peerHodEmpId}`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ designation: 'Blocked' });
    expect(patchHod.status).toBe(403);
    expect(patchHod.body.code).toBe('ROLE_SCOPE_FORBIDDEN');

    const delHod = await request(app)
      .delete(`/api/v1/directory/${peerHodEmpId}`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(delHod.status).toBe(403);
    expect(delHod.body.code).toBe('ROLE_SCOPE_FORBIDDEN');
  });

  it('allows Principal to filter directory by department', async () => {
    const eceList = await request(app)
      .get('/api/v1/directory?department=Electronics%20and%20Communication%20Engineering')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(eceList.status).toBe(200);
    expect(eceList.body.some((m: { id: string }) => m.id === eceEmpId)).toBe(true);
    expect(eceList.body.some((m: { id: string }) => m.id === '2159')).toBe(false);

    const cseList = await request(app)
      .get('/api/v1/directory?department=Computer%20Science%20and%20Engineering')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(cseList.status).toBe(200);
    expect(cseList.body.some((m: { id: string }) => m.id === eceEmpId)).toBe(false);
  });

  it('scopes POST /directory/restore to caller department for HOD vs target for Principal', async () => {
    const del = await request(app)
      .delete(`/api/v1/directory/${eceEmpId}`)
      .set('Authorization', `Bearer ${principalToken}`);
    expect(del.status).toBe(200);

    const hodRestore = await request(app)
      .post('/api/v1/directory/restore')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ department: 'Electronics and Communication Engineering' });
    expect(hodRestore.status).toBe(200);
    expect(hodRestore.body.restoredCount).toBe(0);

    const priRestore = await request(app)
      .post('/api/v1/directory/restore')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ department: 'Electronics and Communication Engineering' });
    expect(priRestore.status).toBe(200);
    expect(priRestore.body.restoredCount).toBeGreaterThanOrEqual(1);
  });

  it('emits directory.updated with restored department scope on POST /directory/restore', async () => {
    const events: WorkspaceEvent[] = [];
    let unsubscribe = () => {};

    try {
      await request(app)
        .delete(`/api/v1/directory/${eceEmpId}`)
        .set('Authorization', `Bearer ${principalToken}`)
        .expect(200);

      unsubscribe = subscribeWorkspaceEvents((evt) => {
        if (evt.type === 'directory.updated') events.push(evt);
      });

      const priRestore = await request(app)
        .post('/api/v1/directory/restore')
        .set('Authorization', `Bearer ${principalToken}`)
        .send({ department: 'Electronics and Communication Engineering' });
      expect(priRestore.status).toBe(200);
      expect(priRestore.body.restoredCount).toBeGreaterThanOrEqual(1);

      expect(events.some((e) => e.payload.department === 'Electronics and Communication Engineering')).toBe(
        true
      );
    } finally {
      unsubscribe();
      await request(app)
        .post('/api/v1/directory/restore')
        .set('Authorization', `Bearer ${principalToken}`)
        .send({ department: 'Electronics and Communication Engineering' });
    }
  });

  it('activates a Pending Employee ID member directly via PATCH /directory/:memberId/password', async () => {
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

    const res = await request(app)
      .patch(`/api/v1/directory/${pendingId}/password`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        newPassword: 'Strong@2027',
        employeeId: '9903',
        email: 'kotibabu.9903@mictech.edu.in',
      });
    expect(res.status).toBe(200);
    expect(res.body.accountId).toBe(pendingPwActivatedUserId);
    expect(res.body.employeeId).toBe('9903');

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9903', password: 'Strong@2027' });
    expect(login.status).toBe(200);
  });

  it('releases active cover assignments on non-closed leaves and notifies requester on delete', async () => {
    const leaveId = 'TEST-DIR-DEL-CA';
    const assignId = 'TEST-CA-DIR-DEL';
    const testStart = new Date();
    await prisma.leaveApplication.create({
      data: {
        id: leaveId,
        facultyId: '2159',
        facultyName: 'Ms. Ch. Sai Sirisha',
        department: 'Computer Science and Engineering',
        leaveDate: '2027-07-05',
        leaveEndDate: '2027-07-05',
        durationDays: 1,
        semesterId: 'CSE-III-2026-27',
        leaveType: 'Casual Leave',
        reason: 'Delete release test',
        approvalStatus: 'Draft',
      },
    });
    await prisma.coverAssignment.create({
      data: {
        id: assignId,
        leaveApplicationId: leaveId,
        classSlotId: `${leaveId}::SLOT-1`,
        leaveDate: '2027-07-05',
        period: 1,
        startTime: '09:00',
        endTime: '10:00',
        className: 'CSE III-A',
        subject: 'OS',
        substituteId: createdEmpId,
        substituteName: 'Dr. Test Faculty',
      },
    });

    try {
      const delRes = await request(app)
        .delete(`/api/v1/directory/${createdEmpId}`)
        .set('Authorization', `Bearer ${hodToken}`);
      expect(delRes.status).toBe(200);

      expect(await prisma.coverAssignment.findUnique({ where: { id: assignId } })).toBeNull();
      const notif = await prisma.notification.findFirst({
        where: {
          recipientId: '2159',
          type: 'Cover released',
          message: { contains: leaveId },
        },
      });
      expect(notif).not.toBeNull();
    } finally {
      await prisma.notification.deleteMany({
        where: { timestamp: { gte: testStart }, message: { contains: leaveId } },
      });
      await prisma.leaveApplication.deleteMany({ where: { id: leaveId } });
      await request(app)
        .post('/api/v1/directory/restore')
        .set('Authorization', `Bearer ${hodToken}`)
        .send({});
    }
  });

  it('revokes refresh tokens on Inactive and cascades employeeId rename across tables', async () => {
    const oldEmpId = '9930';
    const newEmpId = '9931';
    const userId = 'usr-9930';
    const ttId = 'TEST-TT-RENAME';
    const leaveId = 'TEST-LV-RENAME';

    await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: oldEmpId,
        name: 'Rename Test User',
        email: 'rename.9930@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'Faculty',
        password: 'Strong@2026',
      })
      .expect(201);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: oldEmpId, password: 'Strong@2026' });
    const oldRefresh = login.body.refreshToken;

    await prisma.timetableEntry.create({
      data: {
        id: ttId,
        employeeId: oldEmpId,
        facultyName: 'Rename Test User',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        period: 8,
        startTime: '16:10',
        endTime: '17:00',
        subject: 'OS',
        className: 'CSE III-Z',
        room: 'Z-101',
      },
    });
    await prisma.leaveApplication.create({
      data: {
        id: leaveId,
        facultyId: oldEmpId,
        facultyName: 'Rename Test User',
        department: 'Computer Science and Engineering',
        leaveDate: '2027-07-12',
        leaveEndDate: '2027-07-12',
        durationDays: 1,
        semesterId: 'CSE-III-2026-27',
        leaveType: 'Casual Leave',
        reason: 'Rename cascade test',
        approvalStatus: 'Draft',
      },
    });

    try {
      const patched = await request(app)
        .patch(`/api/v1/directory/${oldEmpId}`)
        .set('Authorization', `Bearer ${principalToken}`)
        .send({ employeeId: newEmpId, accountStatus: 'Inactive' });
      expect(patched.status).toBe(200);

      const refreshAfter = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: oldRefresh });
      expect(refreshAfter.status).toBe(401);

      const tt = await prisma.timetableEntry.findUnique({ where: { id: ttId } });
      const lv = await prisma.leaveApplication.findUnique({ where: { id: leaveId } });
      expect(tt?.employeeId).toBe(newEmpId);
      expect(lv?.facultyId).toBe(newEmpId);
    } finally {
      await prisma.timetableEntry.deleteMany({ where: { id: ttId } });
      await prisma.leaveApplication.deleteMany({ where: { id: leaveId } });
      await prisma.refreshToken.deleteMany({ where: { userId } });
      await prisma.facultyDirectory.deleteMany({ where: { id: oldEmpId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it('invalidates active otpSession and resetToken when PATCH /directory/:memberId/password resets password', async () => {
    const rawResetToken = 'dir-pw-reset-token-regression-check';
    const sessionToken = 'dir-pw-otp-session-regression-check';
    const resetHash = sha256(rawResetToken);

    await prisma.otpSession.create({
      data: {
        userId: createdUserId,
        identifier: createdEmpId,
        sessionToken,
        otpHash: sha256('123456'),
        attempts: 0,
        expiresAt: new Date(Date.now() + 600_000),
        resendAvailableAt: new Date(Date.now() + 30_000),
      },
    });
    await prisma.resetToken.create({
      data: {
        userId: createdUserId,
        tokenHash: resetHash,
        expiresAt: new Date(Date.now() + 600_000),
      },
    });

    try {
      const pwRes = await request(app)
        .patch(`/api/v1/directory/${createdEmpId}/password`)
        .set('Authorization', `Bearer ${hodToken}`)
        .send({ newPassword: 'AdminReset@2027' });
      expect(pwRes.status).toBe(200);

      const [otpRow, resetRow] = await Promise.all([
        prisma.otpSession.findUnique({ where: { sessionToken } }),
        prisma.resetToken.findUnique({ where: { tokenHash: resetHash } }),
      ]);
      expect(otpRow?.consumedAt).not.toBeNull();
      expect(resetRow?.consumedAt).not.toBeNull();

      const useResetRes = await request(app).post('/api/v1/auth/reset-password').send({
        resetToken: rawResetToken,
        newPassword: 'AttackerReset@2027',
        confirmPassword: 'AttackerReset@2027',
      });
      expect(useResetRes.status).toBe(400);
      expect(useResetRes.body.code).toBe('INVALID_RESET_TOKEN');
    } finally {
      await prisma.otpSession.deleteMany({ where: { sessionToken } });
      await prisma.resetToken.deleteMany({ where: { tokenHash: resetHash } });
    }
  });

  it('blocks deactivating or altering protected accounts via PATCH /directory/:memberId (403 PROTECTED_ACCOUNT)', async () => {
    const res = await request(app)
      .patch('/api/v1/directory/1382')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ accountStatus: 'Inactive' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROTECTED_ACCOUNT');

    const pwRes = await request(app)
      .patch('/api/v1/directory/1382/password')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ newPassword: 'BlockedChange@123' });
    expect(pwRes.status).toBe(403);
    expect(pwRes.body.code).toBe('PROTECTED_ACCOUNT');
  });

  it('ignores client-supplied roles array on POST /directory to prevent privilege escalation', async () => {
    const tempEmpId = '9971';
    const tempEmail = 'privesc.test@mictech.edu.in';
    try {
      const res = await request(app)
        .post('/api/v1/directory')
        .set('Authorization', `Bearer ${hodToken}`)
        .send({
          employeeId: tempEmpId,
          email: tempEmail,
          name: 'Priv Esc Test',
          department: 'Computer Science and Engineering',
          role: 'Faculty',
          roles: ['Principal', 'HOD', 'Faculty'],
          password: 'ValidPassword@123',
        });
      expect(res.status).toBe(201);
      expect(res.body.roles).toEqual(['Faculty']);

      const createdUser = await prisma.user.findUnique({ where: { employeeId: tempEmpId } });
      expect(createdUser?.roles).toEqual(['Faculty']);
    } finally {
      await prisma.facultyDirectory.deleteMany({ where: { employeeId: tempEmpId } });
      await prisma.user.deleteMany({ where: { employeeId: tempEmpId } });
    }
  });

  it('prevents HOD from restoring deleted HOD or Principal accounts in their department', async () => {
    const tempDirId = 'TEST-DIR-DEL-HOD';
    await prisma.facultyDirectory.create({
      data: {
        id: tempDirId,
        employeeId: '9972',
        name: 'Deleted HOD Test',
        email: 'deleted.hod@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'HOD',
        roles: ['HOD'],
        designation: 'Head of Department',
        assignedSubjects: [],
        assignedSections: [],
        expertise: [],
        deletedAt: new Date(),
      },
    });
    try {
      const hodRestore = await request(app)
        .post('/api/v1/directory/restore')
        .set('Authorization', `Bearer ${hodToken}`)
        .send({ department: 'Computer Science and Engineering' });
      expect(hodRestore.status).toBe(200);
      expect(hodRestore.body.restoredCount).toBe(0);

      const stillDeleted = await prisma.facultyDirectory.findUnique({ where: { id: tempDirId } });
      expect(stillDeleted?.deletedAt).not.toBeNull();
    } finally {
      await prisma.facultyDirectory.deleteMany({ where: { id: tempDirId } });
    }
  });
});
