import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('Support inquiries & AI assistant routes', () => {
  const app = createApp();
  const inquiryIds: string[] = [];
  let facultyToken = '';

  beforeAll(async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '2159', password: 'CSE@2159' });
    facultyToken = login.body.accessToken;
  });

  afterAll(async () => {
    if (inquiryIds.length > 0) {
      await prisma.supportInquiry.deleteMany({ where: { id: { in: inquiryIds } } });
    }
    await prisma.refreshToken.deleteMany({ where: { userId: 'usr-cse-2159' } });
    await prisma.$disconnect();
  });

  it('persists public helpdesk inquiries and validates required fields', async () => {
    const bad = await request(app).post('/api/v1/support/inquiries').send({ name: 'Incomplete' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');

    const ok = await request(app).post('/api/v1/support/inquiries').send({
      name: 'Faculty Tester',
      department: 'CSE',
      email: 'tester@mictech.edu.in',
      message: 'API smoke check',
    });
    expect(ok.status).toBe(201);
    expect(typeof ok.body.id).toBe('string');
    inquiryIds.push(ok.body.id);
  });

  it('requires auth for /ai/assistant and returns DB-grounded replies', async () => {
    const unauth = await request(app).post('/api/v1/ai/assistant').send({ promptText: 'status' });
    expect(unauth.status).toBe(401);

    const statusReply = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptId: 'balance', promptText: 'Check my CL and SCL balance' });
    expect(statusReply.status).toBe(200);
    expect(statusReply.body.reply).toContain('Casual Leave (CL)');
    expect(statusReply.body.reply).toContain('Special Casual Leave (SCL)');

    const sopReply = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptId: 'sop' });
    expect(sopReply.status).toBe(200);
    expect(sopReply.body.reply).toContain('Approval SOP');
  });
});
