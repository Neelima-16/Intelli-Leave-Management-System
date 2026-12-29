import { prisma } from '../../lib/prisma.js';
import { getWeekdayName, isApprovedStatus } from '../leaves/leave.helpers.js';
import {
  inferYearAndSemester,
  normalizeSubjectKey,
  timesOverlap,
} from '../timetable/timetable.helpers.js';

export interface SubstituteRecommendation {
  employeeId: string;
  name: string;
  department: string;
  priorityTier: 1 | 2 | 3;
  priorityLabel: string;
}

export async function findSubstituteConflicts(opts: {
  substituteId: string;
  leaveDate: string;
  startTime: string;
  endTime: string;
  semester?: string | null;
  excludeLeaveApplicationId?: string | null;
}): Promise<string[]> {
  const conflicts: string[] = [];
  const weekday = getWeekdayName(opts.leaveDate);

  const [slots, covers, approvedLeaves] = await Promise.all([
    prisma.timetableEntry.findMany({
      where: { employeeId: opts.substituteId, day: weekday },
    }),
    prisma.coverAssignment.findMany({
      where: { substituteId: opts.substituteId, leaveDate: opts.leaveDate },
    }),
    prisma.leaveApplication.findMany({
      where: { facultyId: opts.substituteId },
      select: { id: true, leaveDate: true, leaveEndDate: true, approvalStatus: true },
    }),
  ]);

  const onApprovedLeave = approvedLeaves.find((app) => {
    if (opts.excludeLeaveApplicationId && app.id === opts.excludeLeaveApplicationId) return false;
    if (!isApprovedStatus(app.approvalStatus)) return false;
    const end = app.leaveEndDate || app.leaveDate;
    return opts.leaveDate >= app.leaveDate && opts.leaveDate <= end;
  });
  if (onApprovedLeave) {
    conflicts.push(
      `Substitute is on approved leave (${onApprovedLeave.id}) on ${opts.leaveDate}.`
    );
  }

  for (const tt of slots) {
    if (opts.semester) {
      const ttSem = inferYearAndSemester(tt.className, tt).semester;
      if (ttSem !== opts.semester) continue;
    }
    if (timesOverlap(opts.startTime, opts.endTime, tt.startTime, tt.endTime)) {
      conflicts.push(
        `Timetable clash: ${tt.className} ${tt.subject} (${tt.startTime}–${tt.endTime}).`
      );
    }
  }

  for (const ca of covers) {
    if (
      opts.excludeLeaveApplicationId &&
      ca.leaveApplicationId === opts.excludeLeaveApplicationId
    ) {
      continue;
    }
    if (timesOverlap(opts.startTime, opts.endTime, ca.startTime, ca.endTime)) {
      conflicts.push(
        `Already covering ${ca.className} ${ca.subject} (${ca.startTime}–${ca.endTime}) on ${opts.leaveDate}.`
      );
    }
  }

  return conflicts;
}

export async function getSubstituteRecommendations(opts: {
  requesterId: string;
  department: string;
  leaveDate: string;
  startTime: string;
  endTime: string;
  section?: string;
  subject?: string;
  semester?: string;
}): Promise<SubstituteRecommendation[]> {
  const weekday = getWeekdayName(opts.leaveDate);
  const targetSemester =
    opts.section || opts.semester
      ? inferYearAndSemester(opts.section || '', { semester: opts.semester }).semester
      : null;

  const [directory, timetables, covers, leaves] = await Promise.all([
    prisma.facultyDirectory.findMany({
      where: {
        department: opts.department,
        deletedAt: null,
        hasMissingEmployeeId: false,
        accountStatus: 'Active',
      },
    }),
    prisma.timetableEntry.findMany({
      where: { department: opts.department, day: weekday },
    }),
    prisma.coverAssignment.findMany({
      where: { leaveDate: opts.leaveDate },
    }),
    prisma.leaveApplication.findMany({
      where: { department: opts.department },
      select: { facultyId: true, leaveDate: true, leaveEndDate: true, approvalStatus: true },
    }),
  ]);

  const semTimetables = targetSemester
    ? timetables.filter(
        (t) => inferYearAndSemester(t.className, t).semester === targetSemester
      )
    : timetables;

  const targetSection = (opts.section || '').trim().toLowerCase();
  const targetSubKey = normalizeSubjectKey(opts.subject || '');

  const results: SubstituteRecommendation[] = [];
  const seen = new Set<string>();

  for (const person of directory) {
    const empId = person.employeeId || '';
    if (!empId || empId === opts.requesterId || seen.has(empId)) continue;
    const roles = Array.isArray(person.roles) ? (person.roles as string[]) : [person.role];
    const isTeachingCapable =
      person.role === 'Faculty' || person.isTeachingHod || roles.includes('Faculty');
    if (!isTeachingCapable) continue;
    seen.add(empId);

    const hasTimetableClash = semTimetables.some(
      (t) =>
        t.employeeId === empId &&
        timesOverlap(opts.startTime, opts.endTime, t.startTime, t.endTime)
    );
    if (hasTimetableClash) continue;

    const hasCoverClash = covers.some(
      (c) =>
        c.substituteId === empId &&
        timesOverlap(opts.startTime, opts.endTime, c.startTime, c.endTime)
    );
    if (hasCoverClash) continue;

    const onApprovedLeave = leaves.some((app) => {
      if (app.facultyId !== empId || !isApprovedStatus(app.approvalStatus)) return false;
      const end = app.leaveEndDate || app.leaveDate;
      return opts.leaveDate >= app.leaveDate && opts.leaveDate <= end;
    });
    if (onApprovedLeave) continue;

    const sections = Array.isArray(person.assignedSections)
      ? (person.assignedSections as string[]).map((s) => s.toLowerCase())
      : [];
    const subjects = Array.isArray(person.assignedSubjects)
      ? (person.assignedSubjects as string[]).map((s) => normalizeSubjectKey(s))
      : [];

    let priorityTier: 1 | 2 | 3 = 3;
    let priorityLabel = 'Priority 3 – Other Available Faculty';

    if (targetSection && sections.includes(targetSection)) {
      priorityTier = 1;
      priorityLabel = 'Priority 1 – Same Section';
    } else if (targetSubKey && subjects.includes(targetSubKey)) {
      priorityTier = 2;
      priorityLabel = 'Priority 2 – Same Subject';
    }

    results.push({
      employeeId: empId,
      name: person.name,
      department: person.department,
      priorityTier,
      priorityLabel,
    });
  }

  results.sort(
    (a, b) => a.priorityTier - b.priorityTier || a.name.localeCompare(b.name)
  );
  return results;
}

export async function verifyApplicationCoverIntegrity(leaveApplicationId: string): Promise<{
  isValid: boolean;
  issues: string[];
  slots: Array<{
    classSlotId: string;
    status: string;
    substituteId: string | null;
    conflictReason: string | null;
  }>;
}> {
  const app = await prisma.leaveApplication.findUnique({
    where: { id: leaveApplicationId },
    include: {
      affectedSlots: true,
      coverAssignments: true,
    },
  });

  if (!app) {
    return { isValid: false, issues: ['Leave application not found.'], slots: [] };
  }

  if (app.affectedSlots.length === 0) {
    return { isValid: true, issues: [], slots: [] };
  }

  const issues: string[] = [];
  const slotResults: Array<{
    classSlotId: string;
    status: string;
    substituteId: string | null;
    conflictReason: string | null;
  }> = [];

  for (const slot of app.affectedSlots) {
    const slotKey = slot.id.includes('::') ? slot.id.split('::').slice(1).join('::') : slot.id;
    const assignment = app.coverAssignments.find(
      (ca) => ca.classSlotId === slot.id || ca.classSlotId === slotKey
    );

    if (!assignment) {
      const msg = `Missing accepted cover for ${slot.className} ${slot.subject} on ${slot.date} (${slot.startTime}–${slot.endTime}).`;
      issues.push(msg);
      slotResults.push({
        classSlotId: slot.id,
        status: 'Uncovered',
        substituteId: null,
        conflictReason: msg,
      });
      continue;
    }

    const sub = await prisma.facultyDirectory.findFirst({
      where: { employeeId: assignment.substituteId, deletedAt: null, accountStatus: 'Active' },
      select: { department: true, name: true },
    });

    if (!sub || sub.department !== app.department) {
      const msg = `Substitute ${assignment.substituteName} is not an active member of ${app.department}.`;
      issues.push(msg);
      slotResults.push({
        classSlotId: slot.id,
        status: 'Conflict',
        substituteId: assignment.substituteId,
        conflictReason: msg,
      });
      continue;
    }

    const conflicts = await findSubstituteConflicts({
      substituteId: assignment.substituteId,
      leaveDate: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      semester: slot.semester ?? inferYearAndSemester(slot.className, slot).semester,
      excludeLeaveApplicationId: app.id,
    });

    if (conflicts.length > 0) {
      const msg = `${sub.name}: ${conflicts[0]}`;
      issues.push(msg);
      slotResults.push({
        classSlotId: slot.id,
        status: 'Conflict',
        substituteId: assignment.substituteId,
        conflictReason: msg,
      });
    } else {
      slotResults.push({
        classSlotId: slot.id,
        status: 'Covered',
        substituteId: assignment.substituteId,
        conflictReason: null,
      });
    }
  }

  return {
    isValid: issues.length === 0,
    issues,
    slots: slotResults,
  };
}
