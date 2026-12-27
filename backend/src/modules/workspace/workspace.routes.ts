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

    const WORKSPACE_DEFAULT_LIMIT = 2000;
    const WORKSPACE_MAX_LIMIT = 5000;
    const { take, skip } = parsePagination(
      req.query as Record<string, unknown>,
      WORKSPACE_DEFAULT_LIMIT,
      WORKSPACE_MAX_LIMIT
    );
    const targetCollection =
      typeof req.query.collection === 'string' ? req.query.collection.trim() : '';
    const pageFor = (name: string) =>
      !targetCollection || targetCollection === name
        ? { take, skip }
        : { take: WORKSPACE_DEFAULT_LIMIT, skip: 0 };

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
        ...pageFor('facultyDirectory'),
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
        ...pageFor('timetables'),
      }),
      prisma.leaveApplication.findMany({
        where: leaveWhere,
        include: { affectedSlots: true },
        orderBy: { createdAt: 'desc' },
        ...pageFor('leaveApplications'),
      }),
      prisma.notification.findMany({
        where: { recipientId: caller.employeeId },
        orderBy: { timestamp: 'desc' },
        ...pageFor('notifications'),
      }),
    ]);

    const leaveIds = leaveApps.map((a) => a.id);

    const [coverRequests, coverAssignments, approvalHistory] = await Promise.all([
      principal || hod
        ? prisma.coverRequest.findMany({
            where: deptFilter ? { department: deptFilter } : {},
            orderBy: { createdAt: 'desc' },
            ...pageFor('coverRequests'),
          })
        : prisma.coverRequest.findMany({
            where: {
              OR: [
                { requesterId: caller.employeeId },
                { substituteId: caller.employeeId },
              ],
            },
            orderBy: { createdAt: 'desc' },
            ...pageFor('coverRequests'),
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
