import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { isHodOnly, isPrincipal } from '../directory/directory.routes.js';
import { parsePagination, serializeLeaveApplication } from '../leaves/leave.routes.js';

export const workspaceRouter = Router();

// GET /api/v1/workspace/bootstrap
workspaceRouter.get('/bootstrap', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const principal = isPrincipal(caller);
    const hod = isHodOnly(caller);
    const requestedDept =
      typeof req.query.department === 'string' && req.query.department.trim()
        ? req.query.department.trim()
        : undefined;
    const deptFilter = principal ? requestedDept : caller.department ?? undefined;

    const leaveWhere = principal
      ? deptFilter
        ? { department: deptFilter }
        : {}
      : hod
      ? { department: caller.department ?? undefined }
      : { facultyId: caller.employeeId };

    const WORKSPACE_MAX_LIMIT = 1000;
    const { take, skip } = parsePagination(
      req.query as Record<string, unknown>,
      500,
      WORKSPACE_MAX_LIMIT
    );

    const [
      facultyDirectory,
      deletedRows,
      timetables,
      leaveApps,
      notifications,
    ] = await Promise.all([
      prisma.facultyDirectory.findMany({
        where: { deletedAt: null, ...(deptFilter ? { department: deptFilter } : {}) },
        orderBy: { name: 'asc' },
        take,
        skip,
      }),
      principal || hod
        ? prisma.facultyDirectory.findMany({
            where: { deletedAt: { not: null }, ...(deptFilter ? { department: deptFilter } : {}) },
            select: { id: true },
            take: WORKSPACE_MAX_LIMIT,
          })
        : Promise.resolve([]),
      prisma.timetableEntry.findMany({
        where: deptFilter ? { department: deptFilter } : {},
        orderBy: [{ day: 'asc' }, { startTime: 'asc' }, { className: 'asc' }],
        take,
        skip,
      }),
      prisma.leaveApplication.findMany({
        where: leaveWhere,
        include: { affectedSlots: true },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      prisma.notification.findMany({
        where: { recipientId: caller.employeeId },
        orderBy: { timestamp: 'desc' },
        take,
        skip,
      }),
    ]);

    const leaveIds = leaveApps.map((a) => a.id);

    const [coverRequests, coverAssignments, approvalHistory] = await Promise.all([
      principal || hod
        ? prisma.coverRequest.findMany({
            where: deptFilter ? { department: deptFilter } : {},
            orderBy: { createdAt: 'desc' },
            take,
            skip,
          })
        : prisma.coverRequest.findMany({
            where: {
              OR: [
                { requesterId: caller.employeeId },
                { substituteId: caller.employeeId },
              ],
            },
            orderBy: { createdAt: 'desc' },
            take,
            skip,
          }),
      principal || hod
        ? prisma.coverAssignment.findMany({
            where: leaveIds.length > 0 ? { leaveApplicationId: { in: leaveIds } } : { id: '__none__' },
            orderBy: { assignedAt: 'desc' },
            take: WORKSPACE_MAX_LIMIT,
          })
        : prisma.coverAssignment.findMany({
            where: {
              OR: [
                { substituteId: caller.employeeId },
                ...(leaveIds.length > 0 ? [{ leaveApplicationId: { in: leaveIds } }] : []),
              ],
            },
            orderBy: { assignedAt: 'desc' },
            take: WORKSPACE_MAX_LIMIT,
          }),
      prisma.approvalHistory.findMany({
        where: leaveIds.length > 0 ? { leaveApplicationId: { in: leaveIds } } : { id: '__none__' },
        orderBy: { timestamp: 'desc' },
        take: WORKSPACE_MAX_LIMIT,
      }),
    ]);

    res.status(200).json({
      facultyDirectory,
      timetables,
      leaveApplications: leaveApps.map(serializeLeaveApplication),
      coverRequests,
      coverAssignments,
      approvalHistory,
      notifications,
      deletedDirectoryIds: deletedRows.map((r) => r.id),
    });
  } catch (err) {
    next(err);
  }
});
