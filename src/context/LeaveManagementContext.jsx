import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  FACULTY_DIRECTORY,
  INITIAL_APPROVAL_HISTORY,
  INITIAL_COVER_ASSIGNMENTS,
  INITIAL_COVER_REQUESTS,
  INITIAL_LEAVE_APPLICATIONS,
  INITIAL_NOTIFICATIONS,
  TIMETABLES,
} from '../data/institutionalData';
import { useRealtimeEvents } from '../hooks/useRealtimeEvents';
import {
  coverService,
  directoryService,
  getBackendConfig,
  leaveService,
  normalizeMutationFailure,
  notificationService,
  timetableService,
} from '../services';
import { useAuth } from './AuthContext';
import {
  buildSubstituteRecommendations,
  inferYearAndSemester,
  normalizeSubjectKey,
  timesOverlap,
  validateTimetableEntry,
} from '../utils/timetableHelpers';
import {
  calculateFacultyClSummary,
  calculateFacultySclSummary,
  calculateLeaveDurationDays,
  getCalendarDatesInRange,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isRejectedStatus,
  matchesClassSlotId,
  normalizeClassSlotKey,
  resolveHodApprovalTargetStatus,
  resolveSemesterForDate,
  validateAndBuildCategoryMetadata,
} from '../utils/leaveHelpers';

const STORAGE_KEY = 'intelli_leave_phase3_store_v1';
const DIR_RECONCILED_KEY = 'intelli_leave_dir_reconciled_v1';

const PROTECTED_DIR_KEYS = new Set([
  'id:1382',
  'auth:usr-hod-1382',
  'emp:1382',
  'email:prasad.1382@mictech.edu.in',
  'emp:mic-pri-001',
  'id:usr-pri-001',
  'email:principal@mictech.edu.in',
]);

let idSequence = 0;
function nextUniqueId(prefix) {
  idSequence = (idSequence + 1) % 100000;
  return `${prefix}-${Date.now()}-${idSequence}`;
}

const LeaveManagementContext = createContext(null);

function getDayNameFromDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return '';
  const dt = new Date(year, month - 1, day);
  return dt.toLocaleDateString('en-US', { weekday: 'long' });
}

function buildDirectoryMemberKeys(member) {
  if (!member) return [];
  const keys = [];
  if (member.id) keys.push(`id:${String(member.id).trim().toLowerCase()}`);
  if (member.authAccountId) keys.push(`auth:${String(member.authAccountId).trim().toLowerCase()}`);
  if (member.employeeId) keys.push(`emp:${String(member.employeeId).trim().toLowerCase()}`);
  const emailStr = String(member.email || '').trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
    keys.push(`email:${emailStr}`);
  }
  return keys;
}

function mergeMissingById(existing = [], seed = []) {
  const seen = new Set(existing.map((item) => item.id));
  const missing = seed.filter((item) => !seen.has(item.id));
  return missing.length > 0 ? [...existing, ...missing] : existing;
}

const PLACEHOLDER_TT_PREFIXES = [
  'MIC-FAC-102-',
  'MIC-FAC-103-',
  'MIC-FAC-104-',
  'MIC-FAC-105-',
  'MIC-FAC-106-',
  'MIC-FAC-201-',
  'MIC-FAC-202-',
  'MIC-FAC-301-',
  'MIC-FAC-401-',
];

export function isSelfLeaveApplication(application, reviewerUser) {
  if (!application || !reviewerUser) return false;
  return Boolean(
    application.facultyId &&
      reviewerUser.employeeId &&
      application.facultyId === reviewerUser.employeeId
  );
}

export function isHodCapableUser(user) {
  if (!user) return false;
  return (
    user.role === 'HOD' ||
    (Array.isArray(user.roles) && user.roles.includes('HOD'))
  );
}

const REMOVED_PLACEHOLDER_IDS = new Set(['MIC-FAC-101', 'MIC-HOD-CSE']);

function dedupeCaseInsensitiveStrings(list = []) {
  const seen = new Set();
  const result = [];
  (Array.isArray(list) ? list : []).forEach((item) => {
    const val = String(item || '').trim();
    if (!val) return;
    const key = val.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(val);
  });
  return result;
}

function buildTimetableSlotSignature(entry) {
  if (!entry) return '';
  const empId = String(entry.employeeId || '').trim().toUpperCase();
  const sec = String(entry.className || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const day = String(entry.day || '').trim().toUpperCase();
  const start = String(entry.startTime || '').trim();
  const end = String(entry.endTime || '').trim();
  const sub = String(entry.subject || '').trim().toUpperCase().replace(/\s+/g, ' ');
  return `${empId}|${sec}|${day}|${start}|${end}|${sub}`;
}

function reconcileTimetablesWithSeed(baseEntries = [], extraEntries = []) {
  const seenIds = new Set();
  const seenSigs = new Set();
  const merged = [];

  const appendUnique = (rawEntry) => {
    if (!rawEntry) return;
    const meta = inferYearAndSemester(rawEntry.className, rawEntry);
    const repairedFacultyName =
      rawEntry.employeeId === '2207' && rawEntry.facultyName === 'Ms. G. Rama Krishna Srinivas'
        ? 'Mr. G. Rama Krishna Srinivas'
        : rawEntry.facultyName;
    const entry = {
      ...rawEntry,
      facultyName: repairedFacultyName,
      yearOfStudy: rawEntry.yearOfStudy || meta.yearOfStudy,
      semester: rawEntry.semester || meta.semester,
    };
    const id = String(entry.id || '').trim();
    const sig = buildTimetableSlotSignature(entry);
    if ((id && seenIds.has(id)) || (sig && seenSigs.has(sig))) {
      return;
    }
    if (id) seenIds.add(id);
    if (sig) seenSigs.add(sig);
    merged.push(entry);
  };

  (Array.isArray(baseEntries) ? baseEntries : []).forEach(appendUnique);
  (Array.isArray(extraEntries) ? extraEntries : []).forEach(appendUnique);
  return merged;
}

function reconcileDirectoryWithSeed(savedMembers = [], seedMembers = []) {
  const byId = new Map();
  const byEmpId = new Map();
  const ordered = [];

  const realEmpKey = (m) => {
    if (!m || m.hasMissingEmployeeId || !m.employeeId) return '';
    const v = String(m.employeeId).trim().toLowerCase();
    return v && !v.includes('pending') ? v : '';
  };

  (Array.isArray(savedMembers) ? savedMembers : []).forEach((saved) => {
    if (!saved) return;
    const idKey = String(saved.id || '').trim().toLowerCase();
    const empKey = realEmpKey(saved);
    if ((idKey && byId.has(idKey)) || (empKey && byEmpId.has(empKey))) return;
    const copy = { ...saved };
    if (idKey) byId.set(idKey, copy);
    if (empKey) byEmpId.set(empKey, copy);
    ordered.push(copy);
  });

  (Array.isArray(seedMembers) ? seedMembers : []).forEach((seed) => {
    if (!seed) return;
    const idKey = String(seed.id || '').trim().toLowerCase();
    const empKey = realEmpKey(seed);
    const existing = (empKey && byEmpId.get(empKey)) || (idKey && byId.get(idKey));
    if (!existing) {
      const copy = { ...seed };
      if (idKey) byId.set(idKey, copy);
      if (empKey) byEmpId.set(empKey, copy);
      ordered.push(copy);
      return;
    }

    const idx = ordered.indexOf(existing);
    const mergedSubjects = dedupeCaseInsensitiveStrings([
      ...(seed.assignedSubjects || []),
      ...(existing.assignedSubjects || []),
    ]);
    const mergedSections = dedupeCaseInsensitiveStrings([
      ...(seed.assignedSections || []),
      ...(existing.assignedSections || []),
    ]);
    const mergedExpertise = dedupeCaseInsensitiveStrings([
      ...(seed.expertise || []),
      ...(existing.expertise || []),
    ]);

    const updatedName =
      seed.employeeId === '2207' && existing.name === 'Mr. G. Rama Krishna'
        ? seed.name
        : existing.name || seed.name;

    const mergedMember = {
      ...seed,
      ...existing,
      name: updatedName,
      assignedSubjects: mergedSubjects,
      assignedSections: mergedSections,
      expertise: mergedExpertise,
    };
    if (idKey) byId.set(idKey, mergedMember);
    if (empKey) byEmpId.set(empKey, mergedMember);
    if (idx !== -1) ordered[idx] = mergedMember;
  });

  return ordered;
}

function cleanSubjectAssignmentLabel(subject) {
  return String(subject || '')
    .replace(/\(\*T\)/gi, '')
    .replace(/\(Remedial\)/gi, '')
    .trim();
}

function syncDirectoryAssignmentsFromTimetables(directoryList = [], timetableList = []) {
  if (
    !Array.isArray(directoryList) ||
    !Array.isArray(timetableList) ||
    timetableList.length === 0
  ) {
    return directoryList;
  }

  const byEmpId = new Map();
  timetableList.forEach((slot) => {
    const empId = String(slot?.employeeId || '').trim();
    if (!empId) return;
    if (!byEmpId.has(empId)) byEmpId.set(empId, []);
    byEmpId.get(empId).push(slot);
  });

  let anyChanged = false;
  const nextDirectory = directoryList.map((member) => {
    const slots = byEmpId.get(String(member?.employeeId || '').trim());
    if (!slots || slots.length === 0) return member;

    const currentSubjects = Array.isArray(member.assignedSubjects)
      ? [...member.assignedSubjects]
      : [];
    const currentSections = Array.isArray(member.assignedSections)
      ? [...member.assignedSections]
      : [];
    const currentExpertise = Array.isArray(member.expertise) ? [...member.expertise] : [];

    const subjectLowerSet = new Set(currentSubjects.map((s) => String(s).trim().toLowerCase()));
    const subjectKeySet = new Set(
      currentSubjects.map((s) => normalizeSubjectKey(s)).filter(Boolean)
    );
    const sectionLowerSet = new Set(currentSections.map((s) => String(s).trim().toLowerCase()));
    const expertiseLowerSet = new Set(currentExpertise.map((s) => String(s).trim().toLowerCase()));

    let memberChanged = false;
    slots.forEach((slot) => {
      const sec = String(slot.className || '').trim();
      if (sec && !sectionLowerSet.has(sec.toLowerCase())) {
        sectionLowerSet.add(sec.toLowerCase());
        currentSections.push(sec);
        memberChanged = true;
      }

      const rawSubj = cleanSubjectAssignmentLabel(slot.subject);
      if (rawSubj) {
        const subjLower = rawSubj.toLowerCase();
        const subjKey = normalizeSubjectKey(rawSubj);
        const alreadyHasSubj =
          subjectLowerSet.has(subjLower) || (subjKey && subjectKeySet.has(subjKey));
        if (!alreadyHasSubj) {
          subjectLowerSet.add(subjLower);
          if (subjKey) subjectKeySet.add(subjKey);
          currentSubjects.push(rawSubj);
          memberChanged = true;
        }
        if (!expertiseLowerSet.has(subjLower)) {
          const expertiseHasKey =
            subjKey && currentExpertise.some((e) => normalizeSubjectKey(e) === subjKey);
          if (!expertiseHasKey) {
            expertiseLowerSet.add(subjLower);
            currentExpertise.push(rawSubj);
            memberChanged = true;
          }
        }
      }
    });

    if (!memberChanged) return member;
    anyChanged = true;
    return {
      ...member,
      assignedSubjects: currentSubjects,
      assignedSections: currentSections,
      expertise: currentExpertise,
    };
  });

  return anyChanged ? nextDirectory : directoryList;
}

function reconcileLeaveApplicationsWithSeed(apps = []) {
  const seedById = new Map(INITIAL_LEAVE_APPLICATIONS.map((app) => [app.id, app]));
  let changed = false;
  const updated = (Array.isArray(apps) ? apps : []).map((app) => {
    const seedApp = seedById.get(app?.id);
    if (!seedApp) return app;

    let nextApp = app;
    if (seedApp.timetableSemester && !app.timetableSemester) {
      nextApp = { ...nextApp, timetableSemester: seedApp.timetableSemester };
      changed = true;
    }
    if (
      seedApp.id === 'LV-2026-045' &&
      app.approvalStatus === 'Draft' &&
      Array.isArray(app.affectedClasses) &&
      app.affectedClasses.length < seedApp.affectedClasses.length
    ) {
      nextApp = { ...nextApp, affectedClasses: seedApp.affectedClasses };
      changed = true;
    }
    return nextApp;
  });

  const merged = mergeMissingById(changed ? updated : apps, INITIAL_LEAVE_APPLICATIONS);
  return merged;
}

function hydrateUnlinkedTimetablesFromDirectory(timetableList = [], directoryList = []) {
  if (!Array.isArray(timetableList) || !Array.isArray(directoryList)) {
    return timetableList;
  }
  const activeByName = new Map();
  directoryList.forEach((member) => {
    if (!member || member.hasMissingEmployeeId || !member.employeeId || !member.name) return;
    const nameKey = String(member.name).trim().toLowerCase();
    if (!activeByName.has(nameKey)) {
      activeByName.set(nameKey, member);
    }
  });
  if (activeByName.size === 0) return timetableList;

  let anyChanged = false;
  const nextTimetables = timetableList.map((entry) => {
    if (!entry || entry.employeeId) return entry;
    const matched = activeByName.get(String(entry.facultyName || '').trim().toLowerCase());
    if (!matched) return entry;
    if (entry.department && matched.department && entry.department !== matched.department) {
      return entry;
    }
    anyChanged = true;
    return {
      ...entry,
      employeeId: matched.employeeId,
      facultyName: matched.name,
      department: entry.department || matched.department,
    };
  });

  return anyChanged ? nextTimetables : timetableList;
}

function migrateTimetables(savedList, schemaVersion) {
  if (!Array.isArray(savedList)) return reconcileTimetablesWithSeed(TIMETABLES, []);

  if (schemaVersion === '7E.1') {
    const cleaned = savedList.filter((entry) => !REMOVED_PLACEHOLDER_IDS.has(entry.employeeId));
    return reconcileTimetablesWithSeed(cleaned, []);
  }

  // Upgrade legacy Phase 3–7D timetables cleanly: hydrate metadata on custom rows and merge current Sem V + Sem VI seed rows without duplicates
  const hydratedCustom = savedList
    .filter(
      (entry) =>
        !PLACEHOLDER_TT_PREFIXES.some((prefix) => String(entry.id || '').startsWith(prefix)) &&
        !String(entry.id || '').startsWith('MIC-FAC-101-') &&
        !REMOVED_PLACEHOLDER_IDS.has(entry.employeeId)
    )
    .map((entry) => {
      const fac = entry.employeeId
        ? FACULTY_DIRECTORY.find((f) => f.employeeId === entry.employeeId)
        : null;
      return {
        ...entry,
        facultyName: entry.facultyName || fac?.name || 'Employee ID Pending',
        department: entry.department || fac?.department || 'Computer Science and Engineering',
        room: entry.room || 'LH-101',
      };
    });

  return reconcileTimetablesWithSeed(TIMETABLES, hydratedCustom);
}

function migrateApplicationsAndAudit(parsed) {
  const existingApps = Array.isArray(parsed.leaveApplications)
    ? parsed.leaveApplications
    : [];

  // Remove synthetic placeholder applications owned by removed MIC-FAC-101 while keeping all genuine CSE faculty records
  const removedAppIds = new Set(
    existingApps
      .filter((app) => REMOVED_PLACEHOLDER_IDS.has(app.facultyId))
      .map((app) => app.id)
  );

  const cleanedApps = existingApps
    .filter((app) => !REMOVED_PLACEHOLDER_IDS.has(app.facultyId))
    .map((app) => ({
      ...app,
      hodActionBy:
        app.hodActionBy === 'Dr. Srinivas Rao' ? 'Dr. D. Prasad' : app.hodActionBy,
    }));

  const cleanedCovers = (Array.isArray(parsed.coverRequests) ? parsed.coverRequests : [])
    .filter(
      (cr) =>
        !removedAppIds.has(cr.leaveApplicationId) &&
        !REMOVED_PLACEHOLDER_IDS.has(cr.requesterId) &&
        !REMOVED_PLACEHOLDER_IDS.has(cr.substituteId)
    );

  const cleanedAssignments = (
    Array.isArray(parsed.coverAssignments) ? parsed.coverAssignments : []
  ).filter(
    (ca) =>
      !removedAppIds.has(ca.leaveApplicationId) &&
      !REMOVED_PLACEHOLDER_IDS.has(ca.substituteId)
  );

  const cleanedNotifications = (
    Array.isArray(parsed.notifications) ? parsed.notifications : []
  )
    .filter((n) => n.recipientId !== 'MIC-FAC-101')
    .map((n) =>
      n.recipientId === 'MIC-HOD-CSE' ? { ...n, recipientId: '1382' } : n
    )
    .filter(
      (n) =>
        !String(n.title || '').includes('Dr. Ananya Sharma') &&
        !String(n.message || '').includes('Dr. Ananya Sharma')
    );

  const cleanedHistory = (
    Array.isArray(parsed.approvalHistory) ? parsed.approvalHistory : []
  )
    .filter((h) => !removedAppIds.has(h.leaveApplicationId))
    .map((h) => ({
      ...h,
      actor: h.actor === 'Dr. Srinivas Rao' ? 'Dr. D. Prasad' : h.actor,
    }));

  const migratedTimetables = migrateTimetables(parsed.timetables, parsed.schemaVersion);
  const reconciledDirectory = syncDirectoryAssignmentsFromTimetables(
    reconcileDirectoryWithSeed(
      Array.isArray(parsed.facultyDirectory) ? parsed.facultyDirectory : [],
      FACULTY_DIRECTORY
    ),
    migratedTimetables
  );
  const hydratedTimetables = hydrateUnlinkedTimetablesFromDirectory(
    migratedTimetables,
    reconciledDirectory
  );

  return {
    schemaVersion: '7E.1',
    deletedDirectoryIds: Array.isArray(parsed.deletedDirectoryIds)
      ? parsed.deletedDirectoryIds
      : [],
    facultyDirectory: syncDirectoryAssignmentsFromTimetables(
      reconciledDirectory,
      hydratedTimetables
    ),
    leaveApplications: reconcileLeaveApplicationsWithSeed(cleanedApps),
    coverRequests: mergeMissingById(cleanedCovers, INITIAL_COVER_REQUESTS),
    coverAssignments: mergeMissingById(cleanedAssignments, INITIAL_COVER_ASSIGNMENTS),
    notifications: mergeMissingById(cleanedNotifications, INITIAL_NOTIFICATIONS),
    approvalHistory: mergeMissingById(cleanedHistory, INITIAL_APPROVAL_HISTORY),
    timetables: hydratedTimetables,
  };
}

function loadInitialStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.leaveApplications)) {
        if (
          parsed.schemaVersion === '7E.1' ||
          parsed.schemaVersion === '7D.1' ||
          parsed.schemaVersion === '7D' ||
          parsed.schemaVersion === '7C.2' ||
          parsed.schemaVersion === '7C.1' ||
          parsed.schemaVersion === '7C' ||
          parsed.schemaVersion === '7A.1'
        ) {
          // Convert any provisional Phase 7D 'Approved by HOD' SCL records safely to 'Forwarded to Principal'
          const normalizedApps = parsed.leaveApplications.map((app) =>
            app.approvalStatus === 'Approved by HOD'
              ? {
                  ...app,
                  approvalStatus: 'Forwarded to Principal',
                  approvalStage: 'Forwarded to Principal — Pending Final Approval',
                  hodDecision: 'Forwarded to Principal',
                  finalDecision: null,
                  finalDecisionAt: null,
                }
              : app
          );
          let deletedDirectoryIds = Array.isArray(parsed.deletedDirectoryIds)
            ? parsed.deletedDirectoryIds.filter((key) => !PROTECTED_DIR_KEYS.has(String(key).toLowerCase()))
            : [];
          try {
            if (localStorage.getItem(DIR_RECONCILED_KEY) !== '1') {
              deletedDirectoryIds = [];
              localStorage.setItem(DIR_RECONCILED_KEY, '1');
            }
          } catch {
            // Ignore storage errors
          }
          const deletedKeySet = new Set(deletedDirectoryIds);
          const keepMember = (member) =>
            !buildDirectoryMemberKeys(member).some((key) => deletedKeySet.has(key));
          const migratedTimetables = migrateTimetables(parsed.timetables, parsed.schemaVersion);
          const mergedDirectory = reconcileDirectoryWithSeed(
            (Array.isArray(parsed.facultyDirectory) ? parsed.facultyDirectory : []).filter(
              keepMember
            ),
            FACULTY_DIRECTORY.filter(keepMember)
          );
          const hydratedTimetables = hydrateUnlinkedTimetablesFromDirectory(
            migratedTimetables,
            mergedDirectory
          );
          const syncedDirectory = syncDirectoryAssignmentsFromTimetables(
            mergedDirectory,
            hydratedTimetables
          );
          return {
            schemaVersion: '7E.1',
            deletedDirectoryIds,
            facultyDirectory: syncedDirectory,
            leaveApplications: reconcileLeaveApplicationsWithSeed(normalizedApps),
            coverRequests: mergeMissingById(parsed.coverRequests, INITIAL_COVER_REQUESTS),
            coverAssignments: mergeMissingById(
              parsed.coverAssignments,
              INITIAL_COVER_ASSIGNMENTS
            ),
            notifications: mergeMissingById(parsed.notifications, INITIAL_NOTIFICATIONS),
            approvalHistory: mergeMissingById(
              parsed.approvalHistory,
              INITIAL_APPROVAL_HISTORY
            ),
            timetables: hydratedTimetables,
          };
        }
        return migrateApplicationsAndAudit(parsed);
      }
    }
  } catch {
    // Fall back to default mock data
  }
  const initialTimetables = reconcileTimetablesWithSeed(TIMETABLES, []);
  return {
    schemaVersion: '7E.1',
    deletedDirectoryIds: [],
    facultyDirectory: syncDirectoryAssignmentsFromTimetables(FACULTY_DIRECTORY, initialTimetables),
    leaveApplications: INITIAL_LEAVE_APPLICATIONS,
    coverRequests: INITIAL_COVER_REQUESTS,
    coverAssignments: INITIAL_COVER_ASSIGNMENTS,
    notifications: INITIAL_NOTIFICATIONS,
    approvalHistory: INITIAL_APPROVAL_HISTORY,
    timetables: initialTimetables,
  };
}

const EMPTY_REMOTE_STORE = {
  deletedDirectoryIds: [],
  facultyDirectory: [],
  leaveApplications: [],
  coverRequests: [],
  coverAssignments: [],
  notifications: [],
  approvalHistory: [],
  timetables: [],
};

export function LeaveManagementProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const backendConfig = getBackendConfig();
  const isApiEnabled = backendConfig.isApiEnabled;

  const [store, setStore] = useState(() =>
    isApiEnabled ? EMPTY_REMOTE_STORE : loadInitialStore()
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const syncControllerRef = useRef(null);

  useEffect(() => {
    if (isApiEnabled) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }, [isApiEnabled, store]);

  const refreshWorkspaceData = useCallback(async () => {
    if (!isApiEnabled || !isAuthenticated) return { ok: true, mode: 'mock' };

    syncControllerRef.current?.abort();
    const controller = new AbortController();
    syncControllerRef.current = controller;
    setIsSyncing(true);
    setSyncError('');

    try {
      let data = null;
      try {
        data = await leaveService.fetchWorkspaceBootstrap({
          department: user?.department,
          signal: controller.signal,
        });
      } catch (err) {
        if (err?.status === 404) {
          const [dirRes, ttRes, leaveRes, notifRes] = await Promise.all([
            directoryService.listMembers({ department: user?.department, signal: controller.signal }),
            timetableService.listEntries({ department: user?.department, signal: controller.signal }),
            leaveService.listLeaves({ department: user?.department, signal: controller.signal }),
            notificationService.list({ recipientId: user?.employeeId, signal: controller.signal }),
          ]);
          const leaveApps = Array.isArray(leaveRes)
            ? leaveRes
            : leaveRes?.applications || [];
          data = {
            facultyDirectory: dirRes?.members || dirRes || [],
            timetables: ttRes?.entries || ttRes || [],
            leaveApplications: leaveApps,
            coverRequests:
              leaveRes?.coverRequests || leaveApps.flatMap((a) => a?.coverRequests || []),
            coverAssignments:
              leaveRes?.coverAssignments || leaveApps.flatMap((a) => a?.coverAssignments || []),
            approvalHistory:
              leaveRes?.approvalHistory || leaveApps.flatMap((a) => a?.approvalHistory || []),
            notifications: notifRes?.notifications || notifRes || [],
          };
        } else {
          throw err;
        }
      }

      if (!controller.signal.aborted && data) {
        setStore((prev) => ({
          ...prev,
          deletedDirectoryIds: Array.isArray(data.deletedDirectoryIds)
            ? data.deletedDirectoryIds
            : [],
          facultyDirectory: Array.isArray(data.facultyDirectory)
            ? data.facultyDirectory
            : prev.facultyDirectory,
          timetables: Array.isArray(data.timetables) ? data.timetables : prev.timetables,
          leaveApplications: Array.isArray(data.leaveApplications)
            ? data.leaveApplications
            : prev.leaveApplications,
          coverRequests: Array.isArray(data.coverRequests)
            ? data.coverRequests
            : prev.coverRequests,
          coverAssignments: Array.isArray(data.coverAssignments)
            ? data.coverAssignments
            : prev.coverAssignments,
          notifications: Array.isArray(data.notifications)
            ? data.notifications
            : prev.notifications,
          approvalHistory: Array.isArray(data.approvalHistory)
            ? data.approvalHistory
            : prev.approvalHistory,
        }));
        setLastSyncedAt(new Date().toISOString());
      }
      return { ok: true, mode: 'api' };
    } catch (err) {
      if (err?.code === 'ABORTED') return { ok: false, aborted: true };
      const failure = normalizeMutationFailure(err, 'Unable to synchronize workspace data.');
      setSyncError(failure.message);
      return failure;
    } finally {
      if (syncControllerRef.current === controller) {
        setIsSyncing(false);
      }
    }
  }, [isApiEnabled, isAuthenticated, user?.department, user?.employeeId]);

  useEffect(() => {
    if (!isApiEnabled) return undefined;
    if (!isAuthenticated) {
      setStore(EMPTY_REMOTE_STORE);
      setSyncError('');
      setLastSyncedAt(null);
      return undefined;
    }
    void refreshWorkspaceData();
    return () => {
      syncControllerRef.current?.abort();
    };
  }, [isApiEnabled, isAuthenticated, refreshWorkspaceData]);

  useRealtimeEvents({
    enabled: isApiEnabled && isAuthenticated,
    onEvent: useCallback(() => {
      void refreshWorkspaceData();
    }, [refreshWorkspaceData]),
  });

  const getAffectedClassesForDate = useCallback(
    (employeeId, dateStr, targetTimetableSemester = null) => {
      const dayName = getDayNameFromDate(dateStr);
      if (!dayName || dayName === 'Sunday') {
        return [];
      }
      return store.timetables
        .filter((entry) => {
          if (!employeeId || entry.employeeId !== employeeId || entry.day !== dayName) {
            return false;
          }
          if (targetTimetableSemester) {
            return inferYearAndSemester(entry.className, entry).semester === targetTimetableSemester;
          }
          return true;
        })
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
        .map((entry) => {
          const entryMeta = inferYearAndSemester(entry.className, entry);
          return {
            id: `${dateStr}-P${entry.period}-${entry.startTime}-${entry.className.replace(/\s+/g, '')}`,
            timetableEntryId: entry.id,
            date: dateStr,
            period: entry.period,
            startTime: entry.startTime,
            endTime: entry.endTime,
            className: entry.className,
            subject: entry.subject,
            room: entry.room || 'LH-101',
            yearOfStudy: entryMeta.yearOfStudy,
            semester: entryMeta.semester,
          };
        });
    },
    [store.timetables]
  );

  const getAffectedClassesForRange = useCallback(
    (employeeId, startDateStr, endDateStr, targetTimetableSemester = null) => {
      const dates = getCalendarDatesInRange(startDateStr, endDateStr || startDateStr);
      return dates.flatMap((dateStr) =>
        getAffectedClassesForDate(employeeId, dateStr, targetTimetableSemester)
      );
    },
    [getAffectedClassesForDate]
  );

  const getFacultyClSummary = useCallback(
    (facultyId, semesterId, excludeAppId = null) =>
      calculateFacultyClSummary({
        facultyId,
        leaveApplications: store.leaveApplications,
        semesterId,
        excludeAppId,
      }),
    [store.leaveApplications]
  );

  const getFacultySclSummary = useCallback(
    (facultyId, semesterId, excludeAppId = null) =>
      calculateFacultySclSummary({
        facultyId,
        leaveApplications: store.leaveApplications,
        semesterId,
        excludeAppId,
      }),
    [store.leaveApplications]
  );

  const getColleagueAvailability = useCallback(
    (requesterId, requesterDept, leaveDate, slot, targetTimetableSemester = null) => {
      const dayName = getDayNameFromDate(leaveDate);
      const scopedSlot =
        targetTimetableSemester && slot && !slot.semester
          ? { ...slot, semester: targetTimetableSemester }
          : slot;
      return buildSubstituteRecommendations({
        requesterId,
        requesterDept,
        leaveDate,
        dayName,
        slot: scopedSlot,
        facultyDirectory: store.facultyDirectory,
        timetables: store.timetables,
        coverAssignments: store.coverAssignments,
        leaveApplications: store.leaveApplications,
      });
    },
    [store.coverAssignments, store.facultyDirectory, store.leaveApplications, store.timetables]
  );

  const createLeaveDraft = useCallback(
    async ({
      faculty,
      leaveDate,
      leaveEndDate,
      leaveType,
      reason,
      supportingDocName,
      supportingFile = null,
      salaryDeductionAcknowledged = false,
      timetableSemester = null,
    }) => {
      const effectiveEndDate = leaveEndDate || leaveDate;
      if (effectiveEndDate < leaveDate) {
        return {
          ok: false,
          message: 'End date cannot be earlier than the leave start date.',
        };
      }

      const requestedDays = calculateLeaveDurationDays(leaveDate, effectiveEndDate);
      if (requestedDays <= 0) {
        return {
          ok: false,
          message: 'Please select a valid From Date and To Date.',
        };
      }

      const startSemester = resolveSemesterForDate(leaveDate);
      const endSemester = resolveSemesterForDate(effectiveEndDate);
      if (startSemester.id !== endSemester.id) {
        return {
          ok: false,
          message: `Leave date range cannot span across two semesters (${startSemester.label} and ${endSemester.label}). Submit separate applications per semester.`,
        };
      }

      const duplicate = store.leaveApplications.find((app) => {
        if (
          app.facultyId !== faculty.employeeId ||
          isRejectedStatus(app.approvalStatus) ||
          isCancelledOrWithdrawnStatus(app.approvalStatus)
        ) {
          return false;
        }
        const existingEnd = app.leaveEndDate || app.leaveDate;
        return leaveDate <= existingEnd && effectiveEndDate >= app.leaveDate;
      });

      if (duplicate) {
        return {
          ok: false,
          message: `You already have a ${duplicate.approvalStatus} leave application (${duplicate.id}) overlapping ${leaveDate}${effectiveEndDate !== leaveDate ? ` to ${effectiveEndDate}` : ''}.`,
        };
      }

      const nowIso = new Date().toISOString();
      const categoryMeta = validateAndBuildCategoryMetadata({
        facultyId: faculty.employeeId,
        leaveApplications: store.leaveApplications,
        leaveType,
        semester: startSemester,
        requestedDays,
        reason,
        salaryDeductionAcknowledged,
        nowIso,
      });

      if (!categoryMeta.ok) {
        return { ok: false, message: categoryMeta.message };
      }

      if (isApiEnabled) {
        try {
          const data = await leaveService.createDraft({
            leaveDate,
            leaveEndDate: effectiveEndDate,
            leaveType,
            reason: categoryMeta.trimmedReason,
            supportingDocName: supportingFile?.name || supportingDocName || null,
            supportingFile,
            salaryDeductionAcknowledged: categoryMeta.salaryDeductionAcknowledged,
            timetableSemester,
          });
          await refreshWorkspaceData();
          return { ok: true, application: data?.application || data };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to create leave application on server.');
        }
      }

      const facultySemesters = Array.from(
        new Set(
          store.timetables
            .filter((entry) => entry.employeeId === faculty.employeeId)
            .map((entry) => inferYearAndSemester(entry.className, entry).semester)
            .filter(Boolean)
        )
      );
      const resolvedTimetableSemester =
        timetableSemester || (facultySemesters.length === 1 ? facultySemesters[0] : null);

      const affectedClasses = getAffectedClassesForRange(
        faculty.employeeId,
        leaveDate,
        effectiveEndDate,
        resolvedTimetableSemester
      );
      const maxExistingNum = store.leaveApplications.reduce((max, item) => {
        const match = String(item.id || '').match(/^LV-\d{4}-(\d+)$/);
        const num = match ? parseInt(match[1], 10) : 0;
        return Number.isFinite(num) && num > max ? num : max;
      }, 45);
      const nextNum = maxExistingNum + 1;
      const newId = `LV-2026-${String(nextNum).padStart(3, '0')}`;

      const newApp = {
        id: newId,
        facultyId: faculty.employeeId,
        facultyName: faculty.name,
        department: faculty.department,
        leaveDate,
        leaveEndDate: effectiveEndDate,
        durationDays: requestedDays,
        semesterId: startSemester.id,
        semesterLabel: startSemester.label,
        timetableSemester: resolvedTimetableSemester,
        leaveType,
        leaveCategory: leaveType,
        reason: categoryMeta.trimmedReason,
        supportingDocName: supportingDocName || null,
        salaryDeductionAcknowledged: categoryMeta.salaryDeductionAcknowledged,
        salaryDeductionAcknowledgedAt: categoryMeta.salaryDeductionAcknowledgedAt,
        clEntitlementSnapshot: categoryMeta.clEntitlementSnapshot,
        sclEntitlementSnapshot: categoryMeta.sclEntitlementSnapshot,
        applicationDate: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        submittedAt: null,
        approvalStatus: 'Draft',
        approvalStage: 'Draft — Class Cover Arrangement',
        requiresIndependentReview: isHodCapableUser(faculty),
        hodDecision: null,
        hodRemarks: '',
        hodActionBy: null,
        hodActionAt: null,
        principalDecision: null,
        principalRemarks: '',
        principalActionBy: null,
        principalActionAt: null,
        affectedClasses,
      };

      const rangeText =
        effectiveEndDate !== leaveDate ? `${leaveDate} to ${effectiveEndDate}` : leaveDate;
      const ackNote =
        leaveType === 'Leave with Salary Deduction'
          ? ' Salary deduction acknowledged.'
          : categoryMeta.clEntitlementSnapshot?.excessSalaryDeductionDays > 0
          ? ` Excess ${categoryMeta.clEntitlementSnapshot.excessSalaryDeductionDays} day(s) acknowledged for salary deduction.`
          : '';

      const newHistory = {
        id: nextUniqueId('HIS'),
        leaveApplicationId: newId,
        action: 'Leave Draft Saved',
        actor: faculty.name,
        actorRole: 'Faculty',
        timestamp: nowIso,
        remarks: `${leaveType} (${requestedDays} day${requestedDays > 1 ? 's' : ''}) created for ${rangeText} in ${startSemester.label} (${affectedClasses.length} affected classes).${ackNote}`,
      };

      setStore((prev) => ({
        ...prev,
        leaveApplications: [newApp, ...prev.leaveApplications],
        approvalHistory: [newHistory, ...prev.approvalHistory],
      }));

      return { ok: true, application: newApp };
    },
    [getAffectedClassesForRange, isApiEnabled, refreshWorkspaceData, store.leaveApplications]
  );

  const sendCoverRequest = useCallback(
    async ({ leaveApplicationId, slot, substitute }) => {
      const targetApp = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!targetApp) return { ok: false, message: 'Leave application not found.' };

      const alreadyAccepted = store.coverAssignments.find(
        (ca) =>
          ca.leaveApplicationId === leaveApplicationId &&
          matchesClassSlotId(ca.classSlotId, slot.id)
      );
      if (alreadyAccepted) {
        return {
          ok: false,
          message: 'This class already has an accepted substitute assignment.',
        };
      }

      const slotDate = slot.date || targetApp.leaveDate;

      const { available } = getColleagueAvailability(
        targetApp.facultyId,
        targetApp.department,
        slotDate,
        slot,
        targetApp.timetableSemester || null
      );
      const isAvailable = available.some((p) => p.employeeId === substitute.employeeId);
      if (!isAvailable) {
        return {
          ok: false,
          message: `${substitute.name} is no longer available for this time slot.`,
        };
      }

      const existingPending = store.coverRequests.find(
        (cr) =>
          cr.leaveApplicationId === leaveApplicationId &&
          matchesClassSlotId(cr.classSlotId, slot.id) &&
          cr.status === 'Pending'
      );
      if (existingPending) {
        return {
          ok: false,
          message: `A cover request to ${existingPending.substituteName} is already pending for this class.`,
        };
      }

      if (isApiEnabled) {
        try {
          const data = await coverService.sendCoverRequest({
            leaveApplicationId,
            classSlotId: slot.id,
            substituteId: substitute.employeeId,
          });
          await refreshWorkspaceData();
          return { ok: true, request: data?.request || data };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to send cover request.');
        }
      }

      const nowIso = new Date().toISOString();
      const newReq = {
        id: nextUniqueId(`CR-P${slot.period}`),
        leaveApplicationId,
        classSlotId: slot.id,
        leaveDate: slotDate,
        period: slot.period,
        startTime: slot.startTime,
        endTime: slot.endTime,
        className: slot.className,
        subject: slot.subject,
        department: targetApp.department,
        requesterId: targetApp.facultyId,
        requesterName: targetApp.facultyName,
        substituteId: substitute.employeeId,
        substituteName: substitute.name,
        status: 'Pending',
        createdAt: nowIso,
        respondedAt: null,
      };

      const peerNotification = {
        id: nextUniqueId(`NTF-P${slot.period}`),
        recipientId: substitute.employeeId,
        type: 'Cover request received',
        title: `Cover Request from ${targetApp.facultyName}`,
        message: `${slot.className} ${slot.subject} on ${slotDate} (${slot.startTime}–${slot.endTime}).`,
        timestamp: nowIso,
        read: false,
      };

      const historyItem = {
        id: nextUniqueId(`HIS-P${slot.period}`),
        leaveApplicationId,
        action: `Cover Request Sent (${slot.className})`,
        actor: targetApp.facultyName,
        actorRole: 'Faculty',
        timestamp: nowIso,
        remarks: `Requested ${substitute.name} to cover ${slot.subject} (${slot.startTime}–${slot.endTime}).`,
      };

      setStore((prev) => ({
        ...prev,
        coverRequests: [newReq, ...prev.coverRequests],
        notifications: [peerNotification, ...prev.notifications],
        approvalHistory: [historyItem, ...prev.approvalHistory],
      }));

      return { ok: true, request: newReq };
    },
    [
      getColleagueAvailability,
      isApiEnabled,
      refreshWorkspaceData,
      store.coverAssignments,
      store.coverRequests,
      store.leaveApplications,
    ]
  );

  const respondToCoverRequest = useCallback(
    async (coverRequestId, decision) => {
      const targetReq = store.coverRequests.find((cr) => cr.id === coverRequestId);
      if (!targetReq || targetReq.status !== 'Pending') {
        return { ok: false, message: 'Cover request is not pending.' };
      }

      if (isApiEnabled) {
        try {
          await coverService.respondToCoverRequest({ requestId: coverRequestId, decision });
          await refreshWorkspaceData();
          return { ok: true };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to submit cover response.');
        }
      }

      const nowIso = new Date().toISOString();
      const isAccept = decision === 'Accepted';

      if (isAccept) {
        const duplicateAccepted = store.coverAssignments.find(
          (ca) =>
            ca.leaveApplicationId === targetReq.leaveApplicationId &&
            matchesClassSlotId(ca.classSlotId, targetReq.classSlotId)
        );
        if (duplicateAccepted) {
          return {
            ok: false,
            message: 'Another colleague has already been assigned to this class slot.',
          };
        }

        const slotConflict = store.coverAssignments.find(
          (ca) =>
            ca.substituteId === targetReq.substituteId &&
            ca.leaveDate === targetReq.leaveDate &&
            (matchesClassSlotId(ca.classSlotId, targetReq.classSlotId) ||
              timesOverlap(ca.startTime, ca.endTime, targetReq.startTime, targetReq.endTime))
        );
        if (slotConflict) {
          return {
            ok: false,
            message: `${targetReq.substituteName} already accepted another cover in this time slot.`,
          };
        }
      }

      const nextRequests = store.coverRequests.map((cr) =>
        cr.id === coverRequestId ? { ...cr, status: decision, respondedAt: nowIso } : cr
      );

      let nextAssignments = store.coverAssignments;
      if (isAccept) {
        nextAssignments = [
          {
            id: nextUniqueId('CA'),
            leaveApplicationId: targetReq.leaveApplicationId,
            classSlotId: targetReq.classSlotId,
            leaveDate: targetReq.leaveDate,
            period: targetReq.period,
            startTime: targetReq.startTime,
            endTime: targetReq.endTime,
            className: targetReq.className,
            subject: targetReq.subject,
            substituteId: targetReq.substituteId,
            substituteName: targetReq.substituteName,
            assignedAt: nowIso,
          },
          ...store.coverAssignments,
        ];
      }

      const newNotifications = [
        {
          id: nextUniqueId('NTF-resp'),
          recipientId: targetReq.requesterId,
          type: isAccept ? 'Cover request accepted' : 'Cover request declined',
          title: isAccept
            ? `Cover Accepted by ${targetReq.substituteName}`
            : `Cover Declined by ${targetReq.substituteName}`,
          message: isAccept
            ? `${targetReq.substituteName} confirmed coverage for ${targetReq.className} ${targetReq.subject} on ${targetReq.leaveDate}.`
            : `${targetReq.substituteName} declined ${targetReq.className} ${targetReq.subject}. Please select another available colleague.`,
          timestamp: nowIso,
          read: false,
        },
      ];

      // Check if ALL classes for this leave application are now covered
      const targetApp = store.leaveApplications.find(
        (a) => a.id === targetReq.leaveApplicationId
      );
      if (isAccept && targetApp && targetApp.affectedClasses.length > 0) {
        const coveredSlotIds = new Set(
          nextAssignments
            .filter((ca) => ca.leaveApplicationId === targetApp.id)
            .map((ca) => ca.classSlotId)
        );
        const allCovered = targetApp.affectedClasses.every((slot) =>
          coveredSlotIds.has(slot.id)
        );
        if (allCovered) {
          newNotifications.unshift({
            id: nextUniqueId('NTF-all'),
            recipientId: targetReq.requesterId,
            type: 'All classes successfully covered',
            title: `All Classes Covered for ${targetApp.id}`,
            message: `Every affected class on ${targetApp.leaveDate} has an accepted substitute. Ready to submit to HOD.`,
            timestamp: nowIso,
            read: false,
          });
        }
      }

      const historyItem = {
        id: nextUniqueId('HIS-resp'),
        leaveApplicationId: targetReq.leaveApplicationId,
        action: isAccept
          ? `Cover Accepted (${targetReq.className})`
          : `Cover Declined (${targetReq.className})`,
        actor: targetReq.substituteName,
        actorRole: 'Faculty',
        timestamp: nowIso,
        remarks: isAccept
          ? `Confirmed substitute for ${targetReq.subject} (${targetReq.startTime}–${targetReq.endTime}).`
          : `Declined substitute request; slot available for reassignment.`,
      };

      setStore((prev) => ({
        ...prev,
        coverRequests: nextRequests,
        coverAssignments: nextAssignments,
        notifications: [...newNotifications, ...prev.notifications],
        approvalHistory: [historyItem, ...prev.approvalHistory],
      }));

      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData, store.coverAssignments, store.coverRequests, store.leaveApplications]
  );

  const getLeaveCoverProgress = useCallback(
    (leaveApplicationId) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) {
        return { total: 0, accepted: 0, pending: 0, declined: 0, isComplete: false, slots: [] };
      }

      const slots = (app.affectedClasses || []).map((slot) => {
        const assignment = store.coverAssignments.find(
          (ca) =>
            ca.leaveApplicationId === app.id && matchesClassSlotId(ca.classSlotId, slot.id)
        );
        const requests = store.coverRequests.filter(
          (cr) =>
            cr.leaveApplicationId === app.id && matchesClassSlotId(cr.classSlotId, slot.id)
        );
        const latestRequest = requests[0] || null;

        let coverStatus = 'Uncovered';
        if (assignment) {
          coverStatus = 'Accepted';
        } else if (latestRequest?.status === 'Pending') {
          coverStatus = 'Pending';
        } else if (latestRequest?.status === 'Declined') {
          coverStatus = 'Declined';
        }

        return {
          ...slot,
          coverStatus,
          assignment: assignment || null,
          latestRequest,
        };
      });

      const accepted = slots.filter((s) => s.coverStatus === 'Accepted').length;
      const pending = slots.filter((s) => s.coverStatus === 'Pending').length;
      const declined = slots.filter((s) => s.coverStatus === 'Declined').length;
      const total = slots.length;
      const isComplete = total > 0 ? accepted === total : true;

      return { total, accepted, pending, declined, isComplete, slots };
    },
    [store.coverAssignments, store.coverRequests, store.leaveApplications]
  );

  const submitLeaveToHOD = useCallback(
    async (leaveApplicationId) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) return { ok: false, message: 'Leave application not found.' };

      if (app.approvalStatus !== 'Draft' && app.approvalStatus !== 'Returned for Modification') {
        return { ok: false, message: 'This application has already been submitted.' };
      }

      const progress = getLeaveCoverProgress(leaveApplicationId);
      if (!progress.isComplete) {
        return {
          ok: false,
          message: `Cannot submit to HOD: ${progress.accepted} of ${progress.total} classes covered. Every affected class must have an accepted replacement.`,
        };
      }

      if (isApiEnabled) {
        try {
          const data = await leaveService.submitToHod({ leaveApplicationId });
          await refreshWorkspaceData();
          return {
            ok: true,
            status: data?.status || data?.approvalStatus,
            isHodSelfApplication: Boolean(data?.isHodSelfApplication),
          };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to submit leave application.');
        }
      }

      const isResubmission = app.approvalStatus === 'Returned for Modification';
      const nowIso = new Date().toISOString();

      const deptHod = store.facultyDirectory.find(
        (f) => f.department === app.department && isHodCapableUser(f)
      );
      const isHodSelfApplication = Boolean(
        deptHod && deptHod.employeeId === app.facultyId
      );
      const targetStatus = isHodSelfApplication
        ? 'Awaiting Independent Review'
        : 'Awaiting HOD Approval';
      const nextApprovalStage = isHodSelfApplication
        ? 'Pending Principal Independent Review (HOD Self-Application)'
        : 'Pending HOD Departmental Review';

      const nextApps = store.leaveApplications.map((item) =>
        item.id === leaveApplicationId
          ? {
              ...item,
              approvalStatus: targetStatus,
              approvalStage: nextApprovalStage,
              requiresIndependentReview: isHodSelfApplication,
              hodDecision: isHodSelfApplication ? 'Blocked (Self-Application)' : null,
              hodRemarks: isHodSelfApplication
                ? 'HOD Self-Application: Blocked from HOD self-approval and routed for independent Principal review.'
                : item.hodRemarks,
              submittedAt: nowIso,
              updatedAt: nowIso,
            }
          : item
      );

      const facultyNotification = {
        id: nextUniqueId('NTF-sub-fac'),
        recipientId: app.facultyId,
        type: isResubmission ? 'Faculty resubmitted an application' : 'Leave application submitted',
        title: isHodSelfApplication
          ? `Application ${app.id} Routed for Independent Review`
          : isResubmission
          ? `Application ${app.id} Resubmitted to HOD`
          : `Application ${app.id} Submitted to HOD`,
        message: isHodSelfApplication
          ? `Self-approval restriction active: your ${app.leaveType} for ${app.leaveDate} (${progress.accepted}/${progress.total} classes covered) has been routed directly for independent Principal review.`
          : `Your ${app.leaveType} for ${app.leaveDate} with ${progress.accepted}/${progress.total} confirmed class covers is now Awaiting HOD Approval.`,
        timestamp: nowIso,
        read: false,
      };

      const newNotifs = [facultyNotification];
      if (isHodSelfApplication) {
        newNotifs.unshift({
          id: nextUniqueId('NTF-sub-pri-indep'),
          recipientId: 'MIC-PRI-001',
          type: isResubmission
            ? 'Faculty resubmitted an application'
            : 'HOD self-application submitted',
          title: isResubmission
            ? `Resubmitted Independent Review: ${app.id} (${app.facultyName})`
            : `Independent Review Needed: ${app.id} (${app.facultyName})`,
          message: `${app.department} HOD ${app.facultyName} ${
            isResubmission ? 'resubmitted' : 'submitted'
          } ${app.leaveType} for ${app.leaveDate} (${progress.accepted}/${progress.total} covered). Requires independent Principal review.`,
          timestamp: nowIso,
          read: false,
        });
      } else if (deptHod) {
        newNotifs.unshift({
          id: nextUniqueId('NTF-sub-hod'),
          recipientId: deptHod.employeeId,
          type: isResubmission
            ? 'Faculty resubmitted an application'
            : 'New faculty leave application submitted',
          title: isResubmission
            ? `Resubmitted Application ${app.id} from ${app.facultyName}`
            : `New Leave Application ${app.id} from ${app.facultyName}`,
          message: `${app.leaveType} for ${app.leaveDate} (${progress.accepted}/${progress.total} classes covered) is awaiting HOD review.`,
          timestamp: nowIso,
          read: false,
        });
      }

      const historyEntry = {
        id: nextUniqueId('HIS-sub'),
        leaveApplicationId: app.id,
        action: isHodSelfApplication
          ? isResubmission
            ? 'Resubmitted for Independent Principal Review'
            : 'Submitted for Independent Principal Review'
          : isResubmission
          ? 'Resubmitted to HOD'
          : 'Submitted to HOD',
        actor: app.facultyName,
        actorRole: 'Faculty',
        timestamp: nowIso,
        remarks: isHodSelfApplication
          ? `Applicant holds HOD role; self-approval prevented and ${app.leaveType} routed for independent Principal review (${progress.accepted}/${progress.total} classes covered).`
          : `Verified ${progress.accepted}/${progress.total} class-cover assignments and ${
              isResubmission ? 'resubmitted' : 'submitted'
            } (${app.leaveType}) for HOD review.`,
      };

      setStore((prev) => ({
        ...prev,
        leaveApplications: nextApps,
        notifications: [...newNotifs, ...prev.notifications],
        approvalHistory: [historyEntry, ...prev.approvalHistory],
      }));

      return { ok: true, status: targetStatus, isHodSelfApplication };
    },
    [getLeaveCoverProgress, isApiEnabled, refreshWorkspaceData, store.facultyDirectory, store.leaveApplications]
  );

  const verifyApplicationCoverIntegrity = useCallback(
    (leaveApplicationId) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) {
        return { isValid: false, issues: ['Leave application not found.'], slotChecks: [] };
      }

      const issues = [];
      const expectedSlots = getAffectedClassesForRange(
        app.facultyId,
        app.leaveDate,
        app.leaveEndDate || app.leaveDate,
        app.timetableSemester || null
      );

      if (!Array.isArray(app.affectedClasses) || app.affectedClasses.length === 0) {
        if (expectedSlots.length > 0) {
          issues.push('Affected classes are missing from this leave application.');
        }
      } else if (expectedSlots.length > app.affectedClasses.length) {
        issues.push('Application is missing scheduled timetable classes for this date.');
      }

      const slotChecks = (app.affectedClasses || []).map((slot) => {
        const slotDate = slot.date || app.leaveDate;
        const dayName = getDayNameFromDate(slotDate);
        const slotIssues = [];
        const assignment = store.coverAssignments.find(
          (ca) =>
            ca.leaveApplicationId === app.id && matchesClassSlotId(ca.classSlotId, slot.id)
        );
        const latestRequest =
          store.coverRequests.find(
            (cr) =>
              cr.leaveApplicationId === app.id &&
              matchesClassSlotId(cr.classSlotId, slot.id) &&
              cr.status === 'Pending'
          ) ||
          store.coverRequests.find(
            (cr) =>
              cr.leaveApplicationId === app.id && matchesClassSlotId(cr.classSlotId, slot.id)
          );

        if (!assignment) {
          slotIssues.push(
            latestRequest?.status === 'Pending'
              ? `Cover request to ${latestRequest.substituteName} is still Pending.`
              : 'No accepted substitute assignment.'
          );
        } else {
          const substitute = store.facultyDirectory.find(
            (f) => f.employeeId === assignment.substituteId
          );
          if (!substitute) {
            slotIssues.push('Assigned substitute record was not found in directory.');
          } else {
            if (substitute.department !== app.department) {
              slotIssues.push(
                `${substitute.name} belongs to ${substitute.department}, not ${app.department}.`
              );
            }
            const slotSemester =
              slot?.semester ||
              app.timetableSemester ||
              (slot?.className ? inferYearAndSemester(slot.className, slot).semester : null);
            const timetableConflict = store.timetables.find((t) => {
              if (t.employeeId !== substitute.employeeId || t.day !== dayName) return false;
              if (
                slotSemester &&
                inferYearAndSemester(t.className, t).semester !== slotSemester
              ) {
                return false;
              }
              return timesOverlap(t.startTime, t.endTime, slot.startTime, slot.endTime);
            });
            if (timetableConflict) {
              slotIssues.push(
                `Timetable conflict: ${substitute.name} teaches ${timetableConflict.className} (${timetableConflict.subject}).`
              );
            }
            const duplicateCover = store.coverAssignments.find(
              (other) =>
                other.id !== assignment.id &&
                other.substituteId === substitute.employeeId &&
                other.leaveDate === slotDate &&
                (other.classSlotId === slot.id ||
                  timesOverlap(other.startTime, other.endTime, slot.startTime, slot.endTime))
            );
            if (duplicateCover) {
              slotIssues.push(
                `Double-booking conflict: ${substitute.name} is already covering ${duplicateCover.className}.`
              );
            }
            const subOnLeave = store.leaveApplications.find(
              (otherApp) =>
                otherApp.id !== app.id &&
                otherApp.facultyId === substitute.employeeId &&
                slotDate >= otherApp.leaveDate &&
                slotDate <= (otherApp.leaveEndDate || otherApp.leaveDate) &&
                !isRejectedStatus(otherApp.approvalStatus) &&
                !isCancelledOrWithdrawnStatus(otherApp.approvalStatus)
            );
            if (subOnLeave) {
              slotIssues.push(`${substitute.name} also has a leave application on ${slotDate}.`);
            }
          }
        }

        if (slotIssues.length > 0) {
          issues.push(`${slot.className} (${slot.startTime}–${slot.endTime}): ${slotIssues.join(' ')}`);
        }

        return {
          ...slot,
          dayName,
          assignment: assignment || null,
          coverStatus: assignment
            ? slotIssues.length === 0
              ? 'Accepted'
              : 'Invalid'
            : latestRequest?.status || 'Uncovered',
          slotIssues,
          isSlotValid: Boolean(assignment) && slotIssues.length === 0,
        };
      });

      return {
        isValid:
          issues.length === 0 &&
          (expectedSlots.length === 0 || (app.affectedClasses?.length || 0) > 0),
        issues,
        slotChecks,
      };
    },
    [
      getAffectedClassesForRange,
      store.coverAssignments,
      store.coverRequests,
      store.facultyDirectory,
      store.leaveApplications,
      store.timetables,
    ]
  );

  const updateReturnedApplication = useCallback(
    async ({
      leaveApplicationId,
      actorUser,
      leaveType,
      leaveDate,
      leaveEndDate,
      reason,
      salaryDeductionAcknowledged = false,
    }) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) return { ok: false, message: 'Leave application not found.' };
      if (actorUser && actorUser.employeeId !== app.facultyId) {
        return {
          ok: false,
          message: 'Unauthorized: Only the applicant faculty member can modify this returned application.',
        };
      }
      if (app.approvalStatus !== 'Returned for Modification') {
        return { ok: false, message: 'Only returned applications can be edited here.' };
      }

      const nextLeaveType = leaveType || app.leaveType;
      const nextStartDate = leaveDate || app.leaveDate;
      const nextEndDate = leaveEndDate || (leaveDate ? leaveDate : app.leaveEndDate || nextStartDate);
      if (nextEndDate < nextStartDate) {
        return { ok: false, message: 'End date cannot be earlier than start date.' };
      }

      const requestedDays = calculateLeaveDurationDays(nextStartDate, nextEndDate);
      if (requestedDays <= 0) {
        return { ok: false, message: 'Please provide valid leave dates.' };
      }

      const startSemester = resolveSemesterForDate(nextStartDate);
      const endSemester = resolveSemesterForDate(nextEndDate);
      if (startSemester.id !== endSemester.id) {
        return {
          ok: false,
          message: `Leave date range cannot span across two semesters (${startSemester.label} and ${endSemester.label}).`,
        };
      }

      const duplicate = store.leaveApplications.find((other) => {
        if (
          other.id === app.id ||
          other.facultyId !== app.facultyId ||
          isRejectedStatus(other.approvalStatus) ||
          isCancelledOrWithdrawnStatus(other.approvalStatus)
        ) {
          return false;
        }
        const existingEnd = other.leaveEndDate || other.leaveDate;
        return nextStartDate <= existingEnd && nextEndDate >= other.leaveDate;
      });
      if (duplicate) {
        return {
          ok: false,
          message: `Date range overlaps existing ${duplicate.approvalStatus} application (${duplicate.id}).`,
        };
      }

      const nowIso = new Date().toISOString();
      const categoryMeta = validateAndBuildCategoryMetadata({
        facultyId: app.facultyId,
        leaveApplications: store.leaveApplications,
        excludeAppId: app.id,
        leaveType: nextLeaveType,
        semester: startSemester,
        requestedDays,
        reason,
        salaryDeductionAcknowledged,
        nowIso,
      });
      if (!categoryMeta.ok) {
        return { ok: false, message: categoryMeta.message };
      }

      if (isApiEnabled) {
        try {
          await leaveService.updateReturnedApplication({
            leaveApplicationId,
            leaveType: nextLeaveType,
            leaveDate: nextStartDate,
            leaveEndDate: nextEndDate,
            reason: categoryMeta.trimmedReason,
            salaryDeductionAcknowledged: categoryMeta.salaryDeductionAcknowledged,
            timetableSemester: app.timetableSemester,
          });
          await refreshWorkspaceData();
          return { ok: true };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to update leave application.');
        }
      }

      const datesChanged =
        nextStartDate !== app.leaveDate || nextEndDate !== (app.leaveEndDate || app.leaveDate);
      const effectiveTimetableSemester = app.timetableSemester || null;
      const nextAffectedClasses = datesChanged
        ? getAffectedClassesForRange(
            app.facultyId,
            nextStartDate,
            nextEndDate,
            effectiveTimetableSemester
          )
        : app.affectedClasses;
      const validSlotKeys = new Set(
        (nextAffectedClasses || []).map((s) => normalizeClassSlotKey(s.id))
      );

      const nextAssignments = datesChanged
        ? store.coverAssignments.filter(
            (ca) =>
              ca.leaveApplicationId !== app.id ||
              validSlotKeys.has(normalizeClassSlotKey(ca.classSlotId))
          )
        : store.coverAssignments;
      const nextRequests = datesChanged
        ? store.coverRequests.map((cr) =>
            cr.leaveApplicationId === app.id &&
            (cr.status === 'Pending' || cr.status === 'Accepted') &&
            !validSlotKeys.has(normalizeClassSlotKey(cr.classSlotId))
              ? { ...cr, status: 'Cancelled', respondedAt: nowIso }
              : cr
          )
        : store.coverRequests;

      const nextApps = store.leaveApplications.map((item) =>
        item.id === leaveApplicationId
          ? {
              ...item,
              leaveType: nextLeaveType,
              leaveCategory: nextLeaveType,
              leaveDate: nextStartDate,
              leaveEndDate: nextEndDate,
              durationDays: requestedDays,
              semesterId: startSemester.id,
              semesterLabel: startSemester.label,
              reason: categoryMeta.trimmedReason,
              salaryDeductionAcknowledged: categoryMeta.salaryDeductionAcknowledged,
              salaryDeductionAcknowledgedAt: categoryMeta.salaryDeductionAcknowledgedAt,
              clEntitlementSnapshot: categoryMeta.clEntitlementSnapshot,
              sclEntitlementSnapshot: categoryMeta.sclEntitlementSnapshot,
              timetableSemester: effectiveTimetableSemester,
              affectedClasses: nextAffectedClasses,
              updatedAt: nowIso,
            }
          : item
      );

      const historyItem = {
        id: nextUniqueId('HIS-edit'),
        leaveApplicationId,
        action: `Updated After ${app.returnedByRole === 'Principal' ? 'Principal' : 'HOD'} Return`,
        actor: app.facultyName,
        actorRole: 'Faculty',
        timestamp: nowIso,
        remarks: `Revised ${nextLeaveType} (${nextStartDate}${
          nextEndDate !== nextStartDate ? ` to ${nextEndDate}` : ''
        }, ${requestedDays} day(s)) prior to resubmission.`,
      };

      setStore((prev) => ({
        ...prev,
        leaveApplications: nextApps,
        coverAssignments: nextAssignments,
        coverRequests: nextRequests,
        approvalHistory: [historyItem, ...prev.approvalHistory],
      }));

      return { ok: true };
    },
    [
      getAffectedClassesForRange,
      isApiEnabled,
      refreshWorkspaceData,
      store.coverAssignments,
      store.coverRequests,
      store.leaveApplications,
    ]
  );

  const hodReviewApplication = useCallback(
    async ({ leaveApplicationId, hodUser, decision, remarks = '' }) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) return { ok: false, message: 'Leave application not found.' };

      if (!isHodCapableUser(hodUser)) {
        return { ok: false, message: 'Unauthorized: HOD role required.' };
      }

      if (isSelfLeaveApplication(app, hodUser)) {
        return {
          ok: false,
          code: 'SELF_APPROVAL_BLOCKED',
          message:
            'Self-approval restriction: You cannot approve, return, or reject your own leave application. Independent Principal review is required.',
        };
      }

      if (app.department !== hodUser.department) {
        return {
          ok: false,
          message: `Department restriction: You can only act on ${hodUser.department} applications.`,
        };
      }

      if (app.approvalStatus !== 'Awaiting HOD Approval') {
        return {
          ok: false,
          message: `Application ${app.id} is currently "${app.approvalStatus}" and cannot be acted upon.`,
        };
      }

      const isApproveIntent =
        decision === 'Approved' ||
        decision === 'Approved by HOD' ||
        decision === 'Forwarded to Principal';

      if (
        !isApproveIntent &&
        decision !== 'Rejected' &&
        decision !== 'Returned for Modification'
      ) {
        return { ok: false, message: 'Invalid HOD decision.' };
      }

      // All three leave categories (Casual Leave, Special Casual Leave, Leave with Salary Deduction) forward to Principal upon HOD approval.
      const resolvedStatus = isApproveIntent
        ? resolveHodApprovalTargetStatus(app.leaveType)
        : decision;

      const trimmedRemarks = remarks.trim();
      const nowIso = new Date().toISOString();

      if (isApproveIntent) {
        const integrity = verifyApplicationCoverIntegrity(leaveApplicationId);
        if (!integrity.isValid) {
          const issueNotif = {
            id: nextUniqueId('NTF-cov-err'),
            recipientId: hodUser.employeeId,
            type: 'Cover verification issue',
            title: `Cover Verification Blocked ${app.id}`,
            message: integrity.issues[0] || 'Class-cover assignments are incomplete or invalid.',
            timestamp: nowIso,
            read: false,
          };
          setStore((prev) => ({
            ...prev,
            notifications: [issueNotif, ...prev.notifications],
          }));
          return {
            ok: false,
            message: `Cannot approve: ${integrity.issues.join(' ')}`,
          };
        }
      }

      if (
        (resolvedStatus === 'Rejected' || resolvedStatus === 'Returned for Modification') &&
        !trimmedRemarks
      ) {
        return {
          ok: false,
          message:
            resolvedStatus === 'Rejected'
              ? 'Please provide a rejection reason before rejecting.'
              : 'Please enter comments explaining the required modifications.',
        };
      }

      if (isApiEnabled) {
        try {
          const data = await leaveService.hodReview({
            leaveApplicationId,
            decision: resolvedStatus,
            remarks: trimmedRemarks,
          });
          await refreshWorkspaceData();
          return { ok: true, status: data?.status || resolvedStatus };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to record HOD review decision.');
        }
      }

      const nextStage =
        resolvedStatus === 'Forwarded to Principal'
          ? 'Forwarded to Principal — Pending Final Approval'
          : resolvedStatus === 'Returned for Modification'
          ? 'Returned by HOD — Revision Pending'
          : 'Closed — Rejected by HOD';

      const nextApps = store.leaveApplications.map((item) =>
        item.id === leaveApplicationId
          ? {
              ...item,
              approvalStatus: resolvedStatus,
              approvalStage: nextStage,
              hodDecision: resolvedStatus,
              hodRemarks: trimmedRemarks,
              hodActionBy: hodUser.name,
              hodActionAt: nowIso,
              returnedByRole:
                resolvedStatus === 'Returned for Modification' ? 'HOD' : item.returnedByRole,
              updatedAt: nowIso,
            }
          : item
      );

      let facultyNotifType = 'Application forwarded to Principal';
      let facultyNotifTitle = `Application ${app.id} Approved & Forwarded to Principal`;
      let facultyNotifMsg = `HOD ${hodUser.name} approved your ${app.leaveType} (${app.leaveDate}) and forwarded it to the Principal for final approval.`;
      let hodNotifTitle = `Forwarded ${app.id} to Principal`;
      let historyAction = 'Approved by HOD & Forwarded to Principal';
      const defaultHistoryRemarks = 'Class cover verified; forwarded for Principal final approval.';

      if (resolvedStatus === 'Rejected') {
        facultyNotifType = 'Application rejected';
        facultyNotifTitle = `Application ${app.id} Rejected by HOD`;
        facultyNotifMsg = `Rejected by ${hodUser.name}. Reason: ${trimmedRemarks}`;
        hodNotifTitle = `Rejected Application ${app.id}`;
        historyAction = 'Rejected by HOD';
      } else if (resolvedStatus === 'Returned for Modification') {
        facultyNotifType = 'Leave request returned for modification';
        facultyNotifTitle = `Application ${app.id} Returned for Modification`;
        facultyNotifMsg = `HOD ${hodUser.name} requested changes: ${trimmedRemarks}`;
        hodNotifTitle = `Returned ${app.id} for Modification`;
        historyAction = 'Returned for Modification by HOD';
      }

      const newNotifications = [
        {
          id: nextUniqueId('NTF-hod-act'),
          recipientId: hodUser.employeeId,
          type: facultyNotifType,
          title: hodNotifTitle,
          message: `${app.facultyName} · ${app.leaveDate} (${app.leaveType}).`,
          timestamp: nowIso,
          read: false,
        },
        {
          id: nextUniqueId('NTF-fac-act'),
          recipientId: app.facultyId,
          type: facultyNotifType,
          title: facultyNotifTitle,
          message: facultyNotifMsg,
          timestamp: nowIso,
          read: false,
        },
      ];

      // Forward all HOD-approved categories (CL, SCL, Leave with Salary Deduction) to Principal queue
      if (resolvedStatus === 'Forwarded to Principal') {
        newNotifications.unshift({
          id: nextUniqueId('NTF-pri-fwd'),
          recipientId: 'MIC-PRI-001',
          type: 'New application forwarded by HOD',
          title: `Application ${app.id} Forwarded by ${app.department} HOD`,
          message: `${app.facultyName} (${app.leaveType}, ${app.leaveDate}) recommended by ${hodUser.name}.`,
          timestamp: nowIso,
          read: false,
        });
      }

      const historyEntry = {
        id: nextUniqueId('HIS-hod'),
        leaveApplicationId: app.id,
        action: historyAction,
        actor: hodUser.name,
        actorRole: 'HOD',
        timestamp: nowIso,
        remarks: trimmedRemarks || defaultHistoryRemarks,
      };

      setStore((prev) => ({
        ...prev,
        leaveApplications: nextApps,
        notifications: [...newNotifications, ...prev.notifications],
        approvalHistory: [historyEntry, ...prev.approvalHistory],
      }));

      return { ok: true, status: resolvedStatus };
    },
    [isApiEnabled, refreshWorkspaceData, store.leaveApplications, verifyApplicationCoverIntegrity]
  );

  const principalReviewApplication = useCallback(
    async ({ leaveApplicationId, principalUser, decision, remarks = '' }) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) return { ok: false, message: 'Leave application not found.' };

      if (!principalUser || principalUser.role !== 'Principal') {
        return { ok: false, message: 'Unauthorized: Principal role required.' };
      }

      if (
        app.approvalStatus !== 'Forwarded to Principal' &&
        app.approvalStatus !== 'Awaiting Independent Review'
      ) {
        return {
          ok: false,
          message: `Cannot perform Principal action: Application ${app.id} is "${app.approvalStatus}" and is not in the Principal approval queue.`,
        };
      }

      if (
        decision !== 'Approved by Principal' &&
        decision !== 'Rejected by Principal' &&
        decision !== 'Returned for Modification'
      ) {
        return { ok: false, message: 'Invalid Principal decision.' };
      }

      const trimmedRemarks = remarks.trim();
      if (
        (decision === 'Rejected by Principal' || decision === 'Returned for Modification') &&
        !trimmedRemarks
      ) {
        return {
          ok: false,
          message:
            decision === 'Rejected by Principal'
              ? 'Please provide rejection remarks before rejecting this application.'
              : 'Please enter comments explaining the modifications required by the faculty member.',
        };
      }

      if (decision === 'Approved by Principal') {
        const integrity = verifyApplicationCoverIntegrity(leaveApplicationId);
        if (!integrity.isValid) {
          return {
            ok: false,
            message: `Cannot grant final approval: ${integrity.issues.join(' ')}`,
          };
        }
      }

      if (isApiEnabled) {
        try {
          await leaveService.principalReview({
            leaveApplicationId,
            decision,
            remarks: trimmedRemarks,
          });
          await refreshWorkspaceData();
          return { ok: true };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to record Principal decision.');
        }
      }

      const nowIso = new Date().toISOString();
      const isApproved = decision === 'Approved by Principal';
      const isReturned = decision === 'Returned for Modification';
      const nextStage = isApproved
        ? 'Completed — Approved by Principal (Final)'
        : isReturned
        ? 'Returned by Principal — Revision Pending'
        : 'Closed — Rejected by Principal';

      const nextApps = store.leaveApplications.map((item) => {
        if (item.id !== leaveApplicationId) return item;

        let updatedSnapshot = item.clEntitlementSnapshot || null;
        let updatedSclSnapshot = item.sclEntitlementSnapshot || null;
        if (isApproved && item.leaveType === 'Casual Leave') {
          const sem = item.semesterId
            ? { id: item.semesterId }
            : resolveSemesterForDate(item.leaveDate);
          const liveCl = calculateFacultyClSummary({
            facultyId: item.facultyId,
            leaveApplications: store.leaveApplications,
            semesterId: sem.id,
            excludeAppId: item.id,
          });
          const reqDays =
            item.durationDays ||
            calculateLeaveDurationDays(item.leaveDate, item.leaveEndDate || item.leaveDate) ||
            1;
          const coveredClDays = Math.min(reqDays, liveCl.remainingDays);
          const excessDays = Math.max(0, reqDays - coveredClDays);
          updatedSnapshot = {
            ...(item.clEntitlementSnapshot || {}),
            entitlementDays: liveCl.entitlementDays,
            usedBeforeApplication: liveCl.usedDays,
            remainingBeforeApplication: liveCl.remainingDays,
            requestedClDays: reqDays,
            coveredClDays,
            excessSalaryDeductionDays: excessDays,
            salaryDeductionAcknowledged: Boolean(
              item.clEntitlementSnapshot?.salaryDeductionAcknowledged
            ),
          };
        } else if (isApproved && item.leaveType === 'Special Casual Leave') {
          const sem = item.semesterId
            ? { id: item.semesterId }
            : resolveSemesterForDate(item.leaveDate);
          const liveScl = calculateFacultySclSummary({
            facultyId: item.facultyId,
            leaveApplications: store.leaveApplications,
            semesterId: sem.id,
            excludeAppId: item.id,
          });
          const reqDays =
            item.durationDays ||
            calculateLeaveDurationDays(item.leaveDate, item.leaveEndDate || item.leaveDate) ||
            1;
          updatedSclSnapshot = {
            ...(item.sclEntitlementSnapshot || {}),
            entitlementDays: liveScl.entitlementDays,
            usedBeforeApplication: liveScl.usedDays,
            remainingBeforeApplication: liveScl.remainingDays,
            requestedSclDays: reqDays,
            overQuotaDays: Math.max(0, reqDays - liveScl.remainingDays),
          };
        }

        return {
          ...item,
          approvalStatus: decision,
          approvalStage: nextStage,
          principalDecision: decision,
          principalRemarks: trimmedRemarks,
          principalActionBy: principalUser.name,
          principalActionAt: nowIso,
          returnedByRole: isReturned ? 'Principal' : item.returnedByRole,
          finalDecision: isReturned ? item.finalDecision : decision,
          finalDecisionAt: isReturned ? item.finalDecisionAt : nowIso,
          clEntitlementSnapshot: updatedSnapshot,
          sclEntitlementSnapshot: updatedSclSnapshot,
          updatedAt: nowIso,
        };
      });

      const deptHod = store.facultyDirectory.find(
        (f) => f.department === app.department && isHodCapableUser(f)
      );

      const newNotifications = [
        {
          id: nextUniqueId('NTF-pri-self'),
          recipientId: principalUser.employeeId,
          type: isApproved
            ? 'Principal approval'
            : isReturned
            ? 'Leave request returned for modification'
            : 'Principal rejection',
          title: isApproved
            ? `Final Approval Granted for ${app.id}`
            : isReturned
            ? `Returned ${app.id} for Modification`
            : `Application ${app.id} Rejected by Principal`,
          message: `${app.facultyName} (${app.department}) · ${app.leaveDate} (${app.leaveType}).`,
          timestamp: nowIso,
          read: false,
        },
        {
          id: nextUniqueId('NTF-pri-fac'),
          recipientId: app.facultyId,
          type: isReturned
            ? 'Leave request returned for modification'
            : 'Final decision communicated to faculty',
          title: isApproved
            ? `Leave ${app.id} Approved by Principal`
            : isReturned
            ? `Application ${app.id} Returned by Principal for Modification`
            : `Leave ${app.id} Rejected by Principal`,
          message: isApproved
            ? `Your ${app.leaveType} for ${app.leaveDate} has been granted final institutional approval by ${principalUser.name}.`
            : isReturned
            ? `Principal ${principalUser.name} requested modifications: ${trimmedRemarks}`
            : `Rejected by ${principalUser.name}. Remarks: ${trimmedRemarks}`,
          timestamp: nowIso,
          read: false,
        },
      ];

      if (deptHod && deptHod.employeeId !== app.facultyId) {
        newNotifications.push({
          id: nextUniqueId('NTF-pri-hod'),
          recipientId: deptHod.employeeId,
          type: isReturned
            ? 'Leave request returned for modification'
            : 'Final decision communicated to HOD',
          title: isApproved
            ? `Principal Approved ${app.id} (${app.facultyName})`
            : isReturned
            ? `Principal Returned ${app.id} (${app.facultyName})`
            : `Principal Rejected ${app.id} (${app.facultyName})`,
          message: isApproved
            ? `${principalUser.name} granted final approval for ${app.leaveDate}.`
            : `${principalUser.name} ${isReturned ? 'returned' : 'rejected'} ${app.id}. Remarks: ${trimmedRemarks}`,
          timestamp: nowIso,
          read: false,
        });
      }

      const historyEntry = {
        id: nextUniqueId('HIS-pri'),
        leaveApplicationId: app.id,
        action: isReturned ? 'Returned for Modification by Principal' : decision,
        actor: principalUser.name,
        actorRole: 'Principal',
        timestamp: nowIso,
        remarks:
          trimmedRemarks ||
          (isApproved
            ? 'Final institutional approval granted.'
            : 'Rejected during Principal review.'),
      };

      setStore((prev) => ({
        ...prev,
        leaveApplications: nextApps,
        notifications: [...newNotifications, ...prev.notifications],
        approvalHistory: [historyEntry, ...prev.approvalHistory],
      }));

      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData, store.facultyDirectory, store.leaveApplications, verifyApplicationCoverIntegrity]
  );

  const withdrawLeaveApplication = useCallback(
    async ({ leaveApplicationId, actorUser }) => {
      const app = store.leaveApplications.find((a) => a.id === leaveApplicationId);
      if (!app) return { ok: false, message: 'Leave application not found.' };

      if (!actorUser || app.facultyId !== actorUser.employeeId) {
        return { ok: false, message: 'Unauthorized: You can only withdraw your own leave applications.' };
      }

      if (
        isRejectedStatus(app.approvalStatus) ||
        isCancelledOrWithdrawnStatus(app.approvalStatus)
      ) {
        return {
          ok: false,
          message: `Application ${app.id} is already "${app.approvalStatus}".`,
        };
      }

      const wasApproved = isApprovedStatus(app.approvalStatus);
      const nextStatus = wasApproved ? 'Cancelled' : 'Withdrawn';

      if (isApiEnabled) {
        try {
          const data = await leaveService.withdrawOrCancel({ leaveApplicationId });
          await refreshWorkspaceData();
          return { ok: true, status: data?.status || nextStatus };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to withdraw/cancel application.');
        }
      }
      const nextStage = wasApproved
        ? 'Closed — Cancelled by Faculty'
        : 'Closed — Withdrawn by Faculty';
      const nowIso = new Date().toISOString();

      const nextApps = store.leaveApplications.map((item) =>
        item.id === leaveApplicationId
          ? {
              ...item,
              approvalStatus: nextStatus,
              approvalStage: nextStage,
              withdrawnAt: nowIso,
              updatedAt: nowIso,
            }
          : item
      );

      // Release accepted cover assignments & cancel pending requests for this application
      const nextAssignments = store.coverAssignments.filter(
        (ca) => ca.leaveApplicationId !== leaveApplicationId
      );
      const nextRequests = store.coverRequests.map((cr) =>
        cr.leaveApplicationId === leaveApplicationId && cr.status === 'Pending'
          ? { ...cr, status: 'Cancelled', respondedAt: nowIso }
          : cr
      );

      const newNotifs = [];
      const notifiedSubs = new Set();
      store.coverAssignments
        .filter((ca) => ca.leaveApplicationId === leaveApplicationId)
        .forEach((ca) => {
          if (notifiedSubs.has(ca.substituteId)) return;
          notifiedSubs.add(ca.substituteId);
          newNotifs.push({
            id: nextUniqueId(`NTF-${ca.substituteId}`),
            recipientId: ca.substituteId,
            type: 'Leave withdrawn / cancelled',
            title: `Cover Released (${app.id})`,
            message: `${app.facultyName} ${nextStatus.toLowerCase()} ${app.id} (${app.leaveDate}). Your cover assignment for ${ca.className} is released.`,
            timestamp: nowIso,
            read: false,
          });
        });

      const historyEntry = {
        id: nextUniqueId('HIS-wd'),
        leaveApplicationId: app.id,
        action: wasApproved ? 'Approved Leave Cancelled' : 'Leave Application Withdrawn',
        actor: actorUser.name,
        actorRole: 'Faculty',
        timestamp: nowIso,
        remarks: wasApproved
          ? `Faculty cancelled approved ${app.leaveType} (${app.leaveDate}); CL balance restored from authoritative records and cover assignments released.`
          : `Faculty withdrew ${app.approvalStatus} application (${app.leaveDate}); pending covers cancelled.`,
      };

      setStore((prev) => ({
        ...prev,
        leaveApplications: nextApps,
        coverAssignments: nextAssignments,
        coverRequests: nextRequests,
        notifications: [...newNotifs, ...prev.notifications],
        approvalHistory: [historyEntry, ...prev.approvalHistory],
      }));

      return { ok: true, status: nextStatus };
    },
    [isApiEnabled, refreshWorkspaceData, store.coverAssignments, store.coverRequests, store.leaveApplications]
  );

  const addTimetableEntry = useCallback(
    async ({ hodUser, entry }) => {
      if (!isHodCapableUser(hodUser)) {
        return { ok: false, message: 'Unauthorized: Only HOD can modify department timetables.' };
      }

      const check = validateTimetableEntry(entry, {
        department: hodUser.department,
        facultyDirectory: store.facultyDirectory,
        existingTimetables: store.timetables,
      });

      if (!check.isValid) {
        return { ok: false, message: check.errors.join(' ') };
      }

      if (isApiEnabled) {
        try {
          const data = await timetableService.createEntry({ entry: check.normalizedEntry });
          await refreshWorkspaceData();
          return { ok: true, entry: data?.entry || data };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to add timetable entry.');
        }
      }

      const newEntry = {
        ...check.normalizedEntry,
        id: nextUniqueId('TT'),
      };

      setStore((prev) => {
        const nextSig = buildTimetableSlotSignature(newEntry);
        if (prev.timetables.some((t) => buildTimetableSlotSignature(t) === nextSig)) {
          return prev;
        }
        return {
          ...prev,
          timetables: [...prev.timetables, newEntry],
          facultyDirectory: syncDirectoryAssignmentsFromTimetables(prev.facultyDirectory, [
            newEntry,
          ]),
        };
      });

      return { ok: true, entry: newEntry };
    },
    [isApiEnabled, refreshWorkspaceData, store.facultyDirectory, store.timetables]
  );

  const updateTimetableEntry = useCallback(
    async ({ hodUser, entryId, updates }) => {
      if (!isHodCapableUser(hodUser)) {
        return { ok: false, message: 'Unauthorized: Only HOD can edit department timetables.' };
      }

      const existing = store.timetables.find((t) => t.id === entryId);
      if (!existing) {
        return { ok: false, message: 'Timetable entry not found.' };
      }

      const existingFac = store.facultyDirectory.find(
        (f) => f.employeeId === existing.employeeId
      );
      const entryDept = existing.department || existingFac?.department;
      if (entryDept !== hodUser.department) {
        return {
          ok: false,
          message: `Department restriction: You cannot edit entries belonging to ${entryDept}.`,
        };
      }

      const check = validateTimetableEntry(updates, {
        department: hodUser.department,
        facultyDirectory: store.facultyDirectory,
        existingTimetables: store.timetables,
        excludeId: entryId,
      });

      if (!check.isValid) {
        return { ok: false, message: check.errors.join(' ') };
      }

      if (isApiEnabled) {
        try {
          const data = await timetableService.updateEntry({
            entryId,
            updates: check.normalizedEntry,
          });
          await refreshWorkspaceData();
          return { ok: true, entry: data?.entry || data };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to update timetable entry.');
        }
      }

      const updatedEntry = {
        ...existing,
        ...check.normalizedEntry,
      };

      setStore((prev) => ({
        ...prev,
        timetables: prev.timetables.map((t) => (t.id === entryId ? updatedEntry : t)),
        facultyDirectory: syncDirectoryAssignmentsFromTimetables(prev.facultyDirectory, [
          updatedEntry,
        ]),
      }));

      return { ok: true, entry: updatedEntry };
    },
    [isApiEnabled, refreshWorkspaceData, store.facultyDirectory, store.timetables]
  );

  const deleteTimetableEntry = useCallback(
    async ({ hodUser, entryId }) => {
      if (!isHodCapableUser(hodUser)) {
        return { ok: false, message: 'Unauthorized: Only HOD can delete timetable entries.' };
      }

      const existing = store.timetables.find((t) => t.id === entryId);
      if (!existing) {
        return { ok: false, message: 'Timetable entry not found.' };
      }

      const existingFac = store.facultyDirectory.find((f) => f.employeeId === existing.employeeId);
      const entryDept = existing.department || existingFac?.department;
      if (entryDept !== hodUser.department) {
        return {
          ok: false,
          message: `Department restriction: You cannot delete entries belonging to ${entryDept}.`,
        };
      }

      if (isApiEnabled) {
        try {
          await timetableService.deleteEntry({ entryId });
          await refreshWorkspaceData();
          return { ok: true };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to delete timetable entry.');
        }
      }

      setStore((prev) => ({
        ...prev,
        timetables: prev.timetables.filter((t) => t.id !== entryId),
      }));

      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData, store.facultyDirectory, store.timetables]
  );

  const importTimetableEntries = useCallback(
    async ({ hodUser, validRows = [], replaceExisting = false }) => {
      if (!isHodCapableUser(hodUser)) {
        return { ok: false, message: 'Unauthorized: Only HOD can import department timetables.' };
      }

      if (!Array.isArray(validRows) || validRows.length === 0) {
        return { ok: false, message: 'No valid timetable rows available to import.' };
      }

      // Re-verify every row belongs strictly to HOD's department and has no conflicts
      const baseline = replaceExisting
        ? store.timetables.filter((t) => {
            const fac = store.facultyDirectory.find((f) => f.employeeId === t.employeeId);
            return (t.department || fac?.department) !== hodUser.department;
          })
        : [...store.timetables];

      const imported = [];
      for (const row of validRows) {
        const check = validateTimetableEntry(row, {
          department: hodUser.department,
          facultyDirectory: store.facultyDirectory,
          existingTimetables: [...baseline, ...imported],
        });
        if (check.isValid && check.normalizedEntry) {
          imported.push({
            ...check.normalizedEntry,
            id: row.id || nextUniqueId(`TT-${imported.length}`),
          });
        }
      }

      if (imported.length === 0) {
        return { ok: false, message: 'No valid, non-conflicting entries were found to import.' };
      }

      if (isApiEnabled) {
        try {
          const data = await timetableService.bulkImport({
            department: hodUser.department,
            entries: imported,
            mode: replaceExisting ? 'replace' : 'append',
          });
          await refreshWorkspaceData();
          return { ok: true, importedCount: data?.importedCount ?? imported.length };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to import timetable entries.');
        }
      }

      const nowIso = new Date().toISOString();
      const importNotification = {
        id: nextUniqueId('NTF-tt-imp'),
        recipientId: hodUser.employeeId,
        type: 'Timetable updated',
        title: `Imported ${imported.length} Timetable Entries`,
        message: `${
          replaceExisting ? 'Replaced' : 'Updated'
        } ${hodUser.department} timetable via Excel import.`,
        timestamp: nowIso,
        read: false,
      };

      const nextTimetables = reconcileTimetablesWithSeed(baseline, imported);
      setStore((prev) => ({
        ...prev,
        timetables: nextTimetables,
        facultyDirectory: syncDirectoryAssignmentsFromTimetables(prev.facultyDirectory, imported),
        notifications: [importNotification, ...prev.notifications],
      }));

      return { ok: true, importedCount: imported.length };
    },
    [isApiEnabled, refreshWorkspaceData, store.facultyDirectory, store.timetables]
  );

  const addFacultyDirectoryMember = useCallback(
    async (memberRecord) => {
      if (!memberRecord || !memberRecord.name) return { ok: false };
      if (isApiEnabled) {
        await refreshWorkspaceData();
        return { ok: true };
      }
      setStore((prev) => {
        const exists = prev.facultyDirectory.some(
          (m) =>
            (memberRecord.id && m.id === memberRecord.id) ||
            (memberRecord.employeeId &&
              m.employeeId &&
              m.employeeId.toLowerCase() === memberRecord.employeeId.toLowerCase()) ||
            (memberRecord.email && m.email && m.email.toLowerCase() === memberRecord.email.toLowerCase())
        );
        if (exists) return prev;
        const memberKeys = new Set(buildDirectoryMemberKeys(memberRecord));
        return {
          ...prev,
          deletedDirectoryIds: (prev.deletedDirectoryIds || []).filter((k) => !memberKeys.has(k)),
          facultyDirectory: [...prev.facultyDirectory, memberRecord],
        };
      });
      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData]
  );

  const updateFacultyDirectoryMemberRecord = useCallback(
    async (targetMemberId, patch = {}) => {
      if (!targetMemberId) return { ok: false };
      if (isApiEnabled) {
        try {
          await directoryService.updateMember({ memberId: targetMemberId, updates: patch });
          await refreshWorkspaceData();
          return { ok: true };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to update directory record.');
        }
      }
      setStore((prev) => {
        const nextDirectory = prev.facultyDirectory.map((member) =>
          member.id === targetMemberId || member.employeeId === targetMemberId
            ? { ...member, ...patch }
            : member
        );
        const nextTimetables = patch.employeeId
          ? hydrateUnlinkedTimetablesFromDirectory(prev.timetables, nextDirectory)
          : prev.timetables;
        return {
          ...prev,
          timetables: nextTimetables,
          facultyDirectory: syncDirectoryAssignmentsFromTimetables(nextDirectory, nextTimetables),
        };
      });
      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData]
  );

  const deleteFacultyDirectoryMember = useCallback(
    async (memberRecord) => {
      if (!memberRecord) return { ok: false };
      if (isApiEnabled) {
        await refreshWorkspaceData();
        return { ok: true };
      }
      const keysToDelete = new Set(buildDirectoryMemberKeys(memberRecord));
      const empId = memberRecord.employeeId;
      const isSeedMember = FACULTY_DIRECTORY.some((seedMember) =>
        buildDirectoryMemberKeys(seedMember).some((key) => keysToDelete.has(key))
      );
      setStore((prev) => {
        const nextDeletedIds = isSeedMember
          ? Array.from(new Set([...(prev.deletedDirectoryIds || []), ...keysToDelete]))
          : prev.deletedDirectoryIds || [];
        const nextDirectory = prev.facultyDirectory.filter(
          (member) => !buildDirectoryMemberKeys(member).some((key) => keysToDelete.has(key))
        );
        // Release any open Pending cover requests targeting the removed faculty member
        const nextCovers = empId
          ? prev.coverRequests.map((cr) =>
              cr.substituteId === empId && cr.status === 'Pending'
                ? {
                    ...cr,
                    status: 'Declined',
                    respondedAt: new Date().toISOString(),
                    note: 'Substitute removed from directory — reassign cover.',
                  }
                : cr
            )
          : prev.coverRequests;

        return {
          ...prev,
          deletedDirectoryIds: nextDeletedIds,
          facultyDirectory: nextDirectory,
          coverRequests: nextCovers,
        };
      });
      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData]
  );

  const restoreDeletedDirectoryMembers = useCallback(async () => {
    if (isApiEnabled) {
      await refreshWorkspaceData();
      return { ok: true };
    }
    setStore((prev) => ({
      ...prev,
      deletedDirectoryIds: [],
      facultyDirectory: syncDirectoryAssignmentsFromTimetables(
        reconcileDirectoryWithSeed(prev.facultyDirectory, FACULTY_DIRECTORY),
        prev.timetables
      ),
    }));
    return { ok: true };
  }, [isApiEnabled, refreshWorkspaceData]);

  const markNotificationRead = useCallback(
    async (notificationId) => {
      setStore((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
      }));
      if (isApiEnabled) {
        try {
          await notificationService.markRead({ notificationId });
        } catch {
          void refreshWorkspaceData();
        }
      }
      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData]
  );

  const markAllNotificationsRead = useCallback(
    async (recipientId) => {
      setStore((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.recipientId === recipientId ? { ...n, read: true } : n
        ),
      }));
      if (isApiEnabled) {
        try {
          await notificationService.markAllRead({ recipientId });
        } catch {
          void refreshWorkspaceData();
        }
      }
      return { ok: true };
    },
    [isApiEnabled, refreshWorkspaceData]
  );

  const value = useMemo(
    () => ({
      dataSourceMode: backendConfig.mode,
      isSyncing,
      syncError,
      lastSyncedAt,
      refreshWorkspaceData,
      facultyDirectory: store.facultyDirectory,
      timetables: store.timetables,
      leaveApplications: store.leaveApplications,
      coverRequests: store.coverRequests,
      coverAssignments: store.coverAssignments,
      notifications: store.notifications,
      approvalHistory: store.approvalHistory,
      getAffectedClassesForDate,
      getAffectedClassesForRange,
      getFacultyClSummary,
      getFacultySclSummary,
      getColleagueAvailability,
      createLeaveDraft,
      sendCoverRequest,
      respondToCoverRequest,
      getLeaveCoverProgress,
      verifyApplicationCoverIntegrity,
      submitLeaveToHOD,
      updateReturnedApplication,
      hodReviewApplication,
      principalReviewApplication,
      withdrawLeaveApplication,
      addTimetableEntry,
      updateTimetableEntry,
      deleteTimetableEntry,
      importTimetableEntries,
      addFacultyDirectoryMember,
      updateFacultyDirectoryMemberRecord,
      deleteFacultyDirectoryMember,
      deletedDirectoryCount: (store.deletedDirectoryIds || []).length,
      restoreDeletedDirectoryMembers,
      isSelfLeaveApplication,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      backendConfig.mode,
      isSyncing,
      syncError,
      lastSyncedAt,
      refreshWorkspaceData,
      store,
      getAffectedClassesForDate,
      getAffectedClassesForRange,
      getFacultyClSummary,
      getFacultySclSummary,
      getColleagueAvailability,
      createLeaveDraft,
      sendCoverRequest,
      respondToCoverRequest,
      getLeaveCoverProgress,
      verifyApplicationCoverIntegrity,
      submitLeaveToHOD,
      updateReturnedApplication,
      hodReviewApplication,
      principalReviewApplication,
      withdrawLeaveApplication,
      addTimetableEntry,
      updateTimetableEntry,
      deleteTimetableEntry,
      importTimetableEntries,
      addFacultyDirectoryMember,
      updateFacultyDirectoryMemberRecord,
      deleteFacultyDirectoryMember,
      restoreDeletedDirectoryMembers,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  return (
    <LeaveManagementContext.Provider value={value}>
      {children}
    </LeaveManagementContext.Provider>
  );
}

export function useLeaveManagement() {
  const ctx = useContext(LeaveManagementContext);
  if (!ctx) {
    throw new Error('useLeaveManagement must be used inside LeaveManagementProvider');
  }
  return ctx;
}
