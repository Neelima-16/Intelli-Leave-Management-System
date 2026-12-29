import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { normalizeTime } from './timetable.helpers.js';

describe('Timetable routes', () => {
  const app = createApp();
  const createdIds: string[] = [];
  const tempDept = 'Test Timetable Dept';
  const tempHodEmpId = '9940';
  const tempFacEmpId = '9941';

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
    await prisma.timetableEntry.deleteMany({ where: { department: tempDept } });
    await prisma.facultyDirectory.deleteMany({
      where: { id: { in: [tempHodEmpId, tempFacEmpId] } },
    });
    await prisma.refreshToken.deleteMany({
      where: {
        userId: {
          in: [`usr-${tempHodEmpId}`, `usr-${tempFacEmpId}`, 'usr-cse-2159', 'usr-hod-1382', 'usr-pri-001'],
        },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [`usr-${tempHodEmpId}`, `usr-${tempFacEmpId}`] } },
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

  it('normalizes Excel serial numbers and 12h AM/PM strings', () => {
    expect(normalizeTime(0.375)).toBe('09:00');
    expect(normalizeTime(0.625)).toBe('15:00');
    expect(normalizeTime(0)).toBe('00:00');
    expect(normalizeTime('9:30 AM')).toBe('09:30');
    expect(normalizeTime('12:00 AM')).toBe('00:00');
    expect(normalizeTime('12:30 PM')).toBe('12:30');
    expect(normalizeTime('1:15 PM')).toBe('13:15');
    expect(normalizeTime('13:00 PM')).toBe('');
    expect(normalizeTime('25:00')).toBe('');
    expect(normalizeTime('')).toBe('');
  });

  it('allows combined Period 8 (Remedial) across different sections', async () => {
    const first = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '16:10',
        endTime: '17:00',
        subject: 'Operating Systems (Remedial)',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(first.status).toBe(201);
    createdIds.push(first.body.id);

    const second = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '16:10',
        endTime: '17:00',
        subject: 'Operating Systems (Remedial)',
        className: 'CSE III-B',
        room: 'LH-101',
      });
    expect(second.status).toBe(201);
    createdIds.push(second.body.id);
  });

  it('rejects Pending Employee ID faculty on POST /timetable with 400', async () => {
    const res = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: 'MISSING-ID-KOTI-BABU',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '17:00',
        endTime: '18:00',
        subject: 'Operating Systems (OS)',
        className: 'CSE III-A',
        room: 'LH-101',
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('replaces department timetable cleanly on isolated dept without touching CSE', async () => {
    const cseBefore = await prisma.timetableEntry.count({
      where: { department: 'Computer Science and Engineering' },
    });

    await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: tempHodEmpId,
        name: 'Temp Dept HOD',
        email: 'hod.9940@mictech.edu.in',
        department: tempDept,
        role: 'HOD',
        password: 'Strong@2026',
      })
      .expect(201);

    await request(app)
      .post('/api/v1/directory')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        employeeId: tempFacEmpId,
        name: 'Temp Dept Faculty',
        email: 'fac.9941@mictech.edu.in',
        department: tempDept,
        role: 'Faculty',
        password: 'Strong@2026',
      })
      .expect(201);

    const tempHodLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: tempHodEmpId, password: 'Strong@2026' });
    const tempHodToken = tempHodLogin.body.accessToken;

    const first = await request(app)
      .post('/api/v1/timetable/import')
      .set('Authorization', `Bearer ${tempHodToken}`)
      .send({
        department: tempDept,
        mode: 'replace',
        entries: [
          {
            id: 'TT-REPL-1',
            employeeId: tempFacEmpId,
            department: tempDept,
            day: 'Monday',
            startTime: '09:00',
            endTime: '10:00',
            subject: 'Math I',
            className: 'TEST III-A',
            room: 'T-101',
          },
          {
            id: 'TT-REPL-2',
            employeeId: tempFacEmpId,
            department: tempDept,
            day: 'Monday',
            startTime: '10:00',
            endTime: '11:00',
            subject: 'Math II',
            className: 'TEST III-A',
            room: 'T-101',
          },
        ],
      });
    expect(first.status).toBe(200);
    expect(first.body.importedCount).toBe(2);

    const second = await request(app)
      .post('/api/v1/timetable/import')
      .set('Authorization', `Bearer ${tempHodToken}`)
      .send({
        department: tempDept,
        mode: 'replace',
        entries: [
          {
            id: 'TT-REPL-3',
            employeeId: tempFacEmpId,
            department: tempDept,
            day: 'Tuesday',
            startTime: '09:00',
            endTime: '10:00',
            subject: 'Physics',
            className: 'TEST III-A',
            room: 'T-102',
          },
        ],
      });
    expect(second.status).toBe(200);
    expect(second.body.mode).toBe('replace');
    expect(second.body.importedCount).toBe(1);

    const list = await request(app)
      .get(`/api/v1/timetable?department=${encodeURIComponent(tempDept)}`)
      .set('Authorization', `Bearer ${tempHodToken}`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].id).toBe('TT-REPL-3');

    const cseAfter = await prisma.timetableEntry.count({
      where: { department: 'Computer Science and Engineering' },
    });
    expect(cseAfter).toBe(cseBefore);
  });

  it('nulls out affectedSlot.timetableEntryId when a timetable entry is deleted', async () => {
    const entry = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', `Bearer ${hodToken}`)
      .send({
        employeeId: '2159',
        department: 'Computer Science and Engineering',
        day: 'Saturday',
        startTime: '20:00',
        endTime: '21:00',
        subject: 'Temp Slot Check',
        className: 'CSE III-A',
        room: 'LH-505',
      });
    expect(entry.status).toBe(201);
    const entryId = entry.body.id;
    const leaveId = 'TEST-TT-DEL-SLOT';

    await prisma.leaveApplication.create({
      data: {
        id: leaveId,
        facultyId: '2159',
        facultyName: 'Ms. Ch. Sai Sirisha',
        department: 'Computer Science and Engineering',
        leaveDate: '2027-07-17',
        leaveEndDate: '2027-07-17',
        durationDays: 1,
        semesterId: 'CSE-III-2026-27',
        leaveType: 'Casual Leave',
        reason: 'Stale slot test',
        approvalStatus: 'Draft',
        affectedSlots: {
          create: {
            id: `${leaveId}::SLOT-1`,
            timetableEntryId: entryId,
            date: '2027-07-17',
            period: 8,
            startTime: '20:00',
            endTime: '21:00',
            className: 'CSE III-A',
            subject: 'Temp Slot Check',
          },
        },
      },
    });

    try {
      await request(app)
        .delete(`/api/v1/timetable/${entryId}`)
        .set('Authorization', `Bearer ${hodToken}`)
        .expect(200);

      const slot = await prisma.affectedSlot.findUnique({ where: { id: `${leaveId}::SLOT-1` } });
      expect(slot?.timetableEntryId).toBeNull();
    } finally {
      await prisma.leaveApplication.deleteMany({ where: { id: leaveId } });
    }
  });

  it('rejects Inactive faculty on POST /timetable with 400', async () => {
    const tempId = 'TEST-DIR-TT-INACTIVE';
    await prisma.facultyDirectory.create({
      data: {
        id: tempId,
        employeeId: '9987',
        name: 'Inactive TT Test Faculty',
        email: 'inactive.tt@mictech.edu.in',
        department: 'Computer Science and Engineering',
        role: 'Faculty',
        roles: ['Faculty'],
        designation: 'Assistant Professor',
        accountStatus: 'Inactive',
        hasMissingEmployeeId: false,
        assignedSubjects: [],
        assignedSections: [],
        expertise: [],
      },
    });
    try {
      const res = await request(app)
        .post('/api/v1/timetable')
        .set('Authorization', `Bearer ${hodToken}`)
        .send({
          employeeId: '9987',
          department: 'Computer Science and Engineering',
          day: 'Saturday',
          startTime: '21:00',
          endTime: '21:50',
          subject: 'Inactive Check',
          className: 'CSE III-A',
          room: 'LH-101',
        });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    } finally {
      await prisma.facultyDirectory.deleteMany({ where: { id: tempId } });
    }
  });
});
