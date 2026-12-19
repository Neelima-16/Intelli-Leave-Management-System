import { apiRequest, clearAuthTokens, persistAuthTokens } from './apiClient';

/**
 * Auth & Password Reset API service (`/api/v1/auth`).
 */
export const authService = {
  async login({ identifier, password, rememberMe = false, signal }) {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier, password, rememberMe },
      skipAuthRefresh: true,
      signal,
    });
    if (data?.accessToken || data?.refreshToken) {
      persistAuthTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        rememberMe,
      });
    }
    return data;
  },

  async logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: {}, skipAuthRefresh: true });
    } catch {
      // Clear local credentials even if server session is already gone
    } finally {
      clearAuthTokens();
    }
  },

  async getSession({ signal } = {}) {
    return apiRequest('/auth/me', { method: 'GET', signal });
  },

  async requestOtp({ identifier, signal }) {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: { identifier },
      skipAuthRefresh: true,
      signal,
    });
  },

  async verifyOtp({ identifier, otp, sessionToken, signal }) {
    return apiRequest('/auth/verify-otp', {
      method: 'POST',
      body: { identifier, otp, sessionToken },
      skipAuthRefresh: true,
      signal,
    });
  },

  async resetPassword({ resetToken, email, newPassword, confirmPassword, signal }) {
    return apiRequest('/auth/reset-password', {
      method: 'POST',
      body: { resetToken, email, newPassword, confirmPassword },
      skipAuthRefresh: true,
      signal,
    });
  },
};
