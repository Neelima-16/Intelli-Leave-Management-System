import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogIn, User } from 'lucide-react';
import './LoginForm.css';

export function LoginForm({ onSubmit, externalCredential }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (externalCredential) {
      setIdentifier(externalCredential.email);
      setPassword(externalCredential.password);
      setFieldErrors({});
      setAuthError('');
    }
  }, [externalCredential]);

  const validate = () => {
    const errors = {};
    if (!identifier.trim()) {
      errors.identifier = 'Please enter your Employee ID or College Email.';
    }
    if (!password) {
      errors.password = 'Please enter your account password.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSubmit({
        identifier,
        password,
        rememberMe,
      });

      if (!result?.ok) {
        setAuthError(result?.message || 'Unable to sign in. Please check your credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="login-form" onSubmit={handleFormSubmit} noValidate>
      {authError && (
        <div
          id="login-auth-error"
          className="login-form__alert login-form__alert--error"
          role="alert"
          aria-live="assertive"
        >
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
          <span>{authError}</span>
        </div>
      )}

      <div className="login-field">
        <label htmlFor="login-identifier" className="login-field__label">
          Employee ID or College Email
        </label>
        <div className="login-field__control">
          <User size={17} className="login-field__icon" aria-hidden="true" />
          <input
            id="login-identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            className="login-field__input"
            placeholder="Employee ID or email"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (fieldErrors.identifier) {
                setFieldErrors((prev) => ({ ...prev, identifier: '' }));
              }
              if (authError) setAuthError('');
            }}
            aria-invalid={Boolean(fieldErrors.identifier)}
            aria-describedby={fieldErrors.identifier ? 'login-identifier-error' : undefined}
            disabled={isSubmitting}
            required
          />
        </div>
        {fieldErrors.identifier && (
          <span id="login-identifier-error" className="login-field__error" role="alert">
            {fieldErrors.identifier}
          </span>
        )}
      </div>

      <div className="login-field">
        <label htmlFor="login-password" className="login-field__label">
          Password
        </label>
        <div className="login-field__control">
          <Lock size={17} className="login-field__icon" aria-hidden="true" />
          <input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            className="login-field__input"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: '' }));
              }
              if (authError) setAuthError('');
            }}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
            disabled={isSubmitting}
            required
          />
          <button
            type="button"
            className="login-field__toggle"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            disabled={isSubmitting}
          >
            {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
          </button>
        </div>
        {fieldErrors.password && (
          <span id="login-password-error" className="login-field__error" role="alert">
            {fieldErrors.password}
          </span>
        )}
      </div>

      <div className="login-form__options">
        <label className="login-remember">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            disabled={isSubmitting}
          />
          <span>Remember Me</span>
        </label>

        <Link to="/forgot-password" className="login-forgot-btn">
          Forgot Password?
        </Link>
      </div>

      <button
        type="submit"
        className={`login-submit-btn ${isSubmitting ? 'ui-btn--progress' : ''}`.trim()}
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <Loader2 size={18} className="login-spinner" aria-hidden="true" />
            Signing In...
            <span className="ui-btn__progress-bar" aria-hidden="true" />
          </>
        ) : (
          <>
            <LogIn size={18} aria-hidden="true" />
            Sign In
          </>
        )}
      </button>
    </form>
  );
}
