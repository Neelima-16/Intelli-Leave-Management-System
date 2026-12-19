import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLeaveManagement } from '../context/LeaveManagementContext';
import { getBackendConfig } from '../services/apiClient';
import { supportService } from '../services/supportService';

export function useAuthActions() {
  const {
    login,
    logout,
    requestPasswordOtp,
    verifyPasswordOtp,
    resetAccountPassword,
    createDirectoryAccount,
    updateDirectoryAccountPassword,
    deleteDirectoryAccount,
    restoreDeletedAccounts,
  } = useAuth();

  return useMemo(
    () => ({
      login,
      logout,
      requestPasswordOtp,
      verifyPasswordOtp,
      resetAccountPassword,
      createDirectoryAccount,
      updateDirectoryAccountPassword,
      deleteDirectoryAccount,
      restoreDeletedAccounts,
    }),
    [
      login,
      logout,
      requestPasswordOtp,
      verifyPasswordOtp,
      resetAccountPassword,
      createDirectoryAccount,
      updateDirectoryAccountPassword,
      deleteDirectoryAccount,
      restoreDeletedAccounts,
    ]
  );
}

export function useLeaveActions() {
  const {
    leaveApplications,
    getFacultyClSummary,
    getFacultySclSummary,
    getAffectedClassesForDate,
    getAffectedClassesForRange,
    createLeaveDraft,
    updateReturnedApplication,
    submitLeaveToHOD,
    withdrawLeaveApplication,
    refreshWorkspaceData,
    isSyncing,
    syncError,
  } = useLeaveManagement();

  return useMemo(
    () => ({
      leaveApplications,
      getFacultyClSummary,
      getFacultySclSummary,
      getAffectedClassesForDate,
      getAffectedClassesForRange,
      createLeaveDraft,
      updateReturnedApplication,
      submitLeaveToHOD,
      withdrawLeaveApplication,
      refreshWorkspaceData,
      isSyncing,
      syncError,
    }),
    [
      leaveApplications,
      getFacultyClSummary,
      getFacultySclSummary,
      getAffectedClassesForDate,
      getAffectedClassesForRange,
      createLeaveDraft,
      updateReturnedApplication,
      submitLeaveToHOD,
      withdrawLeaveApplication,
      refreshWorkspaceData,
      isSyncing,
      syncError,
    ]
  );
}

export function useCoverActions() {
  const {
    coverRequests,
    coverAssignments,
    getColleagueAvailability,
    getLeaveCoverProgress,
    verifyApplicationCoverIntegrity,
    sendCoverRequest,
    respondToCoverRequest,
  } = useLeaveManagement();

  return useMemo(
    () => ({
      coverRequests,
      coverAssignments,
      getColleagueAvailability,
      getLeaveCoverProgress,
      verifyApplicationCoverIntegrity,
      sendCoverRequest,
      respondToCoverRequest,
    }),
    [
      coverRequests,
      coverAssignments,
      getColleagueAvailability,
      getLeaveCoverProgress,
      verifyApplicationCoverIntegrity,
      sendCoverRequest,
      respondToCoverRequest,
    ]
  );
}

export function useApprovalActions() {
  const {
    approvalHistory,
    hodReviewApplication,
    principalReviewApplication,
    isSelfLeaveApplication,
  } = useLeaveManagement();

  return useMemo(
    () => ({
      approvalHistory,
      hodReviewApplication,
      principalReviewApplication,
      isSelfLeaveApplication,
    }),
    [approvalHistory, hodReviewApplication, principalReviewApplication, isSelfLeaveApplication]
  );
}

export function useTimetableActions() {
  const {
    timetables,
    addTimetableEntry,
    updateTimetableEntry,
    deleteTimetableEntry,
    importTimetableEntries,
  } = useLeaveManagement();

  return useMemo(
    () => ({
      timetables,
      addTimetableEntry,
      updateTimetableEntry,
      deleteTimetableEntry,
      importTimetableEntries,
    }),
    [
      timetables,
      addTimetableEntry,
      updateTimetableEntry,
      deleteTimetableEntry,
      importTimetableEntries,
    ]
  );
}

export function useDirectoryActions() {
  const {
    facultyDirectory,
    deletedDirectoryCount,
    addFacultyDirectoryMember,
    updateFacultyDirectoryMemberRecord,
    deleteFacultyDirectoryMember,
    restoreDeletedDirectoryMembers,
  } = useLeaveManagement();

  return useMemo(
    () => ({
      facultyDirectory,
      deletedDirectoryCount,
      addFacultyDirectoryMember,
      updateFacultyDirectoryMemberRecord,
      deleteFacultyDirectoryMember,
      restoreDeletedDirectoryMembers,
    }),
    [
      facultyDirectory,
      deletedDirectoryCount,
      addFacultyDirectoryMember,
      updateFacultyDirectoryMemberRecord,
      deleteFacultyDirectoryMember,
      restoreDeletedDirectoryMembers,
    ]
  );
}

export function useNotificationActions() {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useLeaveManagement();

  return useMemo(
    () => ({
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [notifications, markNotificationRead, markAllNotificationsRead]
  );
}

export function useSupportActions() {
  return useMemo(
    () => ({
      async submitInquiry(payload) {
        const config = getBackendConfig();
        if (!config.isApiEnabled) {
          return { ok: true, mode: 'mock', inquiryId: `INQ-DEMO-${Date.now()}` };
        }
        const data = await supportService.submitInquiry(payload);
        return { ok: true, mode: 'api', ...data };
      },
      async askAssistant({ promptId, promptText, context }) {
        const config = getBackendConfig();
        if (!config.isApiEnabled) {
          return { ok: false, mode: 'mock', fallbackToLocal: true };
        }
        try {
          const data = await supportService.askAssistant({ promptId, promptText, context });
          return { ok: true, mode: 'api', reply: data?.reply || data?.message || '' };
        } catch {
          return { ok: false, mode: 'api', fallbackToLocal: true };
        }
      },
    }),
    []
  );
}
