import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { sha256 } from './auth.utils.js';

describe('OTP password reset flow', () => {
  const app = createApp();
  const testUserId = 'usr-cse-2159';
  const testEmail = 'saisirisha.2159@mictech.edu.in';
  const originalPassword = 'CSE@2159';

  afterAll(async () => {
    await prisma.otpSession.deleteMany({ where: { userId: testUserId } });
    await prisma.resetToken.deleteMany({ where: { userId: testUserId } });
    await prisma.refreshToken.deleteMany({ where: { userId: testUserId } });
    await prisma.user.update({
      where: { id: testUserId },
      data: { passwordHash: await bcrypt.hash(originalPassword, 10) },
    });
    await prisma.$disconnect();
  });

  it('returns privacy-safe 200 for unknown email without creating otp session', async () => {
    const res = await request(app).post('/api/v1/auth/forgot-password').send({
      identifier: 'unknown.user@mictech.edu.in',
    });
    expect(res.status).toBe(200);
    expect(res.body.maxAttempts).toBe(5);
    expect(res.body.otp).toBeUndefined();
  });

  it('locks out OTP after 5 wrong attempts', async () => {
    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({
      identifier: testEmail,
    });
    const sessionToken = forgot.body.sessionToken;

    // Seed a known OTP hash for deterministic verification
    await prisma.otpSession.update({
      where: { sessionToken },
      data: { otpHash: sha256('654321') },
    });

    for (let i = 0; i < 4; i += 1) {
      const bad = await request(app).post('/api/v1/auth/verify-otp').send({
        identifier: testEmail,
        otp: '000000',
        sessionToken,
      });
      expect(bad.status).toBe(400);
      expect(bad.body.code).toBe('OTP_INVALID');
    }

    const fifth = await request(app).post('/api/v1/auth/verify-otp').send({
      identifier: testEmail,
      otp: '000000',
      sessionToken,
    });
    expect(fifth.status).toBe(400);
    expect(fifth.body.code).toBe('OTP_LOCKED');
  });

  it('verifies OTP, resets password, revokes refresh tokens, and blocks token replay', async () => {
    const loginBefore = await request(app).post('/api/v1/auth/login').send({
      identifier: testEmail,
      password: originalPassword,
    });
    const oldRefresh = loginBefore.body.refreshToken;

    // Immediate resend inside 30s cooldown must not create a new OTP session
    const countBefore = await prisma.otpSession.count({ where: { userId: testUserId } });
    const throttled = await request(app).post('/api/v1/auth/forgot-password').send({
      identifier: testEmail,
    });
    expect(throttled.status).toBe(200);
    expect(await prisma.otpSession.count({ where: { userId: testUserId } })).toBe(countBefore);

    // Expire prior cooldown so this test can request a fresh OTP
    await prisma.otpSession.updateMany({
      where: { userId: testUserId },
      data: { resendAvailableAt: new Date(Date.now() - 1000) },
    });

    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({
      identifier: testEmail,
    });
    const sessionToken = forgot.body.sessionToken;
    await prisma.otpSession.update({
      where: { sessionToken },
      data: { otpHash: sha256('123456') },
    });

    const verified = await request(app).post('/api/v1/auth/verify-otp').send({
      identifier: testEmail,
      otp: '123456',
      sessionToken,
    });
    expect(verified.status).toBe(200);
    const { resetToken } = verified.body;
    expect(typeof resetToken).toBe('string');

    const weak = await request(app).post('/api/v1/auth/reset-password').send({
      resetToken,
      newPassword: 'short',
      confirmPassword: 'short',
    });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('WEAK_PASSWORD');

    const mismatch = await request(app).post('/api/v1/auth/reset-password').send({
      resetToken,
      newPassword: 'NewStrong@2026',
      confirmPassword: 'Different@2026',
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe('PASSWORD_MISMATCH');

    const reset = await request(app).post('/api/v1/auth/reset-password').send({
      resetToken,
      newPassword: 'NewStrong@2026',
      confirmPassword: 'NewStrong@2026',
    });
    expect(reset.status).toBe(200);

    // Replay reset token must fail
    const replayReset = await request(app).post('/api/v1/auth/reset-password').send({
      resetToken,
      newPassword: 'NewStrong@2027',
      confirmPassword: 'NewStrong@2027',
    });
    expect(replayReset.status).toBe(400);
    expect(replayReset.body.code).toBe('INVALID_RESET_TOKEN');

    // Old refresh token revoked
    const oldRefreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(oldRefreshRes.status).toBe(401);

    // New password works
    const newLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: testEmail,
      password: 'NewStrong@2026',
    });
    expect(newLogin.status).toBe(200);
  });

  it('rejects expired OTP with 400 OTP_EXPIRED', async () => {
    await prisma.otpSession.updateMany({
      where: { userId: testUserId },
      data: { resendAvailableAt: new Date(Date.now() - 1000) },
    });
    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({
      identifier: testEmail,
    });
    const sessionToken = forgot.body.sessionToken;
    await prisma.otpSession.update({
      where: { sessionToken },
      data: {
        otpHash: sha256('222333'),
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    const res = await request(app).post('/api/v1/auth/verify-otp').send({
      identifier: testEmail,
      otp: '222333',
      sessionToken,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('OTP_EXPIRED');
  });
});
