import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import {
  requireAuth,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middleware/auth.js';
import { isHodOnly, isPrincipal } from '../directory/directory.routes.js';
import { emitWorkspaceEvent } from '../events/events.hub.js';
import { validateTimetableEntry } from './timetable.helpers.js';

export const timetableRouter = Router();

const entrySchema = z.object({
  id: z.string().trim().min(1).optional(),
  employeeId: z.string().trim().min(1),
  facultyName: z.string().trim().optional(),
  department: z.string().trim().min(1),
  day: z.string().trim().min(1),
  period: z.coerce.number().int().positive().optional(),
  startTime: z.union([z.string(), z.number()]),
  endTime: z.union([z.string(), z.number()]),
  subject: z.string().trim().min(1),
  className: z.string().trim().min(1),
  room: z.string().trim().min(1),
  yearOfStudy: z.string().trim().optional(),
  semester: z.string().trim().optional(),
});

const patchEntrySchema = entrySchema.partial();

const importSchema = z.object({
  department: z.string().trim().min(1),
  mode: z.enum(['append', 'replace']).default('append'),
  entries: z.array(entrySchema).min(1, 'At least one entry is required.'),
});

function assertHodDepartment(user: NonNullable<AuthenticatedRequest['user']>, targetDept: string) {
  if (!isHodOnly(user)) {
    throw new AppError(403, 'FORBIDDEN', 'Only HOD can modify department timetables.');
  }
  if (!user.department || user.department !== targetDept) {
    throw new AppError(
      403,
      'DEPARTMENT_SCOPE_FORBIDDEN',
      'HOD can only modify timetable entries in their own department.'
    );
  }
}

function buildEntryId(className: string, day: string, period: number): string {
  const sec = className.replace(/[^a-zA-Z0-9]+/g, '-').toUpperCase();
  const d = day.slice(0, 3).toUpperCase();
  return `TT-${sec}-${d}-P${period}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// GET /api/v1/timetable
timetableRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const requestedDept =
      typeof req.query.department === 'string' && req.query.department.trim()
        ? req.query.department.trim()
        : undefined;
    const department = isPrincipal(caller) ? requestedDept : caller.department ?? undefined;

    const facultyId =
      typeof req.query.facultyId === 'string' && req.query.facultyId.trim()
        ? req.query.facultyId.trim()
        : undefined;
    const semester =
      typeof req.query.semester === 'string' && req.query.semester.trim()
        ? req.query.semester.trim()
        : undefined;
    const day =
      typeof req.query.day === 'string' && req.query.day.trim()
        ? req.query.day.trim()
        : undefined;

    const rows = await prisma.timetableEntry.findMany({
      where: {
        ...(department ? { department } : {}),
        ...(facultyId ? { employeeId: facultyId } : {}),
        ...(semester ? { semester } : {}),
        ...(day ? { day } : {}),
      },
      orderBy: [{ day: 'asc' }, { startTime: 'asc' }, { className: 'asc' }],
    });

    res.status(200).json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/timetable
timetableRouter.post(
  '/',
  requireAuth,
  requireRoles('HOD'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const body = entrySchema.parse(req.body);
      assertHodDepartment(caller, body.department);

      const [facultyDirectory, existingTimetables] = await Promise.all([
        prisma.facultyDirectory.findMany({ where: { deletedAt: null } }),
        prisma.timetableEntry.findMany({ where: { department: body.department } }),
      ]);

      const check = validateTimetableEntry(body, {
        department: body.department,
        facultyDirectory,
        existingTimetables,
      });

      if (!check.isValid || !check.normalizedEntry) {
        throw new AppError(
          check.isConflict ? 409 : 400,
          check.isConflict ? 'TIMETABLE_CONFLICT' : 'VALIDATION_FAILED',
          check.errors[0] || 'Invalid timetable entry.',
          { errors: check.errors }
        );
      }

      const n = check.normalizedEntry;
      const created = await prisma.timetableEntry.create({
        data: {
          id: body.id || buildEntryId(n.className, n.day, n.period),
          ...n,
        },
      });

      emitWorkspaceEvent('timetable.updated', { id: created.id, department: created.department });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/timetable/import
timetableRouter.post(
  '/import',
  requireAuth,
  requireRoles('HOD'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const { department, mode, entries } = importSchema.parse(req.body);
      assertHodDepartment(caller, department);

      const [facultyDirectory, dbTimetables] = await Promise.all([
        prisma.facultyDirectory.findMany({ where: { deletedAt: null } }),
        mode === 'append'
          ? prisma.timetableEntry.findMany({ where: { department } })
          : Promise.resolve([]),
      ]);

      const workingPool: Array<{
        id?: string;
        employeeId: string;
        day: string;
        startTime: string;
        endTime: string;
        className: string;
        subject: string;
        yearOfStudy?: string | null;
        semester?: string | null;
      }> = [...dbTimetables];
      const toInsert: Array<{
        id: string;
        employeeId: string;
        facultyName: string;
        department: string;
        day: string;
        period: number;
        startTime: string;
        endTime: string;
        subject: string;
        className: string;
        room: string;
        yearOfStudy: string;
        semester: string;
      }> = [];
      const rowErrors: Array<{ rowIndex: number; errors: string[] }> = [];

      entries.forEach((raw, rowIndex) => {
        const check = validateTimetableEntry(raw, {
          department,
          facultyDirectory,
          existingTimetables: workingPool,
        });
        if (!check.isValid || !check.normalizedEntry) {
          rowErrors.push({ rowIndex, errors: check.errors });
          return;
        }
        const n = check.normalizedEntry;
        const id = raw.id || buildEntryId(n.className, n.day, n.period);
        const record = { id, ...n };
        workingPool.push(record);
        toInsert.push(record);
      });

      if (toInsert.length === 0) {
        throw new AppError(
          400,
          'VALIDATION_FAILED',
          'No valid timetable entries found to import.',
          { errors: rowErrors }
        );
      }

      await prisma.$transaction(async (tx) => {
        if (mode === 'replace') {
          const oldEntries = await tx.timetableEntry.findMany({
            where: { department },
            select: { id: true },
          });
          const oldIds = oldEntries.map((e) => e.id);
          if (oldIds.length > 0) {
            await tx.affectedSlot.updateMany({
              where: { timetableEntryId: { in: oldIds } },
              data: { timetableEntryId: null },
            });
          }
          await tx.timetableEntry.deleteMany({ where: { department } });
        }
        await tx.timetableEntry.createMany({ data: toInsert });
      });

      emitWorkspaceEvent('timetable.updated', { department, mode, importedCount: toInsert.length });
      res.status(200).json({
        mode,
        importedCount: toInsert.length,
        skippedCount: rowErrors.length,
        errors: rowErrors,
      });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/v1/timetable/:entryId
timetableRouter.patch(
  '/:entryId',
  requireAuth,
  requireRoles('HOD'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const entryId = String(req.params.entryId);
      const updates = patchEntrySchema.parse(req.body);

      const existing = await prisma.timetableEntry.findUnique({ where: { id: entryId } });
      if (!existing) {
        throw new AppError(404, 'ENTRY_NOT_FOUND', 'Timetable entry not found.');
      }

      assertHodDepartment(caller, existing.department);
      if (updates.department && updates.department !== existing.department) {
        assertHodDepartment(caller, updates.department);
      }

      const merged = {
        employeeId: updates.employeeId ?? existing.employeeId,
        department: updates.department ?? existing.department,
        day: updates.day ?? existing.day,
        period: updates.period ?? existing.period ?? undefined,
        startTime: updates.startTime ?? existing.startTime,
        endTime: updates.endTime ?? existing.endTime,
        subject: updates.subject ?? existing.subject,
        className: updates.className ?? existing.className,
        room: updates.room ?? existing.room ?? '',
        yearOfStudy: updates.yearOfStudy ?? existing.yearOfStudy ?? undefined,
        semester: updates.semester ?? existing.semester ?? undefined,
      };

      const [facultyDirectory, existingTimetables] = await Promise.all([
        prisma.facultyDirectory.findMany({ where: { deletedAt: null } }),
        prisma.timetableEntry.findMany({ where: { department: existing.department } }),
      ]);

      const check = validateTimetableEntry(merged, {
        department: existing.department,
        facultyDirectory,
        existingTimetables,
        excludeId: entryId,
      });

      if (!check.isValid || !check.normalizedEntry) {
        throw new AppError(
          check.isConflict ? 409 : 400,
          check.isConflict ? 'TIMETABLE_CONFLICT' : 'VALIDATION_FAILED',
          check.errors[0] || 'Invalid timetable entry.',
          { errors: check.errors }
        );
      }

      const updated = await prisma.timetableEntry.update({
        where: { id: entryId },
        data: check.normalizedEntry,
      });

      emitWorkspaceEvent('timetable.updated', { id: updated.id, department: updated.department });
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/v1/timetable/:entryId
timetableRouter.delete(
  '/:entryId',
  requireAuth,
  requireRoles('HOD'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const entryId = String(req.params.entryId);

      const existing = await prisma.timetableEntry.findUnique({ where: { id: entryId } });
      if (!existing) {
        throw new AppError(404, 'ENTRY_NOT_FOUND', 'Timetable entry not found.');
      }

      assertHodDepartment(caller, existing.department);
      await prisma.$transaction(async (tx) => {
        await tx.affectedSlot.updateMany({
          where: { timetableEntryId: entryId },
          data: { timetableEntryId: null },
        });
        await tx.timetableEntry.delete({ where: { id: entryId } });
      });

      emitWorkspaceEvent('timetable.updated', { id: entryId, department: existing.department });
      res.status(200).json({ message: 'Timetable entry deleted.', id: entryId });
    } catch (err) {
      next(err);
    }
  }
);
