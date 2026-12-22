import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { isHodOnly, isPrincipal } from '../directory/directory.routes.js';
import {
  calculateFacultyClSummary,
  calculateFacultySclSummary,
  calculateLeaveDurationDays,
  extractAffectedSlots,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isRejectedStatus,
  resolveSemesterForDate,
  validateAndBuildCategoryMetadata,
} from './leave.helpers.js';
import { optionalSupportingFileUpload } from './upload.js';

export const leaveRouter = Router();

const createDraftSchema = z.object({
  leaveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD leaveDate required.'),
  leaveEndDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD leaveEndDate required.')
    .optional(),
  leaveType: z.enum([
    'Casual Leave',
    'Special Casual Leave',
    'Leave with Salary Deduction',
    'Medical Leave',
    'Earned Leave',
    'Other',
  ]),
  reason: z.string().trim().min(1, 'Reason is required.'),
  supportingDocName: z.string().trim().nullable().optional(),
  salaryDeductionAcknowledged: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  timetableSemester: z.string().trim().nullable().optional(),
});

export function serializeLeaveApplication<
  T extends { affectedSlots?: unknown[] }
>(app: T) {
  return {
    ...app,
    affectedClasses: app.affectedSlots ?? [],
  };
}

// GET /api/v1/leaves
leaveRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const facultyIdParam =
      typeof req.query.facultyId === 'string' && req.query.facultyId.trim()
        ? req.query.facultyId.trim()
        : undefined;
    const deptParam =
      typeof req.query.department === 'string' && req.query.department.trim()
        ? req.query.department.trim()
        : undefined;
    const statusParam =
      typeof req.query.status === 'string' && req.query.status.trim()
        ? req.query.status.trim()
        : undefined;
    const semesterIdParam =
      typeof req.query.semesterId === 'string' && req.query.semesterId.trim()
        ? req.query.semesterId.trim()
        : undefined;

    const where: Record<string, unknown> = {};
    if (statusParam) where.approvalStatus = statusParam;
    if (semesterIdParam) where.semesterId = semesterIdParam;

    if (isPrincipal(caller)) {
      if (deptParam) where.department = deptParam;
      if (facultyIdParam) where.facultyId = facultyIdParam;
    } else if (isHodOnly(caller)) {
      where.department = caller.department;
      if (facultyIdParam) where.facultyId = facultyIdParam;
    } else {
      where.facultyId = caller.employeeId;
    }

    const apps = await prisma.leaveApplication.findMany({
      where,
      include: {
        affectedSlots: true,
        coverRequests: true,
        coverAssignments: true,
        approvalHistory: { orderBy: { timestamp: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json(apps.map(serializeLeaveApplication));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/leaves/balances/:facultyId
leaveRouter.get(
  '/balances/:facultyId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const facultyId = String(req.params.facultyId);
      const semesterId =
        typeof req.query.semesterId === 'string' && req.query.semesterId.trim()
          ? req.query.semesterId.trim()
          : null;

      if (
        !isPrincipal(caller) &&
        caller.employeeId !== facultyId
      ) {
        if (!isHodOnly(caller)) {
          throw new AppError(403, 'FORBIDDEN', 'Cannot view another faculty member balance.');
        }
        const target = await prisma.facultyDirectory.findFirst({
          where: { employeeId: facultyId, deletedAt: null },
          select: { department: true },
        });
        if (!target || target.department !== caller.department) {
          throw new AppError(
            403,
            'DEPARTMENT_SCOPE_FORBIDDEN',
            'HOD can only view balances for their own department.'
          );
        }
      }

      const leaveApplications = await prisma.leaveApplication.findMany({
        where: { facultyId },
      });

      const cl = calculateFacultyClSummary({ facultyId, leaveApplications, semesterId });
      const scl = calculateFacultySclSummary({ facultyId, leaveApplications, semesterId });

      res.status(200).json({ cl, scl });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/leaves (accepts JSON or multipart/form-data with supportingFile)
leaveRouter.post(
  '/',
  requireAuth,
  optionalSupportingFileUpload,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      if (!caller.department) {
        throw new AppError(403, 'FORBIDDEN', 'Only teaching faculty or HOD can apply for leave.');
      }

      const body = createDraftSchema.parse(req.body);
      const effectiveEnd = body.leaveEndDate || body.leaveDate;
      const durationDays = calculateLeaveDurationDays(body.leaveDate, effectiveEnd);
      if (durationDays <= 0 || durationDays > 366) {
        throw new AppError(
          400,
          'INVALID_DATE_RANGE',
          'Leave end date must be on or after start date (max 366 days).'
        );
      }

      const semester = resolveSemesterForDate(body.leaveDate);
      const [existingLeaves, deptTimetables] = await Promise.all([
        prisma.leaveApplication.findMany({ where: { facultyId: caller.employeeId } }),
        prisma.timetableEntry.findMany({ where: { department: caller.department } }),
      ]);

      const category = validateAndBuildCategoryMetadata({
        facultyId: caller.employeeId,
        leaveApplications: existingLeaves,
        leaveType: body.leaveType,
        semester,
        requestedDays: durationDays,
        reason: body.reason,
        salaryDeductionAcknowledged: body.salaryDeductionAcknowledged,
      });
      if (!category.ok) {
        throw new AppError(400, 'VALIDATION_FAILED', category.message);
      }

      const slots = extractAffectedSlots({
        facultyId: caller.employeeId,
        leaveDate: body.leaveDate,
        leaveEndDate: effectiveEnd,
        timetableSemester: body.timetableSemester || null,
        timetables: deptTimetables,
      });

      const appId = `LV-${body.leaveDate.slice(0, 4)}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
      const file = req.file;

      const created = await prisma.$transaction(async (tx) => {
        return tx.leaveApplication.create({
          data: {
            id: appId,
            facultyId: caller.employeeId,
            facultyName: caller.name,
            department: caller.department!,
            leaveDate: body.leaveDate,
            leaveEndDate: effectiveEnd,
            durationDays,
            semesterId: semester.id,
            semesterLabel: semester.label,
            timetableSemester: body.timetableSemester || null,
            leaveType: body.leaveType,
            reason: category.trimmedReason,
            supportingDocName: file ? file.originalname : body.supportingDocName ?? null,
            supportingDocPath: file ? file.filename : null,
            salaryDeductionAcknowledged: category.salaryDeductionAcknowledged,
            clEntitlementSnapshot: category.clEntitlementSnapshot as Prisma.InputJsonValue | undefined,
            sclEntitlementSnapshot: category.sclEntitlementSnapshot as Prisma.InputJsonValue | undefined,
            approvalStatus: 'Draft',
            approvalStage: 'Draft — Class Cover Arrangement',
            requiresIndependentReview: Boolean(caller.isTeachingHod),
            affectedSlots: {
              create: slots.map((s) => ({
                id: `${appId}::${s.slotKey}`,
                timetableEntryId: s.timetableEntryId,
                date: s.date,
                period: s.period,
                startTime: s.startTime,
                endTime: s.endTime,
                className: s.className,
                subject: s.subject,
                room: s.room,
                yearOfStudy: s.yearOfStudy,
                semester: s.semester,
              })),
            },
            approvalHistory: {
              create: {
                id: `HIS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                action: 'Leave Draft Created',
                actor: caller.name,
                actorRole: caller.isTeachingHod ? 'HOD (Faculty)' : caller.role,
                remarks: `${body.leaveType} draft created for ${body.leaveDate}${
                  effectiveEnd !== body.leaveDate ? ` to ${effectiveEnd}` : ''
                }.`,
              },
            },
          },
          include: {
            affectedSlots: true,
            coverRequests: true,
            coverAssignments: true,
            approvalHistory: { orderBy: { timestamp: 'asc' } },
          },
        });
      });

      res.status(201).json(serializeLeaveApplication(created));
    } catch (err) {
      next(err);
    }
  }
);

const patchLeaveSchema = createDraftSchema.partial();

// PATCH /api/v1/leaves/:leaveApplicationId
leaveRouter.patch(
  '/:leaveApplicationId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const leaveId = String(req.params.leaveApplicationId);
      const updates = patchLeaveSchema.parse(req.body);

      const existing = await prisma.leaveApplication.findUnique({
        where: { id: leaveId },
        include: { affectedSlots: true },
      });
      if (!existing) {
        throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
      }
      if (existing.facultyId !== caller.employeeId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the applicant can modify this application.');
      }
      if (!['Draft', 'Returned for Modification'].includes(existing.approvalStatus)) {
        throw new AppError(
          409,
          'INVALID_STATUS',
          'Only Draft or Returned for Modification applications can be edited.'
        );
      }

      const leaveDate = updates.leaveDate ?? existing.leaveDate;
      const leaveEndDate = updates.leaveEndDate ?? existing.leaveEndDate ?? leaveDate;
      const leaveType = updates.leaveType ?? existing.leaveType;
      const reason = updates.reason ?? existing.reason;
      const timetableSemester =
        updates.timetableSemester !== undefined
          ? updates.timetableSemester
          : existing.timetableSemester;
      const salaryAck =
        updates.salaryDeductionAcknowledged !== undefined
          ? updates.salaryDeductionAcknowledged
          : existing.salaryDeductionAcknowledged;

      const durationDays = calculateLeaveDurationDays(leaveDate, leaveEndDate);
      if (durationDays <= 0 || durationDays > 366) {
        throw new AppError(
          400,
          'INVALID_DATE_RANGE',
          'Leave end date must be on or after start date (max 366 days).'
        );
      }

      const semester = resolveSemesterForDate(leaveDate);
      const [otherLeaves, deptTimetables] = await Promise.all([
        prisma.leaveApplication.findMany({ where: { facultyId: caller.employeeId } }),
        prisma.timetableEntry.findMany({ where: { department: existing.department } }),
      ]);

      const category = validateAndBuildCategoryMetadata({
        facultyId: caller.employeeId,
        leaveApplications: otherLeaves,
        excludeAppId: existing.id,
        leaveType,
        semester,
        requestedDays: durationDays,
        reason,
        salaryDeductionAcknowledged: salaryAck,
      });
      if (!category.ok) {
        throw new AppError(400, 'VALIDATION_FAILED', category.message);
      }

      const scheduleChanged =
        leaveDate !== existing.leaveDate ||
        leaveEndDate !== (existing.leaveEndDate ?? existing.leaveDate) ||
        timetableSemester !== existing.timetableSemester;

      const nextSlots = scheduleChanged
        ? extractAffectedSlots({
            facultyId: caller.employeeId,
            leaveDate,
            leaveEndDate,
            timetableSemester: timetableSemester || null,
            timetables: deptTimetables,
          })
        : null;

      const updated = await prisma.$transaction(async (tx) => {
        if (scheduleChanged && nextSlots) {
          await tx.coverAssignment.deleteMany({ where: { leaveApplicationId: existing.id } });
          await tx.coverRequest.updateMany({
            where: { leaveApplicationId: existing.id, status: { in: ['Pending', 'Accepted'] } },
            data: { status: 'Cancelled', respondedAt: new Date() },
          });
          await tx.affectedSlot.deleteMany({ where: { leaveApplicationId: existing.id } });
          if (nextSlots.length > 0) {
            await tx.affectedSlot.createMany({
              data: nextSlots.map((s) => ({
                id: `${existing.id}::${s.slotKey}`,
                leaveApplicationId: existing.id,
                timetableEntryId: s.timetableEntryId,
                date: s.date,
                period: s.period,
                startTime: s.startTime,
                endTime: s.endTime,
                className: s.className,
                subject: s.subject,
                room: s.room,
                yearOfStudy: s.yearOfStudy,
                semester: s.semester,
              })),
            });
          }
        }

        return tx.leaveApplication.update({
          where: { id: existing.id },
          data: {
            leaveDate,
            leaveEndDate,
            durationDays,
            semesterId: semester.id,
            semesterLabel: semester.label,
            timetableSemester: timetableSemester || null,
            leaveType,
            reason: category.trimmedReason,
            salaryDeductionAcknowledged: category.salaryDeductionAcknowledged,
            clEntitlementSnapshot: (category.clEntitlementSnapshot ?? null) as Prisma.InputJsonValue,
            sclEntitlementSnapshot: (category.sclEntitlementSnapshot ?? null) as Prisma.InputJsonValue,
            approvalHistory: {
              create: {
                id: `HIS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                action: 'Application Updated',
                actor: caller.name,
                actorRole: caller.isTeachingHod ? 'HOD (Faculty)' : caller.role,
                remarks: scheduleChanged
                  ? 'Application revised; affected slots refreshed and prior covers released.'
                  : 'Application details revised.',
              },
            },
          },
          include: {
            affectedSlots: true,
            coverRequests: true,
            coverAssignments: true,
            approvalHistory: { orderBy: { timestamp: 'asc' } },
          },
        });
      });

      res.status(200).json(serializeLeaveApplication(updated));
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/leaves/:leaveApplicationId/withdraw
leaveRouter.post(
  '/:leaveApplicationId/withdraw',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const leaveId = String(req.params.leaveApplicationId);

      const existing = await prisma.leaveApplication.findUnique({
        where: { id: leaveId },
        include: { coverAssignments: true },
      });
      if (!existing) {
        throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
      }
      if (existing.facultyId !== caller.employeeId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the applicant can withdraw or cancel this leave.');
      }
      if (
        isRejectedStatus(existing.approvalStatus) ||
        isCancelledOrWithdrawnStatus(existing.approvalStatus)
      ) {
        throw new AppError(
          409,
          'INVALID_STATUS',
          'This leave application is already closed.'
        );
      }

      const wasApproved = isApprovedStatus(existing.approvalStatus);
      const nextStatus = wasApproved ? 'Cancelled' : 'Withdrawn';
      const now = new Date();

      const updated = await prisma.$transaction(async (tx) => {
        const subIds = Array.from(
          new Set(existing.coverAssignments.map((c) => c.substituteId))
        );

        await tx.coverAssignment.deleteMany({ where: { leaveApplicationId: existing.id } });
        await tx.coverRequest.updateMany({
          where: { leaveApplicationId: existing.id, status: { in: ['Pending', 'Accepted'] } },
          data: { status: 'Cancelled', respondedAt: now },
        });

        const notificationsData = subIds.map((subId) => ({
          id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          recipientId: subId,
          type: `Leave ${nextStatus}`,
          title: `Class Cover Released — ${existing.facultyName}`,
          message: `Leave application ${existing.id} (${existing.leaveDate}) was ${nextStatus.toLowerCase()}. Your cover assignment has been released.`,
        }));

        if (notificationsData.length > 0) {
          await tx.notification.createMany({ data: notificationsData });
        }

        return tx.leaveApplication.update({
          where: { id: existing.id },
          data: {
            approvalStatus: nextStatus,
            approvalStage: `Closed — ${nextStatus} by Faculty`,
            approvalHistory: {
              create: {
                id: `HIS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                action: `Leave ${nextStatus}`,
                actor: caller.name,
                actorRole: caller.isTeachingHod ? 'HOD (Faculty)' : caller.role,
                remarks: wasApproved
                  ? 'Approved leave cancelled; balances restored and covers released.'
                  : 'Leave application withdrawn by applicant.',
              },
            },
          },
          include: {
            affectedSlots: true,
            coverRequests: true,
            coverAssignments: true,
            approvalHistory: { orderBy: { timestamp: 'asc' } },
          },
        });
      });

      res.status(200).json(serializeLeaveApplication(updated));
    } catch (err) {
      next(err);
    }
  }
);
