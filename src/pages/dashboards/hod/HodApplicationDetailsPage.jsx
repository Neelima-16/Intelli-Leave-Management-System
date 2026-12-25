import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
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
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  formatDateTime,
  getApplicationDurationDays,
  getApprovalStageLabel,
  getLeaveCategoryBadgeTone,
  getStatusTone,
  isPendingHodQueueStatus,
} from '../../../utils/leaveHelpers';

export function HodApplicationDetailsPage() {
  const { appId } = useParams();
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    notifications,
    approvalHistory,
    verifyApplicationCoverIntegrity,
    hodReviewApplication,
    isSelfLeaveApplication,
  } = useLeaveManagement();

  const [remarks, setRemarks] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const app = leaveApplications.find((a) => a.id === appId) || null;
  const applicantRecord = app
    ? facultyDirectory.find((f) => f.employeeId === app.facultyId)
    : null;

  const pendingApprovalsCount = leaveApplications.filter(
    (a) =>
      a.department === user?.department && isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildHodNavItems({ pendingApprovalsCount, unreadNotifications });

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

  if (!app || app.department !== user?.department) {
    return (
      <DashboardShell
        welcomeTitle="Application Not Accessible"
        welcomeSubtitle="The requested leave application was not found in your assigned department."
        navItems={navItems}
      >
        <section className="dash-panel">
          <div className="faculty-empty">
            <p style={{ marginBottom: 'var(--space-2)' }}>
              You can only inspect leave applications belonging to{' '}
              <strong>{user?.department}</strong>.
            </p>
            <Link to="/hod/leave-requests" className="dash-action-btn dash-action-btn--navy">
              <ArrowLeft size={15} aria-hidden="true" />
              Back to Department Leave Requests
            </Link>
          </div>
        </section>
      </DashboardShell>
    );
  }

  const isSelfApplication = isSelfLeaveApplication(app, user);
  const isPendingReview =
    app.approvalStatus === 'Awaiting HOD Approval' ||
    app.approvalStatus === 'Awaiting Independent Review';

  const handleAction = async (decision) => {
    setFeedback({ type: '', text: '' });
    const res = await hodReviewApplication({
      leaveApplicationId: app.id,
      hodUser: user,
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
        res.status === 'Forwarded to Principal'
          ? `Application ${app.id} approved by HOD and forwarded to Principal.`
          : res.status === 'Returned for Modification'
          ? `Application ${app.id} returned to ${app.facultyName} for modification.`
          : `Application ${app.id} has been rejected and recorded in history.`,
    });
  };

  return (
    <DashboardShell
      welcomeTitle={`Application Details — ${app.id}`}
      welcomeSubtitle={`Inspect faculty request details, verify every affected class-cover assignment, and take departmental action.`}
      navItems={navItems}
    >
      <div>
        <Link
          to="/hod/leave-requests"
          className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Department Leave Requests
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

      {/* Faculty & Leave Information */}
      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="hod-fac-info">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="hod-fac-info" className="dash-panel__title">
              <User size={16} aria-hidden="true" />
              Faculty Information
            </h2>
            <span className="dash-panel__sub">{app.facultyId}</span>
          </div>
          <div className="dash-panel__body">
            <ul className="dash-list">
              <li className="dash-list__item">
                <span className="dash-list__meta">Faculty Name</span>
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

        <section className="dash-panel" aria-labelledby="hod-leave-info">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="hod-leave-info" className="dash-panel__title">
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
              <li className="dash-list__item">
                <span className="dash-list__meta">Submission Date</span>
                <span className="dash-list__title">
                  {formatDateTime(app.submittedAt || app.applicationDate)}
                </span>
              </li>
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

      {/* Class-Cover Information & Visual Verification Indicator */}
      <section className="dash-panel" aria-labelledby="hod-cover-details">
        <div className="dash-panel__header">
          <h2 id="hod-cover-details" className="dash-panel__title">
            <CalendarCheck2 size={16} aria-hidden="true" />
            Class-Cover Information ({integrity?.slotChecks.length || 0} Affected Classes)
          </h2>
          <span
            className={`dash-status-pill dash-status-pill--${
              integrity?.isValid ? 'approved' : 'rejected'
            }`}
          >
            {integrity?.isValid ? 'Cover Verified · Valid' : 'Cover Incomplete / Invalid'}
          </span>
        </div>

        <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div
            className={`dash-action-notice ${
              integrity?.isValid ? 'dash-action-notice--success' : 'dash-action-notice--error'
            }`}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}>
              {integrity?.isValid ? (
                <>
                  <CheckCircle2 size={17} aria-hidden="true" />
                  All affected classes have accepted same-department substitutes with zero timetable
                  or double-booking conflicts.
                </>
              ) : (
                <>
                  <AlertTriangle size={17} aria-hidden="true" />
                  Cover Verification Failed: {integrity?.issues.join(' | ')}
                </>
              )}
            </span>
          </div>

          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Class / Section</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Day</th>
                  <th scope="col">Period</th>
                  <th scope="col">Start Time</th>
                  <th scope="col">End Time</th>
                  <th scope="col">Assigned Substitute Faculty</th>
                  <th scope="col">Cover Acceptance Status</th>
                </tr>
              </thead>
              <tbody>
                {integrity?.slotChecks.map((slot) => (
                  <tr key={slot.id}>
                    <td className="dash-table__strong">{slot.className}</td>
                    <td>{slot.subject}</td>
                    <td>
                      {slot.dayName}
                      {slot.date ? ` (${slot.date})` : ''}
                    </td>
                    <td>Period {slot.period}</td>
                    <td>{slot.startTime}</td>
                    <td>{slot.endTime}</td>
                    <td>
                      {slot.assignment ? (
                        <span>
                          <strong>{slot.assignment.substituteName}</strong> ({slot.assignment.substituteId})
                        </span>
                      ) : (
                        <span style={{ color: 'var(--dash-rose-text)', fontWeight: 600 }}>Not Assigned</span>
                      )}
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
        </div>
      </section>

      {/* HOD Approval Actions */}
      <section className="dash-panel" aria-labelledby="hod-actions-heading">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="hod-actions-heading" className="dash-panel__title">
            <ShieldCheck size={16} aria-hidden="true" />
            HOD Departmental Review Actions
          </h2>
          <span className="dash-panel__sub">
            Only the Principal provides final institutional approval
          </span>
        </div>

        <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-1)',
              fontSize: '0.82rem',
              color: 'var(--dash-link)',
              fontWeight: 600,
            }}
          >
            <Info size={15} aria-hidden="true" />
            {isSelfApplication
              ? 'Self-approval restriction active: HOD applications (including SCL) are reviewed exclusively by the Principal.'
              : 'HOD approval forwards Casual Leave, Special Casual Leave, and Leave with Salary Deduction to the Principal Office for final sanction.'}
          </div>

          {isSelfApplication && (
            <div className="dash-action-notice dash-action-notice--error" role="alert">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}>
                <AlertTriangle size={16} aria-hidden="true" />
                <strong>Self-Approval Restriction:</strong> You ({user?.name}, ID: {user?.employeeId})
                are the applicant for this leave request. Your HOD account cannot approve, return,
                or reject your own application. It has been recorded for independent review by the
                Principal.
              </span>
            </div>
          )}

          {isPendingReview ? (
            <>
              <div className="faculty-field">
                <label htmlFor="hod-review-remarks" className="faculty-field__label">
                  HOD Remarks / Comments (Required for Return for Modification or Rejection)
                </label>
                <textarea
                  id="hod-review-remarks"
                  rows={3}
                  className="faculty-field__textarea"
                  placeholder={
                    isSelfApplication
                      ? 'Self-review disabled: this application requires independent Principal decision.'
                      : 'Enter verification notes, requested modifications, or rejection reason...'
                  }
                  value={remarks}
                  disabled={isSelfApplication}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)' }}>
                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--emerald"
                  disabled={isSelfApplication || !integrity?.isValid}
                  onClick={() => handleAction('Forwarded to Principal')}
                >
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Approve and Forward to Principal
                </button>

                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--amber"
                  disabled={isSelfApplication}
                  onClick={() => handleAction('Returned for Modification')}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Return for Modification
                </button>

                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--danger"
                  disabled={isSelfApplication}
                  onClick={() => handleAction('Rejected')}
                >
                  <XCircle size={15} aria-hidden="true" />
                  Reject
                </button>
              </div>
            </>
          ) : (
            <div style={{ fontSize: '0.9rem', color: 'var(--dash-text)' }}>
              Current Status: <strong>{app.approvalStatus}</strong>
              {app.hodRemarks ? ` · HOD Remarks: "${app.hodRemarks}"` : ''}
            </div>
          )}
        </div>
      </section>

      {/* Approval History */}
      <section className="dash-panel" aria-labelledby="hod-app-history">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="hod-app-history" className="dash-panel__title">
            <History size={16} aria-hidden="true" />
            Approval &amp; Audit History
          </h2>
          <span className="dash-panel__sub">{appHistory.length} events</span>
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
