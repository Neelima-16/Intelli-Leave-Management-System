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

  res.write(': connected\n\n');

  const caller = req.user!;
  const unsubscribe = subscribeWorkspaceEvents((evt) => {
    if (!shouldDeliverEvent(evt, caller)) return;
    res.write(`event: ${evt.type}\ndata: ${JSON.stringify(evt.payload)}\n\n`);
  });

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
    res.end();
  });
});
