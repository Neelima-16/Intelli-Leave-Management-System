export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds

/**
 * Generates a cryptographically random 6-digit numeric OTP string using rejection sampling
 * over the browser Crypto API so there is zero modulo bias.
 */
export function generateSecureOtp() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }

  const maxRange = 1_000_000;
  const uint32Max = 0x1_0000_0000;
  const rejectionLimit = Math.floor(uint32Max / maxRange) * maxRange;
  const buffer = new Uint32Array(1);

  let value = rejectionLimit;
  while (value >= rejectionLimit) {
    cryptoApi.getRandomValues(buffer);
    value = buffer[0];
  }

  return String(value % maxRange).padStart(OTP_LENGTH, '0');
}

/**
 * Masks an institutional email address for display on the OTP verification step
 * (e.g., prasad.1382@mictech.edu.in -> pr*******82@mictech.edu.in).
 */
export function maskEmailAddress(email) {
  const trimmed = String(email || '').trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);

  if (local.length <= 2) {
    return `${local[0]}*${domain}`;
  }
  if (local.length <= 4) {
    return `${local[0]}${'*'.repeat(local.length - 2)}${local[local.length - 1]}${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(local.length - 4)}${local.slice(-2)}${domain}`;
}

export function formatCountdownMmSs(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createOtpSession({
  email,
  isRegistered,
  nowMs = Date.now(),
  otpGenerator = generateSecureOtp,
}) {
  const code = isRegistered ? otpGenerator() : null;
  return {
    email: String(email || '').trim(),
    maskedEmail: maskEmailAddress(email),
    isRegistered: Boolean(isRegistered),
    otpCode: code,
    createdAt: nowMs,
    expiresAt: nowMs + OTP_EXPIRY_MS,
    resendAvailableAt: nowMs + OTP_RESEND_COOLDOWN_MS,
    attemptsUsed: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    invalidated: false,
    verified: false,
  };
}

export function verifyOtpAttempt({ otpSession, enteredOtp, nowMs = Date.now() }) {
  const sanitized = String(enteredOtp || '').replace(/\D/g, '');
  if (sanitized.length !== OTP_LENGTH) {
    return {
      ok: false,
      reason: 'INVALID_FORMAT',
      message: 'Please enter the complete 6-digit numeric OTP.',
      nextSession: otpSession,
    };
  }

  if (!otpSession || otpSession.verified) {
    return {
      ok: false,
      reason: 'NO_ACTIVE_OTP',
      message: 'No active OTP session found. Please request a new OTP.',
      nextSession: otpSession,
    };
  }

  if (otpSession.invalidated) {
    return {
      ok: false,
      reason: 'INVALIDATED',
      message:
        'This OTP has been invalidated after reaching the maximum attempt limit. Please request a new OTP.',
      nextSession: otpSession,
    };
  }

  if (nowMs > otpSession.expiresAt) {
    return {
      ok: false,
      reason: 'EXPIRED',
      message: 'This OTP has expired (5-minute validity elapsed). Please click Resend OTP.',
      nextSession: {
        ...otpSession,
        otpCode: null,
        invalidated: true,
      },
    };
  }

  const nextAttempts = otpSession.attemptsUsed + 1;
  const isMatch = Boolean(otpSession.isRegistered && otpSession.otpCode && sanitized === otpSession.otpCode);

  if (isMatch) {
    return {
      ok: true,
      reason: 'VERIFIED',
      message: 'OTP verified successfully. You are ready for password reset.',
      nextSession: {
        ...otpSession,
        otpCode: null,
        verified: true,
        invalidated: true,
      },
    };
  }

  if (nextAttempts >= otpSession.maxAttempts) {
    return {
      ok: false,
      reason: 'ATTEMPTS_EXCEEDED',
      message: `Maximum incorrect attempts (${otpSession.maxAttempts}/${otpSession.maxAttempts}) reached. This OTP is now invalidated — please request a new OTP.`,
      nextSession: {
        ...otpSession,
        attemptsUsed: nextAttempts,
        otpCode: null,
        invalidated: true,
      },
    };
  }

  const remaining = otpSession.maxAttempts - nextAttempts;
  return {
    ok: false,
    reason: 'INCORRECT_OTP',
    message: `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    nextSession: {
      ...otpSession,
      attemptsUsed: nextAttempts,
    },
  };
}
