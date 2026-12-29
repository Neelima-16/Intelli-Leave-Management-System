import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  RESET_TOKEN_TTL_MS,
  ROLE_DASHBOARD_PATHS,
  generateSecureOtp,
  maskEmailAddress,
  sha256,
  signAccessToken,
  signRefreshToken,
  timingSafeEqualHex,
  toUserSession,
  validatePasswordStrength,
  verifyRefreshToken,
} from './auth.utils.js';
import { sendOtpEmail } from './mailer.js';

export const authRouter = Router();

const REFRESH_COOKIE = 'il_refresh';
const CSRF_COOKIE = 'XSRF-TOKEN';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Employee ID or email is required.'),
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(false),
});

const refreshSchema = z.object({
  refreshToken: z.string().optional(),
});

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Employee ID or email is required.'),
});

const verifyOtpSchema = z.object({
  identifier: z.string().trim().min(1),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code.'),
  sessionToken: z.string().optional(),
});

const resetPasswordSchema = z.object({
  resetToken: z.string().min(1),
  email: z.string().email().optional(),
  newPassword: z.string().min(1),
  confirmPassword: z.string().min(1),
});

function setAuthCookies(res: Response, refreshToken: string, expiresAt: Date): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/api/v1/auth',
    expires: expiresAt,
  });
  res.cookie(CSRF_COOKIE, crypto.randomBytes(24).toString('hex'), {
    httpOnly: false,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    expires: expiresAt,
  });
}

function clearAuthCookies(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}

async function findActiveUserByIdentifier(identifier: string) {
  const normalized = identifier.trim();
  return prisma.user.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { email: { equals: normalized, mode: 'insensitive' } },
        { employeeId: { equals: normalized, mode: 'insensitive' } },
      ],
    },
  });
}

// POST /api/v1/auth/login
authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const { identifier, password, rememberMe } = loginSchema.parse(req.body);
    const user = await findActiveUserByIdentifier(identifier);
    if (!user || user.accountStatus !== 'Active') {
      throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'No active account found for this identifier.');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        401,
        'INVALID_PASSWORD',
        'Incorrect password for this account. Please verify and try again.'
      );
    }

    const session = toUserSession(user);
    const accessToken = signAccessToken(session);
    const { token: refreshToken, expiresAt } = signRefreshToken(session, rememberMe);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt,
      },
    });

    setAuthCookies(res, refreshToken, expiresAt);
    res.status(200).json({
      accessToken,
      refreshToken,
      redirectTo: ROLE_DASHBOARD_PATHS[session.role] || '/faculty/dashboard',
      user: session,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/refresh
authRouter.post('/refresh', authRateLimiter, async (req, res, next) => {
  try {
    const body = refreshSchema.parse(req.body ?? {});
    const incoming = body.refreshToken || req.cookies?.[REFRESH_COOKIE];
    if (!incoming) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token missing.');
    }

    let payload;
    try {
      payload = verifyRefreshToken(incoming);
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.');
    }

    const tokenHash = sha256(incoming);
    const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token has been revoked or expired.');
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.deletedAt || user.accountStatus !== 'Active') {
      throw new AppError(401, 'UNAUTHORIZED', 'Account is no longer active.');
    }

    const session = toUserSession(user);
    const rememberMe = existing.expiresAt.getTime() - existing.createdAt.getTime() > 14 * 86_400_000;
    const accessToken = signAccessToken(session);
    const nextRefresh = signRefreshToken(session, rememberMe);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      }),
      prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(nextRefresh.token),
          expiresAt: nextRefresh.expiresAt,
        },
      }),
    ]);

    setAuthCookies(res, nextRefresh.token, nextRefresh.expiresAt);
    res.status(200).json({ accessToken, refreshToken: nextRefresh.token });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/logout
authRouter.post('/logout', async (req, res, next) => {
  try {
    const incoming = req.body?.refreshToken || req.cookies?.[REFRESH_COOKIE];
    if (typeof incoming === 'string' && incoming) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: sha256(incoming), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearAuthCookies(res);
    res.status(200).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/auth/me
authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.status(200).json({ user: req.user });
});

// POST /api/v1/auth/forgot-password
authRouter.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const { identifier } = forgotPasswordSchema.parse(req.body);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
    const resendAvailableAt = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);
    const sessionToken = crypto.randomBytes(24).toString('hex');

    const user = await findActiveUserByIdentifier(identifier);
    const maskedEmail = maskEmailAddress(user?.email || identifier);

    if (user && user.accountStatus === 'Active') {
      const recentActive = await prisma.otpSession.findFirst({
        where: {
          userId: user.id,
          consumedAt: null,
          resendAvailableAt: { gt: now },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!recentActive) {
        const otp = generateSecureOtp();
        await prisma.$transaction(async (tx) => {
          await tx.otpSession.updateMany({
            where: { userId: user.id, consumedAt: null },
            data: { consumedAt: now },
          });
          await tx.otpSession.create({
            data: {
              userId: user.id,
              identifier: identifier.toLowerCase(),
              sessionToken,
              otpHash: sha256(otp),
              attempts: 0,
              expiresAt,
              resendAvailableAt,
            },
          });
        });
        await sendOtpEmail({
          to: user.email,
          otp,
          expiresInMinutes: Math.round(OTP_EXPIRY_MS / 60_000),
        });
      }
    }

    res.status(200).json({
      maskedEmail,
      sessionToken,
      expiresAt: expiresAt.toISOString(),
      resendAvailableAt: resendAvailableAt.toISOString(),
      maxAttempts: OTP_MAX_ATTEMPTS,
      message: 'If an active account matches, a 6-digit OTP has been sent.',
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/verify-otp
authRouter.post('/verify-otp', authRateLimiter, async (req, res, next) => {
  try {
    const { identifier, otp, sessionToken } = verifyOtpSchema.parse(req.body);
    const otpSession = sessionToken
      ? await prisma.otpSession.findUnique({ where: { sessionToken } })
      : await prisma.otpSession.findFirst({
          where: { identifier: identifier.toLowerCase(), consumedAt: null },
          orderBy: { createdAt: 'desc' },
        });

    if (!otpSession || otpSession.consumedAt) {
      throw new AppError(400, 'OTP_INVALID', 'No active OTP session found. Please request a new OTP.');
    }

    if (otpSession.attempts >= OTP_MAX_ATTEMPTS) {
      throw new AppError(
        400,
        'OTP_LOCKED',
        'OTP invalidated after maximum attempts. Please request a new OTP.'
      );
    }

    if (otpSession.expiresAt < new Date()) {
      throw new AppError(400, 'OTP_EXPIRED', 'This OTP has expired. Please request a new OTP.');
    }

    const matches = timingSafeEqualHex(otpSession.otpHash, sha256(otp));
    if (!matches) {
      const nextAttempts = otpSession.attempts + 1;
      await prisma.otpSession.update({
        where: { id: otpSession.id },
        data: { attempts: nextAttempts },
      });
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        throw new AppError(
          400,
          'OTP_LOCKED',
          'OTP invalidated after maximum attempts. Please request a new OTP.'
        );
      }
      throw new AppError(400, 'OTP_INVALID', 'Incorrect OTP code. Please try again.', {
        attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts,
      });
    }

    const user = await prisma.user.findUnique({ where: { id: otpSession.userId } });
    if (!user || user.deletedAt) {
      throw new AppError(400, 'OTP_INVALID', 'Account is unavailable.');
    }

    const rawResetToken = crypto.randomBytes(32).toString('hex');
    await prisma.$transaction([
      prisma.otpSession.update({
        where: { id: otpSession.id },
        data: { consumedAt: new Date() },
      }),
      prisma.resetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(rawResetToken),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      }),
    ]);

    res.status(200).json({
      resetToken: rawResetToken,
      email: user.email,
      maskedEmail: maskEmailAddress(user.email),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/reset-password
authRouter.post('/reset-password', authRateLimiter, async (req, res, next) => {
  try {
    const { resetToken, newPassword, confirmPassword } = resetPasswordSchema.parse(req.body);
    if (newPassword !== confirmPassword) {
      throw new AppError(400, 'PASSWORD_MISMATCH', 'Passwords do not match.');
    }

    const failedRules = validatePasswordStrength(newPassword);
    if (failedRules.length > 0) {
      throw new AppError(
        400,
        'WEAK_PASSWORD',
        `Password must include ${failedRules.join(', ')}.`,
        { failedRules }
      );
    }

    const tokenHash = sha256(resetToken);
    const record = await prisma.resetToken.findUnique({ where: { tokenHash } });
    if (!record || record.consumedAt || record.expiresAt < new Date()) {
      throw new AppError(
        400,
        'INVALID_RESET_TOKEN',
        'Reset token is invalid, expired, or already used.'
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.resetToken.updateMany({
        where: { id: record.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        throw new AppError(
          400,
          'INVALID_RESET_TOKEN',
          'Reset token is invalid, expired, or already used.'
        );
      }
      const updatedUser = await tx.user.updateMany({
        where: { id: record.userId, deletedAt: null, accountStatus: 'Active' },
        data: { passwordHash },
      });
      if (updatedUser.count !== 1) {
        throw new AppError(400, 'INVALID_RESET_TOKEN', 'Account is unavailable.');
      }
      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    res.status(200).json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});
