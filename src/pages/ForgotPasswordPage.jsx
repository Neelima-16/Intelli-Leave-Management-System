import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Mail,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  OTP_MAX_ATTEMPTS,
  formatCountdownMmSs,
} from '../utils/otpHelpers';
import '../components/auth/LoginForm.css';
import { LiquidCopyPill } from '../components/common/LiquidCopyPill';
import { OdometerNumber } from '../components/common/OdometerNumber';
import { ThemeToggleButton } from '../components/common/ThemeToggleButton';
import './ForgotPasswordPage.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEMO_RECOVERY_ACCOUNTS = [
  { label: 'HOD (1382)', email: 'prasad.1382@mictech.edu.in' },
  { label: 'Faculty (2159)', email: 'saisirisha.2159@mictech.edu.in' },
  { label: 'Principal', email: 'principal@mictech.edu.in' },
];

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const otpInputRef = useRef(null);
  const { requestPasswordOtp, verifyPasswordOtp, clearPasswordResetGrant } = useAuth();
  const [step, setStep] = useState('request'); // 'request' | 'verify'
  const [email, setEmail] = useState('');
  const [enteredOtp, setEnteredOtp] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [otpSession, setOtpSession] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isGenerating, setIsGenerating] = useState(false);

  // Clear any lingering password-reset grant if the user enters or returns to /forgot-password
  useEffect(() => {
    clearPasswordResetGrant();
  }, [clearPasswordResetGrant]);

  // Live 1-second timer for 5-minute OTP expiry and 30-second resend cooldown
  useEffect(() => {
    if (step !== 'verify' || !otpSession) return undefined;
    setNowMs(Date.now());
    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(intervalId);
  }, [step, otpSession]);

  const issueOtpForEmail = async (targetEmail) => {
    if (isGenerating) return;
    setIsGenerating(true);

    try {
      const result = await requestPasswordOtp({ email: targetEmail });
      if (!result?.ok || !result.otpSession) {
        setFieldError(result?.message || 'Unable to generate verification OTP.');
        return;
      }

      setOtpSession(result.otpSession);
      setNowMs(Date.now());
      setEnteredOtp('');
      setFieldError('');
      setStep('verify');
      setStatusMessage(result.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (isGenerating) return;
    setStatusMessage('');

    const trimmed = email.trim();
    if (!trimmed) {
      setFieldError('Please enter your registered email address.');
      return;
    }

    if (!EMAIL_PATTERN.test(trimmed)) {
      setFieldError('Please enter a valid registered email address (e.g., name@mictech.edu.in).');
      return;
    }

    await issueOtpForEmail(trimmed);
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpSession || isGenerating) return;
    setStatusMessage('');
    setIsGenerating(true);

    try {
      const currentNow = Date.now();
      setNowMs(currentNow);

      const outcome = await verifyPasswordOtp({
        otpSession,
        enteredOtp,
      });

      if (outcome.nextSession) {
        setOtpSession(outcome.nextSession);
      }

      if (!outcome.ok) {
        setFieldError(outcome.message);
        if (
          outcome.nextSession &&
          !outcome.nextSession.invalidated &&
          currentNow <= outcome.nextSession.expiresAt
        ) {
          otpInputRef.current?.focus();
        }
        return;
      }

      setFieldError('');
      setEnteredOtp('');
      setOtpSession(null);
      setStatusMessage('');
      navigate('/reset-password');
    } finally {
      setIsGenerating(false);
    }
  };

  const cooldownRemainingMs = otpSession
    ? Math.max(0, otpSession.resendAvailableAt - nowMs)
    : 0;
  const expiryRemainingMs = otpSession
    ? Math.max(0, otpSession.expiresAt - nowMs)
    : 0;
  const isExpired = Boolean(otpSession && nowMs > otpSession.expiresAt);
  const isBlocked = Boolean(otpSession && (otpSession.invalidated || isExpired));

  const handleResendOtp = () => {
    if (!otpSession || cooldownRemainingMs > 0 || isGenerating) return;
    issueOtpForEmail(otpSession.email);
  };

  const handleBackToEmail = () => {
    clearPasswordResetGrant();
    setOtpSession(null);
    setEnteredOtp('');
    setFieldError('');
    setStatusMessage('');
    setStep('request');
  };

  return (
    <main id="main-content" className="forgot-page">
      <div className="forgot-page__topbar">
        <Link to="/login" className="forgot-page__back-pill">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Login
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <span className="forgot-page__env-tag">MIC College Password Assistance</span>
          <ThemeToggleButton className="forgot-theme-toggle" />
        </div>
      </div>

      <div className="forgot-page__container">
        <section className="forgot-card" aria-labelledby="forgot-heading">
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

          <h1 id="forgot-heading" className="forgot-card__heading">
            {step === 'verify' ? 'Verify OTP' : 'Forgot Password?'}
          </h1>
          <p className="forgot-card__subtitle">
            {step === 'verify'
              ? `Enter the 6-digit verification code for ${otpSession?.maskedEmail || 'your email'}.`
              : 'Enter your registered email address to reset your password.'}
          </p>

          {step === 'request' && (
            <form className="login-form" onSubmit={handleRequestOtp} noValidate>
              {fieldError && (
                <div
                  className="login-form__alert login-form__alert--error"
                  role="alert"
                  aria-live="assertive"
                >
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                  <span>{fieldError}</span>
                </div>
              )}

              <div className="login-field">
                <label htmlFor="forgot-email" className="login-field__label">
                  Registered Email Address
                </label>
                <div className="login-field__control">
                  <Mail size={17} className="login-field__icon" aria-hidden="true" />
                  <input
                    id="forgot-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    className="login-field__input"
                    placeholder="e.g., prasad.1382@mictech.edu.in"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError) setFieldError('');
                    }}
                    aria-invalid={Boolean(fieldError)}
                    aria-describedby={fieldError ? 'forgot-email-error' : undefined}
                    disabled={isGenerating}
                    required
                  />
                </div>
                {fieldError && (
                  <span id="forgot-email-error" className="login-field__error" role="alert">
                    {fieldError}
                  </span>
                )}

                <div className="otp-quick-emails" aria-label="Registered demo emails">
                  <span className="otp-quick-emails__label">Demo emails:</span>
                  {DEMO_RECOVERY_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      className="otp-quick-emails__btn"
                      onClick={() => {
                        setEmail(acc.email);
                        if (fieldError) setFieldError('');
                      }}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>

              <button type="submit" className="login-submit-btn" disabled={isGenerating}>
                <Send size={17} aria-hidden="true" />
                Send OTP
              </button>
            </form>
          )}

          {step === 'verify' && otpSession && (
            <form className="login-form" onSubmit={handleVerifyOtp} noValidate>
              {statusMessage && (
                <div className="login-form__alert login-form__alert--info" role="status">
                  <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {fieldError && (
                <div
                  className="login-form__alert login-form__alert--error"
                  role="alert"
                  aria-live="assertive"
                >
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                  <span>{fieldError}</span>
                </div>
              )}

              {/* Temporary In-Memory DEMO ONLY Preview — shows active OTP for registered accounts or clear notice for unregistered ones */}
              {otpSession.isRegistered && otpSession.otpCode && !isBlocked ? (
                <div className="otp-demo-box" role="note" aria-label="Demo Only OTP Display">
                  <div>
                    <div className="otp-demo-box__label">DEMO ONLY — No Email Sent</div>
                    <div className="otp-demo-box__sub">
                      Temporary in-memory test OTP for {otpSession.maskedEmail}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div className="otp-demo-box__code" data-testid="demo-otp-value">
                      {otpSession.otpCode}
                    </div>
                    <LiquidCopyPill value={otpSession.otpCode} label="Copy OTP" compact />
                  </div>
                </div>
              ) : (
                !otpSession.isRegistered &&
                !isBlocked && (
                  <div
                    className="otp-demo-box otp-demo-box--unregistered"
                    role="note"
                    aria-label="Demo Account Notice"
                  >
                    <div>
                      <div className="otp-demo-box__label">DEMO ONLY — No Registered Demo Account</div>
                      <div className="otp-demo-box__sub">
                        No active user matches <strong>{otpSession.maskedEmail}</strong> (e.g., seeded
                        accounts use <code>@mictech.edu.in</code>), so no test OTP was generated.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="otp-secondary-btn"
                      onClick={() => {
                        const fallbackEmail = 'prasad.1382@mictech.edu.in';
                        setEmail(fallbackEmail);
                        issueOtpForEmail(fallbackEmail);
                      }}
                    >
                      Use Demo Email (prasad.1382@mictech.edu.in)
                    </button>
                  </div>
                )
              )}

              <div className="otp-meta-strip">
                <div className={`otp-meta-box ${isExpired ? 'otp-meta-box--expired' : ''}`}>
                  <span className="otp-meta-box__label">
                    <Clock size={11} style={{ display: 'inline', marginRight: 'var(--space-1)' }} aria-hidden="true" />
                    OTP Validity (5 Min)
                  </span>
                  <span className="otp-meta-box__value" data-testid="otp-expiry-countdown">
                    {isExpired ? (
                      'Expired (00:00)'
                    ) : (
                      <OdometerNumber value={formatCountdownMmSs(expiryRemainingMs)} />
                    )}
                  </span>
                </div>
                <div className="otp-meta-box">
                  <span className="otp-meta-box__label">Verification Attempts</span>
                  <span className="otp-meta-box__value" data-testid="otp-attempts-count">
                    {otpSession.attemptsUsed} / {OTP_MAX_ATTEMPTS} Used
                  </span>
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="forgot-otp-input" className="login-field__label">
                  6-Digit OTP Code
                </label>

                {/* Single accessible OTP input layered seamlessly over the 6 Optic OTP keycaps */}
                <div
                  className={[
                    'ui-otp-fusion-row',
                    enteredOtp.length === 6 && !fieldError && !isBlocked
                      ? 'ui-otp-fusion-row--fused'
                      : '',
                    fieldError ? 'ui-otp-fusion-row--error' : '',
                    isBlocked ? 'ui-otp-fusion-row--disabled' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {Array.from({ length: 6 }, (_, idx) => {
                    const digit = enteredOtp[idx] || '';
                    const isActive = idx === enteredOtp.length && !isBlocked;
                    return (
                      <span
                        key={`${idx}-${digit}`}
                        aria-hidden="true"
                        className={`ui-otp-keycap ${
                          digit ? 'ui-otp-keycap--filled' : ''
                        } ${isActive ? 'ui-otp-keycap--active' : ''}`}
                      >
                        {digit || '·'}
                      </span>
                    );
                  })}

                  <input
                    ref={otpInputRef}
                    id="forgot-otp-input"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="done"
                    pattern="\d{6}"
                    maxLength={6}
                    className="ui-otp-fusion-input"
                    value={enteredOtp}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setEnteredOtp(digitsOnly);
                      if (fieldError) setFieldError('');
                    }}
                    aria-invalid={Boolean(fieldError)}
                    aria-describedby={fieldError ? 'forgot-otp-error' : undefined}
                    disabled={isBlocked}
                    required
                  />
                </div>
                {fieldError && (
                  <span id="forgot-otp-error" className="login-field__error" role="alert">
                    {fieldError}
                  </span>
                )}
              </div>

              <button type="submit" className="login-submit-btn" disabled={isBlocked}>
                <CheckCircle2 size={17} aria-hidden="true" />
                Verify OTP
              </button>

              <div className="otp-actions-row">
                <button
                  type="button"
                  className="otp-secondary-btn"
                  onClick={handleBackToEmail}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  Back
                </button>

                <button
                  type="button"
                  className="otp-secondary-btn"
                  disabled={cooldownRemainingMs > 0 || isGenerating}
                  onClick={handleResendOtp}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  {cooldownRemainingMs > 0
                    ? `Resend OTP (${Math.ceil(cooldownRemainingMs / 1000)}s)`
                    : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="forgot-card__footer">
            <div className="forgot-card__note">
              <ShieldCheck size={14} color="#0f766e" aria-hidden="true" />
              <span>
                In-memory frontend demo only — OTPs expire after 5 minutes and reset on refresh.
              </span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
