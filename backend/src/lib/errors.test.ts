import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { errorHandler } from './errors.js';

describe('errorHandler', () => {
  it('returns 400 INVALID_JSON on malformed JSON request body', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
      details: null,
    });
  });

  it('logs unexpected errors and returns 500 INTERNAL_ERROR', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('boom');
    const app = express();
    app.get('/boom', () => {
      throw boom;
    });
    app.use(errorHandler);

    try {
      const res = await request(app).get('/boom');
      expect(res.status).toBe(500);
      expect(res.body.code).toBe('INTERNAL_ERROR');
      expect(spy).toHaveBeenCalledWith(boom);
    } finally {
      spy.mockRestore();
    }
  });
});
