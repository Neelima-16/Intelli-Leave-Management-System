import { inferYearAndSemester } from '../timetable/timetable.helpers.js';

export const CL_ENTITLEMENT_PER_SEMESTER = 6;
export const SCL_ENTITLEMENT_PER_SEMESTER = 8;

export interface SemesterConfig {
  id: string;
  label: string;
  shortLabel: string;
  startDate: string | null;
  endDate: string | null;
  department: string;
  academicYear: string;
  isCurrent: boolean;
}

export const SEMESTER_CONFIGS: SemesterConfig[] = [
  {
    id: 'CSE-III-2026-27',
    label: 'CSE III-Year Semester (14 Dec 2026 – 14 May 2027)',
    shortLabel: '14 Dec 2026 – 14 May 2027',
    startDate: '2026-12-14',
    endDate: '2027-05-14',
    department: 'Computer Science and Engineering',
    academicYear: '2026–2027',
    isCurrent: true,
  },
];

export interface LeaveLike {
  id: string;
  facultyId: string;
  leaveDate: string;
  leaveEndDate?: string | null;
  durationDays?: number | null;
  semesterId?: string | null;
  leaveType: string;
  approvalStatus: string;
  clEntitlementSnapshot?: unknown;
}

export interface LeaveBalanceSummary {
  semesterId: string;
  entitlementDays: number;
  usedDays: number;
  remainingDays: number;
  pendingDays: number;
  pendingCount: number;
  approvedCount: number;
  excessApprovedDays: number;
  usagePercent: number;
}

export function isApprovedStatus(status: string): boolean {
  return status === 'Approved' || status === 'Approved by Principal';
}

export function isRejectedStatus(status: string): boolean {
  return status === 'Rejected' || status === 'Rejected by Principal';
}

export function isCancelledOrWithdrawnStatus(status: string): boolean {
  return status === 'Cancelled' || status === 'Withdrawn';
}

export function isPendingPipelineStatus(status: string): boolean {
  return (
    status === 'Draft' ||
    status === 'Awaiting HOD Approval' ||
    status === 'Returned for Modification' ||
    status === 'Awaiting Independent Review' ||
    status === 'Forwarded to Principal'
  );
}

/** Finds any active (non-rejected, non-withdrawn/cancelled) leave overlapping `[leaveDate, leaveEndDate]`. */
export function findOverlappingActiveLeave<
  T extends { id: string; leaveDate: string; leaveEndDate?: string | null; approvalStatus: string }
>(opts: {
  leaveApplications: T[];
  leaveDate: string;
  leaveEndDate: string;
  excludeAppId?: string | null;
}): T | undefined {
  return opts.leaveApplications.find((app) => {
    if (opts.excludeAppId && app.id === opts.excludeAppId) return false;
    if (isRejectedStatus(app.approvalStatus) || isCancelledOrWithdrawnStatus(app.approvalStatus)) {
      return false;
    }
    const existingEnd = app.leaveEndDate || app.leaveDate;
    return opts.leaveDate <= existingEnd && opts.leaveEndDate >= app.leaveDate;
  });
}

export function getCurrentSemester(): SemesterConfig {
  return SEMESTER_CONFIGS.find((s) => s.isCurrent) || SEMESTER_CONFIGS[0];
}

export function resolveSemesterForDate(dateStr: string): SemesterConfig {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return getCurrentSemester();
  }
  const match = SEMESTER_CONFIGS.find(
    (s) => s.startDate && s.endDate && dateStr >= s.startDate && dateStr <= s.endDate
  );
  if (match) return match;

  const year = dateStr.slice(0, 4);
  const month = Number(dateStr.slice(5, 7));
  const half = month <= 6 ? 'H1' : 'H2';
  const current = getCurrentSemester();
  const relation =
    current.startDate && dateStr < current.startDate
      ? `Before ${current.startDate}`
      : current.endDate
      ? `After ${current.endDate}`
      : 'Outside Configured Range';
  return {
    id: `OUTSIDE-${year}-${half}`,
    label: `Outside ${current.id} (${relation})`,
    shortLabel: 'Outside Configured Semester',
    startDate: null,
    endDate: null,
    department: current.department,
    academicYear: current.academicYear,
    isCurrent: false,
  };
}

export function getCalendarDatesInRange(startDateStr: string, endDateStr?: string | null): string[] {
  const effectiveEnd = endDateStr || startDateStr;
  if (!startDateStr || !effectiveEnd || effectiveEnd < startDateStr) return [];

  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];

  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return [];

  const dates: string[] = [];
  let curMs = startMs;
  let steps = 0;
  while (curMs <= endMs && steps < 366) {
    steps += 1;
    const dt = new Date(curMs);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    curMs += 86400000;
  }
  return dates;
}

export function calculateLeaveDurationDays(startDateStr: string, endDateStr?: string | null): number {
  const effectiveEnd = endDateStr || startDateStr;
  if (!startDateStr || !effectiveEnd || effectiveEnd < startDateStr) return 0;
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 0;
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return 0;
  return Math.round((endMs - startMs) / 86400000) + 1;
}

export function getApplicationDurationDays(app: LeaveLike): number {
  if (typeof app.durationDays === 'number' && app.durationDays > 0) return app.durationDays;
  if (app.leaveDate) {
    return Math.max(1, calculateLeaveDurationDays(app.leaveDate, app.leaveEndDate || app.leaveDate));
  }
  return 1;
}

export function getApplicationPaidClDays(app: LeaveLike): number {
  if (app.leaveType !== 'Casual Leave') return 0;
  const totalDays = getApplicationDurationDays(app);
  const snap = app.clEntitlementSnapshot as { coveredClDays?: unknown } | null | undefined;
  if (snap && typeof snap.coveredClDays === 'number' && snap.coveredClDays >= 0) {
    return Math.min(totalDays, snap.coveredClDays, CL_ENTITLEMENT_PER_SEMESTER);
  }
  return Math.min(totalDays, CL_ENTITLEMENT_PER_SEMESTER);
}

function calculateSemesterLeaveSummary(opts: {
  facultyId: string;
  leaveApplications: LeaveLike[];
  semesterId?: string | null;
  excludeAppId?: string | null;
  leaveType: string;
  entitlementDays: number;
  getApprovedDeductedFn?: (app: LeaveLike) => number;
}): LeaveBalanceSummary {
  const targetSemesterId = opts.semesterId || getCurrentSemester().id;
  const seen = new Set<string>();
  let usedDays = 0;
  let pendingDays = 0;
  let pendingCount = 0;
  let excessApprovedDays = 0;
  let approvedCount = 0;

  for (const app of opts.leaveApplications) {
    if (!app?.id || seen.has(app.id)) continue;
    seen.add(app.id);
    if (opts.excludeAppId && app.id === opts.excludeAppId) continue;
    if (app.facultyId !== opts.facultyId) continue;
    if (app.leaveType !== opts.leaveType) continue;

    const appSemId = app.semesterId || resolveSemesterForDate(app.leaveDate).id;
    if (appSemId !== targetSemesterId) continue;
    if (isRejectedStatus(app.approvalStatus) || isCancelledOrWithdrawnStatus(app.approvalStatus)) {
      continue;
    }

    const reqDays = getApplicationDurationDays(app);
    if (isApprovedStatus(app.approvalStatus)) {
      approvedCount += 1;
      if (opts.getApprovedDeductedFn) {
        const availableBefore = Math.max(0, opts.entitlementDays - usedDays);
        const deducted = Math.min(opts.getApprovedDeductedFn(app), availableBefore);
        usedDays += deducted;
        excessApprovedDays += Math.max(0, reqDays - deducted);
      } else {
        usedDays += reqDays;
        excessApprovedDays = Math.max(0, usedDays - opts.entitlementDays);
      }
    } else if (isPendingPipelineStatus(app.approvalStatus)) {
      pendingCount += 1;
      pendingDays += reqDays;
    }
  }

  return {
    semesterId: targetSemesterId,
    entitlementDays: opts.entitlementDays,
    usedDays,
    remainingDays: Math.max(0, opts.entitlementDays - usedDays),
    pendingDays,
    pendingCount,
    approvedCount,
    excessApprovedDays,
    usagePercent: Math.min(100, Math.round((usedDays / opts.entitlementDays) * 100)),
  };
}

export function calculateFacultyClSummary(opts: {
  facultyId: string;
  leaveApplications: LeaveLike[];
  semesterId?: string | null;
  excludeAppId?: string | null;
}): LeaveBalanceSummary {
  return calculateSemesterLeaveSummary({
    ...opts,
    leaveType: 'Casual Leave',
    entitlementDays: CL_ENTITLEMENT_PER_SEMESTER,
    getApprovedDeductedFn: getApplicationPaidClDays,
  });
}

export function calculateFacultySclSummary(opts: {
  facultyId: string;
  leaveApplications: LeaveLike[];
  semesterId?: string | null;
  excludeAppId?: string | null;
}): LeaveBalanceSummary {
  return calculateSemesterLeaveSummary({
    ...opts,
    leaveType: 'Special Casual Leave',
    entitlementDays: SCL_ENTITLEMENT_PER_SEMESTER,
  });
}

export function validateAndBuildCategoryMetadata(opts: {
  facultyId: string;
  leaveApplications: LeaveLike[];
  excludeAppId?: string | null;
  leaveType: string;
  semester: SemesterConfig;
  requestedDays: number;
  reason: string;
  salaryDeductionAcknowledged?: boolean;
  nowIso?: string;
}):
  | { ok: false; message: string }
  | {
      ok: true;
      trimmedReason: string;
      salaryDeductionAcknowledged: boolean;
      clEntitlementSnapshot: Record<string, unknown> | null;
      sclEntitlementSnapshot: Record<string, unknown> | null;
    } {
  const trimmedReason = String(opts.reason || '').trim();
  const nowIso = opts.nowIso || new Date().toISOString();
  if (!trimmedReason) {
    return { ok: false, message: 'Please provide a reason for your leave application.' };
  }

  if (opts.leaveType === 'Casual Leave') {
    const cl = calculateFacultyClSummary({
      facultyId: opts.facultyId,
      leaveApplications: opts.leaveApplications,
      semesterId: opts.semester.id,
      excludeAppId: opts.excludeAppId,
    });
    const excessDays = Math.max(0, opts.requestedDays - cl.remainingDays);
    const coveredClDays = Math.min(opts.requestedDays, cl.remainingDays);
    if (excessDays > 0 && !opts.salaryDeductionAcknowledged) {
      return {
        ok: false,
        message: `Requested ${opts.requestedDays} Casual Leave day(s) exceeds your remaining ${cl.remainingDays} day(s) in ${opts.semester.label} by ${excessDays} day(s). Please acknowledge salary deduction for the excess days.`,
      };
    }
    const acked = excessDays > 0 && Boolean(opts.salaryDeductionAcknowledged);
    return {
      ok: true,
      trimmedReason,
      salaryDeductionAcknowledged: acked,
      clEntitlementSnapshot: {
        entitlementDays: cl.entitlementDays,
        usedBeforeApplication: cl.usedDays,
        remainingBeforeApplication: cl.remainingDays,
        requestedClDays: opts.requestedDays,
        coveredClDays,
        excessSalaryDeductionDays: excessDays,
        salaryDeductionAcknowledged: acked,
        acknowledgedAt: acked ? nowIso : null,
      },
      sclEntitlementSnapshot: null,
    };
  }

  if (opts.leaveType === 'Special Casual Leave') {
    const scl = calculateFacultySclSummary({
      facultyId: opts.facultyId,
      leaveApplications: opts.leaveApplications,
      semesterId: opts.semester.id,
      excludeAppId: opts.excludeAppId,
    });
    return {
      ok: true,
      trimmedReason,
      salaryDeductionAcknowledged: false,
      clEntitlementSnapshot: null,
      sclEntitlementSnapshot: {
        entitlementDays: scl.entitlementDays,
        usedBeforeApplication: scl.usedDays,
        remainingBeforeApplication: scl.remainingDays,
        requestedSclDays: opts.requestedDays,
        overQuotaDays: Math.max(0, opts.requestedDays - scl.remainingDays),
      },
    };
  }

  if (opts.leaveType === 'Leave with Salary Deduction') {
    if (!opts.salaryDeductionAcknowledged) {
      return {
        ok: false,
        message:
          'You must acknowledge that Leave with Salary Deduction will involve salary deduction.',
      };
    }
    return {
      ok: true,
      trimmedReason,
      salaryDeductionAcknowledged: true,
      clEntitlementSnapshot: null,
      sclEntitlementSnapshot: null,
    };
  }

  return {
    ok: true,
    trimmedReason,
    salaryDeductionAcknowledged: false,
    clEntitlementSnapshot: null,
    sclEntitlementSnapshot: null,
  };
}

export function getWeekdayName(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  });
}

export function extractAffectedSlots(opts: {
  facultyId: string;
  leaveDate: string;
  leaveEndDate?: string | null;
  timetableSemester?: string | null;
  timetables: Array<{
    id: string;
    employeeId: string;
    day: string;
    period: number | null;
    startTime: string;
    endTime: string;
    className: string;
    subject: string;
    room: string | null;
    yearOfStudy: string | null;
    semester: string | null;
  }>;
}) {
  const dates = getCalendarDatesInRange(opts.leaveDate, opts.leaveEndDate);
  const slots: Array<{
    slotKey: string;
    timetableEntryId: string;
    date: string;
    period: number | null;
    startTime: string;
    endTime: string;
    className: string;
    subject: string;
    room: string | null;
    yearOfStudy: string | null;
    semester: string | null;
  }> = [];

  for (const date of dates) {
    const weekday = getWeekdayName(date);
    const matching = opts.timetables.filter((tt) => {
      if (tt.employeeId !== opts.facultyId) return false;
      if (tt.day !== weekday) return false;
      if (opts.timetableSemester) {
        const ttSem = inferYearAndSemester(tt.className, tt).semester;
        if (ttSem !== opts.timetableSemester) return false;
      }
      return true;
    });

    matching.sort((a, b) => a.startTime.localeCompare(b.startTime));
    for (const tt of matching) {
      const compactClass = tt.className.replace(/\s+/g, '');
      const slotKey = `${date}-P${tt.period ?? 1}-${tt.startTime}-${compactClass}`;
      slots.push({
        slotKey,
        timetableEntryId: tt.id,
        date,
        period: tt.period,
        startTime: tt.startTime,
        endTime: tt.endTime,
        className: tt.className,
        subject: tt.subject,
        room: tt.room,
        yearOfStudy: tt.yearOfStudy,
        semester: tt.semester ?? inferYearAndSemester(tt.className, tt).semester,
      });
    }
  }
  return slots;
}
