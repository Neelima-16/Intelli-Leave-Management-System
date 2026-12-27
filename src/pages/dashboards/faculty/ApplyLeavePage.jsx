import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  FileCheck2,
  FilePlus2,
  Info,
  Save,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { LEAVE_CATEGORIES } from '../../../data/institutionalData';
import {
  calculateLeaveDurationDays,
  getCurrentSemester,
  resolveSemesterForDate,
} from '../../../utils/leaveHelpers';
import { inferYearAndSemester } from '../../../utils/timetableHelpers';

const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

export function ApplyLeavePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    timetables,
    coverRequests,
    notifications,
    getAffectedClassesForRange,
    getFacultyClSummary,
    getFacultySclSummary,
    createLeaveDraft,
  } = useLeaveManagement();

  const fileInputRef = useRef(null);
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [selectedTimetableSemester, setSelectedTimetableSemester] = useState('');
  const [reason, setReason] = useState('');
  const [salaryDeductionAcknowledged, setSalaryDeductionAcknowledged] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState({ type: '', text: '' });

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const effectiveEndDate = leaveEndDate || leaveDate;

  const activeSemester = useMemo(
    () => (leaveDate ? resolveSemesterForDate(leaveDate) : getCurrentSemester()),
    [leaveDate]
  );

  const endSemester = useMemo(
    () => (effectiveEndDate ? resolveSemesterForDate(effectiveEndDate) : activeSemester),
    [activeSemester, effectiveEndDate]
  );

  const spansDifferentSemesters = Boolean(
    leaveDate && effectiveEndDate && activeSemester.id !== endSemester.id
  );

  const clSummary = useMemo(
    () => getFacultyClSummary(user?.employeeId, activeSemester.id),
    [activeSemester.id, getFacultyClSummary, user?.employeeId]
  );

  const sclSummary = useMemo(
    () => getFacultySclSummary(user?.employeeId, activeSemester.id),
    [activeSemester.id, getFacultySclSummary, user?.employeeId]
  );

  const requestedDuration = useMemo(
    () => (leaveDate ? calculateLeaveDurationDays(leaveDate, effectiveEndDate) : 0),
    [effectiveEndDate, leaveDate]
  );
  const excessClDays =
    leaveType === 'Casual Leave'
      ? Math.max(0, requestedDuration - clSummary.remainingDays)
      : 0;
  const coveredClDays =
    leaveType === 'Casual Leave'
      ? Math.min(requestedDuration, clSummary.remainingDays)
      : 0;
  const remainingClAfterRequest = Math.max(0, clSummary.remainingDays - requestedDuration);
  const overSclQuotaDays =
    leaveType === 'Special Casual Leave'
      ? Math.max(0, requestedDuration - sclSummary.remainingDays)
      : 0;
  const remainingSclAfterRequest = Math.max(0, sclSummary.remainingDays - requestedDuration);

  const facultyTimetableSemesters = useMemo(() => {
    const sems = Array.from(
      new Set(
        timetables
          .filter((entry) => entry.employeeId === user?.employeeId)
          .map((entry) => inferYearAndSemester(entry.className, entry).semester)
          .filter(Boolean)
      )
    );
    return sems.sort();
  }, [timetables, user?.employeeId]);

  const activeTimetableSemester = useMemo(() => {
    if (facultyTimetableSemesters.length === 0) return null;
    if (
      selectedTimetableSemester &&
      facultyTimetableSemesters.includes(selectedTimetableSemester)
    ) {
      return selectedTimetableSemester;
    }
    if (facultyTimetableSemesters.includes('6th Semester')) {
      return '6th Semester';
    }
    return facultyTimetableSemesters[0];
  }, [facultyTimetableSemesters, selectedTimetableSemester]);

  const affectedClasses = useMemo(
    () =>
      leaveDate
        ? getAffectedClassesForRange(
            user?.employeeId,
            leaveDate,
            effectiveEndDate,
            activeTimetableSemester
          )
        : [],
    [activeTimetableSemester, effectiveEndDate, getAffectedClassesForRange, leaveDate, user?.employeeId]
  );

  const pendingIncomingCount = coverRequests.filter(
    (cr) => cr.substituteId === user?.employeeId && cr.status === 'Pending'
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;

  const navItems = buildFacultyNavItems({ pendingIncomingCount, unreadNotifications });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
    }
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        supportingDoc: 'Only PDF, JPG, or PNG files are permitted.',
      }));
      setSelectedFile(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        supportingDoc: 'Supporting document must be 5 MB or smaller.',
      }));
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setErrors((prev) => ({ ...prev, supportingDoc: '' }));
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!leaveDate) {
      nextErrors.leaveDate = 'Please select a valid leave start date.';
    } else {
      const [y, m, d] = leaveDate.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      if (Number.isNaN(dt.getTime())) {
        nextErrors.leaveDate = 'The entered leave start date is invalid.';
      } else if (effectiveEndDate < leaveDate) {
        nextErrors.leaveEndDate = 'End date cannot be earlier than start date.';
      } else if (spansDifferentSemesters) {
        nextErrors.leaveEndDate = `Date range spans two semesters (${activeSemester.label} and ${endSemester.label}). Apply per semester.`;
      }
    }

    if (!leaveType) {
      nextErrors.leaveType = 'Please select a leave type.';
    }

    if (leaveType === 'Casual Leave' && excessClDays > 0 && !salaryDeductionAcknowledged) {
      nextErrors.salaryDeduction =
        'You must acknowledge salary deduction for excess days before proceeding under Casual Leave.';
    }

    if (leaveType === 'Leave with Salary Deduction' && !salaryDeductionAcknowledged) {
      nextErrors.salaryDeduction =
        'You must acknowledge that this leave will involve salary deduction before continuing.';
    }

    if (!reason.trim()) {
      nextErrors.reason = 'Please provide a reason for your leave application.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleCreate = async (proceedToCover) => {
    if (submitting) return;
    setSubmitBanner({ type: '', text: '' });
    if (!validateForm()) return;

    const requiresSalaryAckPayload =
      leaveType === 'Leave with Salary Deduction' ||
      (leaveType === 'Casual Leave' && excessClDays > 0);

    setSubmitting(true);
    try {
      const result = await createLeaveDraft({
        faculty: user,
        leaveDate,
        leaveEndDate: effectiveEndDate,
        leaveType,
        reason,
        supportingDocName: selectedFile ? selectedFile.name : null,
        supportingFile: selectedFile || null,
        salaryDeductionAcknowledged: requiresSalaryAckPayload
          ? salaryDeductionAcknowledged
          : false,
        timetableSemester: activeTimetableSemester,
      });

      if (!result.ok) {
        setSubmitBanner({ type: 'error', text: result.message });
        return;
      }

      if (proceedToCover) {
        navigate(`/faculty/class-cover?appId=${result.application.id}`);
        return;
      }

      setSubmitBanner({
        type: 'success',
        text: `Draft ${result.application.id} saved for ${result.application.leaveDate}${result.application.leaveEndDate && result.application.leaveEndDate !== result.application.leaveDate ? ` to ${result.application.leaveEndDate}` : ''} (${result.application.durationDays} calendar day${result.application.durationDays > 1 ? 's' : ''}). You can arrange class cover anytime from Class Cover Management.`,
      });
      setLeaveDate('');
      setLeaveEndDate('');
      setSalaryDeductionAcknowledged(false);
      setReason('');
      clearSelectedFile();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      welcomeTitle="Apply for Leave"
      welcomeSubtitle="Submit a single-day or multi-day leave request, track semester Casual & Special Casual Leave balances, and coordinate class cover."
      navItems={navItems}
    >
      {(user?.isTeachingHod || user?.roles?.includes('HOD')) && (
        <div className="dash-action-notice" role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={16} aria-hidden="true" />
            <strong>Teaching HOD Routing:</strong> Leave applications you submit still require 100% peer class cover for your CSE classes, then route directly to the Principal for independent review (HOD self-approval is disabled).
          </span>
        </div>
      )}

      {submitBanner.text && (
        <div
          className={`dash-action-notice ${
            submitBanner.type === 'error'
              ? 'dash-action-notice--error'
              : 'dash-action-notice--success'
          }`}
          role={submitBanner.type === 'error' ? 'alert' : 'status'}
        >
          <span>{submitBanner.text}</span>
          <button
            type="button"
            className="dash-action-notice__close"
            onClick={() => setSubmitBanner({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="dash-panel" aria-labelledby="apply-leave-form-heading">
          <div className="dash-panel__header">
          <h2 id="apply-leave-form-heading" className="dash-panel__title">
            <FilePlus2 size={16} aria-hidden="true" />
            Faculty Leave Application Form
          </h2>
          <span className="dash-panel__sub">
            Fields marked * are mandatory · Duration counts inclusive calendar days
          </span>
        </div>

        <form
          className="dash-panel__body"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
          onSubmit={(e) => {
            e.preventDefault();
            handleCreate(true);
          }}
          noValidate
        >
          {/* Auto-populated Faculty Identity */}
          <div className="faculty-form-grid">
            <div className="faculty-field">
              <label htmlFor="fac-name" className="faculty-field__label">
                Faculty Name
              </label>
              <input
                id="fac-name"
                type="text"
                className="faculty-field__input"
                value={user?.name || ''}
                disabled
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="fac-empid" className="faculty-field__label">
                Employee ID
              </label>
              <input
                id="fac-empid"
                type="text"
                className="faculty-field__input"
                value={user?.employeeId || ''}
                disabled
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="fac-dept" className="faculty-field__label">
                Department
              </label>
              <input
                id="fac-dept"
                type="text"
                className="faculty-field__input"
                value={user?.department || ''}
                disabled
              />
            </div>
          </div>

          <div className="faculty-form-grid">
            <div className="faculty-field">
              <label htmlFor="leave-date" className="faculty-field__label">
                From Date *
              </label>
              <input
                id="leave-date"
                type="date"
                className="faculty-field__input"
                value={leaveDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setLeaveDate(nextStart);
                  if (!leaveEndDate || nextStart > leaveEndDate || leaveEndDate === leaveDate) {
                    setLeaveEndDate(nextStart);
                  }
                  setSalaryDeductionAcknowledged(false);
                  if (errors.leaveDate || errors.leaveEndDate) {
                    setErrors((prev) => ({ ...prev, leaveDate: '', leaveEndDate: '' }));
                  }
                }}
                aria-invalid={Boolean(errors.leaveDate)}
                required
              />
              {errors.leaveDate && (
                <span className="faculty-field__error" role="alert">
                  {errors.leaveDate}
                </span>
              )}
            </div>

            <div className="faculty-field">
              <label htmlFor="leave-end-date" className="faculty-field__label">
                To Date (Same as From Date for 1-day)
              </label>
              <input
                id="leave-end-date"
                type="date"
                className="faculty-field__input"
                value={effectiveEndDate}
                min={leaveDate || undefined}
                onChange={(e) => {
                  setLeaveEndDate(e.target.value);
                  setSalaryDeductionAcknowledged(false);
                  if (errors.leaveEndDate || errors.leaveDate) {
                    setErrors((prev) => ({ ...prev, leaveEndDate: '', leaveDate: '' }));
                  }
                }}
                aria-invalid={Boolean(errors.leaveEndDate)}
              />
              {errors.leaveEndDate && (
                <span className="faculty-field__error" role="alert">
                  {errors.leaveEndDate}
                </span>
              )}
            </div>

            <div className="faculty-field">
              <label htmlFor="leave-type" className="faculty-field__label">
                Leave Type *
              </label>
              <select
                id="leave-type"
                className="faculty-field__select"
                value={leaveType}
                onChange={(e) => {
                  setLeaveType(e.target.value);
                  setSalaryDeductionAcknowledged(false);
                  if (errors.leaveType || errors.salaryDeduction) {
                    setErrors((prev) => ({ ...prev, leaveType: '', salaryDeduction: '' }));
                  }
                }}
                aria-invalid={Boolean(errors.leaveType)}
                required
              >
                {LEAVE_CATEGORIES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              {errors.leaveType && (
                <span className="faculty-field__error" role="alert">
                  {errors.leaveType}
                </span>
              )}
            </div>

            {facultyTimetableSemesters.length > 1 && (
              <div className="faculty-field">
                <label htmlFor="timetable-semester" className="faculty-field__label">
                  Timetable Semester *
                </label>
                <select
                  id="timetable-semester"
                  className="faculty-field__select"
                  value={activeTimetableSemester || ''}
                  onChange={(e) => setSelectedTimetableSemester(e.target.value)}
                >
                  {facultyTimetableSemesters.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.75rem', color: 'var(--dash-muted)' }}>
                  Filters affected classes &amp; substitute checks to {activeTimetableSemester}.
                </span>
              </div>
            )}
          </div>

          {(leaveType === 'Casual Leave' || leaveType === 'Special Casual Leave') && (() => {
            const isCl = leaveType === 'Casual Leave';
            const code = isCl ? 'CL' : 'SCL';
            const summary = isCl ? clSummary : sclSummary;
            const overDays = isCl ? excessClDays : overSclQuotaDays;
            const remainingAfter = isCl ? remainingClAfterRequest : remainingSclAfterRequest;
            const panelTitle = isCl
              ? 'Semester Casual Leave (CL) Entitlement Summary'
              : 'Semester Special Casual Leave (SCL) Balance Summary';
            const workflowLabel =
              user?.isTeachingHod || user?.roles?.includes('HOD')
                ? 'HOD self-applications route directly to the Principal for final independent decision.'
                : 'Faculty → HOD Review → Principal Final Decision.';

            return (
              <div className="cl-entitlement-panel" aria-live="polite">
                <div className="cl-entitlement-panel__head">
                  <div className="cl-entitlement-panel__title">
                    <ShieldCheck size={16} color="#0d9488" aria-hidden="true" />
                    {panelTitle}
                  </div>
                  <span className="cl-entitlement-panel__sem">{activeSemester.label}</span>
                </div>

                <div className="cl-metric-strip">
                  <div className="cl-metric-item">
                    <span className="cl-metric-item__label">Total {code} Entitlement</span>
                    <span className="cl-metric-item__value">{summary.entitlementDays} days</span>
                  </div>
                  <div className="cl-metric-item">
                    <span className="cl-metric-item__label">{code} Already Used</span>
                    <span className="cl-metric-item__value">{summary.usedDays} days</span>
                  </div>
                  <div
                    className={`cl-metric-item ${
                      summary.remainingDays === 0 ? 'cl-metric-item--warn' : 'cl-metric-item--highlight'
                    }`}
                  >
                    <span className="cl-metric-item__label">{code} Remaining</span>
                    <span className="cl-metric-item__value">{summary.remainingDays} days</span>
                  </div>
                  <div className="cl-metric-item">
                    <span className="cl-metric-item__label">Requested Duration</span>
                    <span className="cl-metric-item__value">
                      {requestedDuration} day{requestedDuration === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className={`cl-metric-item ${overDays > 0 ? 'cl-metric-item--warn' : ''}`}>
                    <span className="cl-metric-item__label">Remaining After Request</span>
                    <span className="cl-metric-item__value">
                      {remainingAfter} day{remainingAfter === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: '0.76rem', color: 'var(--dash-muted)' }}>
                  Pending {code} applications in this semester ({summary.pendingDays} day(s) across{' '}
                  {summary.pendingCount} request(s)) do not reduce your remaining balance until final Principal approval.
                  {activeSemester.isOutsideConfiguredSemester
                    ? ' Selected date falls outside the official CSE-III-2026-27 semester (14 Dec 2026 – 14 May 2027) and will not deduct from CSE-III-2026-27 balance.'
                    : ` Official Semester ID: ${activeSemester.id} · ${activeSemester.department} (Sections ${activeSemester.sections.join(', ')}).`}
                </div>

                {isCl && excessClDays > 0 && (
                  <div className="cl-excess-box" role="alert">
                    <div className="cl-excess-box__title">
                      <AlertTriangle size={16} aria-hidden="true" />
                      Casual Leave Entitlement Exceeded by {excessClDays} Day{excessClDays === 1 ? '' : 's'}
                    </div>
                    <div className="cl-excess-box__text">
                      <strong>CL Entitlement:</strong> {clSummary.entitlementDays} days ·{' '}
                      <strong>CL Used:</strong> {clSummary.usedDays} days ·{' '}
                      <strong>CL Remaining:</strong> {clSummary.remainingDays} day(s) ·{' '}
                      <strong>Requested Leave:</strong> {requestedDuration} day(s) ·{' '}
                      <strong>Covered by Paid CL:</strong> {coveredClDays} day(s) ·{' '}
                      <strong>Excess (Loss of Pay / Salary Deduction):</strong> {excessClDays} day(s).
                      <br />
                      The excess {excessClDays} day(s) cannot be treated as available paid CL and remains subject to institutional HOD &amp; Principal approval.
                    </div>

                    <label className="cl-excess-ack">
                      <input
                        type="checkbox"
                        checked={salaryDeductionAcknowledged}
                        onChange={(e) => {
                          setSalaryDeductionAcknowledged(e.target.checked);
                          if (errors.salaryDeduction) {
                            setErrors((prev) => ({ ...prev, salaryDeduction: '' }));
                          }
                        }}
                      />
                      <span>
                        I understand that the requested leave exceeds my available Casual Leave balance and I agree to salary deduction for the excess days.
                      </span>
                    </label>

                    {errors.salaryDeduction && (
                      <span className="faculty-field__error" role="alert">
                        {errors.salaryDeduction}
                      </span>
                    )}
                  </div>
                )}

                {!isCl && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--dash-text)', lineHeight: 1.55 }}>
                    <strong>Zero CL Deduction:</strong> Special Casual Leave days (
                    {requestedDuration || 0} calendar day{requestedDuration === 1 ? '' : 's'}) do{' '}
                    <strong>not</strong> deduct from your {clSummary.entitlementDays}-day Casual Leave balance ({clSummary.remainingDays}{' '}
                    of {clSummary.entitlementDays} CL days remaining). Tracked against your {sclSummary.entitlementDays}-day semester SCL allowance ({workflowLabel}).
                    {overSclQuotaDays > 0 && (
                      <div className="dash-action-notice" style={{ marginTop: '8px' }}>
                        <span>
                          <strong>Tracking Note:</strong> This request exceeds your {sclSummary.entitlementDays}-day Special Casual Leave balance by{' '}
                          {overSclQuotaDays} day{overSclQuotaDays === 1 ? '' : 's'} (display &amp; audit tracking only — no block or salary deduction applies).
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {leaveType === 'Leave with Salary Deduction' && (
            <div className="cl-excess-box" role="region" aria-label="Salary Deduction Acknowledgement">
              <div className="cl-excess-box__title">
                <AlertTriangle size={16} aria-hidden="true" />
                Leave with Salary Deduction ({requestedDuration || 0} Calendar Day
                {requestedDuration === 1 ? '' : 's'})
              </div>
              <div className="cl-excess-box__text">
                <strong>No CL Entitlement Deduction:</strong> Days requested under Leave with Salary
                Deduction do <strong>not</strong> reduce your 6-day Casual Leave balance ({clSummary.remainingDays}{' '}
                days remaining). No payroll or rupee calculation is computed in this portal.
                <br />
                <strong>Approval Workflow:</strong>{' '}
                {user?.isTeachingHod || user?.roles?.includes('HOD')
                  ? 'HOD self-applications route to Principal for final independent decision.'
                  : 'Faculty → HOD Review → Principal Final Decision.'}
              </div>

              <label className="cl-excess-ack">
                <input
                  type="checkbox"
                  checked={salaryDeductionAcknowledged}
                  onChange={(e) => {
                    setSalaryDeductionAcknowledged(e.target.checked);
                    if (errors.salaryDeduction) {
                      setErrors((prev) => ({ ...prev, salaryDeduction: '' }));
                    }
                  }}
                />
                <span>
                  I understand and acknowledge that the requested Leave with Salary Deduction will
                  involve salary deduction for the approved leave duration.
                </span>
              </label>

              {errors.salaryDeduction && (
                <span className="faculty-field__error" role="alert">
                  {errors.salaryDeduction}
                </span>
              )}
            </div>
          )}

          <div className="faculty-field">
            <label htmlFor="leave-reason" className="faculty-field__label">
              Reason for Leave *
            </label>
            <textarea
              id="leave-reason"
              rows={3}
              className="faculty-field__textarea"
              placeholder="State the academic, medical, or personal reason for leave..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errors.reason) setErrors((prev) => ({ ...prev, reason: '' }));
              }}
              aria-invalid={Boolean(errors.reason)}
              required
            />
            {errors.reason && (
              <span className="faculty-field__error" role="alert">
                {errors.reason}
              </span>
            )}
          </div>

          {/* Supporting Document (Frontend Demo Only) */}
          <div className="faculty-field">
            <label htmlFor="supporting-doc" className="faculty-field__label">
              Supporting Document (Optional — PDF, JPG, PNG)
            </label>
            <div
              style={{
                border: '1px dashed var(--dash-border)',
                borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
                padding: 'var(--space-2)',
                backgroundColor: 'var(--dash-surface-alt)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-1)',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
                <label
                  htmlFor="supporting-doc"
                  className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                >
                  <UploadCloud size={15} aria-hidden="true" />
                  Choose File
                </label>
                <input
                  ref={fileInputRef}
                  id="supporting-doc"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
                <span style={{ fontSize: '0.82rem', color: 'var(--dash-muted)' }}>
                  {selectedFile
                    ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                    : 'No file selected'}
                </span>
                {selectedFile && (
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                  >
                    <X size={13} aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>

              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Supporting document preview"
                  style={{
                    maxWidth: '220px',
                    maxHeight: '140px',
                    objectFit: 'contain',
                    borderRadius: 'var(--radius-xs)', cornerShape: 'var(--corner-curve)',
                    border: '1px solid var(--dash-border)',
                    backgroundColor: 'var(--dash-surface)',
                  }}
                />
              )}

              {selectedFile && !previewUrl && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 'var(--space-1)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: 'var(--dash-link)',
                  }}
                >
                  <FileCheck2 size={15} aria-hidden="true" />
                  PDF selected: {selectedFile.name}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 'var(--space-1)',
                  fontSize: '0.75rem',
                  color: 'var(--dash-link)',
                  lineHeight: 1.45,
                }}
              >
                <Info size={13} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                <span>
                  Frontend demonstration only: files are previewed locally and are not uploaded or persisted.
                </span>
              </div>
            </div>
            {errors.supportingDoc && (
              <span className="faculty-field__error" role="alert">
                {errors.supportingDoc}
              </span>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 'var(--space-1)',
              paddingTop: 'var(--space-2)',
              borderTop: '1px solid var(--dash-border)',
            }}
          >
            <button
              type="button"
              className="dash-action-btn dash-action-btn--outline"
              onClick={() => navigate('/faculty/dashboard')}
            >
              Cancel
            </button>
            <button
              type="button"
              className="dash-action-btn dash-action-btn--navy"
              disabled={submitting}
              onClick={() => handleCreate(false)}
            >
              <Save size={15} aria-hidden="true" />
              Save as Draft
            </button>
            <button type="submit" className="dash-action-btn dash-action-btn--teal" disabled={submitting}>
              Continue to Class Cover Arrangement
            </button>
          </div>
        </form>
      </section>

      {leaveDate && (
        <section className="dash-panel" aria-labelledby="affected-timetable-preview">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="affected-timetable-preview" className="dash-panel__title">
              <Calendar size={16} aria-hidden="true" />
              Affected Classes Preview for {leaveDate}
              {effectiveEndDate && effectiveEndDate !== leaveDate ? ` to ${effectiveEndDate}` : ''}
            </h2>
            <span className="dash-panel__sub">
              {affectedClasses.length} scheduled class(es) across {requestedDuration} calendar day(s)
              {activeTimetableSemester ? ` · ${activeTimetableSemester}` : ''}
            </span>
          </div>
          {affectedClasses.length > 0 ? (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Period</th>
                    <th scope="col">Time</th>
                    <th scope="col">Class / Section</th>
                    <th scope="col">Subject</th>
                  </tr>
                </thead>
                <tbody>
                  {affectedClasses.map((slot) => (
                    <tr key={slot.id}>
                      <td>{slot.date || leaveDate}</td>
                      <td className="dash-table__strong">Period {slot.period}</td>
                      <td>
                        {slot.startTime}–{slot.endTime}
                      </td>
                      <td>{slot.className}</td>
                      <td>{slot.subject}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="faculty-empty">
              No scheduled timetable classes fall within the selected date(s).
            </div>
          )}
        </section>
      )}
    </DashboardShell>
  );
}
