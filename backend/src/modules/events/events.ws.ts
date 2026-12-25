import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { prisma } from '../../lib/prisma.js';
import { toUserSession, verifyAccessToken } from '../auth/auth.utils.js';
import { shouldDeliverEvent, subscribeWorkspaceEvents } from './events.hub.js';

export const WS_PATH = '/api/v1/events/ws';

export function attachWebSocketServer(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: WS_PATH });

  wss.on('connection', async (socket, req) => {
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
      if (!user || user.deletedAt || user.accountStatus !== 'Active') {
        socket.close(4401, 'Unauthorized');
        return;
      }

      const session = toUserSession(user);

      const unsubscribe = subscribeWorkspaceEvents((evt) => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (!shouldDeliverEvent(evt, session)) return;
        socket.send(JSON.stringify({ type: evt.type, data: evt.payload }));
      });

      const heartbeat = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.ping();
        }
      }, 25_000);

      socket.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    } catch {
      socket.close(4401, 'Unauthorized');
    }
  });

  return wss;
}
