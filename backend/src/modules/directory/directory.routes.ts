import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import {
  requireAuth,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middleware/auth.js';
import { validatePasswordStrength, type UserSession } from '../auth/auth.utils.js';
import { emitWorkspaceEvent } from '../events/events.hub.js';

export const directoryRouter = Router();

const PROTECTED_EMP_IDS = new Set(['mic-pri-001', '1382']);
const PROTECTED_EMAILS = new Set([
  'principal@mictech.edu.in',
  'prasad.1382@mictech.edu.in',
]);
const PROTECTED_USER_IDS = new Set(['usr-pri-001', 'usr-hod-1382']);

const createMemberSchema = z.object({
  employeeId: z.string().trim().min(1, 'Employee ID is required.'),
  name: z.string().trim().min(1, 'Name is required.'),
  email: z.string().trim().email('Valid institutional email is required.'),
  department: z.string().trim().min(1, 'Department is required.'),
  role: z.enum(['Faculty', 'Intern', 'Staff', 'HOD']).optional().default('Faculty'),
  roles: z.array(z.string()).optional(),
  isTeachingHod: z.boolean().optional().default(false),
  designation: z.string().trim().optional(),
  assignedSubjects: z.array(z.string()).optional().default([]),
  assignedSections: z.array(z.string()).optional().default([]),
  expertise: z.array(z.string()).optional().default([]),
  password: z.string().min(1, 'Password is required.'),
});

const updateMemberSchema = z.object({
  employeeId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  department: z.string().trim().min(1).optional(),
  role: z.enum(['Faculty', 'Intern', 'Staff', 'HOD']).optional(),
  designation: z.string().trim().min(1).optional(),
  assignedSubjects: z.array(z.string()).optional(),
  assignedSections: z.array(z.string()).optional(),
  expertise: z.array(z.string()).optional(),
  accountStatus: z.enum(['Active', 'Inactive', 'Pending Employee ID']).optional(),
  employmentStatus: z.string().trim().min(1).optional(),
  password: z.string().min(1).optional(),
});

export function isPrincipal(user: UserSession): boolean {
  return user.roles.includes('Principal');
}

export function isHodOnly(user: UserSession): boolean {
  return user.roles.includes('HOD') && !isPrincipal(user);
}

export function isProtectedMember(
  caller: UserSession,
  member: {
    id: string;
    authAccountId: string | null;
    employeeId: string | null;
    email: string | null;
    role: string;
  },
  linkedUser?: {
    id: string;
    employeeId: string;
    email: string;
    primaryRole: string;
    isProtectedPrimary: boolean;
  } | null
): boolean {
  const empId = (member.employeeId || linkedUser?.employeeId || '').trim().toLowerCase();
  const email = (member.email || linkedUser?.email || '').trim().toLowerCase();
  const uid = (member.authAccountId || linkedUser?.id || '').trim().toLowerCase();

  if (
    caller.id.toLowerCase() === uid ||
    (caller.employeeId && empId && caller.employeeId.toLowerCase() === empId) ||
    caller.email.toLowerCase() === email
  ) {
    return true;
  }

  return Boolean(
    linkedUser?.isProtectedPrimary ||
      linkedUser?.primaryRole === 'Principal' ||
      member.role === 'Principal' ||
      PROTECTED_EMP_IDS.has(empId) ||
      PROTECTED_EMAILS.has(email) ||
      PROTECTED_USER_IDS.has(uid)
  );
}

export function assertManageScope(
  caller: UserSession,
  targetDepartment: string,
  targetRole: string
): void {
  if (isPrincipal(caller)) return;
  if (!isHodOnly(caller)) {
    throw new AppError(403, 'FORBIDDEN', 'Insufficient permissions to manage directory.');
  }
  if (!caller.department || targetDepartment !== caller.department) {
    throw new AppError(
      403,
      'DEPARTMENT_SCOPE_FORBIDDEN',
      'HOD can only manage members inside their own department.'
    );
  }
  if (targetRole === 'HOD' || targetRole === 'Principal') {
    throw new AppError(
      403,
      'ROLE_SCOPE_FORBIDDEN',
      'HOD cannot manage HOD or Principal accounts.'
    );
  }
}

function assertValidPassword(password: string): void {
  const failed = validatePasswordStrength(password);
  if (failed.length > 0) {
    throw new AppError(
      400,
      'WEAK_PASSWORD',
      `Password must include ${failed.join(', ')}.`,
      { failedRules: failed }
    );
  }
}

function toDirectoryResponse(row: {
  id: string;
  authAccountId: string | null;
  employeeId: string | null;
  name: string;
  email: string | null;
  department: string;
  role: string;
  roles: unknown;
  isTeachingHod: boolean;
  designation: string;
  assignedSubjects: unknown;
  assignedSections: unknown;
  expertise: unknown;
  accountStatus: string;
  employmentStatus: string;
  hasMissingEmployeeId: boolean;
  deletedAt: Date | null;
}) {
  return {
    id: row.id,
    authAccountId: row.authAccountId,
    employeeId: row.employeeId ?? '',
    name: row.name,
    email: row.email ?? '',
    department: row.department,
    role: row.role,
    roles: Array.isArray(row.roles) ? row.roles : [row.role],
    isTeachingHod: row.isTeachingHod,
    designation: row.designation,
    assignedSubjects: Array.isArray(row.assignedSubjects) ? row.assignedSubjects : [],
    assignedSections: Array.isArray(row.assignedSections) ? row.assignedSections : [],
    expertise: Array.isArray(row.expertise) ? row.expertise : [],
    accountStatus: row.accountStatus,
    employmentStatus: row.employmentStatus,
    hasMissingEmployeeId: row.hasMissingEmployeeId,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

// GET /api/v1/directory
directoryRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const includeDeleted =
      String(req.query.includeDeleted || '').toLowerCase() === 'true' &&
      (isPrincipal(caller) || isHodOnly(caller));
    const requestedDept =
      typeof req.query.department === 'string' && req.query.department.trim()
        ? req.query.department.trim()
        : undefined;

    const department = isPrincipal(caller) ? requestedDept : caller.department ?? undefined;

    const rows = await prisma.facultyDirectory.findMany({
      where: {
        ...(department ? { department } : {}),
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      orderBy: { name: 'asc' },
    });

    res.status(200).json(rows.map(toDirectoryResponse));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/directory
directoryRouter.post(
  '/',
  requireAuth,
  requireRoles('HOD', 'Principal'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const body = createMemberSchema.parse(req.body);
      assertManageScope(caller, body.department, body.role);
      assertValidPassword(body.password);

      const normalizedEmail = body.email.toLowerCase();
      const existing = await prisma.user.findFirst({
        where: {
          OR: [
            { employeeId: { equals: body.employeeId, mode: 'insensitive' } },
            { email: { equals: normalizedEmail, mode: 'insensitive' } },
          ],
        },
      });
      if (existing) {
        throw new AppError(
          409,
          'DUPLICATE_ACCOUNT',
          'An account with this Employee ID or email already exists.'
        );
      }

      const authRoles =
        body.role === 'HOD' && body.isTeachingHod
          ? ['HOD', 'Faculty']
          : [body.role === 'Intern' || body.role === 'Staff' ? 'Faculty' : body.role];
      const primaryRole = body.role === 'HOD' ? 'HOD' : 'Faculty';
      const userId = `usr-${body.employeeId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const passwordHash = await bcrypt.hash(body.password, 10);
      const designation =
        body.designation || (body.role === 'HOD' ? 'Head of Department' : `${body.department} ${body.role}`);

      const [, member] = await prisma.$transaction([
        prisma.user.create({
          data: {
            id: userId,
            employeeId: body.employeeId,
            email: normalizedEmail,
            passwordHash,
            name: body.name,
            designation,
            primaryRole,
            roles: authRoles,
            isTeachingHod: Boolean(body.isTeachingHod && body.role === 'HOD'),
            department: body.department,
            assignedSubjects: body.assignedSubjects,
            assignedSections: body.assignedSections,
            isProtectedPrimary: false,
            accountStatus: 'Active',
          },
        }),
        prisma.facultyDirectory.create({
          data: {
            id: body.employeeId,
            authAccountId: userId,
            employeeId: body.employeeId,
            name: body.name,
            email: normalizedEmail,
            department: body.department,
            role: body.role,
            roles: authRoles,
            isTeachingHod: Boolean(body.isTeachingHod && body.role === 'HOD'),
            designation,
            assignedSubjects: body.assignedSubjects,
            assignedSections: body.assignedSections,
            expertise: body.expertise.length > 0 ? body.expertise : body.assignedSubjects,
            accountStatus: 'Active',
            employmentStatus: 'Active',
            hasMissingEmployeeId: false,
          },
        }),
      ]);

      emitWorkspaceEvent('directory.updated', { id: member.id, department: member.department });
      res.status(201).json(toDirectoryResponse(member));
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/v1/directory/:memberId
directoryRouter.patch(
  '/:memberId',
  requireAuth,
  requireRoles('HOD', 'Principal'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const memberId = String(req.params.memberId);
      const updates = updateMemberSchema.parse(req.body);

      const member = await prisma.facultyDirectory.findUnique({ where: { id: memberId } });
      if (!member || member.deletedAt) {
        throw new AppError(404, 'MEMBER_NOT_FOUND', 'Directory member not found.');
      }

      const targetDept = updates.department ?? member.department;
      const targetRole = updates.role ?? member.role;
      assertManageScope(caller, member.department, member.role);
      assertManageScope(caller, targetDept, targetRole);

      const linkedUser = member.authAccountId
        ? await prisma.user.findUnique({ where: { id: member.authAccountId } })
        : null;
      const touchesProtectedField =
        updates.accountStatus === 'Inactive' ||
        (updates.role !== undefined && updates.role !== member.role) ||
        (updates.employeeId !== undefined && updates.employeeId !== member.employeeId) ||
        (updates.department !== undefined && updates.department !== member.department);
      if (touchesProtectedField && isProtectedMember(caller, member, linkedUser)) {
        throw new AppError(
          403,
          'PROTECTED_ACCOUNT',
          'Primary or self accounts cannot be deactivated or have identity fields altered.'
        );
      }

      const nextEmployeeId = updates.employeeId ?? (member.employeeId || '');
      const nextEmail = (updates.email ?? member.email ?? '').trim().toLowerCase();
      const hasValidActivationFields =
        Boolean(nextEmployeeId) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail);

      if (updates.password) {
        assertValidPassword(updates.password);
      }

      const isActivating = member.hasMissingEmployeeId && hasValidActivationFields;
      const updated = await prisma.$transaction(async (tx) => {
        let authAccountId = member.authAccountId;

        if (isActivating || authAccountId) {
          const passwordHash = updates.password
            ? await bcrypt.hash(updates.password, 10)
            : undefined;

          if (authAccountId) {
            await tx.user.update({
              where: { id: authAccountId },
              data: {
                ...(updates.employeeId ? { employeeId: updates.employeeId } : {}),
                ...(updates.email ? { email: nextEmail } : {}),
                ...(updates.name ? { name: updates.name } : {}),
                ...(updates.department ? { department: updates.department } : {}),
                ...(updates.designation ? { designation: updates.designation } : {}),
                ...(updates.assignedSubjects ? { assignedSubjects: updates.assignedSubjects } : {}),
                ...(updates.assignedSections ? { assignedSections: updates.assignedSections } : {}),
                ...(updates.accountStatus ? { accountStatus: updates.accountStatus } : {}),
                ...(passwordHash ? { passwordHash } : {}),
              },
            });
            if (updates.accountStatus === 'Inactive') {
              await tx.refreshToken.updateMany({
                where: { userId: authAccountId, revokedAt: null },
                data: { revokedAt: new Date() },
              });
            }
          } else if (isActivating) {
            const conflict = await tx.user.findFirst({
              where: {
                OR: [
                  { employeeId: { equals: nextEmployeeId, mode: 'insensitive' } },
                  { email: { equals: nextEmail, mode: 'insensitive' } },
                ],
              },
            });
            if (conflict) {
              throw new AppError(
                409,
                'DUPLICATE_ACCOUNT',
                'An account with this Employee ID or email already exists.'
              );
            }
            const newUserId = `usr-${nextEmployeeId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
            const defaultHash = passwordHash ?? (await bcrypt.hash(`CSE@${nextEmployeeId}`, 10));
            await tx.user.create({
              data: {
                id: newUserId,
                employeeId: nextEmployeeId,
                email: nextEmail,
                passwordHash: defaultHash,
                name: updates.name ?? member.name,
                designation: updates.designation ?? member.designation,
                primaryRole: targetRole === 'HOD' ? 'HOD' : 'Faculty',
                roles: Array.isArray(member.roles) ? member.roles : [targetRole],
                isTeachingHod: member.isTeachingHod,
                department: targetDept,
                assignedSubjects:
                  updates.assignedSubjects ?? (member.assignedSubjects as string[]),
                assignedSections:
                  updates.assignedSections ?? (member.assignedSections as string[]),
                isProtectedPrimary: false,
                accountStatus: 'Active',
              },
            });
            authAccountId = newUserId;
          }
        }

        if (
          updates.employeeId &&
          member.employeeId &&
          !member.hasMissingEmployeeId &&
          updates.employeeId !== member.employeeId
        ) {
          const oldEmpId = member.employeeId;
          const newEmpId = updates.employeeId;
          await Promise.all([
            tx.timetableEntry.updateMany({
              where: { employeeId: oldEmpId },
              data: { employeeId: newEmpId },
            }),
            tx.leaveApplication.updateMany({
              where: { facultyId: oldEmpId },
              data: { facultyId: newEmpId },
            }),
            tx.coverRequest.updateMany({
              where: { requesterId: oldEmpId },
              data: { requesterId: newEmpId },
            }),
            tx.coverRequest.updateMany({
              where: { substituteId: oldEmpId },
              data: { substituteId: newEmpId },
            }),
            tx.coverAssignment.updateMany({
              where: { substituteId: oldEmpId },
              data: { substituteId: newEmpId },
            }),
            tx.notification.updateMany({
              where: { recipientId: oldEmpId },
              data: { recipientId: newEmpId },
            }),
          ]);
        }

        return tx.facultyDirectory.update({
          where: { id: member.id },
          data: {
            authAccountId,
            ...(updates.employeeId ? { employeeId: updates.employeeId } : {}),
            ...(updates.name ? { name: updates.name } : {}),
            ...(updates.email ? { email: nextEmail } : {}),
            ...(updates.department ? { department: updates.department } : {}),
            ...(updates.role ? { role: updates.role } : {}),
            ...(updates.designation ? { designation: updates.designation } : {}),
            ...(updates.assignedSubjects ? { assignedSubjects: updates.assignedSubjects } : {}),
            ...(updates.assignedSections ? { assignedSections: updates.assignedSections } : {}),
            ...(updates.expertise ? { expertise: updates.expertise } : {}),
            ...(isActivating
              ? {
                  accountStatus: 'Active',
                  employmentStatus: 'Active',
                  hasMissingEmployeeId: false,
                }
              : {
                  ...(updates.accountStatus ? { accountStatus: updates.accountStatus } : {}),
                  ...(updates.employmentStatus
                    ? { employmentStatus: updates.employmentStatus }
                    : {}),
                }),
          },
        });
      });

      emitWorkspaceEvent('directory.updated', { id: updated.id, department: updated.department });
      res.status(200).json(toDirectoryResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);

const updatePasswordSchema = z.object({
  newPassword: z.string().min(1, 'New password is required.'),
  employeeId: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
});

// PATCH /api/v1/directory/:memberId/password
directoryRouter.patch(
  '/:memberId/password',
  requireAuth,
  requireRoles('HOD', 'Principal'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const memberId = String(req.params.memberId);
      const { newPassword, employeeId, email } = updatePasswordSchema.parse(req.body);
      assertValidPassword(newPassword);

      const member = await prisma.facultyDirectory.findUnique({ where: { id: memberId } });
      if (!member || member.deletedAt) {
        throw new AppError(404, 'MEMBER_NOT_FOUND', 'Directory member not found.');
      }

      assertManageScope(caller, member.department, member.role);
      const linkedUser = member.authAccountId
        ? await prisma.user.findUnique({ where: { id: member.authAccountId } })
        : null;
      if (
        caller.id !== member.authAccountId &&
        isProtectedMember(caller, member, linkedUser)
      ) {
        throw new AppError(
          403,
          'PROTECTED_ACCOUNT',
          'Cannot reset password for another protected account.'
        );
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      const now = new Date();
      let resolvedAccountId = member.authAccountId;
      let resolvedEmployeeId = employeeId ?? (member.employeeId || '');
      let resolvedEmail = (email ?? member.email ?? '').trim().toLowerCase();

      await prisma.$transaction(async (tx) => {
        if (member.authAccountId) {
          await tx.user.update({
            where: { id: member.authAccountId },
            data: { passwordHash },
          });
          await tx.refreshToken.updateMany({
            where: { userId: member.authAccountId, revokedAt: null },
            data: { revokedAt: now },
          });
          await tx.otpSession.updateMany({
            where: { userId: member.authAccountId, consumedAt: null },
            data: { consumedAt: now },
          });
          await tx.resetToken.updateMany({
            where: { userId: member.authAccountId, consumedAt: null },
            data: { consumedAt: now },
          });
          return;
        }

        const nextEmpId = resolvedEmployeeId;
        const nextEmail = resolvedEmail;
        if (!nextEmpId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
          throw new AppError(
            400,
            'ACTIVATION_FIELDS_REQUIRED',
            'Valid employeeId and email are required to activate a pending member.'
          );
        }

        const newUserId = `usr-${nextEmpId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        await tx.user.create({
          data: {
            id: newUserId,
            employeeId: nextEmpId,
            email: nextEmail,
            passwordHash,
            name: member.name,
            designation: member.designation,
            primaryRole: member.role === 'HOD' ? 'HOD' : 'Faculty',
            roles: Array.isArray(member.roles) ? member.roles : [member.role],
            isTeachingHod: member.isTeachingHod,
            department: member.department,
            assignedSubjects: (member.assignedSubjects as string[]) ?? [],
            assignedSections: (member.assignedSections as string[]) ?? [],
            isProtectedPrimary: false,
            accountStatus: 'Active',
          },
        });
        await tx.facultyDirectory.update({
          where: { id: member.id },
          data: {
            authAccountId: newUserId,
            employeeId: nextEmpId,
            email: nextEmail,
            accountStatus: 'Active',
            employmentStatus: 'Active',
            hasMissingEmployeeId: false,
          },
        });
        resolvedAccountId = newUserId;
        resolvedEmployeeId = nextEmpId;
        resolvedEmail = nextEmail;
      });

      res.status(200).json({
        message: 'Password updated successfully.',
        accountId: resolvedAccountId,
        employeeId: resolvedEmployeeId,
        email: resolvedEmail,
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/v1/directory/:memberId
directoryRouter.delete(
  '/:memberId',
  requireAuth,
  requireRoles('HOD', 'Principal'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const memberId = String(req.params.memberId);

      const member = await prisma.facultyDirectory.findUnique({ where: { id: memberId } });
      if (!member) {
        const directUser = await prisma.user.findUnique({ where: { id: memberId } });
        if (
          directUser &&
          isProtectedMember(
            caller,
            {
              id: directUser.id,
              authAccountId: directUser.id,
              employeeId: directUser.employeeId,
              email: directUser.email,
              role: directUser.primaryRole,
            },
            directUser
          )
        ) {
          throw new AppError(
            403,
            'PROTECTED_ACCOUNT',
            'Primary or self accounts cannot be deleted.'
          );
        }
        throw new AppError(404, 'MEMBER_NOT_FOUND', 'Directory member not found.');
      }

      const linkedUser = member.authAccountId
        ? await prisma.user.findUnique({ where: { id: member.authAccountId } })
        : null;

      if (isProtectedMember(caller, member, linkedUser)) {
        throw new AppError(
          403,
          'PROTECTED_ACCOUNT',
          'Primary or self accounts cannot be deleted.'
        );
      }

      assertManageScope(caller, member.department, member.role);

      const now = new Date();
      const targetEmpId = (member.employeeId || linkedUser?.employeeId || '').trim();
      await prisma.$transaction(async (tx) => {
        await tx.facultyDirectory.update({
          where: { id: member.id },
          data: { deletedAt: now, accountStatus: 'Inactive' },
        });
        if (targetEmpId) {
          await tx.coverRequest.updateMany({
            where: { substituteId: targetEmpId, status: 'Pending' },
            data: { status: 'Declined', respondedAt: now },
          });

          const subAssignments = await tx.coverAssignment.findMany({
            where: { substituteId: targetEmpId },
            select: {
              id: true,
              leaveApplicationId: true,
              subject: true,
              className: true,
              leaveDate: true,
            },
          });
          if (subAssignments.length > 0) {
            const parentIds = [...new Set(subAssignments.map((a) => a.leaveApplicationId))];
            const openLeaves = await tx.leaveApplication.findMany({
              where: {
                id: { in: parentIds },
                approvalStatus: {
                  notIn: [
                    'Approved by Principal',
                    'Rejected',
                    'Rejected by Principal',
                    'Cancelled',
                    'Withdrawn',
                  ],
                },
              },
              select: { id: true, facultyId: true },
            });
            const openMap = new Map(openLeaves.map((l) => [l.id, l.facultyId]));
            const toRelease = subAssignments.filter((a) => openMap.has(a.leaveApplicationId));
            if (toRelease.length > 0) {
              await tx.coverAssignment.deleteMany({
                where: { id: { in: toRelease.map((a) => a.id) } },
              });
              await tx.notification.createMany({
                data: toRelease.map((a) => ({
                  id: `NTF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                  recipientId: openMap.get(a.leaveApplicationId)!,
                  type: 'Cover released',
                  title: `Class Cover Released — ${member.name}`,
                  message: `Substitute ${member.name} was removed from the directory. Please reassign cover for ${a.subject} (${a.className}) on ${a.leaveDate} (${a.leaveApplicationId}).`,
                })),
              });
            }
          }
        }
        if (linkedUser) {
          await tx.user.update({
            where: { id: linkedUser.id },
            data: { deletedAt: now, accountStatus: 'Inactive' },
          });
          await tx.refreshToken.updateMany({
            where: { userId: linkedUser.id, revokedAt: null },
            data: { revokedAt: now },
          });
        }
      });

      emitWorkspaceEvent('directory.updated', { id: member.id, department: member.department });
      res.status(200).json({ message: 'Member soft-deleted successfully.', id: member.id });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/directory/restore
directoryRouter.post(
  '/restore',
  requireAuth,
  requireRoles('HOD', 'Principal'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const caller = req.user!;
      const requestedDept =
        typeof req.body?.department === 'string' && req.body.department.trim()
          ? req.body.department.trim()
          : undefined;
      const department = isPrincipal(caller) ? requestedDept : caller.department ?? undefined;

      const toRestore = await prisma.facultyDirectory.findMany({
        where: {
          deletedAt: { not: null },
          ...(department ? { department } : {}),
          ...(isHodOnly(caller) ? { role: { notIn: ['HOD', 'Principal'] } } : {}),
        },
        select: { id: true, authAccountId: true },
      });

      if (toRestore.length === 0) {
        res.status(200).json({ restoredCount: 0 });
        return;
      }

      const dirIds = toRestore.map((m) => m.id);
      const userIds = toRestore
        .map((m) => m.authAccountId)
        .filter((id): id is string => Boolean(id));

      await prisma.$transaction(async (tx) => {
        await tx.facultyDirectory.updateMany({
          where: { id: { in: dirIds } },
          data: { deletedAt: null, accountStatus: 'Active' },
        });
        if (userIds.length > 0) {
          await tx.user.updateMany({
            where: { id: { in: userIds } },
            data: { deletedAt: null, accountStatus: 'Active' },
          });
        }
      });

      emitWorkspaceEvent('directory.updated', {
        restoredCount: toRestore.length,
        ...(department ? { department } : {}),
      });
      res.status(200).json({ restoredCount: toRestore.length });
    } catch (err) {
      next(err);
    }
  }
);
