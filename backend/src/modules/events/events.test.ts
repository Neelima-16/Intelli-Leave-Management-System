import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket, type WebSocketServer } from 'ws';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { emitWorkspaceEvent, shouldDeliverEvent } from './events.hub.js';
import { attachWebSocketServer, WS_PATH } from './events.ws.js';

describe('GET /api/v1/events (SSE & WebSocket)', () => {
  const app = createApp();
  let server: http.Server;
  let wss: WebSocketServer;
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
    wss = attachWebSocketServer(server);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '2159', password: 'CSE@2159' });
    facultyToken = login.body.accessToken;
  });

  afterAll(async () => {
    wss.close();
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

  it('filters delivered events by recipientId and department (Principal receives all)', () => {
    const pri = { employeeId: 'MIC-PRI-001', department: null, roles: ['Principal'] };
    const cseA = { employeeId: '2159', department: 'CSE', roles: ['Faculty'] };
    const cseB = { employeeId: '2018', department: 'CSE', roles: ['Faculty'] };
    const ece = { employeeId: '3001', department: 'ECE', roles: ['Faculty'] };

    const scopedNotif = { type: 'notification.created' as const, payload: { recipientId: '2159' } };
    expect(shouldDeliverEvent(scopedNotif, pri)).toBe(true);
    expect(shouldDeliverEvent(scopedNotif, cseA)).toBe(true);
    expect(shouldDeliverEvent(scopedNotif, cseB)).toBe(false);
    expect(shouldDeliverEvent(scopedNotif, ece)).toBe(false);

    const scopedDept = { type: 'leave.updated' as const, payload: { department: 'CSE' } };
    expect(shouldDeliverEvent(scopedDept, pri)).toBe(true);
    expect(shouldDeliverEvent(scopedDept, cseA)).toBe(true);
    expect(shouldDeliverEvent(scopedDept, ece)).toBe(false);

    const globalEvt = { type: 'sync.required' as const, payload: {} };
    expect(shouldDeliverEvent(globalEvt, pri)).toBe(true);
    expect(shouldDeliverEvent(globalEvt, ece)).toBe(true);
  });

  it('closes unauthenticated WebSocket with 4401 and delivers scoped JSON events', async () => {
    const closeCode = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}${WS_PATH}`);
      ws.on('close', (code) => resolve(code));
      ws.on('error', reject);
    });
    expect(closeCode).toBe(4401);

    const received = await new Promise<{ type: string; data: Record<string, unknown> }>(
      (resolve, reject) => {
        const ws = new WebSocket(
          `ws://127.0.0.1:${port}${WS_PATH}?token=${encodeURIComponent(facultyToken)}`
        );
        const timer = setTimeout(() => {
          ws.close();
          reject(new Error('WS event timeout'));
        }, 2000);
        ws.on('open', () => {
          // Cross-dept event must be filtered out; matching event arrives next
          setTimeout(() => {
            emitWorkspaceEvent('leave.updated', {
              leaveApplicationId: 'LV-OTHER-DEPT',
              department: 'Other Department',
            });
            emitWorkspaceEvent('leave.updated', {
              leaveApplicationId: 'LV-WS-TEST',
              department: 'Computer Science and Engineering',
            });
          }, 50);
        });
        ws.on('message', (raw) => {
          clearTimeout(timer);
          ws.close();
          resolve(JSON.parse(raw.toString('utf8')));
        });
        ws.on('error', reject);
      }
    );

    expect(received.type).toBe('leave.updated');
    expect(received.data.leaveApplicationId).toBe('LV-WS-TEST');
  });
});
