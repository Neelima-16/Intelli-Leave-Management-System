import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Eye } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  formatDateTime,
  formatLeaveDateRange,
  getLeaveCategoryBadgeTone,
  isPendingHodQueueStatus,
} from '../../../utils/leaveHelpers';

export function PendingApprovalsPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    getLeaveCoverProgress,
    verifyApplicationCoverIntegrity,
    isSelfLeaveApplication,
  } = useLeaveManagement();

  const pendingApps = useMemo(
    () =>
      leaveApplications.filter(
        (app) =>
          app.department === user?.department &&
          (app.approvalStatus === 'Awaiting HOD Approval' ||
            app.approvalStatus === 'Awaiting Independent Review')
      ),
    [leaveApplications, user?.department]
  );

  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;

  const navItems = buildHodNavItems({
    pendingApprovalsCount: pendingApps.filter((a) => isPendingHodQueueStatus(a.approvalStatus)).length,
    unreadNotifications,
  });

  return (
    <DashboardShell
      welcomeTitle="Pending HOD Approvals"
      welcomeSubtitle={`Applications in ${user?.department} awaiting departmental verification, approval/forwarding, return, or rejection.`}
      navItems={navItems}
    >
      <section className="dash-panel" aria-labelledby="pending-approvals-heading">
        <div className="dash-panel__header">
          <h2 id="pending-approvals-heading" className="dash-panel__title">
            <ClipboardCheck size={16} aria-hidden="true" />
            Awaiting HOD Review ({pendingApps.length})
          </h2>
          <span className="dash-panel__sub">
            Open an application to inspect class covers and take action
          </span>
        </div>

        {pendingApps.length === 0 ? (
          <div className="faculty-empty">
            All submitted leave applications in {user?.department} have been reviewed.
          </div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Application ID</th>
                  <th scope="col">Faculty</th>
                  <th scope="col">Leave Date</th>
                  <th scope="col">Leave Type</th>
                  <th scope="col">Submitted At</th>
                  <th scope="col">Cover Verification</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingApps.map((app, idx) => {
                  const prog = getLeaveCoverProgress(app.id);
                  const integrity = verifyApplicationCoverIntegrity(app.id);
                  const isSelfApp = isSelfLeaveApplication(app, user);
                  return (
                    <tr key={`${app.id}-${app.facultyId || ''}-${idx}`}>
                      <td className="dash-table__strong">{app.id}</td>
                      <td>
                        {app.facultyName}
                        {isSelfApp && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--dash-amber-text)', fontWeight: 700 }}>
                            Self-Application · Principal Review Required
                          </div>
                        )}
                      </td>
                      <td>{formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}</td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                            app.leaveType
                          )}`}
                        >
                          {app.leaveType}
                        </span>
                      </td>
                      <td>{formatDateTime(app.submittedAt || app.applicationDate)}</td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${
                            integrity.isValid ? 'approved' : 'rejected'
                          }`}
                        >
                          {prog.accepted}/{prog.total}{' '}
                          {integrity.isValid ? 'Verified' : 'Verification Issue'}
                        </span>
                      </td>
                      <td>
                        <Link
                          to={`/hod/application/${app.id}`}
                          className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                        >
                          <Eye size={13} aria-hidden="true" />
                          Review Application
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
