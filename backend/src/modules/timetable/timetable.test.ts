import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Timetable routes', () => {
  const app = createApp();
  const createdIds: string[] = [];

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
    if (createdIds.length > 0) {
      await prisma.timetableEntry.deleteMany({ where: { id: { in: createdIds } } });
    }
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: ['usr-cse-2159', 'usr-hod-1382', 'usr-pri-001'] } },
    });
    await prisma.$disconnect();
  });

  it('requires auth and lists 402 seeded timetable entries with filters', async () => {
    const unauth = await request(app).get('/api/v1/timetable');
    expect(unauth.status).toBe(401);

    const all = await request(app)
      .get('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`);
    expect(all.status).toBe(200);
    expect(all.body.length).toBe(402);

    const sem6 = await request(app)
      .get('/api/v1/timetable?semester=6th%20Semester')
      .set('Authorization', `Bearer ${principalToken}`);
    expect(sem6.status).toBe(200);
    expect(sem6.body.length).toBe(168);
  });

  it('restricts timetable writes to HOD only', async () => {
    const payload = {
      employeeId: '2159',
      department: 'Computer Science and Engineering',
      day: 'Saturday',
      startTime: '17:00',
      endTime: '18:00',
      subject: 'Operating Systems (OS)',
      className: 'CSE III-A',
      room: 'LH-101',
    };

    const facRes = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send(payload);
    expect(facRes.status).toBe(403);

    const priRes = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${principalToken}`)
      .send(payload);
    expect(priRes.status).toBe(403);
  });

  it('enforces day/time/duplicate/overlap/semester-isolation and supports CRUD', async () => {
    // Invalid Sunday
    const sunday = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Sunday',
        startTime: '09:00',
        endTime: '10:00',
        subject: 'OS',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(sunday.status).toBe(400);

    // Invalid endTime <= startTime
    const badTime = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '17:00',
        endTime: '16:00',
        subject: 'OS',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(badTime.status).toBe(400);

    // Valid Sem V slot
    const created = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '17:00',
        endTime: '18:00',
        subject: 'Operating Systems (OS)',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(created.status).toBe(201);
    createdIds.push(created.body.id);

    // Back-to-back (18:00-19:00) allowed
    const adjacent = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '18:00',
        endTime: '19:00',
        subject: 'Operating Systems (OS)',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(adjacent.status).toBe(201);
    createdIds.push(adjacent.body.id);

    // Same time in 6th Semester allowed (Sem V / Sem VI isolation)
    const sem6SameTime = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '17:00',
        endTime: '18:00',
        subject: 'Machine Learning (ML)',
        className: 'CSE III/VI-A',
        room: 'LH-202',
      });
    expect(sem6SameTime.status).toBe(201);
    createdIds.push(sem6SameTime.body.id);

    // Exact duplicate rejected (409)
    const dup = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '17:00',
        endTime: '18:00',
        subject: 'Operating Systems (OS)',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('TIMETABLE_CONFLICT');

    // Overlapping same-semester slot rejected (409)
    const overlap = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '17:30',
        endTime: '18:30',
        subject: 'DBMS',
        className: 'CSE III-B',
        room: 'LH-102',
      });
    expect(overlap.status).toBe(409);

    // PATCH own room (excludes self)
    const patched = await request(app)
      .patch(`/api/v1/timetable/${created.body.id}`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ room: 'LH-303' });
    expect(patched.status).toBe(200);
    expect(patched.body.room).toBe('LH-303');

    // DELETE
    const deleted = await request(app)
      .delete(`/api/v1/timetable/${created.body.id}`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(deleted.status).toBe(200);
  });

  it('imports valid entries in append mode and flags intra-batch conflicts', async () => {
    const res = await request(app)
      .post('/api/v1/timetable/import')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        department: 'Computer Science and Engineering',
        mode: 'append',
        entries: [
          {
            id: 'TEST-IMP-1',
            employeeId: '2159',
            department: 'Computer Science and Engineering',
            day: 'Saturday',
            startTime: '19:00',
            endTime: '20:00',
            subject: 'Operating Systems (OS)',
            className: 'CSE III-A',
            room: 'LH-401',
          },
          {
            id: 'TEST-IMP-2',
            employeeId: '2159',
            department: 'Computer Science and Engineering',
            day: 'Saturday',
            startTime: '19:30',
            endTime: '20:30',
            subject: 'DBMS',
            className: 'CSE III-B',
            room: 'LH-402',
          },
          {
            id: 'TEST-IMP-3',
            employeeId: '2159',
            department: 'Computer Science and Engineering',
            day: 'Sunday',
            startTime: '09:00',
            endTime: '10:00',
            subject: 'OS',
            className: 'CSE III-A',
            room: 'LH-403',
          },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('append');
    expect(res.body.importedCount).toBe(1);
    expect(res.body.skippedCount).toBe(2);
    expect(res.body.errors).toHaveLength(2);
    createdIds.push('TEST-IMP-1');
  });

  it('rejects import when all rows are invalid without modifying DB', async () => {
    const before = await prisma.timetableEntry.count();
    const res = await request(app)
      .post('/api/v1/timetable/import')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        department: 'Computer Science and Engineering',
        mode: 'replace',
        entries: [
          {
            employeeId: '2159',
            department: 'Computer Science and Engineering',
            day: 'Sunday',
            startTime: '09:00',
            endTime: '10:00',
            subject: 'OS',
            className: 'CSE III-A',
            room: 'LH-101',
          },
        ],
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(await prisma.timetableEntry.count()).toBe(before);
  });
});
