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
});
