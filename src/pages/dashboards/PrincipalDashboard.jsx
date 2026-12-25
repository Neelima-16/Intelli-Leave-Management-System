import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  Calendar,
  ClipboardCheck,
  Clock,
  Eye,
  FileBarChart2,
  FileText,
} from 'lucide-react';
import { DragReorderPanel } from '../../components/common/DragReorderPanel';
import { DashboardShell } from '../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../components/dashboard/principalNav';
import { useAuth } from '../../context/AuthContext';
import { useLeaveManagement } from '../../context/LeaveManagementContext';
import { DEPARTMENTS } from '../../data/institutionalData';
import {
  formatLeaveDateRange,
  formatShortDate,
  getLeaveCategoryBadgeTone,
  getLocalTodayIso,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingPrincipalQueueStatus,
  isPrincipalApprovedStatus,
} from '../../utils/leaveHelpers';

export function PrincipalDashboard() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    verifyApplicationCoverIntegrity,
  } = useLeaveManagement();

  // Exclude unsubmitted Drafts and closed Withdrawn/Cancelled records from active pipeline metrics
  const submittedApps = useMemo(
    () =>
      leaveApplications.filter(
        (app) => app.approvalStatus !== 'Draft' && !isCancelledOrWithdrawnStatus(app.approvalStatus)
      ),
    [leaveApplications]
  );

  const pendingPrincipalApps = useMemo(
    () =>
      submittedApps.filter((a) => isPendingPrincipalQueueStatus(a.approvalStatus)),
    [submittedApps]
  );

  const approvedByPrincipalApps = useMemo(
    () => submittedApps.filter((a) => isPrincipalApprovedStatus(a.approvalStatus)),
    [submittedApps]
  );

  const allApprovedApps = useMemo(
    () => submittedApps.filter((a) => isApprovedStatus(a.approvalStatus)),
    [submittedApps]
  );

  const rejectedByPrincipalApps = useMemo(
    () => submittedApps.filter((a) => a.approvalStatus === 'Rejected by Principal'),
    [submittedApps]
  );

  const hodForwardedApps = useMemo(
    () =>
      submittedApps.filter(
        (a) =>
          !a.requiresIndependentReview &&
          (a.approvalStatus === 'Forwarded to Principal' ||
            a.approvalStatus === 'Approved by Principal' ||
            a.approvalStatus === 'Approved' ||
            a.approvalStatus === 'Rejected by Principal')
      ),
    [submittedApps]
  );

  const todayIso = getLocalTodayIso();
  const currentlyOnApprovedLeave = useMemo(
    () =>
      allApprovedApps.filter(
        (a) => todayIso >= a.leaveDate && todayIso <= (a.leaveEndDate || a.leaveDate)
      ),
    [allApprovedApps, todayIso]
  );

  const upcomingApprovedAbsences = useMemo(
    () =>
      allApprovedApps
        .filter((a) => (a.leaveEndDate || a.leaveDate) >= todayIso)
        .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate)),
    [allApprovedApps, todayIso]
  );

  const deptStats = useMemo(
    () =>
      DEPARTMENTS.map((dept) => {
        const apps = submittedApps.filter((a) => a.department === dept.name);
        return {
          id: dept.id,
          name: dept.name,
          total: apps.length,
          pendingPrincipal: apps.filter((a) => isPendingPrincipalQueueStatus(a.approvalStatus)).length,
          approved: apps.filter((a) => isApprovedStatus(a.approvalStatus)).length,
        };
      }),
    [submittedApps]
  );

  const monthlyTrends = useMemo(() => {
    const map = new Map();
    submittedApps.forEach((app) => {
      const m = app.leaveDate.slice(0, 7);
      map.set(m, (map.get(m) || 0) + 1);
    });
    const entries = Array.from(map.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => b.month.localeCompare(a.month));
    const maxCount = Math.max(1, ...entries.map((e) => e.count));
    return entries.map((e) => ({ ...e, pct: Math.round((e.count / maxCount) * 100) }));
  }, [submittedApps]);

  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;

  const navItems = buildPrincipalNavItems({
    pendingFinalCount: pendingPrincipalApps.length,
    unreadNotifications,
  });

  const stats = [
    {
      id: 'pri-total',
      label: 'Total applications',
      value: String(submittedApps.length),
      note: 'All departments',
      tone: 'navy',
    },
    {
      id: 'pri-pending',
      label: 'Pending final approval',
      value: String(pendingPrincipalApps.length),
      note: 'Forwarded by HODs',
      tone: 'sky',
    },
    {
      id: 'pri-approved',
      label: 'Approved by Principal',
      value: String(approvedByPrincipalApps.length),
      note: 'Final institutional sanction',
      tone: 'teal',
    },
    {
      id: 'pri-rejected',
      label: 'Rejected by Principal',
      value: String(rejectedByPrincipalApps.length),
      note: 'Declined at final review',
      tone: 'rose',
    },
    {
      id: 'pri-forwarded',
      label: 'HOD forwarded',
      value: String(hodForwardedApps.length),
      note: 'Passed HOD verification',
      tone: 'sky',
    },
    {
      id: 'pri-active-leave',
      label: 'Faculty on approved leave',
      value: String(currentlyOnApprovedLeave.length),
      note: `Active today (${todayIso})`,
      tone: 'slate',
    },
  ];

  return (
    <DashboardShell
      welcomeTitle={`Welcome, ${user?.name}`}
      welcomeSubtitle="Review HOD-forwarded leave recommendations, grant final institutional sanction, and oversee college-wide faculty attendance continuity."
      navItems={navItems}
      primaryAction={{
        label: `Pending Final Approvals (${pendingPrincipalApps.length})`,
        to: '/principal/pending-approvals',
        icon: <ClipboardCheck size={16} aria-hidden="true" />,
      }}
      stats={stats}
    >
      <section className="dash-quick-bar" aria-label="Principal Quick Actions">
        <div>
          <div className="dash-quick-bar__label">Quick Actions</div>
          <div className="dash-quick-bar__sub">
            Institutional governance shortcuts across all MIC College departments
          </div>
        </div>
        <div className="dash-quick-bar__buttons">
          <Link to="/principal/all-applications" className="dash-action-btn dash-action-btn--navy">
            <FileText size={15} aria-hidden="true" />
            All Leave Applications
          </Link>
          <Link to="/principal/department-overview" className="dash-action-btn dash-action-btn--outline">
            <Building2 size={15} aria-hidden="true" />
            Department Overview
          </Link>
          <Link to="/principal/timetable" className="dash-action-btn dash-action-btn--outline">
            <Clock size={15} aria-hidden="true" />
            Institutional Timetable
          </Link>
          <Link to="/principal/reports" className="dash-action-btn dash-action-btn--outline">
            <FileBarChart2 size={15} aria-hidden="true" />
            Institutional Reports
          </Link>
        </div>
      </section>

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="pri-pending-queue">
          <div className="dash-panel__header">
            <h2 id="pri-pending-queue" className="dash-panel__title">
              <ClipboardCheck size={16} aria-hidden="true" />
              Pending Final Approval Queue
            </h2>
            <Link to="/principal/pending-approvals" className="dash-panel__sub">
              View All ({pendingPrincipalApps.length}) →
            </Link>
          </div>
          {pendingPrincipalApps.length === 0 ? (
            <div className="faculty-empty">
              No HOD-forwarded requests are currently pending Principal approval.
            </div>
          ) : (
            <ul className="dash-list">
              {pendingPrincipalApps.slice(0, 4).map((app, idx) => {
                const integrity = verifyApplicationCoverIntegrity(app.id);
                return (
                  <li key={`${app.id}-${app.facultyId || ''}-${idx}`} className="dash-list__item">
                    <div>
                      <div className="dash-list__title">
                        {app.facultyName} · {app.id}
                      </div>
                      <div className="dash-list__meta">
                        {app.department} · {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)} ·{' '}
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
                      to={`/principal/application/${app.id}`}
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

        <section className="dash-panel" aria-labelledby="pri-upcoming-approved">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-upcoming-approved" className="dash-panel__title">
              <Calendar size={16} aria-hidden="true" />
              Upcoming Approved Faculty Absences
            </h2>
            <Link to="/principal/leave-calendar" className="dash-panel__sub">
              Institutional Calendar →
            </Link>
          </div>
          {upcomingApprovedAbsences.length === 0 ? (
            <div className="faculty-empty">No upcoming Principal-approved absences scheduled.</div>
          ) : (
            <ul className="dash-list">
              {upcomingApprovedAbsences.slice(0, 4).map((app, idx) => (
                <li key={`${app.id}-${app.facultyId || ''}-${idx}`} className="dash-list__item">
                  <div>
                    <div className="dash-list__title">
                      {app.facultyName} — {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}
                    </div>
                    <div className="dash-list__meta">
                      {app.department} · {app.leaveType}
                    </div>
                  </div>
                  <span className="dash-status-pill dash-status-pill--approved">
                    {app.approvalStatus}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="pri-dept-stats">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-dept-stats" className="dash-panel__title">
              <Building2 size={16} aria-hidden="true" />
              Department-wise Leave Statistics
            </h2>
            <Link to="/principal/department-overview" className="dash-panel__sub">
              Detailed Analytics →
            </Link>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Department</th>
                  <th scope="col" className="dash-table__num">Total</th>
                  <th scope="col" className="dash-table__num">Pending final</th>
                  <th scope="col" className="dash-table__num">Approved</th>
                </tr>
              </thead>
              <tbody>
                {deptStats.map((d) => (
                  <tr key={d.id}>
                    <td className="dash-table__strong">
                      {d.name} ({d.id})
                    </td>
                    <td className="dash-table__num">{d.total}</td>
                    <td className="dash-table__num">{d.pendingPrincipal}</td>
                    <td className="dash-table__num">{d.approved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="dash-panel" aria-labelledby="pri-monthly-trends">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-monthly-trends" className="dash-panel__title">
              <BarChart3 size={16} aria-hidden="true" />
              Monthly Leave Trends
            </h2>
            <span className="dash-panel__sub">Institutional volume</span>
          </div>
          <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {monthlyTrends.map((row) => (
              <div key={row.month} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--dash-text)',
                  }}
                >
                  <span>{row.month}</span>
                  <span>{row.count} Application(s)</span>
                </div>
                <div className="dash-bar-track">
                  <div
                    className="dash-bar-fill"
                    style={{
                      width: `${row.pct}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="dash-panel" aria-labelledby="pri-recent-forwarded">
        <div className="dash-panel__header">
          <h2 id="pri-recent-forwarded" className="dash-panel__title">
            <FileText size={16} aria-hidden="true" />
            Recent Applications Forwarded by HODs
          </h2>
          <Link to="/principal/all-applications" className="dash-panel__sub">
            All Institutional Applications →
          </Link>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Faculty</th>
                <th scope="col">Category</th>
                <th scope="col">Leave Date</th>
                <th scope="col">HOD Remarks</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {hodForwardedApps.slice(0, 6).map((app, idx) => (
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
                  <td>
                    {app.leaveEndDate && app.leaveEndDate !== app.leaveDate
                      ? `${formatShortDate(app.leaveDate)} – ${formatShortDate(app.leaveEndDate)}`
                      : formatShortDate(app.leaveDate)}
                  </td>
                  <td>{app.hodRemarks || 'Recommended'}</td>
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
                      to={`/principal/application/${app.id}`}
                      className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                    >
                      <Eye size={13} aria-hidden="true" />
                      Inspect
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <DragReorderPanel
        storageKey={`pri_priorities_${user?.employeeId || 'pri'}`}
        title="Executive Review Priorities"
        subtitle="Drag to prioritize college-wide governance actions"
        initialItems={[
          {
            id: 'pri-p-approve',
            title: `Sanction HOD-Forwarded Applications (${pendingPrincipalApps.length})`,
            meta: 'Grant final institutional leave approval or return with remarks',
            to: '/principal/pending-approvals',
          },
          {
            id: 'pri-p-cal',
            title: 'Monitor Multi-Faculty Institutional Leave Calendar',
            meta: 'Click calendar dates to audit concurrent departmental absences',
            to: '/principal/leave-calendar',
          },
          {
            id: 'pri-p-dir',
            title: 'Administer Institutional Accounts & Credentials',
            meta: 'Create HOD/faculty users, rotate passwords, or delete accounts',
            to: '/principal/faculty-directory',
          },
        ]}
      />
    </DashboardShell>
  );
}
