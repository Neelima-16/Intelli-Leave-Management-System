import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { sha256 } from './auth.utils.js';
import {
  buildCoverUpdateEmail,
  buildLeaveStatusEmail,
  sendInstitutionalEmail,
  sendOtpEmail,
} from './mailer.js';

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

  it('delivers OTP via SMTP when configured, falls back to console, and swallows errors', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const dev = await sendOtpEmail({
        to: testEmail,
        otp: '654321',
        expiresInMinutes: 5,
        config: { host: '', port: 587, secure: false, user: '', pass: '', from: 'test@mictech.edu.in' },
      });
      expect(dev).toEqual({ delivered: 'console' });
      expect(logSpy).toHaveBeenCalledWith(`[DEV OTP] ${testEmail}: 654321`);

      const sendMail = vi.fn().mockResolvedValueOnce({ messageId: 'msg-1' });
      const smtp = await sendOtpEmail({
        to: testEmail,
        otp: '112233',
        expiresInMinutes: 5,
        config: {
          host: 'smtp.example.com',
          port: 587,
          secure: false,
          user: 'u',
          pass: 'p',
          from: 'Intelli Leave <noreply@mictech.edu.in>',
        },
        transport: { sendMail },
      });
      expect(smtp).toEqual({ delivered: 'smtp' });
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'Intelli Leave <noreply@mictech.edu.in>',
          to: testEmail,
          subject: 'Intelli Leave — Password Reset OTP',
          text: expect.stringContaining('112233'),
          html: expect.stringContaining('Password Reset Verification'),
        })
      );

      const leaveMail = buildLeaveStatusEmail({
        leaveId: 'LV-2026-999',
        facultyName: 'Dr. <script>alert(1)</script>',
        leaveType: 'Casual Leave',
        leaveDate: '2026-12-28',
        status: 'Approved by Principal',
        actorName: 'Principal',
        remarks: 'Approved & noted',
      });
      expect(leaveMail.subject).toContain('LV-2026-999');
      expect(leaveMail.html).not.toContain('<script>');
      expect(leaveMail.html).toContain('&lt;script&gt;');
      expect(leaveMail.html).toContain('Approved &amp; noted');

      const coverMail = buildCoverUpdateEmail({
        requesterName: 'Ms. A',
        substituteName: 'Mr. B',
        subject: 'OS',
        className: 'CSE III-A',
        leaveDate: '2026-12-28',
        timeRange: '09:00–10:00',
        status: 'Accepted',
      });
      expect(coverMail.subject).toContain('Accepted');
      expect(coverMail.html).toContain('09:00–10:00');

      const failingSend = vi.fn().mockRejectedValueOnce(new Error('SMTP down'));
      const skipped = await sendOtpEmail({
        to: testEmail,
        otp: '445566',
        expiresInMinutes: 5,
        config: {
          host: 'smtp.example.com',
          port: 587,
          secure: false,
          user: 'u',
          pass: 'p',
          from: 'noreply@mictech.edu.in',
        },
        transport: { sendMail: failingSend },
      });
      expect(skipped).toEqual({ delivered: 'skipped' });
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('caches SMTP transport for identical config and invalidates cache when pass changes', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: 'msg-cache' });
    const createSpy = vi
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>);

    const baseCfg = {
      host: 'smtp-cache-test.example.com',
      port: 587,
      secure: false,
      user: 'cache-user',
      from: 'Intelli Leave <noreply@mictech.edu.in>',
    };
    const email = buildLeaveStatusEmail({
      leaveId: 'LV-CACHE-1',
      facultyName: 'Dr. Test',
      leaveType: 'Casual Leave',
      leaveDate: '2026-12-28',
      status: 'Approved',
    });

    try {
      await sendInstitutionalEmail({
        to: testEmail,
        email,
        config: { ...baseCfg, pass: 'secret-1' },
      });
      await sendInstitutionalEmail({
        to: testEmail,
        email,
        config: { ...baseCfg, pass: 'secret-1' },
      });
      expect(createSpy).toHaveBeenCalledTimes(1);

      await sendInstitutionalEmail({
        to: testEmail,
        email,
        config: { ...baseCfg, pass: 'secret-2' },
      });
      expect(createSpy).toHaveBeenCalledTimes(2);
      expect(sendMail).toHaveBeenCalledTimes(3);
    } finally {
      createSpy.mockRestore();
    }
  });

  it('invalidates prior active OTP sessions when issuing a new OTP', async () => {
    const tokensToClean: string[] = [];
    try {
      await prisma.otpSession.updateMany({
        where: { userId: testUserId },
        data: { resendAvailableAt: new Date(Date.now() - 1000) },
      });

      const first = await request(app).post('/api/v1/auth/forgot-password').send({
        identifier: testEmail,
      });
      expect(first.status).toBe(200);
      const sessionToken1 = first.body.sessionToken as string;
      tokensToClean.push(sessionToken1);

      await prisma.otpSession.update({
        where: { sessionToken: sessionToken1 },
        data: {
          otpHash: sha256('111111'),
          resendAvailableAt: new Date(Date.now() - 1000),
        },
      });

      const second = await request(app).post('/api/v1/auth/forgot-password').send({
        identifier: testEmail,
      });
      expect(second.status).toBe(200);
      const sessionToken2 = second.body.sessionToken as string;
      tokensToClean.push(sessionToken2);
      expect(sessionToken2).not.toBe(sessionToken1);

      const verifyOld = await request(app).post('/api/v1/auth/verify-otp').send({
        identifier: testEmail,
        otp: '111111',
        sessionToken: sessionToken1,
      });
      expect(verifyOld.status).toBe(400);
      expect(verifyOld.body.code).toBe('OTP_INVALID');

      const oldSession = await prisma.otpSession.findUnique({
        where: { sessionToken: sessionToken1 },
      });
      expect(oldSession?.consumedAt).not.toBeNull();
    } finally {
      if (tokensToClean.length > 0) {
        await prisma.otpSession.deleteMany({
          where: { sessionToken: { in: tokensToClean } },
        });
      }
    }
  });

  it('rejects password reset for Inactive account with 400 INVALID_RESET_TOKEN without changing passwordHash', async () => {
    let sessionToken = '';
    let resetToken = '';
    const beforeUser = await prisma.user.findUnique({
      where: { id: testUserId },
      select: { passwordHash: true },
    });
    expect(beforeUser?.passwordHash).toBeTruthy();

    try {
      await prisma.otpSession.updateMany({
        where: { userId: testUserId },
        data: { resendAvailableAt: new Date(Date.now() - 1000) },
      });

      const forgot = await request(app).post('/api/v1/auth/forgot-password').send({
        identifier: testEmail,
      });
      expect(forgot.status).toBe(200);
      sessionToken = forgot.body.sessionToken as string;

      await prisma.otpSession.update({
        where: { sessionToken },
        data: { otpHash: sha256('777888') },
      });

      const verified = await request(app).post('/api/v1/auth/verify-otp').send({
        identifier: testEmail,
        otp: '777888',
        sessionToken,
      });
      expect(verified.status).toBe(200);
      resetToken = verified.body.resetToken as string;

      await prisma.user.update({
        where: { id: testUserId },
        data: { accountStatus: 'Inactive' },
      });

      const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
        resetToken,
        newPassword: 'InactiveReset@2026',
        confirmPassword: 'InactiveReset@2026',
      });
      expect(resetRes.status).toBe(400);
      expect(resetRes.body.code).toBe('INVALID_RESET_TOKEN');

      const afterUser = await prisma.user.findUnique({
        where: { id: testUserId },
        select: { passwordHash: true },
      });
      expect(afterUser?.passwordHash).toBe(beforeUser?.passwordHash);
    } finally {
      await prisma.user.update({
        where: { id: testUserId },
        data: { accountStatus: 'Active' },
      });
      if (resetToken) {
        await prisma.resetToken.deleteMany({
          where: { tokenHash: sha256(resetToken) },
        });
      }
      if (sessionToken) {
        await prisma.otpSession.deleteMany({
          where: { sessionToken },
        });
      }
    }
  });
});
