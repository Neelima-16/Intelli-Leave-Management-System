import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Leave routes (Stage 5A balances & list)', () => {
  const app = createApp();
  const tempIds: string[] = [];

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
});
