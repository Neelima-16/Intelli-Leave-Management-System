import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck2,
  ClipboardCheck,
  Clock,
  Eye,
  FileBarChart2,
  FileText,
  Users,
} from 'lucide-react';
import { DragReorderPanel } from '../../components/common/DragReorderPanel';
import { DashboardShell } from '../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../components/dashboard/hodNav';
import { useAuth } from '../../context/AuthContext';
import { useLeaveManagement } from '../../context/LeaveManagementContext';
import { LEAVE_TYPES } from '../../data/institutionalData';
import {
  formatLeaveDateRange,
  formatShortDate,
  getLeaveCategoryBadgeTone,
  getLocalTodayIso,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingHodQueueStatus,
  isRejectedStatus,
} from '../../utils/leaveHelpers';

export function HODDashboard() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    getLeaveCoverProgress,
    verifyApplicationCoverIntegrity,
  } = useLeaveManagement();

  // Department-isolated active applications (exclude Drafts and Withdrawn/Cancelled)
  const deptApplications = useMemo(
    () =>
      leaveApplications.filter(
        (app) =>
          app.department === user?.department &&
          app.approvalStatus !== 'Draft' &&
          !isCancelledOrWithdrawnStatus(app.approvalStatus)
      ),
    [leaveApplications, user?.department]
  );

  const pendingReviewApps = useMemo(
    () => deptApplications.filter((a) => isPendingHodQueueStatus(a.approvalStatus)),
    [deptApplications]
  );

  const coverVerifiedApps = useMemo(
    () =>
      deptApplications.filter(
        (a) =>
          !isCancelledOrWithdrawnStatus(a.approvalStatus) &&
          verifyApplicationCoverIntegrity(a.id).isValid
      ),
    [deptApplications, verifyApplicationCoverIntegrity]
  );

  const approvedByHodApps = useMemo(
    () =>
      deptApplications.filter(
        (a) =>
          a.approvalStatus === 'Forwarded to Principal' || isApprovedStatus(a.approvalStatus)
      ),
    [deptApplications]
  );

  const returnedApps = useMemo(
    () => deptApplications.filter((a) => a.approvalStatus === 'Returned for Modification'),
    [deptApplications]
  );

  const rejectedApps = useMemo(
    () => deptApplications.filter((a) => isRejectedStatus(a.approvalStatus)),
    [deptApplications]
  );

  const todayIso = getLocalTodayIso();
  const upcomingAbsences = useMemo(
    () =>
      deptApplications
        .filter(
          (a) =>
            (a.leaveEndDate || a.leaveDate) >= todayIso &&
            (isPendingHodQueueStatus(a.approvalStatus) ||
              a.approvalStatus === 'Forwarded to Principal' ||
              isApprovedStatus(a.approvalStatus))
        )
        .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate)),
    [deptApplications, todayIso]
  );

  const typeDistribution = useMemo(
    () =>
      LEAVE_TYPES.map((type) => ({
        type,
        count: deptApplications.filter((a) => a.leaveType === type).length,
      })),
    [deptApplications]
  );

  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;

  const navItems = buildHodNavItems({
    pendingApprovalsCount: pendingReviewApps.length,
    unreadNotifications,
  });

  const stats = [
    {
      id: 'hod-total',
      label: 'Department requests',
      value: String(deptApplications.length),
      note: `${user?.department}`,
      tone: 'navy',
    },
    {
      id: 'hod-pending',
      label: 'Pending HOD review',
      value: String(pendingReviewApps.length),
      note: 'Awaiting HOD action',
      tone: 'sky',
    },
    {
      id: 'hod-cover',
      label: 'Cover verified',
      value: String(coverVerifiedApps.length),
      note: 'Timetable & peer checks passed',
      tone: 'teal',
    },
    {
      id: 'hod-approved',
      label: 'Approved by HOD',
      value: String(approvedByHodApps.length),
      note: 'Forwarded to Principal',
      tone: 'teal',
    },
    {
      id: 'hod-returned',
      label: 'Returned for revision',
      value: String(returnedApps.length),
      note: 'Awaiting faculty update',
      tone: 'slate',
    },
    {
      id: 'hod-rejected',
      label: 'Rejected requests',
      value: String(rejectedApps.length),
      note: 'Declined at department level',
      tone: 'rose',
    },
  ];

  return (
    <DashboardShell
      welcomeTitle={`Welcome, ${user?.name}`}
      welcomeSubtitle={`Review department leave requests, verify substitute class coverage, and forward endorsed applications for ${user?.department}.`}
      navItems={navItems}
      primaryAction={{
        label: `Pending Approvals (${pendingReviewApps.length})`,
        to: '/hod/pending-approvals',
        icon: <ClipboardCheck size={16} aria-hidden="true" />,
      }}
      stats={stats}
    >
      <section className="dash-quick-bar" aria-label="HOD Quick Actions">
        <div>
          <div className="dash-quick-bar__label">Quick Actions</div>
          <div className="dash-quick-bar__sub">
            Departmental review tools for {user?.department}
          </div>
        </div>
        <div className="dash-quick-bar__buttons">
          <Link to="/hod/cover-verification" className="dash-action-btn dash-action-btn--navy">
            <CalendarCheck2 size={15} aria-hidden="true" />
            Verify Class Cover
          </Link>
          <Link to="/hod/leave-requests" className="dash-action-btn dash-action-btn--outline">
            <FileText size={15} aria-hidden="true" />
            Department Leave Requests
          </Link>
          <Link to="/hod/timetable" className="dash-action-btn dash-action-btn--outline">
            <Clock size={15} aria-hidden="true" />
            Manage Timetable
          </Link>
          <Link to="/hod/reports" className="dash-action-btn dash-action-btn--outline">
            <FileBarChart2 size={15} aria-hidden="true" />
            Department Reports
          </Link>
        </div>
      </section>

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="hod-pending-list">
          <div className="dash-panel__header">
            <h2 id="hod-pending-list" className="dash-panel__title">
              <ClipboardCheck size={16} aria-hidden="true" />
              Pending Approval List
            </h2>
            <Link to="/hod/pending-approvals" className="dash-panel__sub">
              View All ({pendingReviewApps.length}) →
            </Link>
          </div>
          {pendingReviewApps.length === 0 ? (
            <div className="faculty-empty">No leave applications currently awaiting HOD review.</div>
          ) : (
            <ul className="dash-list">
              {pendingReviewApps.slice(0, 4).map((app, idx) => {
                const integrity = verifyApplicationCoverIntegrity(app.id);
                return (
                  <li key={`${app.id}-${app.facultyId || ''}-${idx}`} className="dash-list__item">
                    <div>
                      <div className="dash-list__title">
                        {app.facultyName} · {app.id}
                      </div>
                      <div className="dash-list__meta">
                        {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)} ·{' '}
                        <span
                          className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                            app.leaveType
                          )}`}
                        >
                          {app.leaveType}
                        </span>{' '}
                        · {integrity.isValid ? 'Cover Verified' : 'Cover Issue'}
                      </div>
                    </div>
                    <Link
                      to={`/hod/application/${app.id}`}
                      className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                    >
                      Review
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="dash-panel" aria-labelledby="hod-upcoming-absences">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="hod-upcoming-absences" className="dash-panel__title">
              <Users size={16} aria-hidden="true" />
              Upcoming Faculty Absences
            </h2>
            <Link to="/hod/leave-calendar" className="dash-panel__sub">
              Leave Calendar →
            </Link>
          </div>
          {upcomingAbsences.length === 0 ? (
            <div className="faculty-empty">No upcoming scheduled faculty absences.</div>
          ) : (
            <ul className="dash-list">
              {upcomingAbsences.slice(0, 4).map((app, idx) => {
                const prog = getLeaveCoverProgress(app.id);
                return (
                  <li key={`${app.id}-${app.facultyId || ''}-${idx}`} className="dash-list__item">
                    <div>
                      <div className="dash-list__title">
                        {app.facultyName} — {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}
                      </div>
                      <div className="dash-list__meta">
                        {app.leaveType} · {prog.accepted}/{prog.total} classes covered
                      </div>
                    </div>
                    <span
                      className={`dash-status-pill dash-status-pill--${getStatusTone(
                        app.approvalStatus
                      )}`}
                    >
                      {app.approvalStatus}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="hod-dept-stats">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="hod-dept-stats" className="dash-panel__title">
              <BarChart3 size={16} aria-hidden="true" />
              Department Leave Statistics
            </h2>
            <span className="dash-panel__sub">By leave category</span>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Leave type</th>
                  <th scope="col" className="dash-table__num">Requests</th>
                </tr>
              </thead>
              <tbody>
                {typeDistribution.map((row) => (
                  <tr key={row.type}>
                    <td className="dash-table__strong">{row.type}</td>
                    <td className="dash-table__num">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <DragReorderPanel
          storageKey={`hod_priorities_${user?.employeeId || 'hod'}`}
          title="HOD Departmental Priorities"
          subtitle="Drag to reorder daily department governance checks"
          initialItems={[
            {
              id: 'hod-p-queue',
              title: `Review Pending HOD Leave Queue (${pendingReviewApps.length})`,
              meta: 'Verify substitute readiness before forwarding to Principal',
              to: '/hod/pending-approvals',
            },
            {
              id: 'hod-p-dir',
              title: 'Manage Department Roster, Passwords & Accounts',
              meta: 'Create interns, update credentials, or remove separated staff',
              to: '/hod/faculty-directory',
            },
            {
              id: 'hod-p-cal',
              title: 'Check Department Leave Calendar Overlap',
              meta: 'Inspect daily absences across CSE III-Year sections',
              to: '/hod/leave-calendar',
            },
          ]}
        />
      </div>

      <section className="dash-panel" aria-labelledby="hod-recent-apps">
        <div className="dash-panel__header">
          <h2 id="hod-recent-apps" className="dash-panel__title">
            <FileText size={16} aria-hidden="true" />
            Recent Leave Applications
          </h2>
          <Link to="/hod/leave-requests" className="dash-panel__sub">
            All Requests →
          </Link>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Faculty</th>
                <th scope="col">Category</th>
                <th scope="col" className="dash-table__date">Date</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {deptApplications.slice(0, 5).map((app, idx) => (
                <tr key={`${app.id}-${app.facultyId || ''}-${idx}`}>
                  <td className="dash-table__strong">{app.id}</td>
                  <td>{app.facultyName}</td>
                  <td>
                    <span
                      className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                        app.leaveType
                      )}`}
                    >
                      {app.leaveType}
                    </span>
                  </td>
                  <td className="dash-table__date">
                    {app.leaveEndDate && app.leaveEndDate !== app.leaveDate
                      ? `${formatShortDate(app.leaveDate)} – ${formatShortDate(app.leaveEndDate)}`
                      : formatShortDate(app.leaveDate)}
                  </td>
                  <td>
                    <span
                      className={`dash-status-pill dash-status-pill--${getStatusTone(
                        app.approvalStatus
                      )}`}
                    >
                      {app.approvalStatus}
                    </span>
                  </td>
                  <td>
                    <Link
                      to={`/hod/application/${app.id}`}
                      className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                    >
                      <Eye size={13} aria-hidden="true" />
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardShell>
  );
}
