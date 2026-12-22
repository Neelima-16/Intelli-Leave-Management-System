import { Router } from 'express';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { isHodOnly, isPrincipal } from '../directory/directory.routes.js';
import {
  calculateFacultyClSummary,
  calculateFacultySclSummary,
} from './leave.helpers.js';

export const leaveRouter = Router();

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
