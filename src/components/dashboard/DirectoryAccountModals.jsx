import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, KeyRound, ShieldAlert, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { Modal } from '../common/Modal';
import { useAuth } from '../../context/AuthContext';
import { useLeaveManagement } from '../../context/LeaveManagementContext';
import { DEPARTMENTS } from '../../data/institutionalData';
import { ROLES } from '../../data/mockUsers';
import { evaluatePasswordStrength } from '../../utils/passwordResetHelpers';

const DESIGNATION_PRESETS = [
  { label: 'Faculty Member', role: ROLES.FACULTY, designation: 'CSE Faculty' },
  { label: 'Teaching Intern', role: ROLES.FACULTY, designation: 'Teaching Intern' },
  { label: 'Lab Assistant / Staff', role: ROLES.FACULTY, designation: 'Lab Staff' },
];

export function getMemberRoleMeta(member) {
  if (!member) return { label: 'Faculty', className: 'dash-role-pill--faculty' };
  if (member.role === ROLES.PRINCIPAL || member.employeeId === 'MIC-PRI-001') {
    return { label: 'Principal', className: 'dash-role-pill--principal' };
  }
  if (member.role === ROLES.HOD || member.isTeachingHod) {
    return { label: 'HOD · Teaching Faculty', className: 'dash-role-pill--hod' };
  }
  const desig = String(member.designation || '').toLowerCase();
  if (desig.includes('intern') || desig.includes('staff') || desig.includes('assistant')) {
    return { label: member.designation || 'Teaching Intern', className: 'dash-role-pill--intern' };
  }
  return { label: member.designation || 'Faculty', className: 'dash-role-pill--faculty' };
}

export function canDeleteDirectoryMember(member, actingUser) {
  if (!member || !actingUser) return { allowed: false, reason: 'Unavailable' };
  const sameEmp =
    member.employeeId &&
    actingUser.employeeId &&
    member.employeeId.toLowerCase() === actingUser.employeeId.toLowerCase();
  const sameEmail =
    member.email &&
    actingUser.email &&
    member.email.toLowerCase() === actingUser.email.toLowerCase();
  if (sameEmp || sameEmail) {
    return { allowed: false, reason: 'Current User' };
  }
  if (member.role === ROLES.PRINCIPAL || member.employeeId === 'MIC-PRI-001') {
    return { allowed: false, reason: 'Protected' };
  }
  if (
    member.employeeId === '1382' ||
    String(member.email || '').toLowerCase() === 'prasad.1382@mictech.edu.in' ||
    member.id === '1382' ||
    member.id === 'usr-hod-1382'
  ) {
    return { allowed: false, reason: 'Primary HOD' };
  }
  if (actingUser.role === ROLES.HOD) {
    if (member.role === ROLES.HOD || member.isTeachingHod) {
      return { allowed: false, reason: 'HOD Account' };
    }
    if (actingUser.department && member.department !== actingUser.department) {
      return { allowed: false, reason: 'Other Dept' };
    }
  }
  return { allowed: true, reason: '' };
}

export function CreateDirectoryUserModal({
  isOpen,
  onClose,
  lockedDepartment = null,
  allowHodRole = false,
  onCreated,
}) {
  const { createDirectoryAccount } = useAuth();
  const { addFacultyDirectoryMember } = useLeaveManagement();

  const defaultDept = lockedDepartment || DEPARTMENTS[0]?.name || 'Computer Science and Engineering';

  const [name, setName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState(defaultDept);
  const [presetKey, setPresetKey] = useState(DESIGNATION_PRESETS[0].label);
  const [subjectsText, setSubjectsText] = useState('');
  const [sectionsText, setSectionsText] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const presetOptions = useMemo(
    () =>
      allowHodRole
        ? [
            ...DESIGNATION_PRESETS,
            { label: 'Head of Department (HOD)', role: ROLES.HOD, designation: 'Head of Department & Faculty' },
          ]
        : DESIGNATION_PRESETS,
    [allowHodRole]
  );

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setEmployeeId('');
    setEmail('');
    setDepartment(lockedDepartment || DEPARTMENTS[0]?.name || 'Computer Science and Engineering');
    setPresetKey(DESIGNATION_PRESETS[0].label);
    setSubjectsText('');
    setSectionsText('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError('');
    setSubmitting(false);
  }, [isOpen, lockedDepartment]);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const selectedPreset =
      presetOptions.find((p) => p.label === presetKey) || DESIGNATION_PRESETS[0];
    const assignedSubjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const assignedSections = sectionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      const result = await createDirectoryAccount({
        name,
        employeeId,
        email,
        department: lockedDepartment || department,
        designation: selectedPreset.designation,
        role: selectedPreset.role,
        assignedSubjects,
        assignedSections,
        password,
        confirmPassword,
      });

      if (!result.ok) {
        setError(result.message);
        return;
      }

      const acc = result.account;
      await addFacultyDirectoryMember({
        id: acc.employeeId,
        authAccountId: acc.id,
        employeeId: acc.employeeId,
        name: acc.name,
        email: acc.email,
        department: acc.department,
        role: acc.role,
        roles: acc.roles,
        isTeachingHod: acc.isTeachingHod,
        designation: acc.designation,
        assignedSubjects: acc.assignedSubjects,
        assignedSections: acc.assignedSections,
        expertise: acc.assignedSubjects,
        accountStatus: 'Active',
        employmentStatus: 'Active',
        hasMissingEmployeeId: false,
      });

      onCreated?.(`Created account for ${acc.name} (${acc.employeeId}) — ready for portal login.`);
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      icon={<UserPlus size={18} />}
      title="Create New User Account"
      subtitle="Add a new faculty member or teaching staff account with immediate portal login credentials."
      size="md"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {error && (
          <div className="dash-action-notice dash-action-notice--error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="faculty-form-grid faculty-form-grid--2">
          <div className="faculty-field">
            <label htmlFor="create-user-name" className="faculty-field__label">
              Full Name *
            </label>
            <input
              id="create-user-name"
              type="text"
              className="faculty-field__input"
              placeholder="e.g., Ms. A. Madhavi"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="faculty-field">
            <label htmlFor="create-user-empid" className="faculty-field__label">
              Employee ID *
            </label>
            <input
              id="create-user-empid"
              type="text"
              className="faculty-field__input"
              placeholder="e.g., 2410"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="faculty-form-grid faculty-form-grid--2">
          <div className="faculty-field">
            <label htmlFor="create-user-email" className="faculty-field__label">
              College Email *
            </label>
            <input
              id="create-user-email"
              type="email"
              className="faculty-field__input"
              placeholder="name@mictech.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="faculty-field">
            <label htmlFor="create-user-role" className="faculty-field__label">
              Role / Designation *
            </label>
            <select
              id="create-user-role"
              className="faculty-field__select"
              value={presetKey}
              onChange={(e) => setPresetKey(e.target.value)}
            >
              {presetOptions.map((opt) => (
                <option key={opt.label} value={opt.label}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="faculty-form-grid faculty-form-grid--2">
          <div className="faculty-field">
            <label htmlFor="create-user-dept" className="faculty-field__label">
              Department
            </label>
            {lockedDepartment ? (
              <output id="create-user-dept" className="faculty-field__input">
                {lockedDepartment}
              </output>
            ) : (
              <select
                id="create-user-dept"
                className="faculty-field__select"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="faculty-field">
            <label htmlFor="create-user-sections" className="faculty-field__label">
              Assigned Sections (optional)
            </label>
            <input
              id="create-user-sections"
              type="text"
              className="faculty-field__input"
              placeholder="e.g., CSE III-A, CSE III-B"
              value={sectionsText}
              onChange={(e) => setSectionsText(e.target.value)}
            />
          </div>
        </div>

        <div className="faculty-field">
          <label htmlFor="create-user-subjects" className="faculty-field__label">
            Assigned Subjects / Expertise (comma-separated, optional)
          </label>
          <input
            id="create-user-subjects"
            type="text"
            className="faculty-field__input"
            placeholder="e.g., OS, DBMS Lab"
            value={subjectsText}
            onChange={(e) => setSubjectsText(e.target.value)}
          />
        </div>

        <div className="faculty-form-grid faculty-form-grid--2">
          <div className="faculty-field">
            <label htmlFor="create-user-pw" className="faculty-field__label">
              Initial Password *
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="create-user-pw"
                type={showPassword ? 'text' : 'password'}
                className="faculty-field__input"
                style={{ paddingRight: '40px' }}
                placeholder="8+ chars, Aa1!"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="login-field__toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="faculty-field">
            <label htmlFor="create-user-confirm" className="faculty-field__label">
              Confirm Password *
            </label>
            <input
              id="create-user-confirm"
              type={showPassword ? 'text' : 'password'}
              className="faculty-field__input"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
        </div>

        {password && (
          <div
            style={{
              fontSize: '0.76rem',
              color: strength.allChecksPassed ? 'var(--dash-teal-text)' : 'var(--dash-amber-text)',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-1)',
            }}
          >
            <ShieldCheck size={14} aria-hidden="true" />
            Password strength: {strength.label} (requires 8+ chars, uppercase, lowercase, number, and symbol)
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-1)', paddingTop: 'var(--space-1)' }}>
          <button
            type="button"
            className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
            disabled={submitting}
          >
            <UserPlus size={14} aria-hidden="true" />
            {submitting ? 'Creating...' : 'Create User'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function EditDirectoryPasswordModal({ member, onClose, onUpdated }) {
  const { updateDirectoryAccountPassword } = useAuth();
  const { updateFacultyDirectoryMemberRecord } = useLeaveManagement();

  const needsEmpId = Boolean(member && (member.hasMissingEmployeeId || !member.employeeId));
  const [updatedEmployeeId, setUpdatedEmployeeId] = useState('');
  const [updatedEmail, setUpdatedEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!member) return;
    setUpdatedEmployeeId(member.employeeId || '');
    setUpdatedEmail(
      member.email && !String(member.email).toLowerCase().includes('not assigned')
        ? member.email
        : ''
    );
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError('');
    setSubmitting(false);
  }, [member]);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!member || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const result = await updateDirectoryAccountPassword({
        member,
        newPassword,
        confirmPassword,
        updatedEmployeeId: needsEmpId ? updatedEmployeeId : member.employeeId,
        updatedEmail: needsEmpId ? updatedEmail : '',
      });

      if (!result.ok) {
        setError(result.message);
        return;
      }

      if (needsEmpId || member.hasMissingEmployeeId) {
        await updateFacultyDirectoryMemberRecord(member.id || member.email, {
          employeeId: result.employeeId,
          email: result.email || member.email,
          authAccountId: result.accountId,
          hasMissingEmployeeId: false,
          accountStatus: 'Active',
          employmentStatus: 'Active',
        });
      }

      onUpdated?.(
        `Updated login password for ${member.name} (${result.employeeId}). New password is active immediately.`
      );
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(member)}
      onClose={onClose}
      icon={<KeyRound size={18} />}
      tone="amber"
      title={member ? `Edit Password — ${member.name}` : 'Edit Password'}
      subtitle={member ? `${member.email} · ${member.department}` : ''}
      size="sm"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {error && (
          <div className="dash-action-notice dash-action-notice--error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {needsEmpId && (
          <>
            <div className="faculty-field">
              <label htmlFor="edit-pw-empid" className="faculty-field__label">
                Assign Employee ID (Required for Pending ID Record) *
              </label>
              <input
                id="edit-pw-empid"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., 2420"
                value={updatedEmployeeId}
                onChange={(e) => setUpdatedEmployeeId(e.target.value)}
                required
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="edit-pw-email" className="faculty-field__label">
                Assign College Email (Optional)
              </label>
              <input
                id="edit-pw-email"
                type="email"
                className="faculty-field__input"
                placeholder="name@mictech.edu.in"
                value={updatedEmail}
                onChange={(e) => setUpdatedEmail(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="faculty-field">
          <label htmlFor="edit-pw-new" className="faculty-field__label">
            New Password *
          </label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              id="edit-pw-new"
              type={showPassword ? 'text' : 'password'}
              className="faculty-field__input"
              style={{ paddingRight: '40px' }}
              placeholder="Enter new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="login-field__toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <div className="faculty-field">
          <label htmlFor="edit-pw-confirm" className="faculty-field__label">
            Confirm New Password *
          </label>
          <input
            id="edit-pw-confirm"
            type={showPassword ? 'text' : 'password'}
            className="faculty-field__input"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>

        {newPassword && (
          <div
            style={{
              fontSize: '0.76rem',
              color: strength.allChecksPassed ? 'var(--dash-teal-text)' : 'var(--dash-amber-text)',
              fontWeight: 600,
            }}
          >
            Strength: {strength.label} (8+ chars, uppercase, lowercase, number, and symbol)
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-1)', paddingTop: 'var(--space-1)' }}>
          <button
            type="button"
            className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="dash-action-btn dash-action-btn--amber dash-action-btn--sm"
            disabled={submitting}
          >
            <KeyRound size={14} aria-hidden="true" />
            {submitting ? 'Saving...' : 'Save Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Prism Hold-to-Delete + Optic Split-Confirm destructive user deletion dialog.
 * Supports holding pointer down for 700ms (molten ruby caustic fill) OR two-step click/Enter confirmation.
 */
export function DeleteDirectoryUserModal({
  member,
  actingUser,
  onClose,
  onDeleted,
  onCommitDirectoryDelete,
}) {
  const { deleteDirectoryAccount } = useAuth();
  const { deleteFacultyDirectoryMember } = useLeaveManagement();

  const [armed, setArmed] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const holdTimerRef = useRef(null);
  const completedHoldRef = useRef(false);

  const stopHoldTimer = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    stopHoldTimer();
    completedHoldRef.current = false;
    setArmed(false);
    setHoldProgress(0);
    setError('');
    setDeleting(false);
    return () => stopHoldTimer();
  }, [member]);

  const executeDelete = async () => {
    if (!member || deleting) return;
    stopHoldTimer();
    setDeleting(true);
    setError('');

    const authResult = await deleteDirectoryAccount({ member, actingUser });
    if (!authResult.ok) {
      setError(authResult.message);
      setDeleting(false);
      setHoldProgress(0);
      setArmed(false);
      return;
    }

    if (onCommitDirectoryDelete) {
      onCommitDirectoryDelete(member);
    } else {
      await deleteFacultyDirectoryMember(member);
    }
    onDeleted?.(
      `Deleted user account for ${authResult.deletedName} (${authResult.deletedEmployeeId}). Portal login and directory access have been removed.`
    );
    onClose?.();
  };

  const handleHoldStart = (e) => {
    if (!member || deleting || (e.button !== undefined && e.button !== 0)) return;
    completedHoldRef.current = false;
    stopHoldTimer();
    const startAt = Date.now();
    const durationMs = 700;

    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startAt;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setHoldProgress(pct);
      if (pct >= 100) {
        completedHoldRef.current = true;
        stopHoldTimer();
        executeDelete();
      }
    }, 24);
  };

  const handleHoldCancel = () => {
    stopHoldTimer();
    if (!completedHoldRef.current) {
      setHoldProgress(0);
    }
  };

  const handleButtonClick = () => {
    if (completedHoldRef.current || deleting) {
      completedHoldRef.current = false;
      return;
    }
    if (!armed) {
      setArmed(true);
      return;
    }
    executeDelete();
  };

  const roleMeta = getMemberRoleMeta(member);

  return (
    <Modal
      isOpen={Boolean(member)}
      onClose={onClose}
      icon={<Trash2 size={18} />}
      tone="danger"
      title={member ? `Delete User — ${member.name}` : 'Delete User Account'}
      subtitle={member ? `${member.email} · ${member.department}` : ''}
      size="sm"
      footer={
        <>
          <button
            type="button"
            className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
            onClick={onClose}
            data-autofocus="true"
            autoFocus
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`dash-action-btn dash-action-btn--sm ui-hold-delete-btn ${
              armed ? 'ui-hold-delete-btn--armed' : ''
            } ${holdProgress >= 60 ? 'ui-hold-delete-btn--tremor' : ''}`}
            onPointerDown={handleHoldStart}
            onPointerUp={handleHoldCancel}
            onPointerLeave={handleHoldCancel}
            onPointerCancel={handleHoldCancel}
            onClick={handleButtonClick}
            disabled={deleting}
            aria-live="polite"
            data-testid="confirm-delete-user-btn"
          >
            <span
              className="ui-hold-delete-btn__fill"
              style={{ transform: `scaleX(${holdProgress / 100})` }}
              aria-hidden="true"
            />
            <span className="ui-hold-delete-btn__content">
              <Trash2 size={14} aria-hidden="true" />
              {deleting
                ? 'Deleting User...'
                : holdProgress > 0
                ? `Hold to Delete (${holdProgress}%)`
                : armed
                ? 'Confirm Permanent Delete'
                : 'Hold or Click to Delete'}
            </span>
          </button>
        </>
      }
    >
      {member && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {error && (
            <div className="dash-action-notice dash-action-notice--error" role="alert">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}>
                <ShieldAlert size={15} aria-hidden="true" />
                {error}
              </span>
            </div>
          )}

          <div className="dash-action-notice dash-action-notice--error">
            <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 'var(--space-1)' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
              <span>
                This action permanently revokes login access for{' '}
                <strong>{member.name}</strong> and removes them from the directory. Any pending
                class-cover requests assigned to them will be released cleanly.
              </span>
            </span>
          </div>

          <div
            style={{
              padding: 'var(--space-2)',
              borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
              border: '1px solid var(--dash-border)',
              backgroundColor: 'var(--dash-surface-alt)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-1)',
              fontSize: '0.82rem',
            }}
          >
            <div>
              <strong>Name:</strong> {member.name}
            </div>
            <div>
              <strong>Employee ID:</strong> {member.employeeId || 'Not Assigned'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
              <strong>Role:</strong>
              <span className={`dash-role-pill ${roleMeta.className}`}>
                {roleMeta.label}
              </span>
            </div>
            <div>
              <strong>Department:</strong> {member.department}
            </div>
          </div>

          <p
            style={{
              margin: 0,
              fontSize: '0.77rem',
              fontWeight: 600,
              color: armed ? 'var(--dash-rose-text)' : 'var(--dash-muted)',
            }}
            aria-live="polite"
          >
            {armed
              ? 'Split Confirm armed: click "Confirm Permanent Delete" (or press Enter) to execute.'
              : 'Tip: Hold the red Delete button (700ms), or click once to arm Split Confirm and click again.'}
          </p>
        </div>
      )}
    </Modal>
  );
}
