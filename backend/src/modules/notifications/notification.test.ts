import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Notification routes', () => {
  const app = createApp();
  const tempIds = ['TEST-NTF-1', 'TEST-NTF-2'];
  let facultyToken = '';
  let hodToken = '';

  beforeAll(async () => {
    const [fac, hod] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ identifier: '2159', password: 'CSE@2159' }),
      request(app).post('/api/v1/auth/login').send({ identifier: '1382', password: 'CSE@1382' }),
    ]);
    facultyToken = fac.body.accessToken;
    hodToken = hod.body.accessToken;

    await prisma.notification.createMany({
      data: [
        {
          id: tempIds[0],
          recipientId: '2159',
          type: 'Test',
          title: 'Unread 1',
          message: 'Msg 1',
          read: false,
        },
        {
          id: tempIds[1],
          recipientId: '2159',
          type: 'Test',
          title: 'Unread 2',
          message: 'Msg 2',
          read: false,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { id: { in: tempIds } } });
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: ['usr-cse-2159', 'usr-hod-1382'] } },
    });
    await prisma.$disconnect();
  });

  it('lists own notifications, blocks reading others, marks single read & read-all', async () => {
    const crossList = await request(app)
      .get('/api/v1/notifications?recipientId=1382')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(crossList.status).toBe(403);

    const ownList = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(ownList.status).toBe(200);
    expect(ownList.body.some((n: { id: string }) => n.id === tempIds[0])).toBe(true);

    const crossRead = await request(app)
      .patch(`/api/v1/notifications/${tempIds[0]}/read`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(crossRead.status).toBe(403);

    const single = await request(app)
      .patch(`/api/v1/notifications/${tempIds[0]}/read`)
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(single.status).toBe(200);
    expect(single.body.read).toBe(true);

    const all = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(all.status).toBe(200);
    expect(all.body.updatedCount).toBeGreaterThanOrEqual(1);
  });
});
