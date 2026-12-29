import { EventEmitter } from 'node:events';
import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket, type WebSocketServer } from 'ws';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { emitWorkspaceEvent, shouldDeliverEvent } from './events.hub.js';
import { eventsRouter } from './events.routes.js';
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

  function createSseMockPair(
    token: string,
    flags: { writableEnded?: boolean; destroyed?: boolean } = {}
  ) {
    const req = Object.assign(new EventEmitter(), {
      method: 'GET',
      url: '/',
      path: '/',
      baseUrl: '/api/v1/events',
      headers: { authorization: `Bearer ${token}` },
      query: {},
      socket: {},
      user: undefined as unknown,
    });
    const res = Object.assign(new EventEmitter(), {
      writableEnded: flags.writableEnded ?? false,
      destroyed: flags.destroyed ?? false,
      setHeader: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn(() => true),
      end: vi.fn(() => {
        res.writableEnded = true;
      }),
    });
    return { req, res };
  }

  it.each([
    { label: 'writableEnded=true', flags: { writableEnded: true } },
    { label: 'destroyed=true', flags: { destroyed: true } },
  ])(
    'skips SSE subscription and writes when response is already closed ($label)',
    async ({ flags }) => {
      const setIntSpy = vi.spyOn(globalThis, 'setInterval');
      const clearIntSpy = vi.spyOn(globalThis, 'clearInterval');
      const { req, res } = createSseMockPair(facultyToken, flags);

      try {
        eventsRouter(req as never, res as never, (err) => {
          if (err) throw err;
        });

        await vi.waitFor(() => expect(req.user).toBeDefined());
        await new Promise((r) => setTimeout(r, 20));

        expect(res.write).not.toHaveBeenCalled();

        // If an interval was created, it must have been cleared immediately
        for (const result of setIntSpy.mock.results) {
          if (result.type === 'return') {
            expect(clearIntSpy).toHaveBeenCalledWith(result.value);
          }
        }

        // Even if flags flip back, no listener should have been left subscribed
        res.writableEnded = false;
        res.destroyed = false;
        emitWorkspaceEvent('leave.updated', {
          leaveApplicationId: 'LV-SKIP-SUB',
          department: 'Computer Science and Engineering',
        });
        expect(res.write).not.toHaveBeenCalled();
      } finally {
        for (const result of setIntSpy.mock.results) {
          if (result.type === 'return') {
            clearInterval(result.value as ReturnType<typeof setInterval>);
          }
        }
        setIntSpy.mockRestore();
        clearIntSpy.mockRestore();
      }
    }
  );

  it('cleans up subscription and heartbeat when res emits error', async () => {
    const setIntSpy = vi.spyOn(globalThis, 'setInterval');
    const clearIntSpy = vi.spyOn(globalThis, 'clearInterval');
    const { req, res } = createSseMockPair(facultyToken);

    try {
      eventsRouter(req as never, res as never, (err) => {
        if (err) throw err;
      });

      await vi.waitFor(() => expect(res.write).toHaveBeenCalledWith(': connected\n\n'));
      const timerResult = setIntSpy.mock.results[0];
      expect(timerResult?.type).toBe('return');
      const timerHandle = timerResult.value;

      res.emit('error', new Error('EPIPE'));

      expect(clearIntSpy).toHaveBeenCalledWith(timerHandle);
      const writesAfterError = res.write.mock.calls.length;
      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: 'LV-AFTER-ERR',
        department: 'Computer Science and Engineering',
      });
      expect(res.write).toHaveBeenCalledTimes(writesAfterError);
    } finally {
      for (const result of setIntSpy.mock.results) {
        if (result.type === 'return') {
          clearInterval(result.value as ReturnType<typeof setInterval>);
        }
      }
      setIntSpy.mockRestore();
      clearIntSpy.mockRestore();
    }
  });

  it('guards event and heartbeat res.write after writableEnded/destroyed and cleans up on close', async () => {
    const setIntSpy = vi.spyOn(globalThis, 'setInterval');
    const clearIntSpy = vi.spyOn(globalThis, 'clearInterval');
    const { req, res } = createSseMockPair(facultyToken);

    try {
      eventsRouter(req as never, res as never, (err) => {
        if (err) throw err;
      });

      await vi.waitFor(() => expect(res.write).toHaveBeenCalledWith(': connected\n\n'));
      const heartbeatFn = setIntSpy.mock.calls[0]?.[0] as (() => void) | undefined;
      const timerHandle = setIntSpy.mock.results[0]?.value;
      expect(typeof heartbeatFn).toBe('function');

      const countBeforeEnd = res.write.mock.calls.length;
      res.writableEnded = true;

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: 'LV-AFTER-END',
        department: 'Computer Science and Engineering',
      });
      heartbeatFn?.();
      expect(res.write).toHaveBeenCalledTimes(countBeforeEnd);

      res.writableEnded = false;
      res.destroyed = true;
      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: 'LV-AFTER-DESTROY',
        department: 'Computer Science and Engineering',
      });
      heartbeatFn?.();
      expect(res.write).toHaveBeenCalledTimes(countBeforeEnd);

      req.emit('close');
      expect(clearIntSpy).toHaveBeenCalledWith(timerHandle);

      res.destroyed = false;
      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: 'LV-AFTER-CLOSE',
        department: 'Computer Science and Engineering',
      });
      expect(res.write).toHaveBeenCalledTimes(countBeforeEnd);
    } finally {
      for (const result of setIntSpy.mock.results) {
        if (result.type === 'return') {
          clearInterval(result.value as ReturnType<typeof setInterval>);
        }
      }
      setIntSpy.mockRestore();
      clearIntSpy.mockRestore();
    }
  });

  it('handles early HTTP client disconnect without crashing subsequent broadcasts', async () => {
    await new Promise<void>((resolve, reject) => {
      const req = http.get(
        `http://127.0.0.1:${port}/api/v1/events?token=${encodeURIComponent(facultyToken)}`,
        (res) => {
          res.once('data', () => {
            req.destroy();
            resolve();
          });
        }
      );
      req.on('error', () => {
        // Expected on abrupt destroy
      });
      setTimeout(() => {
        req.destroy();
        reject(new Error('SSE early disconnect timeout'));
      }, 2000);
    });

    await new Promise((r) => setTimeout(r, 50));
    emitWorkspaceEvent('leave.updated', {
      leaveApplicationId: 'LV-EARLY-DISCONNECT',
      department: 'Computer Science and Engineering',
    });

    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
  });

  it('rejects WebSocket upgrade from disallowed Origin header', async () => {
    const failed = await new Promise<boolean>((resolve) => {
      const ws = new WebSocket(
        `ws://127.0.0.1:${port}${WS_PATH}?token=${encodeURIComponent(facultyToken)}`,
        { headers: { origin: 'https://evil.example' } }
      );
      ws.on('open', () => {
        ws.close();
        resolve(false);
      });
      ws.on('error', () => resolve(true));
    });
    expect(failed).toBe(true);
  });
});
