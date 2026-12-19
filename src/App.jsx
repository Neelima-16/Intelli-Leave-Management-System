import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { initInteractiveFx } from './utils/interactiveFx';
import { createLazyRoutes } from './utils/portalPrefetch';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { LeaveManagementProvider } from './context/LeaveManagementContext';
import { ToastProvider } from './context/ToastContext';
import { RouteMotion } from './components/common/RouteMotion';
import { ToastStack } from './components/common/ToastStack';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { LandingPage } from './pages/LandingPage';
import { ROLES } from './data/mockUsers';

const {
  DevelopersPage,
  LoginPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  FacultyPortalRoutes,
  HodPortalRoutes,
  PrincipalPortalRoutes,
} = createLazyRoutes();

function RouteFallback() {
  const { pathname } = useLocation();
  const portal = /^\/(faculty|hod|principal)\//.test(pathname);
  const form = ['/login', '/forgot-password', '/reset-password'].includes(pathname);

  return (
    <div className={`route-loading ${form ? 'route-loading--form' : ''}`} role="status">
      <span className="sr-only">Loading {portal ? 'workspace' : 'page'}…</span>
      <div className="route-loading__layout" aria-hidden="true">
        {portal && (
          <div className="route-loading__nav">
            {Array.from({ length: 7 }, (_, i) => <div key={i} className="ui-skeleton-line" />)}
          </div>
        )}
        <div className="route-loading__body">
          <div className="ui-skeleton-line" />
          <div className="ui-skeleton-line" />
          <div className="route-loading__grid">
            {Array.from({ length: form ? 3 : 6 }, (_, i) => (
              <div className="route-loading__block" key={i}>
                <div className="ui-skeleton-line" />
                <div className="ui-skeleton-line" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PublicLayout({ children }) {
  return (
    <>
      <Navbar />
      {children}
      <Footer />
    </>
  );
}

export function App() {
  useEffect(() => initInteractiveFx(), []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <LeaveManagementProvider>
            <BrowserRouter>
            <a href="#main-content" className="skip-link">
              Skip to main content
            </a>
            <RouteMotion fallback={<RouteFallback />}>
              <Routes>
              <Route
                path="/"
                element={
                  <PublicLayout>
                    <LandingPage />
                  </PublicLayout>
                }
              />
              <Route
                path="/developers"
                element={
                  <PublicLayout>
                    <DevelopersPage />
                  </PublicLayout>
                }
              />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Faculty Role Routes */}
            <Route
              path="/faculty/*"
              element={
                <ProtectedRoute allowedRoles={[ROLES.FACULTY]}>
                  <FacultyPortalRoutes />
                </ProtectedRoute>
              }
            />

            {/* HOD Role Routes */}
            <Route
              path="/hod/*"
              element={
                <ProtectedRoute allowedRoles={[ROLES.HOD]}>
                  <HodPortalRoutes />
                </ProtectedRoute>
              }
            />

            {/* Principal Role Routes */}
            <Route
              path="/principal/*"
              element={
                <ProtectedRoute allowedRoles={[ROLES.PRINCIPAL]}>
                  <PrincipalPortalRoutes />
                </ProtectedRoute>
              }
            />
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </RouteMotion>
            <ToastStack />
          </BrowserRouter>
        </LeaveManagementProvider>
      </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
