import { Router } from 'express';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { isPrincipal } from '../directory/directory.routes.js';

export const notificationRouter = Router();

// GET /api/v1/notifications
notificationRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const requestedRecipient =
      typeof req.query.recipientId === 'string' && req.query.recipientId.trim()
        ? req.query.recipientId.trim()
        : undefined;

    if (
      requestedRecipient &&
      requestedRecipient !== caller.employeeId &&
      !isPrincipal(caller)
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot view notifications for another user.');
    }

    const recipientId = requestedRecipient ?? caller.employeeId;
    const rows = await prisma.notification.findMany({
      where: { recipientId },
      orderBy: { timestamp: 'desc' },
    });

    res.status(200).json(rows);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/notifications/:notificationId/read
notificationRouter.patch(
  '/:notificationId/read',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const notificationId = String(req.params.notificationId);

      const existing = await prisma.notification.findUnique({ where: { id: notificationId } });
      if (!existing) {
        throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
      }
      if (existing.recipientId !== caller.employeeId && !isPrincipal(caller)) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot update another user notification.');
      }

      const updated = await prisma.notification.update({
        where: { id: notificationId },
        data: { read: true },
      });

      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/notifications/read-all
notificationRouter.post(
  '/read-all',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const result = await prisma.notification.updateMany({
        where: { recipientId: caller.employeeId, read: false },
        data: { read: true },
      });

      res.status(200).json({ updatedCount: result.count });
    } catch (err) {
      next(err);
    }
  }
);
