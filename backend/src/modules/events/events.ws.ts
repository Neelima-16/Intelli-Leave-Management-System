import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { toUserSession, verifyAccessToken } from '../auth/auth.utils.js';
import { shouldDeliverEvent, subscribeWorkspaceEvents } from './events.hub.js';

export const WS_PATH = '/api/v1/events/ws';
const MAX_WS_PAYLOAD = 64 * 1024;

export function attachWebSocketServer(server: http.Server): WebSocketServer {
  const allowedOrigins = new Set(env.CLIENT_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean));
  const wss = new WebSocketServer({
    server,
    path: WS_PATH,
    maxPayload: MAX_WS_PAYLOAD,
    verifyClient: ({ origin }: { origin?: string }) => !origin || allowedOrigins.has(origin),
  });

  wss.on('connection', async (socket, req) => {
    let closed = false;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let unsubscribe: (() => void) | null = null;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      if (unsubscribe) unsubscribe();
      unsubscribe = null;
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);

    try {
      const url = new URL(req.url || WS_PATH, 'http://localhost');
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : url.searchParams.get('token') || '';

      if (!token) {
        socket.close(4401, 'Unauthorized');
        return;
      }

      const payload = verifyAccessToken(token);
      const user = await prisma.user.findUnique({ where: { id: payload.sub } });
      if (closed || socket.readyState !== WebSocket.OPEN) {
        cleanup();
        return;
      }
      if (!user || user.deletedAt || user.accountStatus !== 'Active') {
        socket.close(4401, 'Unauthorized');
        return;
      }

      const session = toUserSession(user);

      unsubscribe = subscribeWorkspaceEvents((evt) => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (!shouldDeliverEvent(evt, session)) return;
        socket.send(JSON.stringify({ type: evt.type, data: evt.payload }));
      });

      heartbeat = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.ping();
        }
      }, 25_000);
    } catch {
      cleanup();
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        socket.close(4401, 'Unauthorized');
      }
    }
  });

  return wss;
}
