import { lazy } from 'react';

const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((mod) => ({ default: mod[exportName] })));

export const AUTH_LOADERS = {
  DevelopersPage: () => import('../pages/DevelopersPage'),
  LoginPage: () => import('../pages/LoginPage'),
  ForgotPasswordPage: () => import('../pages/ForgotPasswordPage'),
  ResetPasswordPage: () => import('../pages/ResetPasswordPage'),
};

export const PORTAL_LOADERS = {
  faculty: () => import('../portals/FacultyPortalRoutes'),
  hod: () => import('../portals/HodPortalRoutes'),
  principal: () => import('../portals/PrincipalPortalRoutes'),
};

const prefetchedPortals = new Set();

/**
 * Prefetches a role portal bundle during browser idle time (e.g. dual HOD/Faculty role switching)
 * so cross-portal switching has zero chunk delay. All sibling views within an active portal are
 * bundled together so sidebar navigation inside a portal is 100% synchronous.
 */
export function prefetchPortalRoutes(portalKey) {
  if (!portalKey || prefetchedPortals.has(portalKey)) return;
  const loader = PORTAL_LOADERS[portalKey];
  if (!loader) return;

  prefetchedPortals.add(portalKey);
  try {
    void loader();
  } catch {
    // Ignore transient network prefetch errors
  }
}

export function createLazyRoutes() {
  return {
    DevelopersPage: lazyNamed(AUTH_LOADERS.DevelopersPage, 'DevelopersPage'),
    LoginPage: lazyNamed(AUTH_LOADERS.LoginPage, 'LoginPage'),
    ForgotPasswordPage: lazyNamed(AUTH_LOADERS.ForgotPasswordPage, 'ForgotPasswordPage'),
    ResetPasswordPage: lazyNamed(AUTH_LOADERS.ResetPasswordPage, 'ResetPasswordPage'),

    FacultyPortalRoutes: lazyNamed(PORTAL_LOADERS.faculty, 'FacultyPortalRoutes'),
    HodPortalRoutes: lazyNamed(PORTAL_LOADERS.hod, 'HodPortalRoutes'),
    PrincipalPortalRoutes: lazyNamed(PORTAL_LOADERS.principal, 'PrincipalPortalRoutes'),
  };
}
