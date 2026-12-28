import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { verifyCsrf } from './middleware/auth.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { coverRouter } from './modules/covers/cover.routes.js';
import { directoryRouter } from './modules/directory/directory.routes.js';
import { eventsRouter } from './modules/events/events.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { leaveRouter } from './modules/leaves/leave.routes.js';
import { notificationRouter } from './modules/notifications/notification.routes.js';
import { aiRouter, supportRouter } from './modules/support/support.routes.js';
import { timetableRouter } from './modules/timetable/timetable.routes.js';
import { workspaceRouter } from './modules/workspace/workspace.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(verifyCsrf);

  const api = Router();
  api.get('/', (_req, res) => {
    res.status(200).json({
      service: 'Intelli-Leave API',
      version: 'v1',
      status: 'ok',
      health: '/api/v1/health',
    });
  });
  api.use('/health', healthRouter);
  api.use('/auth', authRouter);
  api.use('/directory', directoryRouter);
  api.use('/timetable', timetableRouter);
  api.use('/leaves', leaveRouter);
  api.use('/covers', coverRouter);
  api.use('/workspace', workspaceRouter);
  api.use('/notifications', notificationRouter);
  api.use('/events', eventsRouter);
  api.use('/support', supportRouter);
  api.use('/ai', aiRouter);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
