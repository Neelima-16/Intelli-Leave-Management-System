import crypto from 'node:crypto';
import type { User } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

export const ROLE_DASHBOARD_PATHS: Record<string, string> = {
  Faculty: '/faculty/dashboard',
  HOD: '/hod/dashboard',
  Principal: '/principal/dashboard',
};

export interface UserSession {
  id: string;
  employeeId: string;
  email: string;
  name: string;
  designation: string;
  role: string;
  roles: string[];
  isTeachingHod: boolean;
  department: string | null;
  assignedSubjects: string[];
  assignedSections: string[];
  accountStatus: string;
}

export interface TokenPayload {
  sub: string;
  employeeId: string;
  role: string;
  roles: string[];
  type: 'access' | 'refresh';
  jti: string;
}

export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const OTP_EXPIRY_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;

export function toUserSession(user: User): UserSession {
  const roles = Array.isArray(user.roles) ? (user.roles as string[]) : [user.primaryRole];
  return {
    id: user.id,
    employeeId: user.employeeId,
    email: user.email,
    name: user.name,
    designation: user.designation,
    role: user.primaryRole,
    roles,
    isTeachingHod: user.isTeachingHod,
    department: user.department,
    assignedSubjects: Array.isArray(user.assignedSubjects)
      ? (user.assignedSubjects as string[])
      : [],
    assignedSections: Array.isArray(user.assignedSections)
      ? (user.assignedSections as string[])
      : [],
    accountStatus: user.accountStatus,
  };
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signAccessToken(user: UserSession): string {
  const payload: TokenPayload = {
    sub: user.id,
    employeeId: user.employeeId,
    role: user.role,
    roles: user.roles,
    type: 'access',
    jti: crypto.randomUUID(),
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export function signRefreshToken(
  user: UserSession,
  rememberMe: boolean
): { token: string; expiresAt: Date } {
  const ttlMs = rememberMe ? REFRESH_REMEMBER_TTL_MS : REFRESH_TTL_MS;
  const payload: TokenPayload = {
    sub: user.id,
    employeeId: user.employeeId,
    role: user.role,
    roles: user.roles,
    type: 'refresh',
    jti: crypto.randomUUID(),
  };
  const token = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: Math.floor(ttlMs / 1000),
  });
  return { token, expiresAt: new Date(Date.now() + ttlMs) };
}

export function verifyAccessToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenPayload;
  if (decoded.type !== 'access') throw new Error('Invalid token type');
  return decoded;
}

export function verifyRefreshToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;
  if (decoded.type !== 'refresh') throw new Error('Invalid token type');
  return decoded;
}

export function maskEmailAddress(email: string): string {
  const trimmed = String(email || '').trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);
  if (local.length <= 2) return `${local[0]}*${domain}`;
  if (local.length <= 4) {
    return `${local[0]}${'*'.repeat(local.length - 2)}${local[local.length - 1]}${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(local.length - 4)}${local.slice(-2)}${domain}`;
}

export function generateSecureOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export function validatePasswordStrength(password: string): string[] {
  const failed: string[] = [];
  if (password.length < 8) failed.push('at least 8 characters');
  if (!/[A-Z]/.test(password)) failed.push('one uppercase letter');
  if (!/[a-z]/.test(password)) failed.push('one lowercase letter');
  if (!/[0-9]/.test(password)) failed.push('one number');
  if (!/[^A-Za-z0-9\s]/.test(password)) failed.push('one special character');
  return failed;
}
