export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_OVERRIDES_STORAGE_KEY = 'intelli_leave_demo_password_overrides';
export const CUSTOM_USERS_STORAGE_KEY = 'intelli_leave_demo_custom_users';
export const DELETED_USERS_STORAGE_KEY = 'intelli_leave_demo_deleted_users';

export const PASSWORD_POLICY_RULES = [
  {
    id: 'minLength',
    label: 'At least 8 characters',
    test: (pw) => pw.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'uppercase',
    label: 'At least one uppercase letter (A–Z)',
    test: (pw) => /[A-Z]/.test(pw),
  },
  {
    id: 'lowercase',
    label: 'At least one lowercase letter (a–z)',
    test: (pw) => /[a-z]/.test(pw),
  },
  {
    id: 'number',
    label: 'At least one number (0–9)',
    test: (pw) => /[0-9]/.test(pw),
  },
  {
    id: 'special',
    label: 'At least one special character (e.g., !@#$%)',
    test: (pw) => /[^A-Za-z0-9\s]/.test(pw),
  },
];

/**
 * Evaluates password policy compliance and visual strength level.
 */
export function evaluatePasswordStrength(password) {
  const value = typeof password === 'string' ? password : '';
  const checks = PASSWORD_POLICY_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    met: rule.test(value),
  }));

  const passedCount = checks.filter((item) => item.met).length;
  const allChecksPassed = passedCount === PASSWORD_POLICY_RULES.length;

  if (!value) {
    return {
      score: 0,
      level: 'none',
      label: 'Enter a password',
      percent: 0,
      checks,
      allChecksPassed: false,
    };
  }

  if (passedCount <= 2) {
    return {
      score: 1,
      level: 'weak',
      label: 'Weak',
      percent: 25,
      checks,
      allChecksPassed: false,
    };
  }

  if (passedCount <= 4) {
    return {
      score: 2,
      level: 'fair',
      label: 'Fair',
      percent: 55,
      checks,
      allChecksPassed: false,
    };
  }

  if (value.length >= 12) {
    return {
      score: 4,
      level: 'very-strong',
      label: 'Very Strong',
      percent: 100,
      checks,
      allChecksPassed: true,
    };
  }

  return {
    score: 3,
    level: 'strong',
    label: 'Strong',
    percent: 80,
    checks,
    allChecksPassed: true,
  };
}

/**
 * Validates new password complexity rules and confirmation matching.
 */
export function validatePasswordResetInput({ newPassword, confirmPassword }) {
  const pw = typeof newPassword === 'string' ? newPassword : '';
  const confirm = typeof confirmPassword === 'string' ? confirmPassword : '';
  const fieldErrors = {};

  if (!pw) {
    fieldErrors.newPassword = 'Please enter a new password.';
  } else {
    const failed = [];
    if (pw.length < PASSWORD_MIN_LENGTH) failed.push('at least 8 characters');
    if (!/[A-Z]/.test(pw)) failed.push('one uppercase letter');
    if (!/[a-z]/.test(pw)) failed.push('one lowercase letter');
    if (!/[0-9]/.test(pw)) failed.push('one number');
    if (!/[^A-Za-z0-9\s]/.test(pw)) failed.push('one special character');

    if (failed.length > 0) {
      fieldErrors.newPassword = `New password must include ${failed.join(', ')}.`;
    }
  }

  if (!confirm) {
    fieldErrors.confirmPassword = 'Please confirm your new password.';
  } else if (pw !== confirm) {
    fieldErrors.confirmPassword = 'Confirm New Password does not match New Password.';
  }

  const ok = Object.keys(fieldErrors).length === 0;
  return {
    ok,
    fieldErrors,
    firstError: fieldErrors.newPassword || fieldErrors.confirmPassword || '',
  };
}

/**
 * Pure-JS SHA-256 fallback (RFC 6234) when Web Crypto subtle.digest is unavailable
 * (e.g., plain HTTP non-localhost preview).
 */
function sha256FallbackHex(input) {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (n, x) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256Hex(text) {
  const value = String(text ?? '');
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.subtle && typeof cryptoApi.subtle.digest === 'function') {
    const encoded = new TextEncoder().encode(value);
    const buffer = await cryptoApi.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256FallbackHex(value);
}

export function generateRandomHex(byteLength = 16) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const bytes = new Uint8Array(byteLength);
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Frontend-demo-only salted digest helper.
 * Production deployments MUST perform password hashing (Argon2id/bcrypt) server-side.
 */
export async function createSaltedPasswordDigest(secret, explicitSaltHex = null) {
  const salt = explicitSaltHex || generateRandomHex(16);
  const hashHex = await sha256Hex(`${salt}:${String(secret ?? '')}`);
  return `sha256$${salt}$${hashHex}`;
}

export async function verifySaltedPasswordDigest(secret, storedDigest) {
  if (typeof storedDigest !== 'string') return false;
  const parts = storedDigest.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualHex = await sha256Hex(`${salt}:${String(secret ?? '')}`);
  if (actualHex.length !== expectedHex.length) return false;

  let diff = 0;
  for (let i = 0; i < actualHex.length; i += 1) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

export function readPasswordOverrides(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return {};
  try {
    const raw = storage.getItem(PASSWORD_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

export function writePasswordOverride({
  accountId,
  digest,
  storage = globalThis.localStorage,
}) {
  if (!accountId || !digest || !storage || typeof storage.setItem !== 'function') {
    return false;
  }
  try {
    const existing = readPasswordOverrides(storage);
    const updated = {
      ...existing,
      [accountId]: digest,
    };
    storage.setItem(PASSWORD_OVERRIDES_STORAGE_KEY, JSON.stringify(updated));
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates candidatePassword against either an account's reset override digest
 * or the baseline demo account password when not yet overridden.
 */
export async function verifyAccountPassword({
  account,
  candidatePassword,
  overrides = {},
}) {
  if (!account || typeof candidatePassword !== 'string') return false;
  const overrideEntry = overrides?.[account.id];

  if (typeof overrideEntry === 'string' && overrideEntry.startsWith('sha256$')) {
    return verifySaltedPasswordDigest(candidatePassword, overrideEntry);
  }

  return account.password === candidatePassword;
}

/**
 * Reads custom user accounts created through Faculty Directory.
 */
export function readCustomUsers(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(CUSTOM_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeCustomUsers({ users, storage = globalThis.localStorage }) {
  if (!Array.isArray(users) || !storage || typeof storage.setItem !== 'function') {
    return false;
  }
  try {
    storage.setItem(CUSTOM_USERS_STORAGE_KEY, JSON.stringify(users));
    return true;
  } catch {
    return false;
  }
}

export function removePasswordOverride({
  accountId,
  storage = globalThis.localStorage,
}) {
  if (!accountId || !storage || typeof storage.setItem !== 'function') {
    return false;
  }
  try {
    const existing = readPasswordOverrides(storage);
    if (!(accountId in existing)) return true;
    const updated = { ...existing };
    delete updated[accountId];
    storage.setItem(PASSWORD_OVERRIDES_STORAGE_KEY, JSON.stringify(updated));
    return true;
  } catch {
    return false;
  }
}

export function readDeletedAccounts(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(DELETED_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeDeletedAccounts({ entries, storage = globalThis.localStorage }) {
  if (!Array.isArray(entries) || !storage || typeof storage.setItem !== 'function') {
    return false;
  }
  try {
    storage.setItem(DELETED_USERS_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the canonical Auth account ID corresponding to a FacultyDirectory record.
 */
export function resolveDirectoryAccountId(member) {
  if (!member) return '';
  if (member.authAccountId) return member.authAccountId;
  if (member.employeeId === '1382') return 'usr-hod-1382';
  if (member.employeeId === 'MIC-PRI-001') return 'usr-pri-001';
  if (member.employeeId && !member.hasMissingEmployeeId) {
    return `usr-cse-${member.employeeId}`;
  }
  return member.id || '';
}

/**
 * Creates an in-memory single-use authorization token after OTP verification.
 */
export function createResetAuthorizationGrant({
  email,
  maskedEmail,
  nowMs = Date.now(),
}) {
  return {
    token: generateRandomHex(16),
    email: String(email || '').trim(),
    maskedEmail: String(maskedEmail || '').trim(),
    createdAt: nowMs,
    used: false,
  };
}
