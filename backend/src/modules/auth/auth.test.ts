import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { errorHandler } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

describe('Auth core routes', () => {
  const app = createApp();

  afterAll(async () => {
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: ['usr-hod-1382', 'usr-pri-001', 'usr-cse-2159'] } },
    });
    await prisma.$disconnect();
  });

  it('logs in dual-role Teaching HOD (1382), strips passwordHash, and sets cookies', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      identifier: 'prasad.1382@mictech.edu.in',
      password: 'CSE@1382',
      rememberMe: true,
    });
    expect(res.status).toBe(200);
    expect(res.body.redirectTo).toBe('/hod/dashboard');
    expect(res.body.user.roles).toEqual(['HOD', 'Faculty']);
    expect(res.body.user.isTeachingHod).toBe(true);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('il_refresh='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('XSRF-TOKEN='))).toBe(true);
  });

  it('rejects unknown account and wrong password with normalized errors', async () => {
    const missing = await request(app).post('/api/v1/auth/login').send({
      identifier: 'nobody@mictech.edu.in',
      password: 'Password@1',
    });
    expect(missing.status).toBe(401);
    expect(missing.body.code).toBe('ACCOUNT_NOT_FOUND');

    const wrong = await request(app).post('/api/v1/auth/login').send({
      identifier: '2159',
      password: 'WrongPassword!',
    });
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe('INVALID_PASSWORD');
  });

  it('guards /auth/me, rotates refresh tokens, blocks replay, and logs out', async () => {
    const unauth = await request(app).get('/api/v1/auth/me');
    expect(unauth.status).toBe(401);

    const login = await request(app).post('/api/v1/auth/login').send({
      identifier: '2159',
      password: 'CSE@2159',
    });
    const { accessToken, refreshToken } = login.body;

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.employeeId).toBe('2159');

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(refreshToken);

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe('INVALID_REFRESH_TOKEN');

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(logout.status).toBe(200);

    const afterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(afterLogout.status).toBe(401);
  });

  it('enforces verifyCsrf on non-exempt cookie mutations and exempts /auth/login', async () => {
    const blocked = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', ['XSRF-TOKEN=abc123']);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('CSRF_INVALID');

    const allowedLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', ['XSRF-TOKEN=stale-token'])
      .send({ identifier: '2159', password: 'CSE@2159' });
    expect(allowedLogin.status).toBe(200);
  });

  it('enforces requireRoles including dual-role Teaching HOD', async () => {
    const roleApp = express();
    roleApp.get('/principal-only', requireAuth, requireRoles('Principal'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    roleApp.get('/faculty-or-hod', requireAuth, requireRoles('Faculty'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    roleApp.use(errorHandler);

    const hodLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '1382', password: 'CSE@1382' });
    const token = hodLogin.body.accessToken;

    const denied = await request(roleApp)
      .get('/principal-only')
      .set('Authorization', `Bearer ${token}`);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('FORBIDDEN');

    const allowed = await request(roleApp)
      .get('/faculty-or-hod')
      .set('Authorization', `Bearer ${token}`);
    expect(allowed.status).toBe(200);
  });

  it('blocks soft-deleted user on login and /auth/me', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '2159', password: 'CSE@2159' });
    const token = login.body.accessToken;

    try {
      await prisma.user.update({
        where: { id: 'usr-cse-2159' },
        data: { deletedAt: new Date() },
      });

      const meDeleted = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meDeleted.status).toBe(401);

      const loginDeleted = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: '2159', password: 'CSE@2159' });
      expect(loginDeleted.status).toBe(401);
      expect(loginDeleted.body.code).toBe('ACCOUNT_NOT_FOUND');
    } finally {
      await prisma.user.update({
        where: { id: 'usr-cse-2159' },
        data: { deletedAt: null },
      });
    }
  });
});
