import { apiRequest } from './apiClient';

/**
 * Institutional Leave, Balance, and Approval Workflow API service (`/api/v1/leaves`).
 */
export const leaveService = {
  /**
   * Hydrates workspace collections in a single bootstrap call (or falls back cleanly to endpoints).
   */
  async fetchWorkspaceBootstrap({ department, signal } = {}) {
    return apiRequest('/workspace/bootstrap', {
      method: 'GET',
      query: { department },
      signal,
    });
  },

  async listLeaves({ facultyId, department, status, semesterId, signal } = {}) {
    return apiRequest('/leaves', {
      method: 'GET',
      query: { facultyId, department, status, semesterId },
      signal,
    });
  },

  async getLeaveBalances({ facultyId, semesterId, signal } = {}) {
    return apiRequest(`/leaves/balances/${encodeURIComponent(facultyId)}`, {
      method: 'GET',
      query: { semesterId },
      signal,
    });
  },

  /**
   * Creates a leave draft. Uses `multipart/form-data` automatically when `supportingFile` is a browser `File`,
   * otherwise submits JSON payload cleanly.
   */
  async createDraft({
    leaveDate,
    leaveEndDate,
    leaveType,
    reason,
    supportingDocName,
    supportingFile,
    salaryDeductionAcknowledged = false,
    timetableSemester = null,
    signal,
  }) {
    if (typeof File !== 'undefined' && supportingFile instanceof File) {
      const formData = new FormData();
      formData.append('leaveDate', leaveDate);
      if (leaveEndDate) formData.append('leaveEndDate', leaveEndDate);
      formData.append('leaveType', leaveType);
      formData.append('reason', reason);
      formData.append('salaryDeductionAcknowledged', String(Boolean(salaryDeductionAcknowledged)));
      if (timetableSemester) formData.append('timetableSemester', timetableSemester);
      formData.append('supportingFile', supportingFile, supportingFile.name);

      return apiRequest('/leaves', {
        method: 'POST',
        body: formData,
        signal,
      });
    }

    return apiRequest('/leaves', {
      method: 'POST',
      body: {
        leaveDate,
        leaveEndDate,
        leaveType,
        reason,
        supportingDocName: supportingDocName || null,
        salaryDeductionAcknowledged: Boolean(salaryDeductionAcknowledged),
        timetableSemester,
      },
      signal,
    });
  },

  async updateReturnedApplication({
    leaveApplicationId,
    leaveType,
    leaveDate,
    leaveEndDate,
    reason,
    salaryDeductionAcknowledged,
    timetableSemester,
    signal,
  }) {
    return apiRequest(`/leaves/${encodeURIComponent(leaveApplicationId)}`, {
      method: 'PATCH',
      body: {
        leaveType,
        leaveDate,
        leaveEndDate,
        reason,
        salaryDeductionAcknowledged,
        timetableSemester,
      },
      signal,
    });
  },

  async submitToHod({ leaveApplicationId, signal }) {
    return apiRequest(`/leaves/${encodeURIComponent(leaveApplicationId)}/submit`, {
      method: 'POST',
      body: {},
      signal,
    });
  },

  async withdrawOrCancel({ leaveApplicationId, signal }) {
    return apiRequest(`/leaves/${encodeURIComponent(leaveApplicationId)}/withdraw`, {
      method: 'POST',
      body: {},
      signal,
    });
  },

  async hodReview({ leaveApplicationId, decision, remarks, signal }) {
    return apiRequest(`/leaves/${encodeURIComponent(leaveApplicationId)}/hod-review`, {
      method: 'POST',
      body: { decision, remarks },
      signal,
    });
  },

  async principalReview({ leaveApplicationId, decision, remarks, signal }) {
    return apiRequest(`/leaves/${encodeURIComponent(leaveApplicationId)}/principal-review`, {
      method: 'POST',
      body: { decision, remarks },
      signal,
    });
  },

  async fetchAttachmentBlob({ leaveApplicationId, signal }) {
    return apiRequest(`/leaves/${encodeURIComponent(leaveApplicationId)}/attachment`, {
      method: 'GET',
      responseType: 'blob',
      headers: { Accept: '*/*' },
      signal,
    });
  },
};
