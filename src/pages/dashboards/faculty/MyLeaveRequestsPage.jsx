import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Calendar, Eye, FilePlus2, FileText, History, XCircle } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { AttachmentLink } from '../../../components/common/AttachmentLink';
import { Modal } from '../../../components/common/Modal';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  getApplicationDurationDays,
  getApprovalStageLabel,
  getLeaveCategoryBadgeTone,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isRejectedStatus,
  resolveSemesterForDate,
} from '../../../utils/leaveHelpers';

export function MyLeaveRequestsPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    coverRequests,
    notifications,
    approvalHistory,
    getLeaveCoverProgress,
    withdrawLeaveApplication,
  } = useLeaveManagement();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAppId = searchParams.get('appId');

  const myApps = useMemo(
    () => leaveApplications.filter((a) => a.facultyId === user?.employeeId),
    [leaveApplications, user?.employeeId]
  );

  const [modalAppId, setModalAppId] = useState(() => requestedAppId || null);
  const [pendingWithdrawApp, setPendingWithdrawApp] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });

  useEffect(() => {
    if (requestedAppId) {
      setModalAppId(requestedAppId);
    }
  }, [requestedAppId]);

  const confirmWithdrawOrCancel = async () => {
    if (!pendingWithdrawApp) return;
    const targetApp = pendingWithdrawApp;
    setPendingWithdrawApp(null);

    const res = await withdrawLeaveApplication({
      leaveApplicationId: targetApp.id,
      actorUser: user,
    });

    if (!res.ok) {
      setBanner({ type: 'error', text: res.message });
    } else {
      setBanner({
        type: 'success',
        text: isApprovedStatus(targetApp.approvalStatus)
          ? `Approved leave ${targetApp.id} cancelled. ${
              targetApp.leaveType === 'Special Casual Leave'
                ? 'Special Casual Leave balance recalculated'
                : 'Casual Leave balance recalculated'
            } and cover assignments released.`
          : `Application ${targetApp.id} withdrawn cleanly (${res.status}).`,
      });
    }
  };

  const activeApp = useMemo(
    () => (modalAppId ? myApps.find((a) => a.id === modalAppId) || null : null),
    [myApps, modalAppId]
  );

  const handleOpenDetails = (appId) => {
    setModalAppId(appId);
  };

  const handleCloseDetails = () => {
    setModalAppId(null);
    if (searchParams.get('appId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('appId');
      setSearchParams(next, { replace: true });
    }
  };

  const activeProgress = useMemo(
    () => (activeApp ? getLeaveCoverProgress(activeApp.id) : null),
    [activeApp, getLeaveCoverProgress]
  );

  const activeHistory = useMemo(
    () =>
      activeApp
        ? approvalHistory.filter((h) => h.leaveApplicationId === activeApp.id)
        : [],
    [activeApp, approvalHistory]
  );

  const pendingIncomingCount = coverRequests.filter(
    (cr) => cr.substituteId === user?.employeeId && cr.status === 'Pending'
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildFacultyNavItems({ pendingIncomingCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="My Leave Requests"
      welcomeSubtitle="Inspect your leave applications, verify substitute assignments, and track chronological approval progress."
      navItems={navItems}
    primaryAction={{
        label: 'Apply for Leave',
        to: '/faculty/apply-leave',
        icon: <FilePlus2 size={16} aria-hidden="true" />,
      }}
    >
      {banner.text && (
        <div
          className={`dash-action-notice ${
            banner.type === 'error'
              ? 'dash-action-notice--error'
              : 'dash-action-notice--success'
          }`}
          role={banner.type === 'error' ? 'alert' : 'status'}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className="dash-action-notice__close"
            onClick={() => setBanner({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="dash-panel" aria-labelledby="my-requests-table">
        <div className="dash-panel__header">
          <h2 id="my-requests-table" className="dash-panel__title">
            <FileText size={16} aria-hidden="true" />
            Submitted &amp; Draft Leave Applications ({myApps.length})
          </h2>
          <span className="dash-panel__sub">
            Click Show Details on any row to inspect cover &amp; timeline
          </span>
        </div>

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Leave Date</th>
                <th scope="col">Leave Type</th>
                <th scope="col">Application Date</th>
                <th scope="col">Class-Cover Status</th>
                <th scope="col">Approval Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {myApps.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="faculty-empty">
                      No leave applications submitted yet. Click Apply for Leave to create a request.
                    </div>
                  </td>
                </tr>
              ) : (
                myApps.map((app, idx) => {
                  const prog = getLeaveCoverProgress(app.id);
                  const coverText = `${prog.accepted}/${prog.total} Covered`;
                  const isSelected = activeApp?.id === app.id;
                  return (
                    <tr
                      key={`${app.id}-${idx}`}
                      className={isSelected ? 'dash-table__row--active' : undefined}
                    >
                      <td className="dash-table__strong">{app.id}</td>
                      <td>
                        {app.leaveDate}
                        {app.leaveEndDate && app.leaveEndDate !== app.leaveDate
                          ? ` to ${app.leaveEndDate}`
                          : ''}
                        <div style={{ fontSize: '0.73rem', color: 'var(--dash-subtle-text)' }}>
                          {getApplicationDurationDays(app)} day(s) ·{' '}
                          {app.semesterLabel || resolveSemesterForDate(app.leaveDate).label}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                            app.leaveType
                          )}`}
                        >
                          {app.leaveType}
                        </span>
                        {app.clEntitlementSnapshot?.excessSalaryDeductionDays > 0 && (
                          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--dash-rose-text)', marginTop: 0 }}>
                            {app.clEntitlementSnapshot.coveredClDays}d CL +{' '}
                            {app.clEntitlementSnapshot.excessSalaryDeductionDays}d Excess
                          </div>
                        )}
                        {app.leaveType === 'Leave with Salary Deduction' &&
                          app.salaryDeductionAcknowledged && (
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--dash-rose-text)', marginTop: 0 }}>
                              Salary Deduction Acknowledged
                            </div>
                          )}
                      </td>
                      <td>{new Date(app.applicationDate).toLocaleDateString('en-IN')}</td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${
                            prog.isComplete ? 'approved' : 'pending'
                          }`}
                        >
                          {coverText}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${getStatusTone(
                            app.approvalStatus
                          )}`}
                        >
                          {app.approvalStatus}
                        </span>
                        <div style={{ fontSize: '0.72rem', color: 'var(--dash-muted)', marginTop: 0 }}>
                          {getApprovalStageLabel(app)}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className={`dash-action-btn dash-action-btn--sm ${
                              isSelected ? 'dash-action-btn--navy' : 'dash-action-btn--outline'
                            }`}
                            onClick={() => handleOpenDetails(app.id)}
                          >
                            <Eye size={13} aria-hidden="true" />
                            Show Details
                          </button>
                          {(app.approvalStatus === 'Draft' ||
                            app.approvalStatus === 'Returned for Modification') && (
                            <Link
                              to={`/faculty/class-cover?appId=${app.id}`}
                              className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                            >
                              {app.approvalStatus === 'Returned for Modification'
                                ? 'Edit & Resubmit'
                                : 'Manage Cover'}
                            </Link>
                          )}
                          {!isRejectedStatus(app.approvalStatus) &&
                            !isCancelledOrWithdrawnStatus(app.approvalStatus) && (
                              <button
                                type="button"
                                className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                                onClick={() => setPendingWithdrawApp(app)}
                              >
                                <XCircle size={13} aria-hidden="true" />
                                {isApprovedStatus(app.approvalStatus) ? 'Cancel Leave' : 'Withdraw'}
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        isOpen={Boolean(activeApp)}
        onClose={handleCloseDetails}
        icon={<FileText size={18} />}
        title={activeApp ? `Leave Request Details — ${activeApp.id}` : 'Leave Request Details'}
        subtitle={
          activeApp
            ? `${activeApp.leaveDate}${
                activeApp.leaveEndDate && activeApp.leaveEndDate !== activeApp.leaveDate
                  ? ` to ${activeApp.leaveEndDate}`
                  : ''
              } · ${getApplicationDurationDays(activeApp)} calendar day(s)`
            : ''
        }
        size="lg"
        footer={
          <>
            {activeApp &&
              (activeApp.approvalStatus === 'Draft' ||
                activeApp.approvalStatus === 'Returned for Modification') && (
                <Link
                  to={`/faculty/class-cover?appId=${activeApp.id}`}
                  className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                  onClick={handleCloseDetails}
                >
                  {activeApp.approvalStatus === 'Returned for Modification'
                    ? 'Edit & Resubmit'
                    : 'Manage Class Cover'}
                </Link>
              )}
            <button
              type="button"
              className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
              onClick={handleCloseDetails}
            >
              Close
            </button>
          </>
        }
      >
        {activeApp && (
          <div data-testid="leave-application-details" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              style={{
                fontSize: '0.84rem',
                color: 'var(--dash-text)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-2)',
                alignItems: 'center',
              }}
            >
              <span>
                <strong>Application ID:</strong> {activeApp.id}
              </span>
              <span>
                <strong>Category:</strong> {activeApp.leaveType}
              </span>
              <span>
                <strong>Dates:</strong> {activeApp.leaveDate}
                {activeApp.leaveEndDate && activeApp.leaveEndDate !== activeApp.leaveDate
                  ? ` to ${activeApp.leaveEndDate}`
                  : ''}
              </span>
              <span>
                <strong>Duration:</strong> {getApplicationDurationDays(activeApp)} calendar day(s)
              </span>
              <span>
                <strong>Status:</strong>{' '}
                <span
                  className={`dash-status-pill dash-status-pill--${getStatusTone(
                    activeApp.approvalStatus
                  )}`}
                >
                  {activeApp.approvalStatus}
                </span>
              </span>
              <span>
                <strong>Current Stage:</strong> {getApprovalStageLabel(activeApp)}
              </span>
            </div>

            <div style={{ fontSize: '0.86rem', color: 'var(--dash-muted)' }}>
              <strong style={{ color: 'var(--dash-text)' }}>Reason:</strong> {activeApp.reason}
            </div>

            {(activeApp.salaryDeductionAcknowledged ||
              activeApp.clEntitlementSnapshot?.salaryDeductionAcknowledged) && (
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--dash-rose-text)' }}>
                <strong>Salary Deduction Acknowledgement:</strong> Confirmed by faculty
              </div>
            )}

            {activeApp.hodRemarks && (
              <div
                className={`dash-action-notice ${
                  activeApp.approvalStatus === 'Rejected' ? 'dash-action-notice--error' : ''
                }`}
              >
                <span>
                  <strong>HOD Comments ({activeApp.hodActionBy || 'HOD'}):</strong>{' '}
                  {activeApp.hodRemarks}
                </span>
              </div>
            )}

            {activeApp.principalRemarks && (
              <div
                className={`dash-action-notice ${
                  activeApp.approvalStatus === 'Rejected by Principal'
                    ? 'dash-action-notice--error'
                    : ''
                }`}
              >
                <span>
                  <strong>Principal Comments ({activeApp.principalActionBy || 'Principal'}):</strong>{' '}
                  {activeApp.principalRemarks}
                </span>
              </div>
            )}

            {activeApp.supportingDocName && (
              <div style={{ fontSize: '0.82rem', color: 'var(--dash-link)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <strong>Supporting Document:</strong>
                <AttachmentLink app={activeApp} />
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h3
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: 'var(--dash-text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 'var(--space-1)',
                }}
              >
                <Calendar size={15} aria-hidden="true" />
                Affected Classes &amp; Cover Status
              </h3>
              {activeProgress?.slots.length === 0 ? (
                <div className="faculty-empty" style={{ padding: 'var(--space-2)' }}>
                  No scheduled timetable classes were affected for this leave period.
                </div>
              ) : (
                <ul
                  className="dash-list"
                  style={{
                    border: '1px solid var(--dash-border)',
                    borderRadius: 'var(--radius-xs)', cornerShape: 'var(--corner-curve)',
                    overflow: 'hidden',
                  }}
                >
                  {activeProgress?.slots.map((slot) => (
                    <li key={slot.id} className="dash-list__item">
                      <div>
                        <div className="dash-list__title">
                          {slot.className} — {slot.subject}
                        </div>
                        <div className="dash-list__meta">
                          {slot.startTime}–{slot.endTime} ·{' '}
                          {slot.assignment
                            ? `Substitute: ${slot.assignment.substituteName}`
                            : slot.latestRequest
                            ? `Requested: ${slot.latestRequest.substituteName}`
                            : 'Unassigned'}
                        </div>
                      </div>
                      <span
                        className={`dash-status-pill dash-status-pill--${getStatusTone(
                          slot.coverStatus
                        )}`}
                      >
                        {slot.coverStatus}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h3
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: 'var(--dash-text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 'var(--space-1)',
                }}
              >
                <History size={15} aria-hidden="true" />
                Approval &amp; Action Timeline
              </h3>
              {activeHistory.length === 0 ? (
                <div className="faculty-empty" style={{ padding: 'var(--space-2)' }}>
                  No timeline events recorded yet.
                </div>
              ) : (
                <ul
                  className="dash-list"
                  style={{
                    border: '1px solid var(--dash-border)',
                    borderRadius: 'var(--radius-xs)', cornerShape: 'var(--corner-curve)',
                    overflow: 'hidden',
                  }}
                >
                  {activeHistory.map((item) => (
                    <li key={item.id} className="dash-list__item">
                      <div>
                        <div className="dash-list__title">{item.action}</div>
                        <div className="dash-list__meta">
                          By {item.actor} ({item.actorRole}) · {item.remarks}
                        </div>
                      </div>
                      <span className="dash-list__time">
                        {new Date(item.timestamp).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(pendingWithdrawApp)}
        onClose={() => setPendingWithdrawApp(null)}
        icon={<XCircle size={18} />}
        tone="danger"
        size="sm"
        title={
          pendingWithdrawApp && isApprovedStatus(pendingWithdrawApp.approvalStatus)
            ? `Cancel Approved Leave — ${pendingWithdrawApp.id}`
            : pendingWithdrawApp
            ? `Withdraw Application — ${pendingWithdrawApp.id}`
            : 'Confirm Action'
        }
        subtitle={
          pendingWithdrawApp
            ? `${pendingWithdrawApp.leaveType} · ${pendingWithdrawApp.leaveDate}`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
              onClick={() => setPendingWithdrawApp(null)}
              data-autofocus="true"
              autoFocus
            >
              Keep Application
            </button>
            <button
              type="button"
              className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
              onClick={confirmWithdrawOrCancel}
              data-testid="confirm-withdraw-leave-btn"
            >
              <XCircle size={13} aria-hidden="true" />
              {pendingWithdrawApp && isApprovedStatus(pendingWithdrawApp.approvalStatus)
                ? 'Confirm Cancel Leave'
                : 'Confirm Withdraw'}
            </button>
          </>
        }
      >
        {pendingWithdrawApp && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <div className="dash-action-notice dash-action-notice--error">
              <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 'var(--space-1)' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                <span>
                  {isApprovedStatus(pendingWithdrawApp.approvalStatus)
                    ? `Cancelling this approved leave will recalculate your ${
                        pendingWithdrawApp.leaveType === 'Special Casual Leave'
                          ? 'Special Casual Leave balance'
                          : 'Casual Leave balance'
                      } and release any substitute class covers.`
                    : 'Withdrawing this leave application will stop approval processing and release any assigned class covers.'}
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
                fontSize: '0.84rem',
              }}
            >
              <div>
                <strong>Application ID:</strong> {pendingWithdrawApp.id}
              </div>
              <div>
                <strong>Leave Type:</strong> {pendingWithdrawApp.leaveType}
              </div>
              <div>
                <strong>Dates:</strong> {pendingWithdrawApp.leaveDate}
                {pendingWithdrawApp.leaveEndDate &&
                pendingWithdrawApp.leaveEndDate !== pendingWithdrawApp.leaveDate
                  ? ` to ${pendingWithdrawApp.leaveEndDate}`
                  : ''}
              </div>
              <div>
                <strong>Status:</strong> {pendingWithdrawApp.approvalStatus}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </DashboardShell>
  );
}
