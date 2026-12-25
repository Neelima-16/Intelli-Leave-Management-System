import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  evaluatePasswordStrength,
  validatePasswordResetInput,
} from '../utils/passwordResetHelpers';
import '../components/auth/LoginForm.css';
import { ThemeToggleButton } from '../components/common/ThemeToggleButton';
import { AnimatedCheckmark } from '../components/common/AnimatedCheckmark';
import './ForgotPasswordPage.css';

export function ResetPasswordPage() {
  const { passwordResetGrant, clearPasswordResetGrant, resetAccountPassword } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const submitLockRef = useRef(false);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const hasValidGrant = Boolean(
    passwordResetGrant && !passwordResetGrant.used && passwordResetGrant.token
  );

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting || !hasValidGrant || resetResult) return;

    setFormError('');
    const validation = validatePasswordResetInput({ newPassword, confirmPassword });
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.firstError);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const outcome = await resetAccountPassword({
        newPassword,
        confirmPassword,
        grantToken: passwordResetGrant.token,
      });

      if (!outcome?.ok) {
        if (outcome?.fieldErrors) {
          setFieldErrors(outcome.fieldErrors);
        }
        setFormError(outcome?.message || 'Unable to reset password. Please try again.');
        return;
      }

      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      setFormError('');
      setResetResult({
        maskedEmail: outcome.maskedEmail || passwordResetGrant.maskedEmail,
        message: outcome.message,
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <main id="main-content" className="forgot-page">
      <div className="forgot-page__topbar">
        <Link
          to="/login"
          className="forgot-page__back-pill"
          onClick={() => clearPasswordResetGrant()}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Login
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <span className="forgot-page__env-tag">MIC College Password Reset</span>
          <ThemeToggleButton className="forgot-theme-toggle" />
        </div>
      </div>

      <div className="forgot-page__container">
        <section className="forgot-card" aria-labelledby="reset-heading">
          <div className="forgot-card__brand">
            <div className="forgot-card__crest-row">
              <img
                src="/mic-logo.png"
                alt="DVR & Dr. HS MIC College of Technology Logo"
                className="forgot-card__logo"
              />
              <div className="forgot-card__college-stack">
                <div className="forgot-card__college-line1">DVR &amp; Dr. HS</div>
                <div className="forgot-card__college-line2">MIC College of Technology</div>
                <div className="forgot-card__college-line3">AUTONOMOUS</div>
              </div>
            </div>

            <div className="forgot-card__app-name">INTELLI LEAVE</div>
            <div className="forgot-card__app-sub">MANAGEMENT SYSTEM</div>
          </div>

          {resetResult ? (
            <>
              <h1 id="reset-heading" className="forgot-card__heading">
                Password Reset Successfully
              </h1>
              <p className="forgot-card__subtitle">
                Your institutional portal demo password update is complete.
              </p>

              <div className="otp-success-panel" role="status">
                <AnimatedCheckmark size={42} color="#10b981" strokeWidth={2.5} />
                <div className="otp-success-panel__title">Password Reset Successfully</div>
                <p className="otp-success-panel__text">
                  The password for <strong>{resetResult.maskedEmail}</strong> has been updated.
                  Your previous password is no longer accepted. Please sign in with your new
                  password.
                </p>
                <Link to="/login" className="login-submit-btn reset-link-btn">
                  <ArrowLeft size={16} aria-hidden="true" />
                  Return to Login
                </Link>
              </div>
            </>
          ) : !hasValidGrant ? (
            <>
              <h1 id="reset-heading" className="forgot-card__heading">
                OTP Verification Required
              </h1>
              <p className="forgot-card__subtitle">
                Password reset access requires an active verified OTP session.
              </p>

              <div className="reset-blocked-panel" role="alert" aria-live="assertive">
                <ShieldAlert size={34} color="#dc2626" aria-hidden="true" />
                <div className="reset-blocked-panel__title">Direct Access Blocked</div>
                <p className="reset-blocked-panel__text">
                  You cannot open the password reset screen without completing a valid 6-digit OTP
                  verification in this browser session.
                </p>
                <div className="reset-blocked-panel__actions">
                  <Link to="/forgot-password" className="login-submit-btn reset-link-btn">
                    <KeyRound size={16} aria-hidden="true" />
                    Request OTP Verification
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <>
              <h1 id="reset-heading" className="forgot-card__heading">
                Reset Password
              </h1>
              <p className="forgot-card__subtitle">
                Create a strong new password for{' '}
                <strong>{passwordResetGrant.maskedEmail}</strong>.
              </p>

              <form className="login-form" onSubmit={handleResetSubmit} noValidate>
                <div className="login-form__alert login-form__alert--info" role="status">
                  <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                  <span>
                    OTP verified for <strong>{passwordResetGrant.maskedEmail}</strong>. This reset
                    authorization is single-use.
                  </span>
                </div>

                {formError && (
                  <div
                    className="login-form__alert login-form__alert--error"
                    role="alert"
                    aria-live="assertive"
                  >
                    <AlertCircle
                      size={18}
                      style={{ flexShrink: 0, marginTop: 0 }}
                      aria-hidden="true"
                    />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="login-field">
                  <label htmlFor="reset-new-password" className="login-field__label">
                    New Password
                  </label>
                  <div className="login-field__control">
                    <Lock size={17} className="login-field__icon" aria-hidden="true" />
                    <input
                      id="reset-new-password"
                      name="newPassword"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="login-field__input"
                      placeholder="Enter strong new password"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (fieldErrors.newPassword) {
                          setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                        }
                        if (formError) setFormError('');
                      }}
                      aria-invalid={Boolean(fieldErrors.newPassword)}
                      aria-describedby={
                        fieldErrors.newPassword ? 'reset-new-password-error' : undefined
                      }
                      disabled={isSubmitting}
                      required
                    />
                    <button
                      type="button"
                      className="login-field__toggle"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      aria-pressed={showNewPassword}
                      disabled={isSubmitting}
                    >
                      {showNewPassword ? (
                        <EyeOff size={17} aria-hidden="true" />
                      ) : (
                        <Eye size={17} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.newPassword && (
                    <span id="reset-new-password-error" className="login-field__error" role="alert">
                      {fieldErrors.newPassword}
                    </span>
                  )}
                </div>

                <div className="reset-strength" data-testid="password-strength-meter">
                  <div className="reset-strength__header">
                    <span>Password Strength</span>
                    <span
                      className={`reset-strength__badge reset-strength__badge--${strength.level}`}
                      data-testid="password-strength-label"
                    >
                      {strength.label}
                    </span>
                  </div>
                  <div
                    className="reset-strength__track"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={strength.percent}
                    aria-label="Password strength"
                  >
                    <div
                      className={`reset-strength__fill reset-strength__fill--${strength.level}`}
                      style={{ width: `${strength.percent}%` }}
                    />
                  </div>
                  <ul className="reset-rules-list" aria-label="Password requirements">
                    {strength.checks.map((rule) => (
                      <li
                        key={rule.id}
                        className={`reset-rules-list__item ${
                          rule.met ? 'reset-rules-list__item--met' : ''
                        }`}
                      >
                        {rule.met ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Circle size={12} aria-hidden="true" />
                        )}
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="login-field">
                  <label htmlFor="reset-confirm-password" className="login-field__label">
                    Confirm New Password
                  </label>
                  <div className="login-field__control">
                    <Lock size={17} className="login-field__icon" aria-hidden="true" />
                    <input
                      id="reset-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="login-field__input"
                      placeholder="Re-enter your new password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (fieldErrors.confirmPassword) {
                          setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                        }
                        if (formError) setFormError('');
                      }}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={
                        fieldErrors.confirmPassword ? 'reset-confirm-password-error' : undefined
                      }
                      disabled={isSubmitting}
                      required
                    />
                    <button
                      type="button"
                      className="login-field__toggle"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      aria-pressed={showConfirmPassword}
                      disabled={isSubmitting}
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={17} aria-hidden="true" />
                      ) : (
                        <Eye size={17} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <span
                      id="reset-confirm-password-error"
                      className="login-field__error"
                      role="alert"
                    >
                      {fieldErrors.confirmPassword}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  className={`login-submit-btn ${isSubmitting ? 'ui-btn--progress' : ''}`.trim()}
                  disabled={isSubmitting}
                >
                  <KeyRound size={17} aria-hidden="true" />
                  {isSubmitting ? 'Resetting Password...' : 'Reset Password'}
                  {isSubmitting && <span className="ui-btn__progress-bar" aria-hidden="true" />}
                </button>
              </form>
            </>
          )}

          <div className="forgot-card__footer">
            <div className="forgot-card__note">
              <ShieldCheck size={14} color="#0f766e" aria-hidden="true" />
              <span>
                Frontend demonstration only — stores salted SHA-256 demo digest locally; production
                deployments require server-side password hashing.
              </span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
