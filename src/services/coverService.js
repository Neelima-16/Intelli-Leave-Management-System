import { apiRequest } from './apiClient';

/**
 * Peer Class-Cover Requests, Substitute Recommendations & Integrity Audit API (`/api/v1/covers`).
 */
export const coverService = {
  async getRecommendations({ leaveDate, startTime, endTime, section, subject, semester, signal }) {
    return apiRequest('/covers/recommendations', {
      method: 'GET',
      query: { leaveDate, startTime, endTime, section, subject, semester },
      signal,
    });
  },

  async sendCoverRequest({ leaveApplicationId, classSlotId, substituteId, signal }) {
    return apiRequest('/covers/requests', {
      method: 'POST',
      body: { leaveApplicationId, classSlotId, substituteId },
      signal,
    });
  },

  async respondToCoverRequest({ requestId, decision, signal }) {
    return apiRequest(`/covers/requests/${encodeURIComponent(requestId)}/respond`, {
      method: 'POST',
      body: { decision },
      signal,
    });
  },

  async verifyIntegrity({ leaveApplicationId, signal }) {
    return apiRequest(`/covers/verify/${encodeURIComponent(leaveApplicationId)}`, {
      method: 'GET',
      signal,
    });
  },
};
