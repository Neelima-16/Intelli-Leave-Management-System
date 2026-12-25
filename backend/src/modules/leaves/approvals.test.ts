import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Two-tier approval pipeline', () => {
  const app = createApp();
  const tempLeaveIds: string[] = [];
  const tempTimetableIds: string[] = [];
  const testStart = new Date();
  let facultyToken = '';
  let hodToken = '';
  let principalToken = '';
  let subToken = '';
  let subId = '';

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
    if (tempTimetableIds.length > 0) {
      await prisma.timetableEntry.deleteMany({ where: { id: { in: tempTimetableIds } } });
    }
    await prisma.notification.deleteMany({
      where: { timestamp: { gte: testStart } },
    });
    if (tempLeaveIds.length > 0) {
      await prisma.leaveApplication.deleteMany({ where: { id: { in: tempLeaveIds } } });
    }
    await prisma.refreshToken.deleteMany({
      where: {
        userId: {
          in: ['usr-cse-2159', 'usr-hod-1382', 'usr-pri-001', ...(subId ? [`usr-cse-${subId}`] : [])],
        },
      },
    });
    await prisma.$disconnect();
  });

  it('blocks submit without 100% cover, then completes Faculty -> HOD -> Principal flow', async () => {
    const draft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2026-12-28', // Monday
        leaveType: 'Casual Leave',
        reason: 'Full pipeline test',
        timetableSemester: '5th Semester',
      });
    expect(draft.status).toBe(201);
    const leaveId = draft.body.id;
    tempLeaveIds.push(leaveId);

    // Uncovered -> 422 COVER_INCOMPLETE
    const blocked = await request(app)
      .post(`/api/v1/leaves/${leaveId}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(blocked.status).toBe(422);
    expect(blocked.body.code).toBe('COVER_INCOMPLETE');

    // Cover every affected slot
    for (const slot of draft.body.affectedClasses) {
      const recs = await request(app)
        .get('/api/v1/covers/recommendations')
        .set('Authorization', `Bearer ${facultyToken}`)
        .query({
          leaveDate: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          section: slot.className,
          subject: slot.subject,
          semester: slot.semester,
        });
      const candidate = recs.body.find((r: { employeeId: string }) => r.employeeId !== '1382');
      if (!subId) {
        subId = candidate.employeeId;
        const sl = await request(app)
          .post('/api/v1/auth/login')
          .send({ identifier: subId, password: `CSE@${subId}` });
        subToken = sl.body.accessToken;
      }
      const chosenToken =
        candidate.employeeId === subId
          ? subToken
          : (
              await request(app)
                .post('/api/v1/auth/login')
                .send({
                  identifier: candidate.employeeId,
                  password: `CSE@${candidate.employeeId}`,
                })
            ).body.accessToken;

      const cr = await request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({
          leaveApplicationId: leaveId,
          classSlotId: slot.id,
          substituteId: candidate.employeeId,
        });
      expect(cr.status).toBe(201);

      const accept = await request(app)
        .post(`/api/v1/covers/requests/${cr.body.id}/respond`)
        .set('Authorization', `Bearer ${chosenToken}`)
        .send({ decision: 'Accepted' });
      expect(accept.status).toBe(200);
    }

    const balBefore = await request(app)
      .get('/api/v1/leaves/balances/2159')
      .set('Authorization', `Bearer ${facultyToken}`);

    // Submit -> Awaiting HOD Approval
    const submitted = await request(app)
      .post(`/api/v1/leaves/${leaveId}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(submitted.status).toBe(200);
    expect(submitted.body.approvalStatus).toBe('Awaiting HOD Approval');

    // HOD Forward -> Forwarded to Principal
    const forwarded = await request(app)
      .post(`/api/v1/leaves/${leaveId}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Forwarded to Principal', remarks: 'Covers verified' });
    expect(forwarded.status).toBe(200);
    expect(forwarded.body.approvalStatus).toBe('Forwarded to Principal');

    // Principal Approve -> Approved by Principal & CL deducted
    const approved = await request(app)
      .post(`/api/v1/leaves/${leaveId}/principal-review`)
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ decision: 'Approved by Principal', remarks: 'Sanctioned' });
    expect(approved.status).toBe(200);
    expect(approved.body.approvalStatus).toBe('Approved by Principal');

    const balAfter = await request(app)
      .get('/api/v1/leaves/balances/2159')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(balAfter.body.cl.usedDays).toBe(balBefore.body.cl.usedDays + 1);
  });

  it('bypasses HOD review for Teaching HOD (1382) self-leave and blocks self-approval', async () => {
    // Choose a Sunday date (0 affected classes) so Teaching HOD self-leave tests pure routing cleanly
    const hodDraft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        leaveDate: '2027-04-11', // Sunday
        leaveType: 'Casual Leave',
        reason: 'HOD self-leave test',
      });
    expect(hodDraft.status).toBe(201);
    const leaveId = hodDraft.body.id;
    tempLeaveIds.push(leaveId);
    expect(hodDraft.body.requiresIndependentReview).toBe(true);

    const submitted = await request(app)
      .post(`/api/v1/leaves/${leaveId}/submit`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(submitted.status).toBe(200);
    expect(submitted.body.approvalStatus).toBe('Awaiting Independent Review');
    expect(submitted.body.status).toBe('Awaiting Independent Review');
    expect(submitted.body.isHodSelfApplication).toBe(true);

    const selfApprove = await request(app)
      .post(`/api/v1/leaves/${leaveId}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Forwarded to Principal' });
    expect(selfApprove.status).toBe(403);
    expect(selfApprove.body.code).toBe('SELF_APPROVAL_FORBIDDEN');

    const priApprove = await request(app)
      .post(`/api/v1/leaves/${leaveId}/principal-review`)
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ decision: 'Approved by Principal', remarks: 'Independent approval' });
    expect(priApprove.status).toBe(200);
    expect(priApprove.body.approvalStatus).toBe('Approved by Principal');
  });

  it('supports Returned for Modification and Rejected decisions for HOD and Principal', async () => {
    // 1. HOD Return -> Faculty revise & resubmit -> HOD Reject
    const d1 = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-05-09', // Sunday (0 slots)
        leaveType: 'Casual Leave',
        reason: 'HOD return/reject test',
      });
    expect(d1.status).toBe(201);
    tempLeaveIds.push(d1.body.id);

    await request(app)
      .post(`/api/v1/leaves/${d1.body.id}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(200);

    const hodReturnEmpty = await request(app)
      .post(`/api/v1/leaves/${d1.body.id}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Returned for Modification', remarks: '   ' });
    expect(hodReturnEmpty.status).toBe(400);
    expect(hodReturnEmpty.body.code).toBe('REMARKS_REQUIRED');

    const hodReturn = await request(app)
      .post(`/api/v1/leaves/${d1.body.id}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Returned for Modification', remarks: 'Add details' });
    expect(hodReturn.status).toBe(200);
    expect(hodReturn.body.approvalStatus).toBe('Returned for Modification');

    await request(app)
      .patch(`/api/v1/leaves/${d1.body.id}`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ reason: 'HOD return/reject test revised' })
      .expect(200);

    await request(app)
      .post(`/api/v1/leaves/${d1.body.id}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(200);

    const hodReject = await request(app)
      .post(`/api/v1/leaves/${d1.body.id}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Rejected', remarks: 'Cannot approve' });
    expect(hodReject.status).toBe(200);
    expect(hodReject.body.approvalStatus).toBe('Rejected');

    // 2. Principal Return -> Faculty resubmit -> HOD forward -> Principal Reject
    const d2 = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-05-16', // Sunday (0 slots)
        leaveType: 'Casual Leave',
        reason: 'Principal return/reject test',
      });
    expect(d2.status).toBe(201);
    tempLeaveIds.push(d2.body.id);

    await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Forwarded to Principal' })
      .expect(200);

    const priReturn = await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/principal-review`)
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ decision: 'Returned for Modification', remarks: 'Clarify purpose' });
    expect(priReturn.status).toBe(200);
    expect(priReturn.body.approvalStatus).toBe('Returned for Modification');

    await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Forwarded to Principal' })
      .expect(200);

    const priRejectEmpty = await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/principal-review`)
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ decision: 'Rejected by Principal', remarks: '' });
    expect(priRejectEmpty.status).toBe(400);
    expect(priRejectEmpty.body.code).toBe('REMARKS_REQUIRED');

    const priReject = await request(app)
      .post(`/api/v1/leaves/${d2.body.id}/principal-review`)
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ decision: 'Rejected by Principal', remarks: 'Denied' });
    expect(priReject.status).toBe(200);
    expect(priReject.body.approvalStatus).toBe('Rejected by Principal');
  });

  it('blocks HOD forward with 422 COVER_CONFLICT when timetable clash is injected after accept', async () => {
    const draft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-05-10', // Monday
        leaveType: 'Casual Leave',
        reason: 'Post-accept clash test',
        timetableSemester: '5th Semester',
      });
    expect(draft.status).toBe(201);
    tempLeaveIds.push(draft.body.id);

    let firstSubId = '';
    let firstSubName = '';
    const firstSlot = draft.body.affectedClasses[0];

    for (const slot of draft.body.affectedClasses) {
      const recs = await request(app)
        .get('/api/v1/covers/recommendations')
        .set('Authorization', `Bearer ${facultyToken}`)
        .query({
          leaveDate: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          section: slot.className,
          subject: slot.subject,
          semester: slot.semester,
        });
      const candidate = recs.body.find((r: { employeeId: string }) => r.employeeId !== '1382');
      if (!firstSubId) {
        firstSubId = candidate.employeeId;
        firstSubName = candidate.name;
      }
      const chosenToken =
        candidate.employeeId === subId
          ? subToken
          : (
              await request(app)
                .post('/api/v1/auth/login')
                .send({
                  identifier: candidate.employeeId,
                  password: `CSE@${candidate.employeeId}`,
                })
            ).body.accessToken;

      const cr = await request(app)
        .post('/api/v1/covers/requests')
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({
          leaveApplicationId: draft.body.id,
          classSlotId: slot.id,
          substituteId: candidate.employeeId,
        });
      expect(cr.status).toBe(201);

      await request(app)
        .post(`/api/v1/covers/requests/${cr.body.id}/respond`)
        .set('Authorization', `Bearer ${chosenToken}`)
        .send({ decision: 'Accepted' })
        .expect(200);
    }

    await request(app)
      .post(`/api/v1/leaves/${draft.body.id}/submit`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(200);

    const clashId = 'TEST-CLASH-HOD-1';
    tempTimetableIds.push(clashId);
    await prisma.timetableEntry.create({
      data: {
        id: clashId,
        employeeId: firstSubId,
        facultyName: firstSubName,
        department: 'Computer Science and Engineering',
        day: 'Monday',
        period: firstSlot.period,
        startTime: firstSlot.startTime,
        endTime: firstSlot.endTime,
        subject: 'Injected HOD Clash',
        className: 'CSE III-F',
        room: 'LH-998',
        yearOfStudy: '3rd Year',
        semester: firstSlot.semester,
      },
    });

    const blockedForward = await request(app)
      .post(`/api/v1/leaves/${draft.body.id}/hod-review`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ decision: 'Forwarded to Principal', remarks: 'Should fail' });
    expect(blockedForward.status).toBe(422);
    expect(blockedForward.body.code).toBe('COVER_CONFLICT');
  });
});
