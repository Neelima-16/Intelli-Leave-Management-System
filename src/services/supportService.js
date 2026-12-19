import { apiRequest } from './apiClient';

/**
 * Helpdesk Inquiries, Portal Health & AI Assistant API (`/api/v1/support`, `/api/v1/ai`, `/api/v1/health`).
 */
export const supportService = {
  async checkHealth({ signal } = {}) {
    return apiRequest('/health', {
      method: 'GET',
      skipAuthRefresh: true,
      timeoutMs: 5000,
      signal,
    });
  },

  async submitInquiry({ name, department, email, message, signal }) {
    return apiRequest('/support/inquiries', {
      method: 'POST',
      body: { name, department, email, message },
      skipAuthRefresh: true,
      signal,
    });
  },

  async askAssistant({ promptId, promptText, context, signal }) {
    return apiRequest('/ai/assistant', {
      method: 'POST',
      body: { promptId, promptText, context },
      signal,
    });
  },
};
