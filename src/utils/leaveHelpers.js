export const CL_ENTITLEMENT_PER_SEMESTER = 6;
export const SCL_ENTITLEMENT_PER_SEMESTER = 8;

// Confirmed Third-Year CSE Semester Configuration (Phase 7C.1 / 7C.2)
export const SEMESTER_CONFIGS = [
  {
    id: 'CSE-III-2026-27',
    label: 'CSE III-Year Semester (14 Dec 2026 – 14 May 2027)',
    shortLabel: '14 Dec 2026 – 14 May 2027',
    startDate: '2026-12-14',
    endDate: '2027-05-14',
    department: 'Computer Science and Engineering',
    academicYear: '2026–2027',
    sections: [
      'III-A',
      'III-B',
      'III-C',
      'III-D',
      'III-E',
      'III-F',
      'III/VI-A',
      'III/VI-B',
      'III/VI-C',
      'III/VI-D',
    ],
    isCurrent: true,
  },
];

export function isApprovedStatus(status) {
  return status === 'Approved' || status === 'Approved by Principal';
}

export function isPrincipalApprovedStatus(status) {
  return status === 'Approved' || status === 'Approved by Principal';
}

export function isPendingPrincipalQueueStatus(status) {
  return (
    status === 'Forwarded to Principal' || status === 'Awaiting Independent Review'
  );
}

export function isPendingHodQueueStatus(status) {
  return (
    status === 'Awaiting HOD Approval' || status === 'Awaiting Independent Review'
  );
}

export function formatLeaveDateRange(leaveDate, leaveEndDate) {
  if (!leaveDate) return '—';
  if (leaveEndDate && leaveEndDate !== leaveDate) {
    return `${leaveDate} to ${leaveEndDate}`;
  }
  return leaveDate;
}

export function doesDateOverlapApplication(dateStr, app) {
  if (!dateStr || !app?.leaveDate) return false;
  const end = app.leaveEndDate || app.leaveDate;
  return dateStr >= app.leaveDate && dateStr <= end;
}

export function doesMonthOverlapApplication(monthStr, app) {
  if (!monthStr || !app?.leaveDate) return false;
  const startMonth = app.leaveDate.slice(0, 7);
  const endMonth = (app.leaveEndDate || app.leaveDate).slice(0, 7);
  return startMonth <= monthStr && monthStr <= endMonth;
}

export function resolveHodApprovalTargetStatus() {
  return 'Forwarded to Principal';
}

export function requiresPrincipalFinalApproval() {
  return true;
}

export function getLeaveCategoryBadgeTone(leaveType) {
  if (leaveType === 'Special Casual Leave') return 'approved';
  if (leaveType === 'Leave with Salary Deduction') return 'rejected';
  if (leaveType === 'Casual Leave') return 'info';
  return 'pending';
}

export function getApprovalStageLabel(app) {
  if (!app) return '—';
  if (app.approvalStage) return app.approvalStage;
  const s = app.approvalStatus;
  if (s === 'Draft') return 'Draft — Class Cover Arrangement';
  if (s === 'Awaiting Independent Review') {
    return 'Pending Principal Independent Review (HOD Self-Application)';
  }
  if (s === 'Awaiting HOD Approval') return 'Pending HOD Departmental Review';
  if (s === 'Forwarded to Principal') return 'Forwarded to Principal — Pending Final Approval';
  if (s === 'Approved by Principal' || s === 'Approved') {
    return 'Completed — Approved by Principal (Final)';
  }
  if (s === 'Returned for Modification') {
    return app.returnedByRole === 'Principal'
      ? 'Returned by Principal — Revision Pending'
      : 'Returned by HOD — Revision Pending';
  }
  if (s === 'Rejected') return 'Closed — Rejected by HOD';
  if (s === 'Rejected by Principal') return 'Closed — Rejected by Principal';
  if (s === 'Withdrawn') return 'Closed — Withdrawn by Faculty';
  if (s === 'Cancelled') return 'Closed — Cancelled by Faculty';
  return s || '—';
}

export function isRejectedStatus(status) {
  return status === 'Rejected' || status === 'Rejected by Principal';
}

export function isCancelledOrWithdrawnStatus(status) {
  return status === 'Cancelled' || status === 'Withdrawn';
}

export function getCalendarShortStatus(status) {
  if (status === 'Awaiting HOD Approval') return 'HOD Review';
  if (status === 'Awaiting Independent Review') return 'Indep. Review';
  if (status === 'Forwarded to Principal') return 'To Principal';
  if (status === 'Returned for Modification') return 'Returned';
  if (status === 'Approved' || status === 'Approved by Principal') return 'Approved';
  if (isRejectedStatus(status)) return 'Rejected';
  if (status === 'Withdrawn' || status === 'Cancelled') return status;
  return status || 'Leave';
}

export function isPendingPipelineStatus(status) {
  return (
    status === 'Draft' ||
    status === 'Awaiting HOD Approval' ||
    status === 'Returned for Modification' ||
    status === 'Awaiting Independent Review' ||
    status === 'Forwarded to Principal'
  );
}

export function getStatusTone(status) {
  if (
    status === 'Approved' ||
    status === 'Approved by Principal' ||
    status === 'Accepted' ||
    status === 'Forwarded to Principal'
  ) {
    return 'approved';
  }
  if (
    status === 'Rejected' ||
    status === 'Rejected by Principal' ||
    status === 'Declined' ||
    status === 'Invalid' ||
    status === 'Cancelled' ||
    status === 'Withdrawn'
  ) {
    return 'rejected';
  }
  if (
    status === 'Awaiting HOD Approval' ||
    status === 'Returned for Modification' ||
    status === 'Awaiting Independent Review'
  ) {
    return 'info';
  }
  return 'pending';
}

export function getLocalTodayIso(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDayLabel(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '—';
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(dateStr) ? dateStr.slice(0, 10) : dateStr;
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getCurrentSemester() {
  return SEMESTER_CONFIGS.find((sem) => sem.isCurrent) || SEMESTER_CONFIGS[0];
}

export function resolveSemesterForDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return getCurrentSemester();
  }
  const match = SEMESTER_CONFIGS.find(
    (sem) => dateStr >= sem.startDate && dateStr <= sem.endDate
  );
  if (match) {
    return {
      ...match,
      isWithinConfiguredSemester: true,
      isOutsideConfiguredSemester: false,
    };
  }

  const year = dateStr.slice(0, 4);
  const month = Number(dateStr.slice(5, 7));
  const half = month <= 6 ? 'H1' : 'H2';
  const current = getCurrentSemester();
  const relation =
    current && dateStr < current.startDate
      ? `Before ${current.startDate}`
      : current
      ? `After ${current.endDate}`
      : 'Outside Configured Range';
  return {
    id: `OUTSIDE-${year}-${half}`,
    label: `Outside ${current ? current.id : 'Official Semester'} (${relation})`,
    shortLabel: 'Outside Configured Semester',
    startDate: null,
    endDate: null,
    department: current?.department || 'Computer Science and Engineering',
    academicYear: current?.academicYear || year,
    sections: current?.sections || [],
    isCurrent: false,
    isWithinConfiguredSemester: false,
    isOutsideConfiguredSemester: true,
  };
}

export function getCalendarDatesInRange(startDateStr, endDateStr) {
  const effectiveEnd = endDateStr || startDateStr;
  if (!startDateStr || !effectiveEnd || effectiveEnd < startDateStr) return [];

  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];

  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return [];

  const dates = [];
  let curMs = startMs;
  // Guard against unbounded ranges (> 366 calendar days)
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

export function calculateLeaveDurationDays(startDateStr, endDateStr) {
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

export function getApplicationDurationDays(app) {
  if (!app) return 0;
  if (typeof app.durationDays === 'number' && app.durationDays > 0) {
    return app.durationDays;
  }
  if (app.leaveDate) {
    return Math.max(1, calculateLeaveDurationDays(app.leaveDate, app.leaveEndDate || app.leaveDate));
  }
  return 1;
}

export function getApplicationPaidClDays(app) {
  if (!app || app.leaveType !== 'Casual Leave') return 0;
  const totalDays = getApplicationDurationDays(app);
  const snapCovered = app.clEntitlementSnapshot?.coveredClDays;
  if (typeof snapCovered === 'number' && snapCovered >= 0) {
    return Math.min(totalDays, snapCovered, CL_ENTITLEMENT_PER_SEMESTER);
  }
  return Math.min(totalDays, CL_ENTITLEMENT_PER_SEMESTER);
}

// Shared semester leave balance aggregator derived strictly from leaveApplications records
function calculateSemesterLeaveSummary({
  facultyId,
  leaveApplications = [],
  semesterId = null,
  excludeAppId = null,
  leaveType,
  entitlementDays,
  getApprovedDeductedFn = null,
}) {
  const targetSemesterId = semesterId || getCurrentSemester().id;
  const seenAppIds = new Set();

  let usedDays = 0;
  let pendingDays = 0;
  let pendingCount = 0;
  let excessApprovedDays = 0;
  let approvedCount = 0;

  leaveApplications.forEach((app) => {
    if (!app || !app.id || seenAppIds.has(app.id)) return;
    seenAppIds.add(app.id);

    if (excludeAppId && app.id === excludeAppId) return;
    if (app.facultyId !== facultyId) return;
    if (app.leaveType !== leaveType) return;

    const appSemId = app.semesterId || resolveSemesterForDate(app.leaveDate).id;
    if (appSemId !== targetSemesterId) return;

    if (isRejectedStatus(app.approvalStatus) || isCancelledOrWithdrawnStatus(app.approvalStatus)) {
      return;
    }

    const reqDays = getApplicationDurationDays(app);

    if (isApprovedStatus(app.approvalStatus)) {
      approvedCount += 1;
      if (getApprovedDeductedFn) {
        const availableBefore = Math.max(0, entitlementDays - usedDays);
        const deducted = Math.min(getApprovedDeductedFn(app), availableBefore);
        usedDays += deducted;
        excessApprovedDays += Math.max(0, reqDays - deducted);
      } else {
        usedDays += reqDays;
        excessApprovedDays = Math.max(0, usedDays - entitlementDays);
      }
      return;
    }

    if (isPendingPipelineStatus(app.approvalStatus)) {
      pendingCount += 1;
      pendingDays += reqDays;
    }
  });

  const remainingDays = Math.max(0, entitlementDays - usedDays);

  return {
    semesterId: targetSemesterId,
    entitlementDays,
    usedDays,
    remainingDays,
    pendingDays,
    pendingCount,
    approvedCount,
    excessApprovedDays,
    usagePercent: Math.min(100, Math.round((usedDays / entitlementDays) * 100)),
  };
}

// Authoritative CL Balance Calculator derived strictly from leaveApplications records
export function calculateFacultyClSummary({
  facultyId,
  leaveApplications = [],
  semesterId = null,
  excludeAppId = null,
}) {
  return calculateSemesterLeaveSummary({
    facultyId,
    leaveApplications,
    semesterId,
    excludeAppId,
    leaveType: 'Casual Leave',
    entitlementDays: CL_ENTITLEMENT_PER_SEMESTER,
    getApprovedDeductedFn: getApplicationPaidClDays,
  });
}

// Authoritative Special Casual Leave (SCL) Balance Calculator (8 days/semester, tracking only)
export function calculateFacultySclSummary({
  facultyId,
  leaveApplications = [],
  semesterId = null,
  excludeAppId = null,
}) {
  return calculateSemesterLeaveSummary({
    facultyId,
    leaveApplications,
    semesterId,
    excludeAppId,
    leaveType: 'Special Casual Leave',
    entitlementDays: SCL_ENTITLEMENT_PER_SEMESTER,
  });
}

/**
 * Shared validation & category metadata builder for Casual Leave, Special Casual Leave,
 * and Leave with Salary Deduction (used by both creation and returned-application revision).
 */
export function validateAndBuildCategoryMetadata({
  facultyId,
  leaveApplications = [],
  excludeAppId = null,
  leaveType,
  semester,
  requestedDays,
  reason,
  salaryDeductionAcknowledged = false,
  nowIso = new Date().toISOString(),
}) {
  const trimmedReason = String(reason || '').trim();
  if (!trimmedReason) {
    return {
      ok: false,
      message: 'Please provide a reason for your leave application.',
    };
  }

  if (!leaveType) {
    return { ok: false, message: 'Please select a leave category.' };
  }

  if (leaveType === 'Casual Leave') {
    const clSummary = calculateFacultyClSummary({
      facultyId,
      leaveApplications,
      semesterId: semester.id,
      excludeAppId,
    });
    const excessDays = Math.max(0, requestedDays - clSummary.remainingDays);
    const coveredClDays = Math.min(requestedDays, clSummary.remainingDays);

    if (excessDays > 0 && !salaryDeductionAcknowledged) {
      return {
        ok: false,
        message: `Requested ${requestedDays} Casual Leave day(s) exceeds your remaining ${clSummary.remainingDays} day(s) in ${semester.label} by ${excessDays} day(s). Please acknowledge salary deduction for the excess days before continuing.`,
      };
    }

    const acked = excessDays > 0 && Boolean(salaryDeductionAcknowledged);
    return {
      ok: true,
      trimmedReason,
      salaryDeductionAcknowledged: acked,
      salaryDeductionAcknowledgedAt: acked ? nowIso : null,
      clEntitlementSnapshot: {
        entitlementDays: clSummary.entitlementDays,
        usedBeforeApplication: clSummary.usedDays,
        remainingBeforeApplication: clSummary.remainingDays,
        requestedClDays: requestedDays,
        coveredClDays,
        excessSalaryDeductionDays: excessDays,
        salaryDeductionAcknowledged: acked,
        acknowledgedAt: acked ? nowIso : null,
      },
      sclEntitlementSnapshot: null,
    };
  }

  if (leaveType === 'Special Casual Leave') {
    const sclSummary = calculateFacultySclSummary({
      facultyId,
      leaveApplications,
      semesterId: semester.id,
      excludeAppId,
    });
    const overQuotaDays = Math.max(0, requestedDays - sclSummary.remainingDays);
    return {
      ok: true,
      trimmedReason,
      salaryDeductionAcknowledged: false,
      salaryDeductionAcknowledgedAt: null,
      clEntitlementSnapshot: null,
      sclEntitlementSnapshot: {
        entitlementDays: sclSummary.entitlementDays,
        usedBeforeApplication: sclSummary.usedDays,
        remainingBeforeApplication: sclSummary.remainingDays,
        requestedSclDays: requestedDays,
        overQuotaDays,
      },
    };
  }

  if (leaveType === 'Leave with Salary Deduction') {
    if (!salaryDeductionAcknowledged) {
      return {
        ok: false,
        message:
          'You must acknowledge that the requested Leave with Salary Deduction will involve salary deduction before continuing.',
      };
    }
    return {
      ok: true,
      trimmedReason,
      salaryDeductionAcknowledged: true,
      salaryDeductionAcknowledgedAt: nowIso,
      clEntitlementSnapshot: null,
      sclEntitlementSnapshot: null,
    };
  }

  // Other historical non-CL categories: no CL/SCL deduction, no payroll deduction
  return {
    ok: true,
    trimmedReason,
    salaryDeductionAcknowledged: false,
    salaryDeductionAcknowledgedAt: null,
    clEntitlementSnapshot: null,
    sclEntitlementSnapshot: null,
  };
}

export function escapeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Strips `<appId>::` prefix from seeded/API slot IDs so bare and prefixed IDs match. */
export function normalizeClassSlotKey(slotId) {
  const raw = String(slotId || '');
  const sep = raw.indexOf('::');
  return sep >= 0 ? raw.slice(sep + 2) : raw;
}

export function matchesClassSlotId(a, b) {
  if (!a || !b) return false;
  return a === b || normalizeClassSlotKey(a) === normalizeClassSlotKey(b);
}
