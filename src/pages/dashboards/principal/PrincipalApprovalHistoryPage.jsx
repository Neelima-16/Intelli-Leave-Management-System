import React, { useMemo } from 'react';
import { History } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  formatDateTime,
  formatLeaveDateRange,
  getStatusTone,
  isCancelledOrWithdrawnStatus,
  isPendingPrincipalQueueStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalApprovalHistoryPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    approvalHistory,
    getLeaveCoverProgress,
  } = useLeaveManagement();

  const submittedApps = useMemo(
    () => leaveApplications.filter((a) => a.approvalStatus !== 'Draft'),
    [leaveApplications]
  );

  const sortedHistory = useMemo(
    () =>
      [...approvalHistory].sort(
        (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
      ),
    [approvalHistory]
  );

  const pendingFinalCount = submittedApps.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Institutional Approval History"
      welcomeSubtitle="Immutable audit summary and chronological action log across Faculty, HOD, and Principal tiers."
      navItems={navItems}
    >
      <section className="dash-panel" aria-labelledby="pri-history-summary">
        <div className="dash-panel__header">
          <h2 id="pri-history-summary" className="dash-panel__title">
            <History size={16} aria-hidden="true" />
            Application Stage Summary ({submittedApps.length})
          </h2>
          <span className="dash-panel__sub">End-to-end decision milestones</span>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Faculty Name</th>
                <th scope="col">Department</th>
                <th scope="col">Faculty Submission</th>
                <th scope="col">Cover Confirmation</th>
                <th scope="col">HOD Decision</th>
                <th scope="col">Principal Decision</th>
                <th scope="col">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {submittedApps.map((app, idx) => {
                const prog = getLeaveCoverProgress(app.id);
                const isClosed = isCancelledOrWithdrawnStatus(app.approvalStatus);
                const hodDecisionText = app.requiresIndependentReview
                  ? 'Bypassed (HOD Self-App)'
                  : app.hodActionBy
                  ? app.approvalStatus === 'Returned for Modification' &&
                    app.returnedByRole !== 'Principal'
                    ? `Returned (${app.hodActionBy})`
                    : app.approvalStatus === 'Rejected'
                    ? `Rejected (${app.hodActionBy})`
                    : `Forwarded (${app.hodActionBy})`
                  : isClosed
                  ? 'Withdrawn before HOD'
                  : 'Pending HOD';

                const priDecisionText = app.principalActionBy
                  ? `${app.approvalStatus} (${app.principalActionBy})`
                  : isClosed
                  ? app.approvalStatus
                  : isPendingPrincipalQueueStatus(app.approvalStatus)
                  ? 'Pending Principal'
                  : 'Not Reached';

                return (
                  <tr key={`${app.id}-${app.facultyId || ''}-${idx}`}>
                    <td className="dash-table__strong">
                      {app.id}
                      <div style={{ fontSize: '0.72rem', color: 'var(--dash-muted)', fontWeight: 500 }}>
                        {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}
                      </div>
                    </td>
                    <td>{app.facultyName}</td>
                    <td>{app.department}</td>
                    <td>{formatDateTime(app.submittedAt || app.applicationDate)}</td>
                    <td>
                      <span
                        className={`dash-status-pill dash-status-pill--${
                          prog.isComplete ? 'approved' : 'pending'
                        }`}
                      >
                        {prog.accepted}/{prog.total} Confirmed
                      </span>
                    </td>
                    <td>{hodDecisionText}</td>
                    <td>
                      <span
                        className={`dash-status-pill dash-status-pill--${getStatusTone(
                          app.approvalStatus
                        )}`}
                      >
                        {priDecisionText}
                      </span>
                    </td>
                    <td>{app.principalRemarks || app.hodRemarks || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-history-log">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="pri-history-log" className="dash-panel__title">
            <History size={16} aria-hidden="true" />
            Chronological Audit Trail ({sortedHistory.length} Events)
          </h2>
          <span className="dash-panel__sub">Previous history entries are always preserved</span>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Action Timestamp</th>
                <th scope="col">Application ID</th>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Role</th>
                <th scope="col">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {sortedHistory.map((ev) => (
                <tr key={ev.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(ev.timestamp)}</td>
                  <td className="dash-table__strong">{ev.leaveApplicationId}</td>
                  <td>{ev.action}</td>
                  <td>{ev.actor}</td>
                  <td>
                    <span className="dash-status-pill dash-status-pill--info">{ev.actorRole}</span>
                  </td>
                  <td>{ev.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardShell>
  );
}
