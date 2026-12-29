import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Cover routes', () => {
  const app = createApp();
  let leaveId = '';
  let secondLeaveId = '';
  let slotId = '';
  let substituteId = '';
  let substituteToken = '';
  let requesterToken = '';
  let hodToken = '';
  let injectedTimetableId = '';
  const extraUserIds: string[] = [];
  const testStart = new Date();

  beforeAll(async () => {
    const [reqLogin, hodLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ identifier: '2159', password: 'CSE@2159' }),
      request(app).post('/api/v1/auth/login').send({ identifier: '1382', password: 'CSE@1382' }),
    ]);
    requesterToken = reqLogin.body.accessToken;
    hodToken = hodLogin.body.accessToken;

    const draft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({
        leaveDate: '2026-12-21', // Monday
        leaveType: 'Casual Leave',
        reason: 'Cover engine test',
        timetableSemester: '5th Semester',
      });
    leaveId = draft.body.id;
    slotId = draft.body.affectedClasses[0].id;
  });

  afterAll(async () => {
    if (injectedTimetableId) {
      await prisma.timetableEntry.deleteMany({ where: { id: injectedTimetableId } });
    }
    if (leaveId) {
      await prisma.leaveApplication.deleteMany({ where: { id: leaveId } });
    }
    if (secondLeaveId) {
      await prisma.leaveApplication.deleteMany({ where: { id: secondLeaveId } });
    }
    await prisma.notification.deleteMany({
      where: {
        OR: [
          {
            message: { contains: '2026-12-21' },
            recipientId: { in: [substituteId, '2159'].filter(Boolean) },
          },
          { timestamp: { gte: testStart } },
        ],
      },
    });
    await prisma.refreshToken.deleteMany({
      where: {
        userId: {
          in: [
            'usr-cse-2159',
            'usr-hod-1382',
            ...(substituteId ? [`usr-cse-${substituteId}`] : []),
            ...extraUserIds,
          ],
        },
      },
    });
    await prisma.$disconnect();
  });

  it('ranks conflict-free same-dept substitutes and handles request -> accept -> verify -> conflict', async () => {
    const draftRes = await request(app)
      .get('/api/v1/leaves')
      .set('Authorization', `Bearer ${requesterToken}`);
    const slot = draftRes.body
      .find((a: { id: string }) => a.id === leaveId)
      .affectedClasses[0];

    const recs = await request(app)
      .get('/api/v1/covers/recommendations')
      .set('Authorization', `Bearer ${requesterToken}`)
      .query({
        leaveDate: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        section: slot.className,
        subject: slot.subject,
        semester: slot.semester,
      });
    expect(recs.status).toBe(200);
    expect(recs.body.length).toBeGreaterThan(0);
    expect(recs.body.every((r: { employeeId: string }) => r.employeeId !== '2159')).toBe(true);

    // Pick a recommended substitute that is not Teaching HOD (1382) so we can log in cleanly with CSE@<id>
    const sub = recs.body.find((r: { employeeId: string }) => r.employeeId !== '1382');
    substituteId = sub.employeeId;

    const subLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: substituteId, password: `CSE@${substituteId}` });
    substituteToken = subLogin.body.accessToken;

    // Verify before cover -> invalid
    const beforeVerify = await request(app)
      .get(`/api/v1/covers/verify/${leaveId}`)
      .set('Authorization', `Bearer ${requesterToken}`);
    expect(beforeVerify.status).toBe(200);
    expect(beforeVerify.body.isValid).toBe(false);

    // Send cover request
    const cr = await request(app)
      .post('/api/v1/covers/requests')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({
        leaveApplicationId: leaveId,
        classSlotId: slotId,
        substituteId,
      });
    expect(cr.status).toBe(201);
    expect(cr.body.status).toBe('Pending');

    // Accept cover
    const accepted = await request(app)
      .post(`/api/v1/covers/requests/${cr.body.id}/respond`)
      .set('Authorization', `Bearer ${substituteToken}`)
      .send({ decision: 'Accepted' });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe('Accepted');

    // Inject a timetable clash for the substitute on that exact slot -> live verify catches it!
    injectedTimetableId = 'TEST-CLASH-SUB-1';
    await prisma.timetableEntry.create({
      data: {
        id: injectedTimetableId,
        employeeId: substituteId,
        facultyName: sub.name,
        department: 'Computer Science and Engineering',
        day: 'Monday',
        period: slot.period,
        startTime: slot.startTime,
        endTime: slot.endTime,
        subject: 'Injected Clash Subject',
        className: 'CSE III-F',
        room: 'LH-999',
        yearOfStudy: '3rd Year',
        semester: slot.semester,
      },
    });

    const clashVerify = await request(app)
      .get(`/api/v1/covers/verify/${leaveId}`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(clashVerify.status).toBe(200);
    expect(clashVerify.body.isValid).toBe(false);
    expect(clashVerify.body.issues[0]).toMatch(/Timetable clash/);
  });

  it('frees slot on Decline for re-request and auto-cancels competing Pending requests on Accept', async () => {
    const draft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({
        leaveDate: '2027-05-03', // Monday
        leaveType: 'Casual Leave',
        reason: 'Competing cover test',
        timetableSemester: '5th Semester',
      });
    expect(draft.status).toBe(201);
    secondLeaveId = draft.body.id;
    const slot = draft.body.affectedClasses[0];

    const recs = await request(app)
      .get('/api/v1/covers/recommendations')
      .set('Authorization', `Bearer ${requesterToken}`)
      .query({
        leaveDate: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        section: slot.className,
        subject: slot.subject,
        semester: slot.semester,
      });
    expect(recs.status).toBe(200);
    const candidates = recs.body.filter((r: { employeeId: string }) => r.employeeId !== '1382');
    expect(candidates.length).toBeGreaterThanOrEqual(2);

    const subA = candidates[0];
    const subB = candidates[1];
    extraUserIds.push(`usr-cse-${subA.employeeId}`, `usr-cse-${subB.employeeId}`);

    const [loginA, loginB] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: subA.employeeId, password: `CSE@${subA.employeeId}` }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: subB.employeeId, password: `CSE@${subB.employeeId}` }),
    ]);

    // 1. Send request to subA -> subA Declines -> 0 assignments
    const firstReq = await request(app)
      .post('/api/v1/covers/requests')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({
        leaveApplicationId: secondLeaveId,
        classSlotId: slot.id,
        substituteId: subA.employeeId,
      });
    expect(firstReq.status).toBe(201);

    const declined = await request(app)
      .post(`/api/v1/covers/requests/${firstReq.body.id}/respond`)
      .set('Authorization', `Bearer ${loginA.body.accessToken}`)
      .send({ decision: 'Declined' });
    expect(declined.status).toBe(200);
    expect(declined.body.status).toBe('Declined');
    expect(
      await prisma.coverAssignment.count({
        where: { leaveApplicationId: secondLeaveId, classSlotId: slot.id },
      })
    ).toBe(0);

    // 2. Re-request both subA and subB on the freed slot
    const [reReqA, reqB] = await Promise.all([
      request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${requesterToken}`)
        .send({
          leaveApplicationId: secondLeaveId,
          classSlotId: slot.id,
          substituteId: subA.employeeId,
        }),
      request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${requesterToken}`)
        .send({
          leaveApplicationId: secondLeaveId,
          classSlotId: slot.id,
          substituteId: subB.employeeId,
        }),
    ]);
    expect(reReqA.status).toBe(201);
    expect(reqB.status).toBe(201);

    // 3. subB Accepts -> competing Pending request for subA is auto-Cancelled
    const acceptedB = await request(app)
      .post(`/api/v1/covers/requests/${reqB.body.id}/respond`)
      .set('Authorization', `Bearer ${loginB.body.accessToken}`)
      .send({ decision: 'Accepted' });
    expect(acceptedB.status).toBe(200);
    expect(acceptedB.body.status).toBe('Accepted');

    const [checkA, assignments] = await Promise.all([
      prisma.coverRequest.findUnique({ where: { id: reReqA.body.id } }),
      prisma.coverAssignment.findMany({
        where: { leaveApplicationId: secondLeaveId, classSlotId: slot.id },
      }),
    ]);
    expect(checkA?.status).toBe('Cancelled');
    expect(assignments).toHaveLength(1);
    expect(assignments[0].substituteId).toBe(subB.employeeId);
  });

  it('excludes and blocks substitutes who already have an approved overlapping leave', async () => {
    const approvedSubLeaveId = 'TEST-SUB-APP-LEAVE';
    await prisma.leaveApplication.create({
      data: {
        id: approvedSubLeaveId,
        facultyId: substituteId,
        facultyName: 'On Leave Sub',
        department: 'Computer Science and Engineering',
        leaveDate: '2026-12-21',
        leaveEndDate: '2026-12-21',
        durationDays: 1,
        semesterId: 'CSE-III-2026-27',
        leaveType: 'Casual Leave',
        reason: 'Approved absence test',
        approvalStatus: 'Approved by Principal',
      },
    });
    try {
      const clashVerify = await request(app)
        .get(`/api/v1/covers/verify/${leaveId}`)
        .set('Authorization', `Bearer ${hodToken}`);
      expect(clashVerify.status).toBe(200);
      expect(clashVerify.body.isValid).toBe(false);
      expect(clashVerify.body.issues.some((i: string) => /approved leave/i.test(i))).toBe(true);
    } finally {
      await prisma.leaveApplication.deleteMany({ where: { id: approvedSubLeaveId } });
    }
  });

  it('rejects new cover requests on non-editable parent leave applications (409 INVALID_STATUS)', async () => {
    const prev = await prisma.leaveApplication.findUnique({ where: { id: leaveId } });
    await prisma.leaveApplication.update({
      where: { id: leaveId },
      data: { approvalStatus: 'Approved by Principal' },
    });
    try {
      const res = await request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${requesterToken}`)
        .send({
          leaveApplicationId: leaveId,
          classSlotId: slotId,
          substituteId,
        });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('INVALID_STATUS');
    } finally {
      if (prev) {
        await prisma.leaveApplication.update({
          where: { id: leaveId },
          data: { approvalStatus: prev.approvalStatus },
        });
      }
    }
  });

  it('rejects new cover requests for slots that already have an accepted CoverAssignment (409 SLOT_ALREADY_COVERED)', async () => {
    const subB = await prisma.facultyDirectory.findFirst({
      where: {
        department: 'Computer Science and Engineering',
        deletedAt: null,
        hasMissingEmployeeId: false,
        accountStatus: 'Active',
        role: 'Faculty',
        employeeId: { notIn: ['2159', substituteId] },
      },
    });
    expect(subB?.employeeId).toBeTruthy();

    const tempCaId = 'TEST-CA-ALREADY-COVERED';
    const existing = await prisma.coverAssignment.findFirst({
      where: { leaveApplicationId: leaveId, classSlotId: slotId },
    });
    if (!existing) {
      await prisma.coverAssignment.create({
        data: {
          id: tempCaId,
          leaveApplicationId: leaveId,
          classSlotId: slotId,
          leaveDate: '2026-12-21',
          startTime: '09:00',
          endTime: '09:50',
          className: 'II CSE A',
          subject: 'DBMS',
          substituteId,
          substituteName: 'Covered Peer',
        },
      });
    }
    try {
      const res = await request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${requesterToken}`)
        .send({
          leaveApplicationId: leaveId,
          classSlotId: slotId,
          substituteId: subB!.employeeId!,
        });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('SLOT_ALREADY_COVERED');
    } finally {
      if (!existing) {
        await prisma.coverAssignment.deleteMany({ where: { id: tempCaId } });
      }
    }
  });

  it('rejects inactive substitutes in POST /api/v1/covers/requests (400 INVALID_SUBSTITUTE)', async () => {
    const sub = await prisma.facultyDirectory.findFirst({
      where: { employeeId: substituteId, deletedAt: null },
    });
    expect(sub).toBeTruthy();
    await prisma.facultyDirectory.update({
      where: { id: sub!.id },
      data: { accountStatus: 'Inactive' },
    });
    try {
      const res = await request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${requesterToken}`)
        .send({
          leaveApplicationId: leaveId,
          classSlotId: slotId,
          substituteId,
        });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_SUBSTITUTE');

      const verifyRes = await request(app)
        .get(`/api/v1/covers/verify/${leaveId}`)
        .set('Authorization', `Bearer ${hodToken}`);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.isValid).toBe(false);
    } finally {
      await prisma.facultyDirectory.update({
        where: { id: sub!.id },
        data: { accountStatus: 'Active' },
      });
    }
  });

  it.each(['not-a-date', '2026/12/21'])(
    'rejects invalid leaveDate (%s) in GET /api/v1/covers/recommendations (400 VALIDATION_FAILED)',
    async (leaveDate) => {
      const res = await request(app)
        .get('/api/v1/covers/recommendations')
        .set('Authorization', `Bearer ${requesterToken}`)
        .query({
          leaveDate,
          startTime: '09:00',
          endTime: '09:50',
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  );
});
