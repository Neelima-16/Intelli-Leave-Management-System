import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { buildCoverUpdateEmail, notifyUsersByEmail } from '../auth/mailer.js';
import { isHodOnly, isPrincipal } from '../directory/directory.routes.js';
import { emitWorkspaceEvent } from '../events/events.hub.js';
import { inferYearAndSemester } from '../timetable/timetable.helpers.js';
import {
  findSubstituteConflicts,
  getSubstituteRecommendations,
  verifyApplicationCoverIntegrity,
} from './cover.service.js';

export const coverRouter = Router();

const createCoverRequestSchema = z.object({
  leaveApplicationId: z.string().trim().min(1),
  classSlotId: z.string().trim().min(1),
  substituteId: z.string().trim().min(1),
});

const respondCoverSchema = z.object({
  decision: z.enum(['Accepted', 'Declined']),
});

// GET /api/v1/covers/recommendations
coverRouter.get('/recommendations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    if (!caller.department) {
      res.status(200).json([]);
      return;
    }

    const leaveDate = String(req.query.leaveDate || '').trim();
    const startTime = String(req.query.startTime || '').trim();
    const endTime = String(req.query.endTime || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(leaveDate) || !startTime || !endTime) {
      throw new AppError(
        400,
        'VALIDATION_FAILED',
        'Valid YYYY-MM-DD leaveDate, startTime, and endTime query parameters are required.'
      );
    }

    const recs = await getSubstituteRecommendations({
      requesterId: caller.employeeId,
      department: caller.department,
      leaveDate,
      startTime,
      endTime,
      section: typeof req.query.section === 'string' ? req.query.section : undefined,
      subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
      semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
    });

    res.status(200).json(recs);
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/covers/requests
coverRouter.post('/requests', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const body = createCoverRequestSchema.parse(req.body);

    const app = await prisma.leaveApplication.findUnique({
      where: { id: body.leaveApplicationId },
      include: { affectedSlots: true },
    });
    if (!app) {
      throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
    }
    if (app.facultyId !== caller.employeeId) {
      throw new AppError(403, 'FORBIDDEN', 'Only the applicant can request class cover.');
    }
    if (!['Draft', 'Returned for Modification'].includes(app.approvalStatus)) {
      throw new AppError(
        409,
        'INVALID_STATUS',
        'Cannot request class cover for a leave application that is no longer editable.'
      );
    }
    if (body.substituteId === caller.employeeId) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Cannot request cover from yourself.');
    }

    const slot = app.affectedSlots.find(
      (s) => s.id === body.classSlotId || s.id === `${app.id}::${body.classSlotId}`
    );
    if (!slot) {
      throw new AppError(404, 'SLOT_NOT_FOUND', 'Affected class slot not found.');
    }

    const substitute = await prisma.facultyDirectory.findFirst({
      where: {
        employeeId: body.substituteId,
        deletedAt: null,
        hasMissingEmployeeId: false,
        accountStatus: 'Active',
      },
    });
    if (!substitute || substitute.department !== app.department) {
      throw new AppError(
        400,
        'INVALID_SUBSTITUTE',
        'Substitute must be an active faculty member in the same department.'
      );
    }

    const existingAssignment = await prisma.coverAssignment.findFirst({
      where: {
        leaveApplicationId: app.id,
        classSlotId: slot.id,
      },
    });
    if (existingAssignment) {
      throw new AppError(
        409,
        'SLOT_ALREADY_COVERED',
        'This class slot already has an accepted substitute cover.'
      );
    }

    const conflicts = await findSubstituteConflicts({
      substituteId: body.substituteId,
      leaveDate: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      semester: slot.semester ?? inferYearAndSemester(slot.className, slot).semester,
      excludeLeaveApplicationId: app.id,
    });
    if (conflicts.length > 0) {
      throw new AppError(409, 'SUBSTITUTE_CLASH', conflicts[0], { conflicts });
    }

    const duplicate = await prisma.coverRequest.findFirst({
      where: {
        leaveApplicationId: app.id,
        classSlotId: slot.id,
        substituteId: body.substituteId,
        status: { in: ['Pending', 'Accepted'] },
      },
    });
    if (duplicate) {
      throw new AppError(
        409,
        'DUPLICATE_COVER_REQUEST',
        'An active cover request already exists for this slot and substitute.'
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.coverRequest.create({
        data: {
          id: `CR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          leaveApplicationId: app.id,
          classSlotId: slot.id,
          leaveDate: slot.date,
          period: slot.period,
          startTime: slot.startTime,
          endTime: slot.endTime,
          className: slot.className,
          subject: slot.subject,
          department: app.department,
          requesterId: caller.employeeId,
          requesterName: caller.name,
          substituteId: body.substituteId,
          substituteName: substitute.name,
          status: 'Pending',
        },
      });
      await tx.notification.create({
        data: {
          id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          recipientId: body.substituteId,
          type: 'Cover request received',
          title: `Incoming Class Cover Request from ${caller.name}`,
          message: `Requested cover for ${slot.subject} (${slot.className}) on ${slot.date} (${slot.startTime}–${slot.endTime}).`,
        },
      });
      return reqRow;
    });

    emitWorkspaceEvent('cover.updated', {
      leaveApplicationId: app.id,
      requestId: created.id,
      department: app.department,
    });
    emitWorkspaceEvent('notification.created', { recipientId: body.substituteId, leaveApplicationId: app.id });
    void notifyUsersByEmail(
      [body.substituteId],
      buildCoverUpdateEmail({
        requesterName: caller.name,
        substituteName: created.substituteName,
        subject: created.subject,
        className: created.className,
        leaveDate: created.leaveDate,
        timeRange: `${created.startTime}–${created.endTime}`,
        status: 'Requested',
      })
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/covers/requests/:requestId/respond
coverRouter.post(
  '/requests/:requestId/respond',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const requestId = String(req.params.requestId);
      const { decision } = respondCoverSchema.parse(req.body);

      const coverReq = await prisma.coverRequest.findUnique({ where: { id: requestId } });
      if (!coverReq) {
        throw new AppError(404, 'COVER_REQUEST_NOT_FOUND', 'Cover request not found.');
      }
      if (coverReq.substituteId !== caller.employeeId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the requested substitute can respond.');
      }
      if (coverReq.status !== 'Pending') {
        throw new AppError(409, 'INVALID_STATUS', 'Cover request is no longer pending.');
      }

      const now = new Date();
      if (decision === 'Accepted') {
        const slot = await prisma.affectedSlot.findUnique({ where: { id: coverReq.classSlotId } });
        const conflicts = await findSubstituteConflicts({
          substituteId: caller.employeeId,
          leaveDate: coverReq.leaveDate,
          startTime: coverReq.startTime,
          endTime: coverReq.endTime,
          semester:
            slot?.semester ?? inferYearAndSemester(coverReq.className, slot ?? {}).semester,
          excludeLeaveApplicationId: coverReq.leaveApplicationId,
        });
        if (conflicts.length > 0) {
          throw new AppError(409, 'SUBSTITUTE_CLASH', conflicts[0], { conflicts });
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (decision === 'Accepted') {
          const parentLeave = await tx.leaveApplication.findUnique({
            where: { id: coverReq.leaveApplicationId },
            select: { approvalStatus: true },
          });
          if (
            !parentLeave ||
            !['Draft', 'Returned for Modification'].includes(parentLeave.approvalStatus)
          ) {
            throw new AppError(
              409,
              'INVALID_STATUS',
              'Cannot accept cover for a leave application that is no longer editable.'
            );
          }
          const existingAssignment = await tx.coverAssignment.findFirst({
            where: {
              leaveApplicationId: coverReq.leaveApplicationId,
              classSlotId: coverReq.classSlotId,
            },
          });
          if (existingAssignment) {
            throw new AppError(
              409,
              'SLOT_ALREADY_COVERED',
              'This class slot already has an accepted substitute cover.'
            );
          }
        }

        const row = await tx.coverRequest.update({
          where: { id: coverReq.id },
          data: { status: decision, respondedAt: now },
        });

        if (decision === 'Accepted') {
          await tx.coverAssignment.create({
            data: {
              id: `CA-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
              leaveApplicationId: coverReq.leaveApplicationId,
              classSlotId: coverReq.classSlotId,
              leaveDate: coverReq.leaveDate,
              period: coverReq.period,
              startTime: coverReq.startTime,
              endTime: coverReq.endTime,
              className: coverReq.className,
              subject: coverReq.subject,
              substituteId: coverReq.substituteId,
              substituteName: coverReq.substituteName,
            },
          });
          await tx.coverRequest.updateMany({
            where: {
              leaveApplicationId: coverReq.leaveApplicationId,
              classSlotId: coverReq.classSlotId,
              id: { not: coverReq.id },
              status: 'Pending',
            },
            data: { status: 'Cancelled', respondedAt: now },
          });
        }

        await tx.notification.create({
          data: {
            id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            recipientId: coverReq.requesterId,
            type: `Cover ${decision.toLowerCase()}`,
            title: `Cover Request ${decision} by ${coverReq.substituteName}`,
            message: `${coverReq.subject} (${coverReq.className}) on ${coverReq.leaveDate} (${coverReq.startTime}–${coverReq.endTime}) was ${decision.toLowerCase()}.`,
          },
        });

        return row;
      });

      emitWorkspaceEvent('cover.updated', {
        leaveApplicationId: coverReq.leaveApplicationId,
        requestId: updated.id,
        department: coverReq.department,
      });
      emitWorkspaceEvent('notification.created', { recipientId: coverReq.requesterId, leaveApplicationId: coverReq.leaveApplicationId });
      void notifyUsersByEmail(
        [coverReq.requesterId],
        buildCoverUpdateEmail({
          requesterName: coverReq.requesterName,
          substituteName: coverReq.substituteName,
          subject: coverReq.subject,
          className: coverReq.className,
          leaveDate: coverReq.leaveDate,
          timeRange: `${coverReq.startTime}–${coverReq.endTime}`,
          status: decision,
        })
      );
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/v1/covers/verify/:leaveApplicationId
coverRouter.get(
  '/verify/:leaveApplicationId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const leaveId = String(req.params.leaveApplicationId);

      const app = await prisma.leaveApplication.findUnique({ where: { id: leaveId } });
      if (!app) {
        throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
      }

      const canView =
        isPrincipal(caller) ||
        app.facultyId === caller.employeeId ||
        (isHodOnly(caller) && caller.department === app.department);
      if (!canView) {
        throw new AppError(403, 'FORBIDDEN', 'Insufficient permissions to verify cover.');
      }

      const result = await verifyApplicationCoverIntegrity(leaveId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
