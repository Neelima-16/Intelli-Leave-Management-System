import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MOCK_USERS, ROLE_DASHBOARD_PATHS, ROLES } from '../data/mockUsers';
import {
  clearAuthTokens,
  getBackendConfig,
  getStoredAccessToken,
  normalizeMutationFailure,
  subscribeUnauthorized,
} from '../services/apiClient';
import { authService } from '../services/authService';
import { directoryService } from '../services/directoryService';
import {
  createOtpSession,
  maskEmailAddress,
  verifyOtpAttempt,
} from '../utils/otpHelpers';
import {
  PASSWORD_OVERRIDES_STORAGE_KEY,
  createResetAuthorizationGrant,
  createSaltedPasswordDigest,
  readCustomUsers,
  readDeletedAccounts,
  readPasswordOverrides,
  removePasswordOverride,
  resolveDirectoryAccountId,
  validatePasswordResetInput,
  verifyAccountPassword,
  writeCustomUsers,
  writeDeletedAccounts,
  writePasswordOverride,
} from '../utils/passwordResetHelpers';

const SESSION_KEY = 'intelli_leave_demo_session';
const ACCOUNTS_RECONCILED_KEY = 'intelli_leave_accounts_reconciled_v1';

const AuthContext = createContext(null);

const REMOVED_PLACEHOLDER_IDS = new Set(['MIC-FAC-101', 'MIC-HOD-CSE']);

function isProtectedPrimaryAccount(account) {
  if (!account) return false;
  const empId = String(account.employeeId || '').trim().toLowerCase();
  const id = String(account.id || '').trim().toLowerCase();
  const email = String(account.email || '').trim().toLowerCase();
  return Boolean(
    account.isPrimaryDemo ||
      account.role === ROLES.PRINCIPAL ||
      empId === 'mic-pri-001' ||
      empId === '1382' ||
      id === 'usr-pri-001' ||
      id === 'usr-hod-1382' ||
      email === 'principal@mictech.edu.in' ||
      email === 'prasad.1382@mictech.edu.in'
  );
}

function initDeletedAccounts() {
  try {
    if (localStorage.getItem(ACCOUNTS_RECONCILED_KEY) !== '1') {
      writeDeletedAccounts({ entries: [] });
      localStorage.setItem(ACCOUNTS_RECONCILED_KEY, '1');
      return [];
    }
  } catch {
    // Ignore storage access errors
  }

  const stored = readDeletedAccounts();
  const filtered = stored.filter(
    (entry) =>
      !isProtectedPrimaryAccount(entry) &&
      MOCK_USERS.some((seed) => matchesAccountIdentity(seed, entry))
  );
  if (filtered.length !== stored.length) {
    writeDeletedAccounts({ entries: filtered });
  }
  return filtered;
}

function sanitizeUserSession(user, rememberMe) {
  const roles =
    Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
  return {
    id: user.id,
    employeeId: user.employeeId,
    email: user.email,
    name: user.name,
    designation: user.designation,
    role: user.role,
    roles,
    isTeachingHod: Boolean(user.isTeachingHod),
    department: user.department,
    assignedSubjects: user.assignedSubjects || [],
    assignedSections: user.assignedSections || [],
    accountStatus: user.accountStatus || 'Active',
    rememberMe: Boolean(rememberMe),
    authenticatedAt: new Date().toISOString(),
  };
}

function readStoredSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const cfg = getBackendConfig();
    const missingTokenInApiMode =
      cfg.isApiEnabled && cfg.authStrategy !== 'cookie' && !getStoredAccessToken();
    if (!parsed || REMOVED_PLACEHOLDER_IDS.has(parsed.employeeId) || missingTokenInApiMode) {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function matchesAccountIdentity(account, target) {
  if (!account || !target) return false;
  if (target.id && account.id === target.id) return true;
  if (target.authAccountId && account.id === target.authAccountId) return true;
  if (
    target.employeeId &&
    account.employeeId &&
    account.employeeId.toLowerCase() === String(target.employeeId).trim().toLowerCase()
  ) {
    return true;
  }
  const rawTargetEmail = String(target.email || '').trim().toLowerCase();
  const rawAccountEmail = String(account.email || '').trim().toLowerCase();
  if (
    EMAIL_REGEX.test(rawTargetEmail) &&
    EMAIL_REGEX.test(rawAccountEmail) &&
    rawAccountEmail === rawTargetEmail
  ) {
    return true;
  }
  return false;
}

function mergeAccountLists(seedUsers, customUsers, deletedEntries = []) {
  const map = new Map();
  seedUsers.forEach((acc) => map.set(acc.id, acc));
  customUsers.forEach((acc) => {
    const existingById = map.get(acc.id);
    if (existingById) {
      map.set(acc.id, { ...existingById, ...acc });
      return;
    }
    map.set(acc.id, acc);
  });
  if (!Array.isArray(deletedEntries) || deletedEntries.length === 0) {
    return Array.from(map.values());
  }
  return Array.from(map.values()).filter(
    (account) =>
      isProtectedPrimaryAccount(account) ||
      !deletedEntries.some((entry) => matchesAccountIdentity(account, entry))
  );
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredSession());
  const [customUsers, setCustomUsers] = useState(() => readCustomUsers());
  const [deletedAccounts, setDeletedAccounts] = useState(initDeletedAccounts);
  const [overrideTick, setOverrideTick] = useState(0);
  // In-memory single-use grant issued exclusively after OTP verification (lost on refresh)
  const [passwordResetGrant, setPasswordResetGrant] = useState(null);
  const resetInFlightRef = useRef(false);

  const passwordOverrides = useMemo(() => {
    void overrideTick;
    return readPasswordOverrides();
  }, [overrideTick]);

  const hasPasswordOverride = useCallback(
    (accountId) => Boolean(accountId && passwordOverrides?.[accountId]),
    [passwordOverrides]
  );

  const hasAnyPasswordOverride = useMemo(
    () => Object.keys(passwordOverrides || {}).length > 0,
    [passwordOverrides]
  );

  const restoreDemoPasswords = useCallback(() => {
    try {
      localStorage.removeItem(PASSWORD_OVERRIDES_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors
    }
    setOverrideTick((n) => n + 1);
  }, []);

  const allAccounts = useMemo(
    () => mergeAccountLists(MOCK_USERS, customUsers, deletedAccounts),
    [customUsers, deletedAccounts]
  );

  const backendConfig = getBackendConfig();
  const isApiEnabled = backendConfig.isApiEnabled;

  // Sync signed-in session metadata when canonical account assignments/names update in Mock mode
  useEffect(() => {
    if (isApiEnabled) return;
    if (!user || !Array.isArray(allAccounts) || allAccounts.length === 0) return;
    const latest = allAccounts.find(
      (acc) =>
        (user.id && acc.id === user.id) ||
        (user.employeeId && acc.employeeId && acc.employeeId === user.employeeId)
    );
    if (!latest) return;

    const refreshed = sanitizeUserSession(latest, Boolean(user.rememberMe));
    const currentComparable = JSON.stringify({
      name: user.name,
      email: user.email,
      designation: user.designation,
      department: user.department,
      assignedSubjects: user.assignedSubjects || [],
      assignedSections: user.assignedSections || [],
    });
    const nextComparable = JSON.stringify({
      name: refreshed.name,
      email: refreshed.email,
      designation: refreshed.designation,
      department: refreshed.department,
      assignedSubjects: refreshed.assignedSubjects || [],
      assignedSections: refreshed.assignedSections || [],
    });
    if (currentComparable === nextComparable) return;

    setUser(refreshed);
    try {
      if (refreshed.rememberMe) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(refreshed));
        sessionStorage.removeItem(SESSION_KEY);
      } else {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(refreshed));
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage sync errors
    }
  }, [allAccounts, isApiEnabled, user]);

  // Listen for session expiration events emitted after 401 refresh failure
  useEffect(() => {
    if (!isApiEnabled) return undefined;
    return subscribeUnauthorized(() => {
      try {
        sessionStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(SESSION_KEY);
      } catch {
        // Ignore storage cleanup errors
      }
      setUser(null);
    });
  }, [isApiEnabled]);

  // Hydrate server user session on boot when API mode is active
  useEffect(() => {
    if (!isApiEnabled || !user) return undefined;
    let cancelled = false;
    const controller = new AbortController();

    authService
      .getSession({ signal: controller.signal })
      .then((data) => {
        if (cancelled) return;
        const remoteUser = data?.user || data;
        if (!remoteUser?.role) return;
        const refreshed = sanitizeUserSession(remoteUser, Boolean(user.rememberMe));
        setUser(refreshed);
        try {
          if (refreshed.rememberMe) {
            localStorage.setItem(SESSION_KEY, JSON.stringify(refreshed));
            sessionStorage.removeItem(SESSION_KEY);
          } else {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(refreshed));
            localStorage.removeItem(SESSION_KEY);
          }
        } catch {
          // Ignore storage sync errors
        }
      })
      .catch(() => {
        // 401 handling is delegated to subscribeUnauthorized above
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isApiEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(
    async ({ identifier, password, rememberMe = false }) => {
      if (isApiEnabled) {
        try {
          const data = await authService.login({ identifier, password, rememberMe });
          const remoteUser = data?.user;
          if (!remoteUser) {
            return {
              ok: false,
              code: 'INVALID_RESPONSE',
              message: 'Backend login response omitted user session data.',
            };
          }
          const sessionPayload = sanitizeUserSession(remoteUser, rememberMe);
          try {
            sessionStorage.removeItem(SESSION_KEY);
            localStorage.removeItem(SESSION_KEY);
            if (rememberMe) {
              localStorage.setItem(SESSION_KEY, JSON.stringify(sessionPayload));
            } else {
              sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionPayload));
            }
          } catch {
            // Proceed in memory if storage is unavailable
          }
          setUser(sessionPayload);
          return {
            ok: true,
            user: sessionPayload,
            redirectTo: data?.redirectTo || ROLE_DASHBOARD_PATHS[sessionPayload.role] || '/',
          };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to sign in via backend server.');
        }
      }

      const trimmedId = (identifier || '').trim().toLowerCase();

      // Simulated verification delay for realistic UI feedback
      await new Promise((resolve) => setTimeout(resolve, 450));

      const matchedUser = allAccounts.find(
        (account) =>
          (account.email && account.email.toLowerCase() === trimmedId) ||
          (account.employeeId && account.employeeId.toLowerCase() === trimmedId)
      );

    if (!matchedUser) {
      return {
        ok: false,
        code: 'ACCOUNT_NOT_FOUND',
        message: 'No institutional account found for that Employee ID or College Email.',
      };
    }

    if (matchedUser.accountStatus && matchedUser.accountStatus !== 'Active') {
      return {
        ok: false,
        code: 'ACCOUNT_INACTIVE',
        message: `Account status is "${matchedUser.accountStatus}". Please contact the CSE HOD.`,
      };
    }

    const overrides = readPasswordOverrides();
    const isPasswordValid = await verifyAccountPassword({
      account: matchedUser,
      candidatePassword: password,
      overrides,
    });

    if (!isPasswordValid) {
      return {
        ok: false,
        code: 'INVALID_PASSWORD',
        message: 'Incorrect password for this account. Please verify and try again.',
      };
    }

    const sessionPayload = sanitizeUserSession(matchedUser, rememberMe);

    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);

      if (rememberMe) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(sessionPayload));
      } else {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionPayload));
      }
    } catch {
      // Proceed in memory if storage is unavailable
    }

    setUser(sessionPayload);

    return {
      ok: true,
      user: sessionPayload,
      redirectTo: ROLE_DASHBOARD_PATHS[matchedUser.role] || '/',
    };
  }, [allAccounts, isApiEnabled]);

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      clearAuthTokens();
    } catch {
      // Ignore storage cleanup errors
    }
    if (isApiEnabled) {
      void authService.logout();
    }
    setUser(null);
  }, [isApiEnabled]);

  const getAuthorizedDashboard = useCallback((role) => {
    return ROLE_DASHBOARD_PATHS[role] || '/login';
  }, []);

  const grantPasswordReset = useCallback(({ email, maskedEmail, token = null }) => {
    const nextGrant = token
      ? {
          token,
          email: String(email || '').trim().toLowerCase(),
          maskedEmail: maskedEmail || maskEmailAddress(email),
          issuedAt: Date.now(),
          used: false,
        }
      : createResetAuthorizationGrant({ email, maskedEmail });
    setPasswordResetGrant(nextGrant);
    return nextGrant;
  }, []);

  const clearPasswordResetGrant = useCallback(() => {
    setPasswordResetGrant(null);
  }, []);

  const requestPasswordOtp = useCallback(
    async ({ email }) => {
      const currentNow = Date.now();
      if (isApiEnabled) {
        try {
          const data = await authService.requestOtp({ identifier: email });
          const maskedEmail = data?.maskedEmail || maskEmailAddress(email);
          return {
            ok: true,
            otpSession: {
              email: String(email || '').trim(),
              maskedEmail,
              isRegistered: true,
              otpCode: null,
              sessionToken: data?.sessionToken || null,
              createdAt: currentNow,
              expiresAt: data?.expiresAt ? new Date(data.expiresAt).getTime() : currentNow + 5 * 60 * 1000,
              resendAvailableAt: data?.resendAvailableAt
                ? new Date(data.resendAvailableAt).getTime()
                : currentNow + 30 * 1000,
              attemptsUsed: 0,
              maxAttempts: data?.maxAttempts || 5,
              invalidated: false,
              verified: false,
            },
            message:
              data?.message ||
              `If "${maskedEmail}" is associated with an active institutional account, a 6-digit OTP has been sent.`,
          };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to request OTP from backend server.');
        }
      }

      const normalized = String(email || '').trim().toLowerCase();
      const matched = allAccounts.find(
        (account) =>
          account.email.toLowerCase() === normalized &&
          (!account.accountStatus || account.accountStatus === 'Active')
      );
      const session = createOtpSession({
        email,
        isRegistered: Boolean(matched),
        nowMs: currentNow,
      });
      return {
        ok: true,
        otpSession: session,
        message: `If "${session.maskedEmail}" is associated with an active institutional account, a 6-digit OTP verification session has been initiated.`,
      };
    },
    [allAccounts, isApiEnabled]
  );

  const verifyPasswordOtp = useCallback(
    async ({ otpSession, enteredOtp }) => {
      const currentNow = Date.now();
      if (!otpSession) {
        return { ok: false, message: 'No active OTP session found. Please request a new OTP.' };
      }

      if (isApiEnabled) {
        const sanitized = String(enteredOtp || '').replace(/\D/g, '');
        if (sanitized.length !== 6) {
          return {
            ok: false,
            message: 'Please enter the complete 6-digit numeric OTP.',
            nextSession: otpSession,
          };
        }
        try {
          const data = await authService.verifyOtp({
            identifier: otpSession.email,
            otp: sanitized,
            sessionToken: otpSession.sessionToken,
          });
          grantPasswordReset({
            email: data?.email || otpSession.email,
            maskedEmail: data?.maskedEmail || otpSession.maskedEmail,
            token: data?.resetToken || `srv-${Date.now()}`,
          });
          return {
            ok: true,
            nextSession: { ...otpSession, verified: true },
          };
        } catch (err) {
          const failure = normalizeMutationFailure(err, 'OTP verification failed.');
          const nextAttempts = (otpSession.attemptsUsed || 0) + 1;
          const invalidated = failure.status === 429 || nextAttempts >= (otpSession.maxAttempts || 5);
          return {
            ok: false,
            message: failure.message,
            nextSession: {
              ...otpSession,
              attemptsUsed: nextAttempts,
              invalidated,
            },
          };
        }
      }

      const outcome = verifyOtpAttempt({
        otpSession,
        enteredOtp,
        nowMs: currentNow,
      });
      if (outcome.ok) {
        grantPasswordReset({
          email: outcome.nextSession.email,
          maskedEmail: outcome.nextSession.maskedEmail,
        });
      }
      return outcome;
    },
    [grantPasswordReset, isApiEnabled]
  );

  const resetAccountPassword = useCallback(
    async ({ newPassword, confirmPassword, grantToken }) => {
      if (resetInFlightRef.current) {
        return {
          ok: false,
          code: 'RESET_IN_PROGRESS',
          message: 'Password reset is already in progress. Please wait.',
        };
      }

      if (
        !passwordResetGrant ||
        passwordResetGrant.used ||
        !passwordResetGrant.token ||
        (grantToken && grantToken !== passwordResetGrant.token)
      ) {
        return {
          ok: false,
          code: 'RESET_NOT_AUTHORIZED',
          message:
            'OTP verification is required before resetting your password. Please request a fresh OTP.',
        };
      }

      const inputCheck = validatePasswordResetInput({ newPassword, confirmPassword });
      if (!inputCheck.ok) {
        return {
          ok: false,
          code: 'VALIDATION_FAILED',
          fieldErrors: inputCheck.fieldErrors,
          message: inputCheck.firstError,
        };
      }

      if (isApiEnabled) {
        resetInFlightRef.current = true;
        try {
          const data = await authService.resetPassword({
            resetToken: passwordResetGrant.token,
            email: passwordResetGrant.email,
            newPassword,
            confirmPassword,
          });
          const completedMaskedEmail = passwordResetGrant.maskedEmail;
          setPasswordResetGrant(null);
          return {
            ok: true,
            maskedEmail: completedMaskedEmail,
            message:
              data?.message || 'Your account password has been updated on the institutional server.',
          };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to update password via backend server.');
        } finally {
          resetInFlightRef.current = false;
        }
      }

      const normalizedEmail = passwordResetGrant.email.trim().toLowerCase();
      const matchedUser = allAccounts.find(
        (account) =>
          account.email.toLowerCase() === normalizedEmail &&
          (!account.accountStatus || account.accountStatus === 'Active')
      );

      if (!matchedUser) {
        setPasswordResetGrant(null);
        return {
          ok: false,
          code: 'ACCOUNT_NOT_FOUND',
          message: 'Unable to update password for this verification session.',
        };
      }

      resetInFlightRef.current = true;
      try {
        const overrides = readPasswordOverrides();
        const matchesCurrent = await verifyAccountPassword({
          account: matchedUser,
          candidatePassword: newPassword,
          overrides,
        });

        if (matchesCurrent) {
          return {
            ok: false,
            code: 'PASSWORD_REUSED',
            fieldErrors: {
              newPassword: 'New password must be different from your current password.',
            },
            message: 'New password must be different from your current password.',
          };
        }

        const digest = await createSaltedPasswordDigest(newPassword);
        const saved = writePasswordOverride({
          accountId: matchedUser.id,
          digest,
        });

        if (!saved) {
          return {
            ok: false,
            code: 'STORAGE_UNAVAILABLE',
            message: 'Unable to persist the demo password update in this browser.',
          };
        }

        const completedMaskedEmail = passwordResetGrant.maskedEmail;
        setOverrideTick((n) => n + 1);
        setPasswordResetGrant(null);

        return {
          ok: true,
          maskedEmail: completedMaskedEmail,
          message: 'Your account password has been updated for this institutional portal.',
        };
      } finally {
        resetInFlightRef.current = false;
      }
    },
    [allAccounts, isApiEnabled, passwordResetGrant]
  );

  const createDirectoryAccount = useCallback(
    async ({
      name,
      employeeId,
      email,
      department,
      designation,
      role = ROLES.FACULTY,
      assignedSubjects = [],
      assignedSections = [],
      password,
      confirmPassword,
    }) => {
      const trimmedName = String(name || '').trim();
      const trimmedEmpId = String(employeeId || '').trim();
      const trimmedEmail = String(email || '').trim().toLowerCase();
      const trimmedDesignation = String(designation || '').trim() || 'CSE Faculty';

      if (!trimmedName) {
        return { ok: false, message: 'Full name is required.' };
      }
      if (!trimmedEmpId) {
        return { ok: false, message: 'Employee / Staff ID is required for portal login.' };
      }
      if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
        return { ok: false, message: 'Please enter a valid institutional email address.' };
      }

      const pwCheck = validatePasswordResetInput({
        newPassword: password,
        confirmPassword,
      });
      if (!pwCheck.ok) {
        return { ok: false, message: pwCheck.firstError };
      }

      const normalizedRole =
        role === ROLES.HOD ? ROLES.HOD : role === ROLES.PRINCIPAL ? ROLES.PRINCIPAL : ROLES.FACULTY;

      if (isApiEnabled) {
        try {
          const data = await directoryService.createMember({
            member: {
              name: trimmedName,
              employeeId: trimmedEmpId,
              email: trimmedEmail,
              designation: trimmedDesignation,
              role: normalizedRole,
              roles: normalizedRole === ROLES.HOD ? [ROLES.HOD, ROLES.FACULTY] : [normalizedRole],
              isTeachingHod: normalizedRole === ROLES.HOD,
              department: normalizedRole === ROLES.PRINCIPAL ? null : department,
              assignedSubjects,
              assignedSections,
            },
            password,
          });
          return { ok: true, account: data?.member || data?.account || data };
        } catch (err) {
          return normalizeMutationFailure(err, 'Failed to create directory user on server.');
        }
      }

      const duplicateEmp = allAccounts.find(
        (acc) => acc.employeeId && acc.employeeId.toLowerCase() === trimmedEmpId.toLowerCase()
      );
      if (duplicateEmp) {
        return {
          ok: false,
          message: `An account with Employee ID "${trimmedEmpId}" already exists (${duplicateEmp.name}).`,
        };
      }

      const duplicateEmail = allAccounts.find(
        (acc) => acc.email && acc.email.toLowerCase() === trimmedEmail
      );
      if (duplicateEmail) {
        return {
          ok: false,
          message: `An account with email "${trimmedEmail}" already exists.`,
        };
      }

      const accountId = `usr-custom-${Date.now()}-${trimmedEmpId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const newAccount = {
        id: accountId,
        employeeId: trimmedEmpId,
        email: trimmedEmail,
        name: trimmedName,
        designation: trimmedDesignation,
        role: normalizedRole,
        roles: normalizedRole === ROLES.HOD ? [ROLES.HOD, ROLES.FACULTY] : [normalizedRole],
        isTeachingHod: normalizedRole === ROLES.HOD,
        department: normalizedRole === ROLES.PRINCIPAL ? null : department,
        assignedSubjects,
        assignedSections,
        accountStatus: 'Active',
        isPrimaryDemo: false,
        createdAt: new Date().toISOString(),
      };

      const digest = await createSaltedPasswordDigest(password);
      const savedOverride = writePasswordOverride({ accountId, digest });
      if (!savedOverride) {
        return {
          ok: false,
          message: 'Unable to save password digest in browser local storage.',
        };
      }

      const nextCustomUsers = [...customUsers, newAccount];
      writeCustomUsers({ users: nextCustomUsers });
      setCustomUsers(nextCustomUsers);

      if (deletedAccounts.length > 0) {
        const nextDeleted = deletedAccounts.filter(
          (entry) => !matchesAccountIdentity(newAccount, entry)
        );
        if (nextDeleted.length !== deletedAccounts.length) {
          writeDeletedAccounts({ entries: nextDeleted });
          setDeletedAccounts(nextDeleted);
        }
      }

      return { ok: true, account: newAccount };
    },
    [allAccounts, customUsers, deletedAccounts, isApiEnabled]
  );

  const updateDirectoryAccountPassword = useCallback(
    async ({ member, newPassword, confirmPassword, updatedEmployeeId = '', updatedEmail = '' }) => {
      if (!member) {
        return { ok: false, message: 'No target directory member selected.' };
      }

      const pwCheck = validatePasswordResetInput({ newPassword, confirmPassword });
      if (!pwCheck.ok) {
        return { ok: false, message: pwCheck.firstError };
      }

      const resolvedEmpId = String(updatedEmployeeId || member.employeeId || '').trim();
      if (!resolvedEmpId) {
        return {
          ok: false,
          message:
            'Assign an Employee ID before setting a password for a Pending Employee ID faculty record.',
        };
      }

      const trimmedUpdatedEmail = String(updatedEmail || '').trim().toLowerCase();
      if (trimmedUpdatedEmail && !EMAIL_REGEX.test(trimmedUpdatedEmail)) {
        return {
          ok: false,
          message: 'Please enter a valid institutional email address (or leave Email blank).',
        };
      }

      if (isApiEnabled) {
        try {
          const targetId = member.id || member.employeeId || member.email;
          const data = await directoryService.updateMemberPassword({
            memberId: targetId,
            newPassword,
            employeeId: resolvedEmpId,
            email: trimmedUpdatedEmail || member.email,
          });
          return {
            ok: true,
            accountId: data?.accountId || targetId,
            employeeId: resolvedEmpId,
            email: trimmedUpdatedEmail || member.email,
          };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to update directory password on server.');
        }
      }

      const candidateId = resolveDirectoryAccountId(member);
      const memberValidEmail = EMAIL_REGEX.test(String(member.email || '').trim())
        ? String(member.email).trim().toLowerCase()
        : '';
      let existingAccount = allAccounts.find(
        (acc) =>
          (candidateId && acc.id === candidateId) ||
          (memberValidEmail && acc.email?.toLowerCase() === memberValidEmail) ||
          (member.employeeId && acc.employeeId?.toLowerCase() === member.employeeId.toLowerCase())
      );

      if (trimmedUpdatedEmail) {
        const duplicateEmail = allAccounts.find(
          (acc) =>
            acc.email &&
            acc.email.toLowerCase() === trimmedUpdatedEmail &&
            (!existingAccount || acc.id !== existingAccount.id)
        );
        if (duplicateEmail) {
          return {
            ok: false,
            message: `College email "${trimmedUpdatedEmail}" is already registered to ${duplicateEmail.name}.`,
          };
        }
      }

      // Guard duplicate Employee ID when activating a Pending-ID faculty record
      const conflictingEmp = allAccounts.find(
        (acc) =>
          acc.employeeId &&
          acc.employeeId.toLowerCase() === resolvedEmpId.toLowerCase() &&
          (!existingAccount || acc.id !== existingAccount.id)
      );
      if (conflictingEmp) {
        return {
          ok: false,
          message: `Employee ID "${resolvedEmpId}" is already assigned to ${conflictingEmp.name}.`,
        };
      }

      const resolvedEmail = trimmedUpdatedEmail || existingAccount?.email || member.email;
      const targetAccountId = existingAccount?.id || `usr-dir-${resolvedEmpId}`;
      const digest = await createSaltedPasswordDigest(newPassword);
      const savedOverride = writePasswordOverride({ accountId: targetAccountId, digest });
      if (!savedOverride) {
        return {
          ok: false,
          message: 'Unable to persist password change in browser local storage.',
        };
      }
      setOverrideTick((n) => n + 1);

      if (
        !existingAccount ||
        existingAccount.employeeId !== resolvedEmpId ||
        (trimmedUpdatedEmail && existingAccount.email !== resolvedEmail)
      ) {
        const baseAccount = existingAccount || {
          id: targetAccountId,
          employeeId: resolvedEmpId,
          email: resolvedEmail,
          name: member.name,
          designation: member.designation || 'CSE Faculty',
          role: member.role === ROLES.HOD ? ROLES.HOD : ROLES.FACULTY,
          roles: Array.isArray(member.roles) && member.roles.length > 0 ? member.roles : [ROLES.FACULTY],
          isTeachingHod: Boolean(member.isTeachingHod),
          department: member.department,
          assignedSubjects: member.assignedSubjects || [],
          assignedSections: member.assignedSections || [],
          accountStatus: 'Active',
          isPrimaryDemo: false,
        };
        const updatedRecord = {
          ...baseAccount,
          employeeId: resolvedEmpId,
          email: resolvedEmail,
          accountStatus: 'Active',
          updatedAt: new Date().toISOString(),
        };
        const filtered = customUsers.filter((u) => u.id !== targetAccountId);
        const nextCustomUsers = [...filtered, updatedRecord];
        writeCustomUsers({ users: nextCustomUsers });
        setCustomUsers(nextCustomUsers);
      }

      return {
        ok: true,
        accountId: targetAccountId,
        employeeId: resolvedEmpId,
        email: resolvedEmail,
      };
    },
    [allAccounts, customUsers, isApiEnabled]
  );

  const deleteDirectoryAccount = useCallback(
    async ({ member, actingUser }) => {
      if (!member) {
        return { ok: false, message: 'No target directory member selected.' };
      }

      if (actingUser && matchesAccountIdentity(actingUser, member)) {
        return {
          ok: false,
          message: 'You cannot delete the currently signed-in user account.',
        };
      }

      const targetEmpId = String(member.employeeId || '').trim();
      const targetEmail = String(member.email || '').trim().toLowerCase();
      if (member.role === ROLES.PRINCIPAL || targetEmpId === 'MIC-PRI-001') {
        return {
          ok: false,
          message: 'The Primary Principal account is protected and cannot be deleted.',
        };
      }
      if (targetEmpId === '1382' || targetEmail === 'prasad.1382@mictech.edu.in') {
        return {
          ok: false,
          message: 'The Primary CSE HOD account (Dr. D. Prasad) is protected for workflow continuity.',
        };
      }

      if (actingUser?.role === ROLES.HOD) {
        if (member.role === ROLES.HOD || member.isTeachingHod) {
          return {
            ok: false,
            message: 'Department HOD accounts can only be managed by the Principal.',
          };
        }
        if (actingUser.department && member.department !== actingUser.department) {
          return {
            ok: false,
            message: `HODs can only delete users inside ${actingUser.department}.`,
          };
        }
      }

      if (isApiEnabled) {
        try {
          const targetId = member.id || member.employeeId || member.email;
          await directoryService.deleteMember({ memberId: targetId });
          return {
            ok: true,
            deletedName: member.name,
            deletedEmployeeId: targetEmpId || 'Pending ID',
          };
        } catch (err) {
          return normalizeMutationFailure(err, 'Unable to delete directory user on server.');
        }
      }

      const resolvedAccountId = resolveDirectoryAccountId(member);
      const matchedAccount = allAccounts.find((acc) => matchesAccountIdentity(acc, member));

      const rawEmail = String(member.email || matchedAccount?.email || '').trim().toLowerCase();
      const deletionEntry = {
        id: matchedAccount?.id || resolvedAccountId || member.id || '',
        authAccountId: member.authAccountId || resolvedAccountId || '',
        employeeId: targetEmpId || matchedAccount?.employeeId || '',
        email: EMAIL_REGEX.test(rawEmail) ? rawEmail : '',
        deletedAt: new Date().toISOString(),
        deletedBy: actingUser?.employeeId || 'ADMIN',
      };

      const nextCustomUsers = customUsers.filter(
        (acc) => !matchesAccountIdentity(acc, deletionEntry)
      );
      if (nextCustomUsers.length !== customUsers.length) {
        writeCustomUsers({ users: nextCustomUsers });
        setCustomUsers(nextCustomUsers);
      }

      if (deletionEntry.id) {
        removePasswordOverride({ accountId: deletionEntry.id });
      }
      if (deletionEntry.authAccountId && deletionEntry.authAccountId !== deletionEntry.id) {
        removePasswordOverride({ accountId: deletionEntry.authAccountId });
      }
      setOverrideTick((n) => n + 1);

      const isSeedAccount = MOCK_USERS.some((seed) =>
        matchesAccountIdentity(seed, deletionEntry)
      );
      if (isSeedAccount) {
        const alreadyRecorded = deletedAccounts.some((entry) =>
          matchesAccountIdentity(entry, deletionEntry)
        );
        const nextDeleted = alreadyRecorded ? deletedAccounts : [...deletedAccounts, deletionEntry];
        if (!alreadyRecorded) {
          writeDeletedAccounts({ entries: nextDeleted });
          setDeletedAccounts(nextDeleted);
        }
      }

      return {
        ok: true,
        deletedName: member.name,
        deletedEmployeeId: targetEmpId || 'Pending ID',
      };
    },
    [allAccounts, customUsers, deletedAccounts, isApiEnabled]
  );

  const restoreDeletedAccounts = useCallback(async () => {
    if (isApiEnabled) {
      try {
        await directoryService.restoreDeletedMembers({});
        return { ok: true };
      } catch (err) {
        return normalizeMutationFailure(err, 'Unable to restore deleted accounts on server.');
      }
    }
    writeDeletedAccounts({ entries: [] });
    setDeletedAccounts([]);
    return { ok: true };
  }, [isApiEnabled]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      dataSourceMode: backendConfig.mode,
      allAccounts,
      deletedAccountCount: deletedAccounts.length,
      restoreDeletedAccounts,
      login,
      logout,
      getAuthorizedDashboard,
      hasPasswordOverride,
      hasAnyPasswordOverride,
      restoreDemoPasswords,
      passwordResetGrant,
      grantPasswordReset,
      clearPasswordResetGrant,
      requestPasswordOtp,
      verifyPasswordOtp,
      resetAccountPassword,
      createDirectoryAccount,
      updateDirectoryAccountPassword,
      deleteDirectoryAccount,
    }),
    [
      user,
      backendConfig.mode,
      allAccounts,
      deletedAccounts.length,
      restoreDeletedAccounts,
      login,
      logout,
      getAuthorizedDashboard,
      hasPasswordOverride,
      hasAnyPasswordOverride,
      restoreDemoPasswords,
      passwordResetGrant,
      grantPasswordReset,
      clearPasswordResetGrant,
      requestPasswordOtp,
      verifyPasswordOtp,
      resetAccountPassword,
      createDirectoryAccount,
      updateDirectoryAccountPassword,
      deleteDirectoryAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
