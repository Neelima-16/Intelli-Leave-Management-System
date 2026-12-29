import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const skipInTest = () => env.NODE_ENV === 'test';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    code: 'RATE_LIMITED',
    message: 'Too many authentication attempts. Please try again later.',
    details: null,
  },
});

export const supportRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    code: 'RATE_LIMITED',
    message: 'Too many support inquiries submitted. Please try again later.',
    details: null,
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: {
    code: 'RATE_LIMITED',
    message: 'Too many AI assistant requests. Please try again later.',
    details: null,
  },
});
