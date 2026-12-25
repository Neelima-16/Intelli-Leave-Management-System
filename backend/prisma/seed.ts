import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma.js';
// @ts-expect-error -- reusing canonical ESM seed fixtures directly from frontend
import { MOCK_USERS } from '../../src/data/mockUsers.js';
import {
  FACULTY_DIRECTORY,
  TIMETABLES,
  INITIAL_LEAVE_APPLICATIONS,
  INITIAL_COVER_REQUESTS,
  INITIAL_COVER_ASSIGNMENTS,
  INITIAL_APPROVAL_HISTORY,
  INITIAL_NOTIFICATIONS,
  // @ts-expect-error -- reusing canonical ESM seed fixtures directly from frontend
} from '../../src/data/institutionalData.js';

const PROTECTED_IDS = new Set(['usr-pri-001', 'usr-hod-1382']);

export async function seedDatabase({ disconnect = true } = {}) {
  try {
    for (const u of MOCK_USERS) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    await prisma.user.upsert({
      where: { id: u.id },
      update: {},
      create: {
        id: u.id,
        employeeId: u.employeeId,
        email: u.email,
        passwordHash,
        name: u.name,
        designation: u.designation,
        primaryRole: u.role,
        roles: u.roles ?? [u.role],
        isTeachingHod: Boolean(u.isTeachingHod),
        department: u.department ?? null,
        assignedSubjects: u.assignedSubjects ?? [],
        assignedSections: u.assignedSections ?? [],
        isProtectedPrimary: Boolean(u.isPrimaryDemo) || PROTECTED_IDS.has(u.id),
        accountStatus: u.accountStatus ?? 'Active',
      },
    });
  }

  for (const m of FACULTY_DIRECTORY) {
    await prisma.facultyDirectory.upsert({
      where: { id: m.id },
      update: {},
      create: {
        id: m.id,
        authAccountId: m.employeeId ? (m.employeeId === '1382' ? 'usr-hod-1382' : `usr-cse-${m.employeeId}`) : null,
        employeeId: m.employeeId ?? null,
        name: m.name,
        email: m.email ?? null,
        department: m.department,
        role: m.role ?? 'Faculty',
        roles: m.roles ?? [m.role ?? 'Faculty'],
        isTeachingHod: Boolean(m.isTeachingHod),
        designation: m.designation ?? 'CSE Faculty',
        assignedSubjects: m.assignedSubjects ?? [],
        assignedSections: m.assignedSections ?? [],
        expertise: m.expertise ?? [],
        accountStatus: m.accountStatus ?? 'Active',
        employmentStatus: m.employmentStatus ?? 'Active',
        hasMissingEmployeeId: Boolean(m.hasMissingEmployeeId),
      },
    });
  }

  await prisma.timetableEntry.createMany({
    skipDuplicates: true,
    data: TIMETABLES.map((t: Record<string, unknown>) => ({
      id: String(t.id),
      employeeId: String(t.employeeId),
      facultyName: String(t.facultyName),
      department: String(t.department),
      day: String(t.day),
      period: typeof t.period === 'number' ? t.period : null,
      startTime: String(t.startTime),
      endTime: String(t.endTime),
      subject: String(t.subject),
      className: String(t.className),
      room: t.room ? String(t.room) : null,
      yearOfStudy: t.yearOfStudy ? String(t.yearOfStudy) : null,
      semester: t.semester ? String(t.semester) : null,
    })),
  });

  for (const app of INITIAL_LEAVE_APPLICATIONS) {
    await prisma.leaveApplication.upsert({
      where: { id: app.id },
      update: {},
      create: {
        id: app.id,
        facultyId: app.facultyId,
        facultyName: app.facultyName,
        department: app.department,
        leaveDate: app.leaveDate,
        leaveEndDate: app.leaveEndDate ?? app.leaveDate,
        durationDays: typeof app.durationDays === 'number' ? app.durationDays : 1,
        semesterId: app.semesterId ?? 'CSE-III-2026-27',
        semesterLabel: app.semesterLabel ?? null,
        timetableSemester: app.timetableSemester ?? null,
        leaveType: app.leaveType,
        reason: app.reason ?? '',
        supportingDocName: app.supportingDocName ?? null,
        salaryDeductionAcknowledged: Boolean(app.salaryDeductionAcknowledged),
        clEntitlementSnapshot: app.clEntitlementSnapshot ?? undefined,
        sclEntitlementSnapshot: app.sclEntitlementSnapshot ?? undefined,
        approvalStatus: app.approvalStatus,
        approvalStage: app.approvalStage ?? null,
        requiresIndependentReview: Boolean(app.requiresIndependentReview),
        hodDecision: app.hodDecision ?? null,
        hodRemarks: app.hodRemarks ?? '',
        hodActionBy: app.hodActionBy ?? null,
        hodActionAt: app.hodActionAt ? new Date(app.hodActionAt) : null,
        principalDecision: app.principalDecision ?? null,
        principalRemarks: app.principalRemarks ?? '',
        principalActionBy: app.principalActionBy ?? null,
        principalActionAt: app.principalActionAt ? new Date(app.principalActionAt) : null,
        affectedSlots: {
          create: (app.affectedClasses ?? []).map((slot: Record<string, unknown>) => ({
            id: `${app.id}::${String(slot.id)}`,
            timetableEntryId: slot.timetableEntryId ? String(slot.timetableEntryId) : null,
            date: String(slot.date ?? app.leaveDate),
            period: typeof slot.period === 'number' ? slot.period : null,
            startTime: String(slot.startTime),
            endTime: String(slot.endTime),
            className: String(slot.className),
            subject: String(slot.subject),
            room: slot.room ? String(slot.room) : null,
            yearOfStudy: slot.yearOfStudy ? String(slot.yearOfStudy) : null,
            semester: slot.semester ? String(slot.semester) : null,
          })),
        },
      },
    });
  }

  await prisma.coverRequest.createMany({
    skipDuplicates: true,
    data: INITIAL_COVER_REQUESTS.map((cr: Record<string, unknown>) => {
      const rawSlotId = String(cr.classSlotId);
      const prefixedSlotId = rawSlotId.includes('::')
        ? rawSlotId
        : `${String(cr.leaveApplicationId)}::${rawSlotId}`;
      return {
        id: String(cr.id),
        leaveApplicationId: String(cr.leaveApplicationId),
        classSlotId: prefixedSlotId,
        leaveDate: String(cr.leaveDate),
        period: typeof cr.period === 'number' ? cr.period : null,
        startTime: String(cr.startTime),
        endTime: String(cr.endTime),
        className: String(cr.className),
        subject: String(cr.subject),
        department: String(cr.department),
        requesterId: String(cr.requesterId),
        requesterName: String(cr.requesterName),
        substituteId: String(cr.substituteId),
        substituteName: String(cr.substituteName),
        status: String(cr.status ?? 'Pending'),
        createdAt: cr.createdAt ? new Date(String(cr.createdAt)) : new Date(),
        respondedAt: cr.respondedAt ? new Date(String(cr.respondedAt)) : null,
      };
    }),
  });

  await prisma.coverAssignment.createMany({
    skipDuplicates: true,
    data: INITIAL_COVER_ASSIGNMENTS.map((ca: Record<string, unknown>) => {
      const rawSlotId = String(ca.classSlotId);
      const prefixedSlotId = rawSlotId.includes('::')
        ? rawSlotId
        : `${String(ca.leaveApplicationId)}::${rawSlotId}`;
      return {
        id: String(ca.id),
        leaveApplicationId: String(ca.leaveApplicationId),
        classSlotId: prefixedSlotId,
        leaveDate: String(ca.leaveDate),
        period: typeof ca.period === 'number' ? ca.period : null,
        startTime: String(ca.startTime),
        endTime: String(ca.endTime),
        className: String(ca.className),
        subject: String(ca.subject),
        substituteId: String(ca.substituteId),
        substituteName: String(ca.substituteName),
        assignedAt: ca.assignedAt ? new Date(String(ca.assignedAt)) : new Date(),
      };
    }),
  });

  await prisma.approvalHistory.createMany({
    skipDuplicates: true,
    data: INITIAL_APPROVAL_HISTORY.map((h: Record<string, unknown>) => ({
      id: String(h.id),
      leaveApplicationId: String(h.leaveApplicationId),
      action: String(h.action),
      actor: String(h.actor),
      actorRole: String(h.actorRole),
      remarks: String(h.remarks ?? ''),
      timestamp: h.timestamp ? new Date(String(h.timestamp)) : new Date(),
    })),
  });

  await prisma.notification.createMany({
    skipDuplicates: true,
    data: INITIAL_NOTIFICATIONS.map((n: Record<string, unknown>) => ({
      id: String(n.id),
      recipientId: String(n.recipientId),
      type: String(n.type),
      title: String(n.title),
      message: String(n.message),
      read: Boolean(n.read),
      timestamp: n.timestamp ? new Date(String(n.timestamp)) : new Date(),
    })),
  });

  const summary = {
    users: await prisma.user.count(),
    facultyDirectory: await prisma.facultyDirectory.count(),
    timetables: await prisma.timetableEntry.count(),
    leaveApplications: await prisma.leaveApplication.count(),
    coverRequests: await prisma.coverRequest.count(),
    coverAssignments: await prisma.coverAssignment.count(),
    approvalHistory: await prisma.approvalHistory.count(),
    notifications: await prisma.notification.count(),
  };
  console.log('Seed complete:', summary);
    return summary;
  } finally {
    if (disconnect) {
      await prisma.$disconnect();
    }
  }
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (entryPath === fileURLToPath(import.meta.url)) {
  seedDatabase({ disconnect: true }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
