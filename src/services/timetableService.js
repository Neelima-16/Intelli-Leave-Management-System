import { apiRequest } from './apiClient';

/**
 * Timetable Governance & Bulk Excel Sync API (`/api/v1/timetable`).
 */
export const timetableService = {
  async listEntries({ department, facultyId, semester, day, signal } = {}) {
    return apiRequest('/timetable', {
      method: 'GET',
      query: { department, facultyId, semester, day },
      signal,
    });
  },

  async createEntry({ entry, signal }) {
    return apiRequest('/timetable', {
      method: 'POST',
      body: entry,
      signal,
    });
  },

  async updateEntry({ entryId, updates, signal }) {
    return apiRequest(`/timetable/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      body: updates,
      signal,
    });
  },

  async deleteEntry({ entryId, signal }) {
    return apiRequest(`/timetable/${encodeURIComponent(entryId)}`, {
      method: 'DELETE',
      signal,
    });
  },

  async bulkImport({ department, entries, mode = 'append', signal }) {
    return apiRequest('/timetable/import', {
      method: 'POST',
      body: { department, entries, mode },
      signal,
    });
  },
};
