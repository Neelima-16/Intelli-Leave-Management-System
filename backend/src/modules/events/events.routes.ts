import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { shouldDeliverEvent, subscribeWorkspaceEvents } from './events.hub.js';

export const eventsRouter = Router();

// GET /api/v1/events (Server-Sent Events stream)
eventsRouter.get('/', requireAuth, (req: AuthenticatedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  if (req.destroyed || res.destroyed || res.writableEnded) return;

  const safeWrite = (chunk: string) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(chunk);
  };

  safeWrite(': connected\n\n');

  const caller = req.user!;
  const unsubscribe = subscribeWorkspaceEvents((evt) => {
    if (!shouldDeliverEvent(evt, caller)) return;
    safeWrite(`event: ${evt.type}\ndata: ${JSON.stringify(evt.payload)}\n\n`);
  });

  const heartbeat = setInterval(() => {
    safeWrite(': ping\n\n');
  }, 25_000);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    unsubscribe();
    if (!res.writableEnded && !res.destroyed) res.end();
  };

  req.on('close', cleanup);
  res.on('error', cleanup);
});
