import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('GET /api/v1/workspace/bootstrap', () => {
  const app = createApp();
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
      where: { userId: { in: ['usr-cse-2159', 'usr-hod-1382', 'usr-pri-001'] } },
    });
    await prisma.$disconnect();
  });

  it('requires auth and returns all 8 role-scoped collections', async () => {
    const unauth = await request(app).get('/api/v1/workspace/bootstrap');
    expect(unauth.status).toBe(401);

    const facRes = await request(app)
      .get('/api/v1/workspace/bootstrap')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facRes.status).toBe(200);
    expect(Object.keys(facRes.body).sort()).toEqual([
      'approvalHistory',
      'coverAssignments',
      'coverRequests',
      'deletedDirectoryIds',
      'facultyDirectory',
      'leaveApplications',
      'notifications',
      'timetables',
    ]);
    expect(facRes.body.deletedDirectoryIds).toEqual([]);
    expect(
      facRes.body.leaveApplications.every((a: { facultyId: string }) => a.facultyId === '2159')
    ).toBe(true);

    const hodRes = await request(app)
      .get('/api/v1/workspace/bootstrap')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(hodRes.status).toBe(200);
    expect(hodRes.body.facultyDirectory.length).toBe(38);
    expect(hodRes.body.timetables.length).toBe(402);

    const priRes = await request(app)
      .get('/api/v1/workspace/bootstrap')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(priRes.status).toBe(200);
    expect(priRes.body.leaveApplications.length).toBe(5);
  });

  it('bounds top-level collections with limit/offset without double-skipping children or dropping deletedDirectoryIds', async () => {
    const tempDeletedId = 'TEST-WS-DELETED-DIR-1';
    await prisma.facultyDirectory.create({
      data: {
        id: tempDeletedId,
        employeeId: '9998',
        name: 'Temp Deleted Member',
        email: 'temp.deleted@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'Faculty',
        roles: ['Faculty'],
        designation: 'Assistant Professor',
        assignedSubjects: [],
        assignedSections: [],
        expertise: [],
        deletedAt: new Date(),
      },
    });

    try {
      const [fullRes, page0Res, page2Res] = await Promise.all([
        request(app)
          .get('/api/v1/workspace/bootstrap')
          .set('Authorization', `Bearer ${principalToken}`),
        request(app)
          .get('/api/v1/workspace/bootstrap?limit=2&offset=0')
          .set('Authorization', `Bearer ${principalToken}`),
        request(app)
          .get('/api/v1/workspace/bootstrap?limit=2&offset=2')
          .set('Authorization', `Bearer ${principalToken}`),
      ]);

      expect(fullRes.status).toBe(200);
      expect(page0Res.status).toBe(200);
      expect(page2Res.status).toBe(200);

      for (const res of [page0Res, page2Res]) {
        expect(Object.keys(res.body).sort()).toEqual([
          'approvalHistory',
          'coverAssignments',
          'coverRequests',
          'deletedDirectoryIds',
          'facultyDirectory',
          'leaveApplications',
          'notifications',
          'timetables',
        ]);
        expect(res.body.facultyDirectory.length).toBeLessThanOrEqual(2);
        expect(res.body.timetables.length).toBeLessThanOrEqual(2);
        expect(res.body.leaveApplications.length).toBeLessThanOrEqual(2);
        expect(res.body.deletedDirectoryIds).toContain(tempDeletedId);
      }

      // Verify offset=2 page is shifted relative to offset=0
      const page0DirIds = page0Res.body.facultyDirectory.map((d: { id: string }) => d.id);
      const page2DirIds = page2Res.body.facultyDirectory.map((d: { id: string }) => d.id);
      expect(page2DirIds.every((id: string) => !page0DirIds.includes(id))).toBe(true);

      // Verify approvalHistory & coverAssignments for offset=2 leaveApplications were NOT double-skipped
      const pagedLeaveIds = new Set(
        page2Res.body.leaveApplications.map((a: { id: string }) => a.id)
      );
      expect(pagedLeaveIds.size).toBeGreaterThan(0);

      const expectedHistoryIds = fullRes.body.approvalHistory
        .filter((h: { leaveApplicationId: string }) => pagedLeaveIds.has(h.leaveApplicationId))
        .map((h: { id: string }) => h.id)
        .sort();
      const actualHistoryIds = page2Res.body.approvalHistory
        .map((h: { id: string }) => h.id)
        .sort();
      expect(actualHistoryIds).toEqual(expectedHistoryIds);

      const expectedAssignmentIds = fullRes.body.coverAssignments
        .filter((a: { leaveApplicationId: string }) => pagedLeaveIds.has(a.leaveApplicationId))
        .map((a: { id: string }) => a.id)
        .sort();
      const actualAssignmentIds = page2Res.body.coverAssignments
        .map((a: { id: string }) => a.id)
        .sort();
      expect(actualAssignmentIds).toEqual(expectedAssignmentIds);
    } finally {
      await prisma.facultyDirectory.deleteMany({ where: { id: tempDeletedId } });
    }
  });

  it('paginates only the targeted collection when ?collection= is supplied', async () => {
    const res = await request(app)
      .get('/api/v1/workspace/bootstrap?collection=timetables&limit=2&offset=0')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(res.status).toBe(200);
    expect(res.body.timetables.length).toBe(2);
    expect(res.body.facultyDirectory.length).toBe(38);
  });
});
