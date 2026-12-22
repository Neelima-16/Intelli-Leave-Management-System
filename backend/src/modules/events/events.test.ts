import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { emitWorkspaceEvent } from './events.hub.js';

describe('GET /api/v1/events (SSE)', () => {
  const app = createApp();
  let server: http.Server;
  let port = 0;
  let facultyToken = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '2159', password: 'CSE@2159' });
    facultyToken = login.body.accessToken;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.refreshToken.deleteMany({ where: { userId: 'usr-cse-2159' } });
    await prisma.$disconnect();
  });

  it('rejects unauthenticated stream requests', async () => {
    const res = await request(app).get('/api/v1/events');
    expect(res.status).toBe(401);
  });

  it('streams SSE events when authenticated via ?token= query param', async () => {
    const received = await new Promise<{ contentType: string; chunk: string }>((resolve, reject) => {
      const req = http.get(
        `http://127.0.0.1:${port}/api/v1/events?token=${encodeURIComponent(facultyToken)}`,
        (res) => {
          const contentType = String(res.headers['content-type'] || '');
          let buffer = '';
          res.on('data', (d: Buffer) => {
            buffer += d.toString('utf8');
            if (buffer.includes('event: leave.updated') && buffer.includes('LV-SSE-TEST')) {
              req.destroy();
              resolve({ contentType, chunk: buffer });
            }
          });
          setTimeout(() => {
            emitWorkspaceEvent('leave.updated', { leaveApplicationId: 'LV-SSE-TEST' });
          }, 50);
        }
      );
      req.on('error', reject);
      setTimeout(() => {
        req.destroy();
        reject(new Error('SSE event timeout'));
      }, 2000);
    });

    expect(received.contentType).toContain('text/event-stream');
    expect(received.chunk).toContain('event: leave.updated');
    expect(received.chunk).toContain('"leaveApplicationId":"LV-SSE-TEST"');
  });
});
