import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, requireRoles, type AuthenticatedRequest } from '../../middleware/auth.js';
import { buildLeaveStatusEmail, notifyUsersByEmail } from '../auth/mailer.js';
import { verifyApplicationCoverIntegrity } from '../covers/cover.service.js';
import { isHodOnly, isPrincipal } from '../directory/directory.routes.js';
import { emitWorkspaceEvent } from '../events/events.hub.js';
import {
  calculateFacultyClSummary,
  calculateFacultySclSummary,
  calculateLeaveDurationDays,
  extractAffectedSlots,
  findOverlappingActiveLeave,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isRejectedStatus,
  resolveSemesterForDate,
  validateAndBuildCategoryMetadata,
} from './leave.helpers.js';
import { optionalSupportingFileUpload, UPLOADS_DIR } from './upload.js';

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

// ponytail: in-process per-faculty lock covers standalone MongoDB; Postgres also acquires pg_advisory_xact_lock inside $transaction.
const facultyLeaveLocks = new Map<string, Promise<void>>();
async function withFacultyLeaveLock<T>(facultyId: string, fn: () => Promise<T>): Promise<T> {
  const prev = facultyLeaveLocks.get(facultyId) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  facultyLeaveLocks.set(facultyId, tail);
  try {
    return await run;
  } finally {
    if (facultyLeaveLocks.get(facultyId) === tail) facultyLeaveLocks.delete(facultyId);
  }
}

export function parsePagination(
  query: Record<string, unknown>,
  defaultLimit: number,
  maxLimit: number
): { take: number; skip: number } {
  const rawLimit = Number(query.limit);
  const rawOffset = Number(query.offset);
  const take =
    query.limit !== undefined && Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;
  const skip =
    query.offset !== undefined && Number.isFinite(rawOffset) && rawOffset >= 0
      ? Math.min(Math.floor(rawOffset), 2_147_483_647)
      : 0;
  return { take, skip };
}

export function serializeLeaveApplication<
  T extends { id?: string; supportingDocPath?: string | null; affectedSlots?: unknown[] }
>(app: T) {
  return {
    ...app,
    supportingDocUrl:
      app.id && app.supportingDocPath
        ? `/api/v1/leaves/${encodeURIComponent(app.id)}/attachment`
        : null,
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

    const { take, skip } = parsePagination(req.query as Record<string, unknown>, 100, 500);

    const apps = await prisma.leaveApplication.findMany({
      where,
      include: {
        affectedSlots: true,
        coverRequests: true,
        coverAssignments: true,
        approvalHistory: { orderBy: { timestamp: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    });

    res.status(200).json(apps.map(serializeLeaveApplication));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/leaves/:leaveApplicationId/attachment
leaveRouter.get(
  '/:leaveApplicationId/attachment',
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
        throw new AppError(403, 'FORBIDDEN', 'Insufficient permissions to view this attachment.');
      }

      if (!app.supportingDocPath) {
        throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'No supporting document attached.');
      }

      const safeName = path.basename(app.supportingDocPath);
      const resolvedPath = path.join(UPLOADS_DIR, safeName);
      if (!fs.existsSync(resolvedPath)) {
        throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Supporting document file is missing.');
      }

      const downloadName = (app.supportingDocName || safeName).replace(/[\r\n"]/g, '_');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
      res.sendFile(resolvedPath);
    } catch (err) {
      next(err);
    }
  }
);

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
    let committed = false;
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
      const endSemester = resolveSemesterForDate(effectiveEnd);
      if (semester.id !== endSemester.id) {
        throw new AppError(
          400,
          'CROSS_SEMESTER_RANGE',
          `Leave date range cannot span across two semesters (${semester.label} and ${endSemester.label}).`
        );
      }

      const deptTimetables = await prisma.timetableEntry.findMany({
        where: { department: caller.department },
      });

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

      const created = await withFacultyLeaveLock(caller.employeeId, () =>
        prisma.$transaction(async (tx) => {
          if (typeof (tx as { $executeRaw?: unknown }).$executeRaw === 'function') {
            await (
              tx as unknown as {
                $executeRaw: (s: TemplateStringsArray, ...v: unknown[]) => Promise<unknown>;
              }
            ).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`leave:${caller.employeeId}`}))`;
          }

          const existingLeaves = await tx.leaveApplication.findMany({
            where: { facultyId: caller.employeeId },
          });

          const overlapping = findOverlappingActiveLeave({
            leaveApplications: existingLeaves,
            leaveDate: body.leaveDate,
            leaveEndDate: effectiveEnd,
          });
          if (overlapping) {
            throw new AppError(
              409,
              'OVERLAPPING_LEAVE',
              `Overlaps existing ${overlapping.approvalStatus} leave application (${overlapping.id}).`
            );
          }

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
      })
      );
      committed = true;

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: created.id,
        department: created.department,
      });
      res.status(201).json(serializeLeaveApplication(created));
    } catch (err) {
      if (!committed && req.file?.path) {
        fs.promises.unlink(req.file.path).catch(() => {});
      }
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
      const endSemester = resolveSemesterForDate(leaveEndDate);
      if (semester.id !== endSemester.id) {
        throw new AppError(
          400,
          'CROSS_SEMESTER_RANGE',
          `Leave date range cannot span across two semesters (${semester.label} and ${endSemester.label}).`
        );
      }

      const [otherLeaves, deptTimetables] = await Promise.all([
        prisma.leaveApplication.findMany({ where: { facultyId: caller.employeeId } }),
        prisma.timetableEntry.findMany({ where: { department: existing.department } }),
      ]);

      const overlapping = findOverlappingActiveLeave({
        leaveApplications: otherLeaves,
        leaveDate,
        leaveEndDate,
        excludeAppId: existing.id,
      });
      if (overlapping) {
        throw new AppError(
          409,
          'OVERLAPPING_LEAVE',
          `Overlaps existing ${overlapping.approvalStatus} leave application (${overlapping.id}).`
        );
      }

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

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: updated.id,
        department: updated.department,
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

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: updated.id,
        department: updated.department,
      });
      void notifyUsersByEmail(
        [existing.facultyId, ...existing.coverAssignments.map((c) => c.substituteId)],
        buildLeaveStatusEmail({
          leaveId: updated.id,
          facultyName: updated.facultyName,
          leaveType: updated.leaveType,
          leaveDate: updated.leaveDate,
          status: updated.approvalStatus,
          actorName: caller.name,
          remarks: wasApproved
            ? 'Approved leave cancelled; balances restored and covers released.'
            : 'Leave application withdrawn by applicant.',
        })
      );
      res.status(200).json({
        ...serializeLeaveApplication(updated),
        status: updated.approvalStatus,
      });
    } catch (err) {
      next(err);
    }
  }
);

const hodReviewSchema = z.object({
  decision: z.enum(['Forwarded to Principal', 'Returned for Modification', 'Rejected']),
  remarks: z.string().trim().optional().default(''),
});

const principalReviewSchema = z.object({
  decision: z.enum(['Approved by Principal', 'Returned for Modification', 'Rejected by Principal']),
  remarks: z.string().trim().optional().default(''),
});

// POST /api/v1/leaves/:leaveApplicationId/submit
leaveRouter.post(
  '/:leaveApplicationId/submit',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const leaveId = String(req.params.leaveApplicationId);

      const existing = await prisma.leaveApplication.findUnique({ where: { id: leaveId } });
      if (!existing) {
        throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
      }
      if (existing.facultyId !== caller.employeeId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the applicant can submit this leave.');
      }
      if (!['Draft', 'Returned for Modification'].includes(existing.approvalStatus)) {
        throw new AppError(
          409,
          'INVALID_STATUS',
          'Only Draft or Returned for Modification applications can be submitted.'
        );
      }

      const integrity = await verifyApplicationCoverIntegrity(leaveId);
      if (!integrity.isValid) {
        throw new AppError(
          422,
          'COVER_INCOMPLETE',
          'All affected classes must have valid accepted same-department cover before submission.',
          { issues: integrity.issues, slots: integrity.slots }
        );
      }

      const isIndependent = Boolean(caller.isTeachingHod || existing.requiresIndependentReview);
      const nextStatus = isIndependent ? 'Awaiting Independent Review' : 'Awaiting HOD Approval';
      const nextStage = isIndependent
        ? 'Pending Principal Independent Review (HOD Self-Application)'
        : 'Pending HOD Departmental Review';

      const recipientUsers = isIndependent
        ? await prisma.user.findMany({
            where: { primaryRole: 'Principal', deletedAt: null },
            select: { employeeId: true },
          })
        : await prisma.user.findMany({
            where: {
              department: existing.department,
              primaryRole: 'HOD',
              deletedAt: null,
            },
            select: { employeeId: true },
          });

      const updated = await prisma.$transaction(async (tx) => {
        if (recipientUsers.length > 0) {
          await tx.notification.createMany({
            data: recipientUsers.map((u) => ({
              id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
              recipientId: u.employeeId,
              type: 'Leave submitted',
              title: isIndependent
                ? `HOD Self-Leave Awaiting Independent Review — ${caller.name}`
                : `New Leave Application — ${caller.name}`,
              message: `${existing.leaveType} for ${existing.leaveDate} (${existing.id}) is ready for review.`,
            })),
          });
        }

        return tx.leaveApplication.update({
          where: { id: existing.id },
          data: {
            approvalStatus: nextStatus,
            approvalStage: nextStage,
            requiresIndependentReview: isIndependent,
            approvalHistory: {
              create: {
                id: `HIS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                action: isIndependent
                  ? 'Submitted Directly to Principal (Independent Review)'
                  : 'Submitted to HOD',
                actor: caller.name,
                actorRole: caller.isTeachingHod ? 'HOD (Faculty)' : caller.role,
                remarks: isIndependent
                  ? 'Teaching HOD self-application bypassed HOD review.'
                  : '100% class cover verified; submitted for HOD review.',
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

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: updated.id,
        department: updated.department,
      });
      void notifyUsersByEmail(
        recipientUsers.map((u) => u.employeeId),
        buildLeaveStatusEmail({
          leaveId: updated.id,
          facultyName: updated.facultyName,
          leaveType: updated.leaveType,
          leaveDate: updated.leaveDate,
          status: updated.approvalStatus,
          actorName: caller.name,
        })
      );
      res.status(200).json({
        ...serializeLeaveApplication(updated),
        status: updated.approvalStatus,
        isHodSelfApplication: isIndependent,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/leaves/:leaveApplicationId/hod-review
leaveRouter.post(
  '/:leaveApplicationId/hod-review',
  requireAuth,
  requireRoles('HOD'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      if (!isHodOnly(caller)) {
        throw new AppError(403, 'FORBIDDEN', 'Only department HOD can perform HOD review.');
      }

      const leaveId = String(req.params.leaveApplicationId);
      const { decision, remarks } = hodReviewSchema.parse(req.body);
      if (
        (decision === 'Rejected' || decision === 'Returned for Modification') &&
        !remarks.trim()
      ) {
        throw new AppError(
          400,
          'REMARKS_REQUIRED',
          'Comments are required when returning or rejecting a leave application.'
        );
      }

      const existing = await prisma.leaveApplication.findUnique({ where: { id: leaveId } });
      if (!existing) {
        throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
      }
      if (existing.facultyId === caller.employeeId) {
        throw new AppError(
          403,
          'SELF_APPROVAL_FORBIDDEN',
          'HOD cannot review or approve their own leave application.'
        );
      }
      if (existing.department !== caller.department) {
        throw new AppError(
          403,
          'DEPARTMENT_SCOPE_FORBIDDEN',
          'HOD can only review leave applications in their own department.'
        );
      }
      if (existing.approvalStatus !== 'Awaiting HOD Approval') {
        throw new AppError(
          409,
          'INVALID_STATUS',
          'Application is not awaiting HOD approval.'
        );
      }

      if (decision === 'Forwarded to Principal') {
        const integrity = await verifyApplicationCoverIntegrity(leaveId);
        if (!integrity.isValid) {
          throw new AppError(
            422,
            'COVER_CONFLICT',
            'Cover integrity check failed; cannot forward to Principal.',
            { issues: integrity.issues, slots: integrity.slots }
          );
        }
      }

      const nextStage =
        decision === 'Forwarded to Principal'
          ? 'Forwarded to Principal — Pending Final Approval'
          : decision === 'Returned for Modification'
          ? 'Returned by HOD — Revision Pending'
          : 'Closed — Rejected by HOD';

      const principals =
        decision === 'Forwarded to Principal'
          ? await prisma.user.findMany({
              where: { primaryRole: 'Principal', deletedAt: null },
              select: { employeeId: true },
            })
          : [];

      const updated = await prisma.$transaction(async (tx) => {
        const notificationsData = [
          {
            id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            recipientId: existing.facultyId,
            type: `HOD ${decision}`,
            title: `Leave Update: ${decision}`,
            message: `${existing.id} (${existing.leaveDate}): ${remarks || decision}`,
          },
          ...principals.map((p) => ({
            id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            recipientId: p.employeeId,
            type: 'Leave forwarded',
            title: `Leave Forwarded to Principal — ${existing.facultyName}`,
            message: `${existing.leaveType} (${existing.id}, ${existing.leaveDate}) endorsed by ${caller.name}.`,
          })),
        ];
        await tx.notification.createMany({ data: notificationsData });

        return tx.leaveApplication.update({
          where: { id: existing.id },
          data: {
            approvalStatus: decision,
            approvalStage: nextStage,
            hodDecision: decision,
            hodRemarks: remarks,
            hodActionBy: caller.name,
            hodActionAt: new Date(),
            approvalHistory: {
              create: {
                id: `HIS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                action: `HOD Review: ${decision}`,
                actor: caller.name,
                actorRole: 'HOD',
                remarks,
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

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: updated.id,
        department: updated.department,
      });
      void notifyUsersByEmail(
        [existing.facultyId, ...principals.map((p) => p.employeeId)],
        buildLeaveStatusEmail({
          leaveId: updated.id,
          facultyName: updated.facultyName,
          leaveType: updated.leaveType,
          leaveDate: updated.leaveDate,
          status: updated.approvalStatus,
          actorName: caller.name,
          remarks,
        })
      );
      res.status(200).json(serializeLeaveApplication(updated));
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/leaves/:leaveApplicationId/principal-review
leaveRouter.post(
  '/:leaveApplicationId/principal-review',
  requireAuth,
  requireRoles('Principal'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const leaveId = String(req.params.leaveApplicationId);
      const { decision, remarks } = principalReviewSchema.parse(req.body);
      if (
        (decision === 'Rejected by Principal' || decision === 'Returned for Modification') &&
        !remarks.trim()
      ) {
        throw new AppError(
          400,
          'REMARKS_REQUIRED',
          'Remarks are required when returning or rejecting a leave application.'
        );
      }

      const existing = await prisma.leaveApplication.findUnique({ where: { id: leaveId } });
      if (!existing) {
        throw new AppError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.');
      }
      if (
        existing.approvalStatus !== 'Forwarded to Principal' &&
        existing.approvalStatus !== 'Awaiting Independent Review'
      ) {
        throw new AppError(
          409,
          'INVALID_STATUS',
          'Application is not pending Principal review.'
        );
      }

      let clSnapshot = existing.clEntitlementSnapshot;
      let sclSnapshot = existing.sclEntitlementSnapshot;
      if (decision === 'Approved by Principal') {
        const facultyLeaves = await prisma.leaveApplication.findMany({
          where: { facultyId: existing.facultyId },
        });
        const semester = resolveSemesterForDate(existing.leaveDate);
        const meta = validateAndBuildCategoryMetadata({
          facultyId: existing.facultyId,
          leaveApplications: facultyLeaves,
          excludeAppId: existing.id,
          leaveType: existing.leaveType,
          semester,
          requestedDays: existing.durationDays,
          reason: existing.reason || 'Approved leave',
          salaryDeductionAcknowledged: true,
        });
        if (meta.ok) {
          clSnapshot = (meta.clEntitlementSnapshot ?? null) as Prisma.JsonValue;
          sclSnapshot = (meta.sclEntitlementSnapshot ?? null) as Prisma.JsonValue;
        }
      }

      const nextStage =
        decision === 'Approved by Principal'
          ? 'Completed — Approved by Principal (Final)'
          : decision === 'Returned for Modification'
          ? 'Returned by Principal — Revision Pending'
          : 'Closed — Rejected by Principal';

      const hods = await prisma.user.findMany({
        where: {
          department: existing.department,
          primaryRole: 'HOD',
          deletedAt: null,
        },
        select: { employeeId: true },
      });

      const updated = await prisma.$transaction(async (tx) => {
        const recipientIds = Array.from(
          new Set([existing.facultyId, ...hods.map((h) => h.employeeId)])
        );
        await tx.notification.createMany({
          data: recipientIds.map((rid) => ({
            id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            recipientId: rid,
            type: `Principal ${decision}`,
            title: `Final Leave Decision: ${decision}`,
            message: `${existing.id} for ${existing.facultyName} (${existing.leaveDate}): ${remarks || decision}`,
          })),
        });

        return tx.leaveApplication.update({
          where: { id: existing.id },
          data: {
            approvalStatus: decision,
            approvalStage: nextStage,
            principalDecision: decision,
            principalRemarks: remarks,
            principalActionBy: caller.name,
            principalActionAt: new Date(),
            clEntitlementSnapshot: (clSnapshot ?? null) as Prisma.InputJsonValue,
            sclEntitlementSnapshot: (sclSnapshot ?? null) as Prisma.InputJsonValue,
            approvalHistory: {
              create: {
                id: `HIS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                action: `Principal Review: ${decision}`,
                actor: caller.name,
                actorRole: 'Principal',
                remarks,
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

      emitWorkspaceEvent('leave.updated', {
        leaveApplicationId: updated.id,
        department: updated.department,
      });
      void notifyUsersByEmail(
        [existing.facultyId],
        buildLeaveStatusEmail({
          leaveId: updated.id,
          facultyName: updated.facultyName,
          leaveType: updated.leaveType,
          leaveDate: updated.leaveDate,
          status: updated.approvalStatus,
          actorName: caller.name,
          remarks,
        })
      );
      res.status(200).json(serializeLeaveApplication(updated));
    } catch (err) {
      next(err);
    }
  }
);
