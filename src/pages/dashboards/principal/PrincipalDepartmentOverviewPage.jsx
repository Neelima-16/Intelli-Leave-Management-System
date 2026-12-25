import React, { useMemo } from 'react';
import { BarChart3, Building2, CalendarCheck2, Users } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { getBackendConfig } from '../../../services/apiClient';
import { DEPARTMENTS } from '../../../data/institutionalData';
import {
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingPrincipalQueueStatus,
  isRejectedStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalDepartmentOverviewPage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    notifications,
    getLeaveCoverProgress,
    verifyApplicationCoverIntegrity,
  } = useLeaveManagement();

  const submittedApps = useMemo(
    () =>
      leaveApplications.filter(
        (a) => a.approvalStatus !== 'Draft' && !isCancelledOrWithdrawnStatus(a.approvalStatus)
      ),
    [leaveApplications]
  );

  const deptAnalytics = useMemo(
    () =>
      DEPARTMENTS.map((dept) => {
        const apps = submittedApps.filter((a) => a.department === dept.name);
        const facultyCount = facultyDirectory.filter(
          (f) =>
            f.department === dept.name &&
            (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty'))
        ).length;
        const pending = apps.filter(
          (a) =>
            a.approvalStatus === 'Awaiting HOD Approval' ||
            a.approvalStatus === 'Awaiting Independent Review' ||
            a.approvalStatus === 'Forwarded to Principal' ||
            a.approvalStatus === 'Returned for Modification'
        ).length;
        const approved = apps.filter((a) => isApprovedStatus(a.approvalStatus)).length;
        const rejected = apps.filter((a) => isRejectedStatus(a.approvalStatus)).length;
        const verifiedCount = apps.filter(
          (a) => verifyApplicationCoverIntegrity(a.id).isValid
        ).length;
        const totalSlots = apps.reduce((acc, a) => acc + (a.affectedClasses?.length || 0), 0);
        const coveredSlots = apps.reduce(
          (acc, a) => acc + getLeaveCoverProgress(a.id).accepted,
          0
        );
        const coverRate = totalSlots > 0 ? Math.round((coveredSlots / totalSlots) * 100) : 100;

        return {
          ...dept,
          facultyCount,
          totalApps: apps.length,
          pending,
          approved,
          rejected,
          verifiedCount,
          coverRate,
        };
      }),
    [facultyDirectory, getLeaveCoverProgress, submittedApps, verifyApplicationCoverIntegrity]
  );

  const maxApps = Math.max(1, ...deptAnalytics.map((d) => d.totalApps));

  const pendingFinalCount = submittedApps.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Institutional Department Overview"
      welcomeSubtitle="College-wide breakdown of leave volume, pending queues, approvals, and class-cover completion across departments."
      navItems={navItems}
    >
      <section className="dash-panel" aria-labelledby="dept-overview-table">
        <div className="dash-panel__header">
          <h2 id="dept-overview-table" className="dash-panel__title">
            <Building2 size={16} aria-hidden="true" />
            Department-wise Leave &amp; Class-Cover Analytics
          </h2>
          <span className="dash-panel__sub">{getBackendConfig().isApiEnabled ? 'Live data' : 'Demonstration data'}</span>
        </div>

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Department</th>
                <th scope="col">Faculty Roster</th>
                <th scope="col">Total Applications</th>
                <th scope="col">Pending</th>
                <th scope="col">Approved</th>
                <th scope="col">Rejected</th>
                <th scope="col">Cover Completion</th>
              </tr>
            </thead>
            <tbody>
              {deptAnalytics.map((d) => (
                <tr key={d.id}>
                  <td className="dash-table__strong">{d.name}</td>
                  <td>{d.facultyCount}</td>
                  <td>{d.totalApps}</td>
                  <td>{d.pending}</td>
                  <td>{d.approved}</td>
                  <td>{d.rejected}</td>
                  <td>
                    <span className="dash-status-pill dash-status-pill--approved">
                      {d.coverRate}% Covered
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="dept-volume-chart">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="dept-volume-chart" className="dash-panel__title">
              <BarChart3 size={16} aria-hidden="true" />
              Department Leave Distribution
            </h2>
          </div>
          <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {deptAnalytics.map((d) => (
              <div key={d.id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--dash-text)',
                  }}
                >
                  <span>{d.id}</span>
                  <span>{d.totalApps} Applications</span>
                </div>
                <div className="dash-bar-track">
                  <div
                    className="dash-bar-fill"
                    style={{
                      width: `${Math.round((d.totalApps / maxApps) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="dash-panel" aria-labelledby="dept-cover-chart">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="dept-cover-chart" className="dash-panel__title">
              <CalendarCheck2 size={16} aria-hidden="true" />
              Class-Cover Completion &amp; Faculty Share
            </h2>
          </div>
          <ul className="dash-list">
            {deptAnalytics.map((d) => (
              <li key={d.id} className="dash-list__item">
                <div>
                  <div className="dash-list__title">{d.name}</div>
                  <div className="dash-list__meta">
                    <Users size={12} style={{ display: 'inline', marginRight: 'var(--space-1)' }} aria-hidden="true" />
                    {d.facultyCount} faculty · {d.verifiedCount} cover-verified applications
                  </div>
                </div>
                <span className="dash-status-pill dash-status-pill--pending">{d.coverRate}%</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </DashboardShell>
  );
}
