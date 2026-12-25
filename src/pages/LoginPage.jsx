import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_DASHBOARD_PATHS } from '../data/mockUsers';
import { LoginForm } from '../components/auth/LoginForm';
import { DemoCredentials } from '../components/auth/DemoCredentials';
import { ThemeToggleButton } from '../components/common/ThemeToggleButton';
import './LoginPage.css';

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth();
  const navigate = useNavigate();
  const [selectedDemo, setSelectedDemo] = useState(null);

  if (isAuthenticated && user) {
    const targetDashboard = ROLE_DASHBOARD_PATHS[user.role] || '/';
    return <Navigate to={targetDashboard} replace />;
  }

  const handleLoginSubmit = async (credentials) => {
    const result = await login(credentials);
    if (result.ok) {
      navigate(result.redirectTo, { replace: true });
    }
    return result;
  };

  return (
    <main id="main-content" className="login-page">
      <div className="login-page__topbar">
        <Link to="/" className="login-page__back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Home
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <span className="login-page__env-tag">MIC College Institutional Access</span>
          <ThemeToggleButton className="auth-theme-toggle" />
        </div>
      </div>

      <div className="login-page__container">
        <section className="login-card" aria-labelledby="login-heading">
          <div className="login-card__brand">
            <div className="login-card__crest-row">
              <img
                src="/mic-logo.png"
                alt="DVR & Dr. HS MIC College of Technology Logo"
                className="login-card__logo"
              />
              <div className="login-card__college-stack">
                <div className="login-card__college-line1">DVR &amp; Dr. HS</div>
                <div className="login-card__college-line2">MIC College of Technology</div>
                <div className="login-card__college-line3">AUTONOMOUS</div>
              </div>
            </div>

            <div className="login-card__app-name">INTELLI LEAVE</div>
            <div className="login-card__app-sub">MANAGEMENT SYSTEM</div>
          </div>

          <h1 id="login-heading" className="login-card__heading">
            Institutional Sign In
          </h1>
          <p className="login-card__subtitle">
            Enter your Employee ID or College Email to access your assigned institutional dashboard.
          </p>

          <LoginForm onSubmit={handleLoginSubmit} externalCredential={selectedDemo} />

          <div className="login-card__security-note">
            <ShieldCheck size={15} color="#0f766e" style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>
              Frontend demonstration — role and department access resolve from your account.
            </span>
          </div>
        </section>

        <DemoCredentials
          onSelectCredential={(account) =>
            setSelectedDemo({
              email: account.email,
              password: account.password,
              nonce: Date.now(),
            })
          }
        />
      </div>
    </main>
  );
}
