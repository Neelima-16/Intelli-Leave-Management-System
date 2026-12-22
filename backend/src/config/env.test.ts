import { describe, expect, it } from 'vitest';
import { envSchema } from './env.js';

describe('envSchema production JWT guards', () => {
  it('rejects dev default or short JWT secrets in production', () => {
    const devFallback = envSchema.safeParse({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    });
    expect(devFallback.success).toBe(false);

    const shortSecrets = envSchema.safeParse({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_ACCESS_SECRET: 'too-short-secret-1234',
      JWT_REFRESH_SECRET: 'too-short-secret-5678',
    });
    expect(shortSecrets.success).toBe(false);
  });

  it('accepts strong 32+ char JWT secrets in production', () => {
    const valid = envSchema.safeParse({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_ACCESS_SECRET: 'a'.repeat(64),
      JWT_REFRESH_SECRET: 'b'.repeat(64),
    });
    expect(valid.success).toBe(true);
  });
});
