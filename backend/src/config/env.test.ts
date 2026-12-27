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

describe('envSchema dual-database provider guards', () => {
  it('requires DATABASE_URL when DB_PROVIDER defaults to or is postgres', () => {
    const missing = envSchema.safeParse({});
    expect(missing.success).toBe(false);

    const valid = envSchema.safeParse({
      DB_PROVIDER: 'postgres',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/intelli_leave',
    });
    expect(valid.success).toBe(true);
  });

  it('requires MONGODB_URI and not DATABASE_URL when DB_PROVIDER is mongodb', () => {
    const missingUri = envSchema.safeParse({ DB_PROVIDER: 'mongodb' });
    expect(missingUri.success).toBe(false);

    const validMongo = envSchema.safeParse({
      DB_PROVIDER: 'mongodb',
      MONGODB_URI: 'mongodb://127.0.0.1:27017',
    });
    expect(validMongo.success).toBe(true);
    if (validMongo.success) {
      expect(validMongo.data.MONGODB_DB_NAME).toBe('intelli_leave');
    }
  });
});

describe('envSchema LLM_BASE_URL guards', () => {
  const baseFor = (nodeEnv: 'development' | 'test' | 'production') => ({
    NODE_ENV: nodeEnv,
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    ...(nodeEnv === 'production'
      ? {
          JWT_ACCESS_SECRET: 'a'.repeat(64),
          JWT_REFRESH_SECRET: 'b'.repeat(64),
        }
      : {}),
  });

  it.each([
    { nodeEnv: 'development' as const, url: 'http://api.openai.com/v1' },
    { nodeEnv: 'production' as const, url: 'http://api.openai.com/v1' },
    { nodeEnv: 'production' as const, url: 'http://localhost:11434/v1' },
    { nodeEnv: 'development' as const, url: 'not-a-url' },
    { nodeEnv: 'development' as const, url: 'file:///etc/passwd' },
  ])('rejects disallowed LLM_BASE_URL ($url) in $nodeEnv', ({ nodeEnv, url }) => {
    const parsed = envSchema.safeParse({
      ...baseFor(nodeEnv),
      LLM_BASE_URL: url,
    });
    expect(parsed.success).toBe(false);
  });

  it.each([
    { nodeEnv: 'development' as const, url: 'http://localhost:11434/v1' },
    { nodeEnv: 'test' as const, url: 'http://localhost:11434/v1' },
    { nodeEnv: 'development' as const, url: 'http://127.0.0.1:11434/v1' },
    { nodeEnv: 'test' as const, url: 'http://127.0.0.1:11434/v1' },
    { nodeEnv: 'development' as const, url: 'http://[::1]:11434/v1' },
    { nodeEnv: 'test' as const, url: 'http://[::1]:11434/v1' },
    { nodeEnv: 'production' as const, url: 'https://api.openai.com/v1' },
  ])('accepts valid LLM_BASE_URL ($url) in $nodeEnv', ({ nodeEnv, url }) => {
    const parsed = envSchema.safeParse({
      ...baseFor(nodeEnv),
      LLM_BASE_URL: url,
    });
    expect(parsed.success).toBe(true);
  });
});
