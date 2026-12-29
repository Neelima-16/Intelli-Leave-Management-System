import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { UPLOADS_DIR } from './upload.js';

describe('Leave routes (Stage 5A balances & list)', () => {
  const app = createApp();
  const tempIds: string[] = [];
  const uploadedFiles: string[] = [];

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
    if (tempIds.length > 0) {
      await prisma.leaveApplication.deleteMany({ where: { id: { in: tempIds } } });
    }
    for (const fname of uploadedFiles) {
      const full = path.join(UPLOADS_DIR, fname);
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: ['usr-cse-2159', 'usr-hod-1382', 'usr-pri-001'] } },
    });
    await prisma.$disconnect();
  });

  it('scopes GET /leaves by role (Faculty own, HOD dept, Principal all)', async () => {
    const facRes = await request(app)
      .get('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facRes.status).toBe(200);
    expect(facRes.body.every((a: { facultyId: string }) => a.facultyId === '2159')).toBe(true);

    const hodRes = await request(app)
      .get('/api/v1/leaves')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(hodRes.status).toBe(200);
    expect(hodRes.body.length).toBeGreaterThanOrEqual(facRes.body.length);

    const priRes = await request(app)
      .get('/api/v1/leaves')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(priRes.status).toBe(200);
    expect(priRes.body.length).toBe(5);
  });

  it('computes 6d CL and 8d SCL independently (pending does not deduct; SCL does not reduce CL)', async () => {
    const denied = await request(app)
      .get('/api/v1/leaves/balances/1382')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(denied.status).toBe(403);

    const base = await request(app)
      .get('/api/v1/leaves/balances/2018')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(base.status).toBe(200);
    expect(base.body.cl.entitlementDays).toBe(6);
    expect(base.body.scl.entitlementDays).toBe(8);

    const clBefore = base.body.cl.usedDays;
    const sclBefore = base.body.scl.usedDays;

    // Seed pending CL (must NOT deduct usedDays) + approved SCL (must NOT reduce CL)
    await prisma.leaveApplication.createMany({
      data: [
        {
          id: 'TEST-BAL-CL-PEND',
          facultyId: '2018',
          facultyName: 'Mr. Y. Siva Prasad',
          department: 'Computer Science and Engineering',
          leaveDate: '2027-01-10',
          leaveEndDate: '2027-01-11',
          durationDays: 2,
          semesterId: 'CSE-III-2026-27',
          leaveType: 'Casual Leave',
          reason: 'Pending test',
          approvalStatus: 'Awaiting HOD Approval',
        },
        {
          id: 'TEST-BAL-SCL-APP',
          facultyId: '2018',
          facultyName: 'Mr. Y. Siva Prasad',
          department: 'Computer Science and Engineering',
          leaveDate: '2027-01-15',
          leaveEndDate: '2027-01-17',
          durationDays: 3,
          semesterId: 'CSE-III-2026-27',
          leaveType: 'Special Casual Leave',
          reason: 'Conference',
          approvalStatus: 'Approved by Principal',
        },
      ],
    });
    tempIds.push('TEST-BAL-CL-PEND', 'TEST-BAL-SCL-APP');

    const after = await request(app)
      .get('/api/v1/leaves/balances/2018')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(after.status).toBe(200);
    expect(after.body.cl.usedDays).toBe(clBefore);
    expect(after.body.cl.pendingDays).toBeGreaterThanOrEqual(2);
    expect(after.body.scl.usedDays).toBe(sclBefore + 3);
    expect(after.body.scl.remainingDays).toBe(8 - (sclBefore + 3));
  });

  it('creates JSON draft with Sem V/VI isolated affectedSlots', async () => {
    const sem5 = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2026-12-21', // Monday
        leaveType: 'Casual Leave',
        reason: 'Personal work',
        timetableSemester: '5th Semester',
      });
    expect(sem5.status).toBe(201);
    tempIds.push(sem5.body.id);
    expect(sem5.body.approvalStatus).toBe('Draft');
    expect(sem5.body.affectedClasses.length).toBeGreaterThan(0);
    expect(
      sem5.body.affectedClasses.every(
        (s: { semester: string }) => s.semester === '5th Semester'
      )
    ).toBe(true);
  });

  it('supports multipart PDF upload and rejects invalid file types', async () => {
    const bad = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('leaveDate', '2026-12-22')
      .field('leaveType', 'Casual Leave')
      .field('reason', 'Test bad file')
      .attach('supportingFile', Buffer.from('not a pdf'), {
        filename: 'script.txt',
        contentType: 'text/plain',
      });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_FILE_TYPE');

    const ok = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('leaveDate', '2026-12-22')
      .field('leaveType', 'Casual Leave')
      .field('reason', 'Medical checkup')
      .attach('supportingFile', Buffer.from('%PDF-1.4 fake'), {
        filename: 'medical-note.pdf',
        contentType: 'application/pdf',
      });
    expect(ok.status).toBe(201);
    tempIds.push(ok.body.id);
    expect(ok.body.supportingDocName).toBe('medical-note.pdf');
    expect(typeof ok.body.supportingDocPath).toBe('string');
    expect(ok.body.supportingDocUrl).toBe(`/api/v1/leaves/${encodeURIComponent(ok.body.id)}/attachment`);
    uploadedFiles.push(ok.body.supportingDocPath);

    const unauthDl = await request(app).get(ok.body.supportingDocUrl);
    expect(unauthDl.status).toBe(401);

    const hodDl = await request(app)
      .get(ok.body.supportingDocUrl)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(hodDl.status).toBe(200);
    expect(hodDl.headers['x-content-type-options']).toBe('nosniff');
    expect(hodDl.headers['content-disposition']).toContain('medical-note.pdf');
  });

  it('requires salary deduction ack on excess CL, allows over-quota SCL without blocking', async () => {
    const excessBlocked = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-02-01',
        leaveEndDate: '2027-02-08', // 8 days > 6 CL
        leaveType: 'Casual Leave',
        reason: 'Extended trip',
      });
    expect(excessBlocked.status).toBe(400);

    const excessAcked = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-02-01',
        leaveEndDate: '2027-02-08',
        leaveType: 'Casual Leave',
        reason: 'Extended trip',
        salaryDeductionAcknowledged: true,
      });
    expect(excessAcked.status).toBe(201);
    tempIds.push(excessAcked.body.id);
    expect(excessAcked.body.clEntitlementSnapshot.excessSalaryDeductionDays).toBeGreaterThan(0);

    const overScl = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-03-01',
        leaveEndDate: '2027-03-10', // 10 days > 8 SCL
        leaveType: 'Special Casual Leave',
        reason: 'Workshop series',
      });
    expect(overScl.status).toBe(201);
    tempIds.push(overScl.body.id);
    expect(overScl.body.sclEntitlementSnapshot.overQuotaDays).toBeGreaterThan(0);
    expect(overScl.body.salaryDeductionAcknowledged).toBe(false);
  });

  it('edits Draft, blocks non-owner, and cancels Approved leave restoring balance', async () => {
    const draft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-05',
        leaveType: 'Casual Leave',
        reason: 'Original reason',
      });
    expect(draft.status).toBe(201);
    tempIds.push(draft.body.id);

    const nonOwner = await request(app)
      .patch(`/api/v1/leaves/${draft.body.id}`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ reason: 'Hacked' });
    expect(nonOwner.status).toBe(403);

    const edited = await request(app)
      .patch(`/api/v1/leaves/${draft.body.id}`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ reason: 'Updated reason' });
    expect(edited.status).toBe(200);
    expect(edited.body.reason).toBe('Updated reason');

    // Simulate approved leave with a cover assignment, then cancel -> balance restored & cover released
    await prisma.leaveApplication.update({
      where: { id: draft.body.id },
      data: { approvalStatus: 'Approved by Principal' },
    });
    await prisma.coverAssignment.create({
      data: {
        id: 'TEST-CA-CANCEL',
        leaveApplicationId: draft.body.id,
        classSlotId: 'SLOT-CANCEL-1',
        leaveDate: '2027-04-05',
        period: 1,
        startTime: '09:00',
        endTime: '10:00',
        className: 'CSE III-A',
        subject: 'OS',
        substituteId: '2018',
        substituteName: 'Mr. Y. Siva Prasad',
      },
    });

    const beforeCancel = await request(app)
      .get('/api/v1/leaves/balances/2159')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(beforeCancel.body.cl.usedDays).toBeGreaterThanOrEqual(1);

    const cancelled = await request(app)
      .post(`/api/v1/leaves/${draft.body.id}/withdraw`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.approvalStatus).toBe('Cancelled');
    expect(cancelled.body.status).toBe('Cancelled');
    expect(cancelled.body.coverAssignments).toHaveLength(0);

    const afterCancel = await request(app)
      .get('/api/v1/leaves/balances/2159')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(afterCancel.body.cl.usedDays).toBe(beforeCancel.body.cl.usedDays - 1);

    // Cleanup substitute notification created by cancel
    await prisma.notification.deleteMany({
      where: { recipientId: '2018', message: { contains: draft.body.id } },
    });
  });

  it('requires salaryDeductionAcknowledged: true for Leave with Salary Deduction', async () => {
    const blocked = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-12',
        leaveType: 'Leave with Salary Deduction',
        reason: 'Personal unpaid leave',
      });
    expect(blocked.status).toBe(400);
    expect(blocked.body.code).toBe('VALIDATION_FAILED');

    const ok = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-12',
        leaveType: 'Leave with Salary Deduction',
        reason: 'Personal unpaid leave',
        salaryDeductionAcknowledged: true,
      });
    expect(ok.status).toBe(201);
    expect(ok.body.salaryDeductionAcknowledged).toBe(true);
    tempIds.push(ok.body.id);
  });

  it('rejects supporting document larger than 5 MB with 400 FILE_TOO_LARGE', async () => {
    const oversize = Buffer.alloc(5 * 1024 * 1024 + 1, 0x25);
    const res = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('leaveDate', '2027-04-15')
      .field('leaveType', 'Casual Leave')
      .field('reason', 'Oversized upload check')
      .attach('supportingFile', oversize, {
        filename: 'oversize.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('FILE_TOO_LARGE');
  });

  it('refreshes affectedSlots and cancels stale covers when PATCH changes schedule', async () => {
    const draft = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-19', // Monday
        leaveType: 'Casual Leave',
        reason: 'Schedule reset check',
        timetableSemester: '5th Semester',
      });
    expect(draft.status).toBe(201);
    expect(draft.body.affectedClasses.length).toBeGreaterThan(0);
    tempIds.push(draft.body.id);

    await prisma.coverRequest.create({
      data: {
        id: 'TEST-CR-STALE',
        leaveApplicationId: draft.body.id,
        classSlotId: draft.body.affectedClasses[0].id,
        leaveDate: '2027-04-19',
        period: 1,
        startTime: '09:00',
        endTime: '10:00',
        className: 'CSE III-A',
        subject: 'OS',
        department: 'Computer Science and Engineering',
        requesterId: '2159',
        requesterName: 'Ms. Ch. Sai Sirisha',
        substituteId: '2018',
        substituteName: 'Mr. Y. Siva Prasad',
        status: 'Pending',
      },
    });
    await prisma.coverAssignment.create({
      data: {
        id: 'TEST-CA-STALE',
        leaveApplicationId: draft.body.id,
        classSlotId: draft.body.affectedClasses[0].id,
        leaveDate: '2027-04-19',
        period: 1,
        startTime: '09:00',
        endTime: '10:00',
        className: 'CSE III-A',
        subject: 'OS',
        substituteId: '2018',
        substituteName: 'Mr. Y. Siva Prasad',
      },
    });

    const patched = await request(app)
      .patch(`/api/v1/leaves/${draft.body.id}`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-25', // Sunday (0 slots)
        leaveEndDate: '2027-04-25',
      });
    expect(patched.status).toBe(200);
    expect(patched.body.affectedClasses).toHaveLength(0);

    const [staleReq, assignCount] = await Promise.all([
      prisma.coverRequest.findUnique({ where: { id: 'TEST-CR-STALE' } }),
      prisma.coverAssignment.count({ where: { leaveApplicationId: draft.body.id } }),
    ]);
    expect(staleReq?.status).toBe('Cancelled');
    expect(assignCount).toBe(0);
  });

  it('rejects cross-semester ranges (400) and overlapping active leaves (409)', async () => {
    const crossSem = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-05-13',
        leaveEndDate: '2027-05-16', // Spans CSE-III-2026-27 -> OUTSIDE-2027-H1
        leaveType: 'Casual Leave',
        reason: 'Cross semester check',
      });
    expect(crossSem.status).toBe(400);
    expect(crossSem.body.code).toBe('CROSS_SEMESTER_RANGE');

    const first = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-26',
        leaveEndDate: '2027-04-27',
        leaveType: 'Casual Leave',
        reason: 'Overlap baseline',
      });
    expect(first.status).toBe(201);
    tempIds.push(first.body.id);

    const overlap = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        leaveDate: '2027-04-27',
        leaveEndDate: '2027-04-28',
        leaveType: 'Special Casual Leave',
        reason: 'Overlapping date range',
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.code).toBe('OVERLAPPING_LEAVE');
  });

  it('removes uploaded file from UPLOADS_DIR when POST /api/v1/leaves rejects before commit', async () => {
    const before = new Set(fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : []);

    const res = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('leaveDate', '2027-04-20')
      .field('leaveEndDate', '2027-04-18')
      .field('leaveType', 'Casual Leave')
      .field('reason', 'Invalid range with file')
      .attach('supportingFile', Buffer.from('%PDF-1.4 orphan test'), {
        filename: 'orphan-check.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_DATE_RANGE');

    // Allow fire-and-forget unlink to settle.
    await new Promise((r) => setTimeout(r, 50));
    const after = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : [];
    const leaked = after.filter((f) => !before.has(f));
    expect(leaked).toEqual([]);
  });

  it('supports bounded limit/offset pagination on GET /api/v1/leaves and caps oversized limit', async () => {
    const allRes = await request(app)
      .get('/api/v1/leaves')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(allRes.status).toBe(200);
    expect(allRes.body.length).toBeGreaterThanOrEqual(4);
    const allIds = allRes.body.map((a: { id: string }) => a.id);

    const [page0, page1, page2, oversized, hugeOffset] = await Promise.all([
      request(app)
        .get('/api/v1/leaves?limit=2&offset=0')
        .set('Authorization', `Bearer ${principalToken}`),
      request(app)
        .get('/api/v1/leaves?limit=2&offset=1')
        .set('Authorization', `Bearer ${principalToken}`),
      request(app)
        .get('/api/v1/leaves?limit=2&offset=2')
        .set('Authorization', `Bearer ${principalToken}`),
      request(app)
        .get('/api/v1/leaves?limit=9999')
        .set('Authorization', `Bearer ${principalToken}`),
      request(app)
        .get('/api/v1/leaves?offset=1e21')
        .set('Authorization', `Bearer ${principalToken}`),
    ]);

    expect(page0.status).toBe(200);
    expect(page1.status).toBe(200);
    expect(page2.status).toBe(200);
    expect(oversized.status).toBe(200);
    expect(hugeOffset.status).toBe(200);
    expect(hugeOffset.body).toEqual([]);

    const ids0 = page0.body.map((a: { id: string }) => a.id);
    const ids1 = page1.body.map((a: { id: string }) => a.id);
    const ids2 = page2.body.map((a: { id: string }) => a.id);

    expect(ids0).toHaveLength(2);
    expect(ids1).toHaveLength(2);
    expect(ids0).toEqual(allIds.slice(0, 2));
    expect(ids1).toEqual(allIds.slice(1, 3));
    expect(ids2).toEqual(allIds.slice(2, 4));
    expect(ids2.every((id: string) => !ids0.includes(id))).toBe(true);

    expect(Array.isArray(oversized.body)).toBe(true);
    expect(oversized.body.length).toBeLessThanOrEqual(500);
    expect(oversized.body.length).toBe(allIds.length);
  });

  it('serializes concurrent POST /api/v1/leaves requests for the same faculty and date', async () => {
    const createdIds: string[] = [];
    try {
      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/v1/leaves')
          .set('Authorization', `Bearer ${facultyToken}`)
          .send({
            leaveDate: '2027-04-28',
            leaveType: 'Casual Leave',
            reason: 'Concurrent race test A',
          }),
        request(app)
          .post('/api/v1/leaves')
          .set('Authorization', `Bearer ${facultyToken}`)
          .send({
            leaveDate: '2027-04-28',
            leaveType: 'Casual Leave',
            reason: 'Concurrent race test B',
          }),
      ]);

      for (const res of [res1, res2]) {
        if (res.status === 201 && res.body?.id) {
          createdIds.push(res.body.id);
        }
      }

      expect([res1.status, res2.status].sort((a, b) => a - b)).toEqual([201, 409]);
      const conflictRes = res1.status === 409 ? res1 : res2;
      expect(conflictRes.body.code).toBe('OVERLAPPING_LEAVE');
    } finally {
      if (createdIds.length > 0) {
        await prisma.leaveApplication.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });

  it('rejects spoofed files whose magic bytes do not match declared PDF MIME type', async () => {
    const before = new Set(fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : []);

    const res = await request(app)
      .post('/api/v1/leaves')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('leaveDate', '2027-04-21')
      .field('leaveType', 'Casual Leave')
      .field('reason', 'Spoofed file check')
      .attach('supportingFile', Buffer.from('<script>alert(1)</script>'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_FILE_TYPE');

    await new Promise((r) => setTimeout(r, 50));
    const after = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : [];
    expect(after.filter((f) => !before.has(f))).toEqual([]);
  });
});
