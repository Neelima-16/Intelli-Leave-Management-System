import 'dotenv/config';
import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(8080),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
    JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production'),
    JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production'),
    LLM_PROVIDER: z.enum(['none', 'openai', 'nim', 'gemini']).default('none'),
    LLM_API_KEY: z.string().optional().default(''),
    LLM_BASE_URL: z.string().optional().default(''),
    LLM_MODEL: z.string().optional().default(''),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z
      .union([z.boolean(), z.string()])
      .optional()
      .default(false)
      .transform((v) => v === true || v === 'true'),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().optional().default('Intelli Leave <noreply@mictech.edu.in>'),
    UPLOADS_DIR: z.string().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'production') return;
    if (data.JWT_ACCESS_SECRET.length < 32 || data.JWT_ACCESS_SECRET.startsWith('dev-')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET must be a strong secret (>=32 chars) in production.',
      });
    }
    if (data.JWT_REFRESH_SECRET.length < 32 || data.JWT_REFRESH_SECRET.startsWith('dev-')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be a strong secret (>=32 chars) in production.',
      });
    }
  });

export const env = envSchema.parse(process.env);
