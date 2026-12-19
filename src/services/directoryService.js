import { apiRequest } from './apiClient';

/**
 * Institutional Faculty Directory & Account Lifecycle API (`/api/v1/directory`).
 */
export const directoryService = {
  async listMembers({ department, includeDeleted = false, signal } = {}) {
    return apiRequest('/directory', {
      method: 'GET',
      query: { department, includeDeleted },
      signal,
    });
  },

  async createMember({ member, password, signal }) {
    return apiRequest('/directory', {
      method: 'POST',
      body: { ...member, password },
      signal,
    });
  },

  async updateMember({ memberId, updates, signal }) {
    return apiRequest(`/directory/${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      body: updates,
      signal,
    });
  },

  async updateMemberPassword({ memberId, newPassword, employeeId, email, signal }) {
    return apiRequest(`/directory/${encodeURIComponent(memberId)}/password`, {
      method: 'PATCH',
      body: { newPassword, employeeId, email },
      signal,
    });
  },

  async deleteMember({ memberId, signal }) {
    return apiRequest(`/directory/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
      signal,
    });
  },

  async restoreDeletedMembers({ department, signal } = {}) {
    return apiRequest('/directory/restore', {
      method: 'POST',
      body: { department: department || null },
      signal,
    });
  },
};
