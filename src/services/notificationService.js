import { apiRequest } from './apiClient';

/**
 * Portal Notifications API (`/api/v1/notifications`).
 */
export const notificationService = {
  async list({ recipientId, signal } = {}) {
    return apiRequest('/notifications', {
      method: 'GET',
      query: { recipientId },
      signal,
    });
  },

  async markRead({ notificationId, signal }) {
    return apiRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
      body: {},
      signal,
    });
  },

  async markAllRead({ recipientId, signal }) {
    return apiRequest('/notifications/read-all', {
      method: 'POST',
      body: { recipientId },
      signal,
    });
  },
};
