const ACCESS_TOKEN_KEY = 'intelli_leave_access_token';
const REFRESH_TOKEN_KEY = 'intelli_leave_refresh_token';

/**
 * Custom error normalized from REST validation / auth / transport failures.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = null } = {}) {
    super(message || 'Request failed.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function parseOptionalBoolean(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return null;
}

export function resolveBackendConfig(sourceEnv = import.meta.env) {
  const env = sourceEnv || {};
  const rawMode = String(env.VITE_DATA_SOURCE || 'auto').trim().toLowerCase();
  const explicitMock =
    parseOptionalBoolean(env.VITE_MOCK_MODE) ??
    parseOptionalBoolean(env.mockmode) ??
    parseOptionalBoolean(env.MOCK_MODE);
  const rawBaseUrl = String(env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const authStrategy = String(env.VITE_AUTH_STRATEGY || 'hybrid')
    .trim()
    .toLowerCase();
  const realtimeTransport = String(env.VITE_REALTIME_TRANSPORT || 'sse')
    .trim()
    .toLowerCase();
  const wsUrl = String(env.VITE_WS_URL || '').trim();
  const csrfCookieName = String(env.VITE_CSRF_COOKIE_NAME || 'XSRF-TOKEN').trim();
  const csrfHeaderName = String(env.VITE_CSRF_HEADER_NAME || 'X-XSRF-TOKEN').trim();
  const timeoutMs = Math.max(2000, Number(env.VITE_REQUEST_TIMEOUT_MS) || 15000);

  const isApiEnabled =
    rawMode === 'mock'
      ? false
      : rawMode === 'api'
      ? true
      : explicitMock !== null
      ? !explicitMock
      : Boolean(rawBaseUrl);
  const apiBaseUrl = isApiEnabled ? rawBaseUrl || '/api/v1' : '';

  return {
    mode: isApiEnabled ? 'api' : 'mock',
    mockMode: !isApiEnabled,
    isApiEnabled,
    apiBaseUrl,
    authStrategy,
    realtimeTransport,
    wsUrl,
    csrfCookieName,
    csrfHeaderName,
    timeoutMs,
  };
}

export function getBackendConfig() {
  return resolveBackendConfig(import.meta.env);
}

function readCookie(name) {
  if (typeof document === 'undefined' || !name) return '';
  const encodedName = encodeURIComponent(name);
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  for (const part of cookies) {
    const eqIndex = part.indexOf('=');
    if (eqIndex < 0) continue;
    const key = part.slice(0, eqIndex);
    if (key === encodedName || key === name) {
      return decodeURIComponent(part.slice(eqIndex + 1));
    }
  }
  return '';
}

export function getStoredAccessToken() {
  try {
    return (
      sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
      localStorage.getItem(ACCESS_TOKEN_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function getStoredRefreshToken() {
  try {
    return (
      sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
      localStorage.getItem(REFRESH_TOKEN_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function persistAuthTokens({ accessToken, refreshToken, rememberMe = false } = {}) {
  try {
    const primary = rememberMe ? localStorage : sessionStorage;
    const secondary = rememberMe ? sessionStorage : localStorage;

    secondary.removeItem(ACCESS_TOKEN_KEY);
    secondary.removeItem(REFRESH_TOKEN_KEY);

    if (accessToken) {
      primary.setItem(ACCESS_TOKEN_KEY, accessToken);
    } else {
      primary.removeItem(ACCESS_TOKEN_KEY);
    }

    if (refreshToken) {
      primary.setItem(REFRESH_TOKEN_KEY, refreshToken);
    } else {
      primary.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. cookie-only backend sessions without Bearer tokens)
  }
}

export function clearAuthTokens() {
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

const unauthorizedListeners = new Set();

export function subscribeUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized(reason) {
  unauthorizedListeners.forEach((fn) => {
    try {
      fn(reason);
    } catch {
      // Isolate listener errors
    }
  });
}

let inFlightRefreshPromise = null;

async function attemptTokenRefresh(config) {
  if (inFlightRefreshPromise) return inFlightRefreshPromise;

  inFlightRefreshPromise = (async () => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken && config.authStrategy === 'bearer') {
      return false;
    }

    try {
      const headers = { 'Content-Type': 'application/json' };
      const csrfToken = readCookie(config.csrfCookieName);
      if (csrfToken) {
        headers[config.csrfHeaderName] = csrfToken;
      }

      const res = await fetch(`${config.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: config.authStrategy === 'bearer' ? 'same-origin' : 'include',
        headers,
        body: refreshToken ? JSON.stringify({ refreshToken }) : JSON.stringify({}),
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      const nextAccess = data?.accessToken || data?.token;
      if (nextAccess) {
        const wasRemembered = Boolean(localStorage.getItem(REFRESH_TOKEN_KEY));
        persistAuthTokens({
          accessToken: nextAccess,
          refreshToken: data?.refreshToken || refreshToken,
          rememberMe: wasRemembered,
        });
      }
      return true;
    } catch {
      return false;
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

function buildUrl(apiBaseUrl, path, query) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const full = `${apiBaseUrl}${cleanPath}`;
  if (!query || typeof query !== 'object') return full;

  const params = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      params.append(k, String(v));
    }
  });
  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

/**
 * Shared HTTP client supporting:
 * - JSON and FormData (multipart uploads)
 * - Dual JWT Bearer + HTTP-only cookies + CSRF header protection
 * - Single-flight 401 token refresh
 * - Timeout & caller AbortSignal cancellation
 * - Normalized `ApiError` responses
 */
export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    query,
    headers = {},
    signal,
    skipAuthRefresh = false,
    timeoutMs,
    responseType = 'auto',
  } = {}
) {
  const config = getBackendConfig();
  if (!config.isApiEnabled) {
    throw new ApiError('Backend API mode is not enabled (set `mockmode=false` or `VITE_DATA_SOURCE=api`).', {
      status: 0,
      code: 'BACKEND_DISABLED',
    });
  }

  const upperMethod = method.toUpperCase();
  const url = buildUrl(config.apiBaseUrl, path, query);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const buildFetchOptions = () => {
    const reqHeaders = {
      Accept: 'application/json',
      ...headers,
    };
    if (!isFormData && body !== undefined && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }

    const token = getStoredAccessToken();
    if (token && config.authStrategy !== 'cookie') {
      reqHeaders.Authorization = `Bearer ${token}`;
    }

    if (!['GET', 'HEAD', 'OPTIONS'].includes(upperMethod)) {
      const csrfToken = readCookie(config.csrfCookieName);
      if (csrfToken && !reqHeaders[config.csrfHeaderName]) {
        reqHeaders[config.csrfHeaderName] = csrfToken;
      }
    }

    return {
      method: upperMethod,
      credentials: config.authStrategy === 'bearer' ? 'same-origin' : 'include',
      headers: reqHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
          ? body
          : typeof body === 'string'
          ? body
          : JSON.stringify(body),
    };
  };

  const executeOnce = async () => {
    const controller = new AbortController();
    const effectiveTimeout = timeoutMs ?? config.timeoutMs;
    const timer = globalThis.setTimeout(() => controller.abort(new Error('Request timeout')), effectiveTimeout);

    const onExternalAbort = () => controller.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) {
        controller.abort(signal.reason);
      } else {
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      const response = await fetch(url, {
        ...buildFetchOptions(),
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type') || '';
      const payload =
        response.ok && responseType === 'blob'
          ? await response.blob()
          : contentType.includes('application/json')
          ? await response.json().catch(() => null)
          : await response.text().catch(() => '');

      return { response, payload };
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new ApiError(
          signal?.aborted ? 'Request was cancelled.' : 'Request timed out contacting backend server.',
          { status: 0, code: signal?.aborted ? 'ABORTED' : 'TIMEOUT' }
        );
      }
      throw new ApiError('Unable to reach backend service. Verify network or VITE_API_BASE_URL.', {
        status: 0,
        code: 'NETWORK_ERROR',
      });
    } finally {
      globalThis.clearTimeout(timer);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }
  };

  let { response, payload } = await executeOnce();

  if (response.status === 401 && !skipAuthRefresh && path !== '/auth/login' && path !== '/auth/refresh') {
    const refreshed = await attemptTokenRefresh(config);
    if (refreshed) {
      ({ response, payload } = await executeOnce());
    } else {
      clearAuthTokens();
      notifyUnauthorized('SESSION_EXPIRED');
    }
  }

  if (!response.ok) {
    const message =
      (typeof payload === 'object' && payload?.message) ||
      (typeof payload === 'string' && payload.trim()) ||
      `Request failed with HTTP ${response.status}.`;
    const code = (typeof payload === 'object' && payload?.code) || `HTTP_${response.status}`;
    const details = (typeof payload === 'object' && payload?.details) || null;
    throw new ApiError(message, { status: response.status, code, details });
  }

  return payload;
}

export function normalizeMutationFailure(err, fallbackMessage = 'Operation failed.') {
  if (err instanceof ApiError) {
    return {
      ok: false,
      code: err.code,
      status: err.status,
      message: err.message || fallbackMessage,
      details: err.details || null,
    };
  }
  return {
    ok: false,
    code: 'UNEXPECTED_ERROR',
    status: 0,
    message: err?.message || fallbackMessage,
    details: null,
  };
}
