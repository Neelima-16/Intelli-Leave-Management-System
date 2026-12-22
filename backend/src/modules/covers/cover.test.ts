import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Cover routes', () => {
  const app = createApp();
  let leaveId = '';
  let slotId = '';
  let substituteId = '';
  let substituteToken = '';
  let requesterToken = '';
  let hodToken = '';
  let injectedTimetableId = '';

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
    await prisma.notification.deleteMany({
      where: {
        message: { contains: '2026-12-21' },
        recipientId: { in: [substituteId, '2159'].filter(Boolean) },
      },
    });
    await prisma.refreshToken.deleteMany({
      where: {
        userId: {
          in: ['usr-cse-2159', 'usr-hod-1382', ...(substituteId ? [`usr-cse-${substituteId}`] : [])],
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
});
