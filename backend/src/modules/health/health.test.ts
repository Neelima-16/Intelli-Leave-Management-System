import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('GET /api/v1/health', () => {
  const app = createApp();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns API metadata at GET /api/v1', async () => {
    const res = await request(app).get('/api/v1');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      service: 'Intelli-Leave API',
      version: 'v1',
      status: 'ok',
      health: '/api/v1/health',
    });
  });

  it('returns 200 ok with db connected', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
    expect(res.body.provider).toBe(process.env.DB_PROVIDER === 'mongodb' ? 'mongodb' : 'postgres');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('returns normalized 503 error when DB ping fails', async () => {
    const spy = vi
      .spyOn(prisma, '$queryRaw')
      .mockRejectedValueOnce(new Error('conn refused'));
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      code: 'DB_UNAVAILABLE',
      message: 'Database connectivity check failed.',
      details: null,
    });
    spy.mockRestore();
  });
});
