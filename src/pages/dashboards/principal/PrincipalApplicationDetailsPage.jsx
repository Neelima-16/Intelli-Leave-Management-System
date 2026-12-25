import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Info,
  RotateCcw,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { AttachmentLink } from '../../../components/common/AttachmentLink';
import { ClEntitlementSummaryPanel } from '../../../components/dashboard/ClEntitlementSummaryPanel';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  formatDateTime,
  getApplicationDurationDays,
  getApprovalStageLabel,
  getLeaveCategoryBadgeTone,
  getStatusTone,
  isPendingPrincipalQueueStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalApplicationDetailsPage() {
  const { appId } = useParams();
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    notifications,
    approvalHistory,
    verifyApplicationCoverIntegrity,
    principalReviewApplication,
  } = useLeaveManagement();

  const [remarks, setRemarks] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const app = leaveApplications.find((a) => a.id === appId) || null;
  const applicantRecord = app
    ? facultyDirectory.find((f) => f.employeeId === app.facultyId)
    : null;

  const pendingFinalCount = leaveApplications.filter(
    (a) =>
      a.approvalStatus === 'Forwarded to Principal' ||
      a.approvalStatus === 'Awaiting Independent Review'
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  const integrity = useMemo(
    () => (app ? verifyApplicationCoverIntegrity(app.id) : null),
    [app, verifyApplicationCoverIntegrity]
  );

  const appHistory = useMemo(
    () =>
      app
        ? approvalHistory
            .filter((h) => h.leaveApplicationId === app.id)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        : [],
    [app, approvalHistory]
  );

  if (!app || app.approvalStatus === 'Draft') {
    return (
      <DashboardShell
        welcomeTitle="Application Not Found"
        welcomeSubtitle="The requested leave application is unavailable or has not been submitted."
        navItems={navItems}
      >
        <section className="dash-panel">
          <div className="faculty-empty">
            <Link to="/principal/pending-approvals" className="dash-action-btn dash-action-btn--navy">
              <ArrowLeft size={15} aria-hidden="true" />
              Back to Pending Final Approvals
            </Link>
          </div>
        </section>
      </DashboardShell>
    );
  }

  const canPrincipalDecide = isPendingPrincipalQueueStatus(app.approvalStatus);

  const handleDecision = async (decision) => {
    setFeedback({ type: '', text: '' });
    const res = await principalReviewApplication({
      leaveApplicationId: app.id,
      principalUser: user,
      decision,
      remarks,
    });

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.message });
      return;
    }

    setRemarks('');
    setFeedback({
      type: 'success',
      text:
        decision === 'Approved by Principal'
          ? `Final institutional approval granted for ${app.id}. Faculty and HOD have been notified.`
          : decision === 'Returned for Modification'
          ? `Application ${app.id} returned to ${app.facultyName} for modification.`
          : `Application ${app.id} rejected by Principal. Faculty and HOD have been notified.`,
    });
  };

  return (
    <DashboardShell
      welcomeTitle={`Executive Review — ${app.id}`}
      welcomeSubtitle="Inspect complete faculty details, class-cover confirmations, and HOD recommendations before issuing final institutional approval."
      navItems={navItems}
    >
      <div style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
        <Link
          to="/principal/pending-approvals"
          className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Pending Final Approvals
        </Link>
        <Link
          to="/principal/all-applications"
          className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
        >
          All Leave Applications
        </Link>
      </div>

      {feedback.text && (
        <div
          className={`dash-action-notice ${
            feedback.type === 'error'
              ? 'dash-action-notice--error'
              : 'dash-action-notice--success'
          }`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className="dash-action-notice__close"
            onClick={() => setFeedback({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Faculty Information & Leave Information */}
      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="pri-fac-info">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-fac-info" className="dash-panel__title">
              <User size={16} aria-hidden="true" />
              Faculty Information
            </h2>
            <span className="dash-panel__sub">{app.facultyId}</span>
          </div>
          <div className="dash-panel__body">
            <ul className="dash-list">
              <li className="dash-list__item">
                <span className="dash-list__meta">Name</span>
                <span className="dash-list__title">{app.facultyName}</span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Employee ID</span>
                <span className="dash-list__title">{app.facultyId}</span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Department</span>
                <span className="dash-list__title">{app.department}</span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Designation</span>
                <span className="dash-list__title">
                  {applicantRecord?.designation || 'Faculty Member'}
                </span>
              </li>
            </ul>
          </div>
        </section>

        <section className="dash-panel" aria-labelledby="pri-leave-info">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-leave-info" className="dash-panel__title">
              <FileText size={16} aria-hidden="true" />
              Leave Information
            </h2>
            <span className={`dash-status-pill dash-status-pill--${getStatusTone(app.approvalStatus)}`}>
              {app.approvalStatus}
            </span>
          </div>
          <div className="dash-panel__body">
            <ul className="dash-list">
              <li className="dash-list__item">
                <span className="dash-list__meta">Application ID</span>
                <span className="dash-list__title">{app.id}</span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Leave Date &amp; Duration</span>
                <span className="dash-list__title">
                  {app.leaveDate}
                  {app.leaveEndDate && app.leaveEndDate !== app.leaveDate
                    ? ` to ${app.leaveEndDate}`
                    : ''}{' '}
                  ({getApplicationDurationDays(app)} day(s))
                </span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Leave Category</span>
                <span
                  className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                    app.leaveType
                  )}`}
                >
                  {app.leaveType}
                </span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Approval Stage</span>
                <span className="dash-list__title" style={{ textAlign: 'right' }}>
                  {getApprovalStageLabel(app)}
                </span>
              </li>
              {(app.leaveType === 'Leave with Salary Deduction' ||
                app.salaryDeductionAcknowledged ||
                app.clEntitlementSnapshot?.salaryDeductionAcknowledged) && (
                <li className="dash-list__item">
                  <span className="dash-list__meta">Salary Deduction Ack</span>
                  <span className="dash-list__title" style={{ color: 'var(--dash-rose-text)' }}>
                    {app.salaryDeductionAcknowledged ||
                    app.clEntitlementSnapshot?.salaryDeductionAcknowledged
                      ? 'Confirmed by Faculty'
                      : 'Pending'}
                  </span>
                </li>
              )}
              <li className="dash-list__item">
                <span className="dash-list__meta">Reason</span>
                <span className="dash-list__title" style={{ textAlign: 'right' }}>
                  {app.reason}
                </span>
              </li>
              <li className="dash-list__item">
                <span className="dash-list__meta">Supporting Document</span>
                <span className="dash-list__title">
                  <AttachmentLink app={app} emptyText="Not Attached" />
                </span>
              </li>
            </ul>
          </div>
        </section>
      </div>

      {/* Casual Leave Entitlement & Balance Visibility */}
      <ClEntitlementSummaryPanel app={app} leaveApplications={leaveApplications} />

      {/* Class-Cover Information */}
      <section className="dash-panel" aria-labelledby="pri-cover-info">
        <div className="dash-panel__header">
          <h2 id="pri-cover-info" className="dash-panel__title">
            <CalendarCheck2 size={16} aria-hidden="true" />
            Class-Cover Arrangements ({integrity?.slotChecks.length || 0} Affected Classes)
          </h2>
          <span
            className={`dash-status-pill dash-status-pill--${
              integrity?.isValid ? 'approved' : 'rejected'
            }`}
          >
            {integrity?.isValid ? 'All Covers Verified' : 'Cover Verification Incomplete'}
          </span>
        </div>

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Class / Section</th>
                <th scope="col">Subject</th>
                <th scope="col">Period</th>
                <th scope="col">Time</th>
                <th scope="col">Assigned Substitute</th>
                <th scope="col">Cover Acceptance Status</th>
              </tr>
            </thead>
            <tbody>
              {integrity?.slotChecks.map((slot) => (
                <tr key={slot.id}>
                  <td className="dash-table__strong">{slot.className}</td>
                  <td>{slot.subject}</td>
                  <td>
                    {slot.date ? `${slot.date} · ` : ''}Period {slot.period}
                  </td>
                  <td>
                    {slot.startTime}–{slot.endTime}
                  </td>
                  <td>
                    {slot.assignment
                      ? `${slot.assignment.substituteName} (${slot.assignment.substituteId})`
                      : 'Unassigned'}
                  </td>
                  <td>
                    <span
                      className={`dash-status-pill dash-status-pill--${getStatusTone(
                        slot.coverStatus
                      )}`}
                    >
                      {slot.coverStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* HOD Review Summary */}
      <section className="dash-panel" aria-labelledby="pri-hod-review">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="pri-hod-review" className="dash-panel__title">
            <ClipboardCheck size={16} aria-hidden="true" />
            HOD Departmental Review
          </h2>
          <span className="dash-panel__sub">
            {app.hodActionAt ? formatDateTime(app.hodActionAt) : 'Not yet reviewed by HOD'}
          </span>
        </div>
        <div className="dash-panel__body">
          <div className="faculty-form-grid">
            <div className="dash-kpi-card">
              <div className="dash-kpi-card__label">HOD Review Routing</div>
              <div className="dash-kpi-card__value" style={{ fontSize: '1.05rem' }}>
                {app.requiresIndependentReview
                  ? 'Bypassed (HOD Self-Application)'
                  : app.hodActionBy || 'Pending HOD Review'}
              </div>
            </div>
            <div className="dash-kpi-card dash-kpi-card--teal">
              <div className="dash-kpi-card__label">HOD Decision</div>
              <div className="dash-kpi-card__value" style={{ fontSize: '1.05rem' }}>
                {app.requiresIndependentReview
                  ? 'Blocked (Self-Application)'
                  : app.hodActionBy
                  ? app.approvalStatus === 'Returned for Modification'
                    ? app.returnedByRole === 'Principal'
                      ? 'Forwarded to Principal'
                      : 'Returned for Modification'
                    : app.approvalStatus === 'Rejected'
                    ? 'Rejected by HOD'
                    : 'Approved & Forwarded to Principal'
                  : 'Awaiting HOD Review'}
              </div>
            </div>
            <div className="dash-kpi-card dash-kpi-card--sky">
              <div className="dash-kpi-card__label">HOD Remarks</div>
              <div className="dash-kpi-card__value" style={{ fontSize: '0.94rem' }}>
                {app.hodRemarks || 'No remarks recorded'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Principal Final Decision Panel */}
      <section className="dash-panel" aria-labelledby="pri-final-decision">
        <div className="dash-panel__header">
          <h2 id="pri-final-decision" className="dash-panel__title">
            <ShieldCheck size={16} aria-hidden="true" />
            Principal Final Approval Decision
          </h2>
          <span className="dash-panel__sub">{app.approvalStatus}</span>
        </div>

        <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {canPrincipalDecide ? (
            <>
              <div className="faculty-field">
                <label htmlFor="principal-remarks" className="faculty-field__label">
                  Principal Remarks (Optional for Approval · Mandatory for Return or Rejection)
                </label>
                <textarea
                  id="principal-remarks"
                  rows={3}
                  className="faculty-field__textarea"
                  placeholder="Enter final sanction notes, requested modifications, or rejection reason..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)' }}>
                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--emerald"
                  disabled={!integrity?.isValid}
                  onClick={() => handleDecision('Approved by Principal')}
                >
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Approve Leave
                </button>

                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--amber"
                  onClick={() => handleDecision('Returned for Modification')}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Return for Modification
                </button>

                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--danger"
                  onClick={() => handleDecision('Rejected by Principal')}
                >
                  <XCircle size={15} aria-hidden="true" />
                  Reject Leave
                </button>
              </div>
            </>
          ) : (
            <div className="dash-action-notice">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Info size={16} aria-hidden="true" />
                {app.approvalStatus === 'Approved by Principal' ||
                app.approvalStatus === 'Approved' ||
                app.approvalStatus === 'Rejected by Principal'
                  ? `Final decision already recorded (${app.approvalStatus}) by ${
                      app.principalActionBy || 'Principal'
                    }${app.principalRemarks ? ` — "${app.principalRemarks}"` : ''}.`
                  : `Actions locked: Principal can only act on applications forwarded by the HOD or flagged for independent review (current status: ${app.approvalStatus}).`}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Complete Approval Timeline */}
      <section className="dash-panel" aria-labelledby="pri-timeline">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="pri-timeline" className="dash-panel__title">
            <History size={16} aria-hidden="true" />
            Complete Approval Timeline
          </h2>
          <span className="dash-panel__sub">{appHistory.length} chronological events</span>
        </div>
        <ul className="dash-list">
          {appHistory.map((item) => (
            <li key={item.id} className="dash-list__item">
              <div>
                <div className="dash-list__title">{item.action}</div>
                <div className="dash-list__meta">
                  By {item.actor} ({item.actorRole}) · {item.remarks}
                </div>
              </div>
              <span className="dash-list__time">{formatDateTime(item.timestamp)}</span>
            </li>
          ))}
        </ul>
      </section>
    </DashboardShell>
  );
}
