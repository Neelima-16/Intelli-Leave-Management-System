import React, { useMemo } from 'react';
import {
  BarChart3,
  Building2,
  CalendarCheck2,
  Download,
  FileBarChart2,
  Printer,
  Users,
} from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { getBackendConfig } from '../../../services/apiClient';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { DEPARTMENTS, LEAVE_TYPES } from '../../../data/institutionalData';
import {
  escapeCsvCell,
  formatLeaveDateRange,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingPipelineStatus,
  isPendingPrincipalQueueStatus,
  isRejectedStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalReportsPage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    coverAssignments,
    notifications,
    getLeaveCoverProgress,
  } = useLeaveManagement();

  const submittedApps = useMemo(
    () =>
      leaveApplications.filter(
        (a) => a.approvalStatus !== 'Draft' && !isCancelledOrWithdrawnStatus(a.approvalStatus)
      ),
    [leaveApplications]
  );

  const hodApprovedCount = submittedApps.filter(
    (a) =>
      !a.requiresIndependentReview &&
      (a.approvalStatus === 'Forwarded to Principal' ||
        isApprovedStatus(a.approvalStatus) ||
        a.approvalStatus === 'Rejected by Principal')
  ).length;
  const principalApprovedCount = submittedApps.filter((a) =>
    isApprovedStatus(a.approvalStatus)
  ).length;
  const totalRejectedCount = submittedApps.filter((a) =>
    isRejectedStatus(a.approvalStatus)
  ).length;
  const pendingFinalCount = submittedApps.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;

  const deptSummary = useMemo(
    () =>
      DEPARTMENTS.map((dept) => {
        const apps = submittedApps.filter((a) => a.department === dept.name);
        return {
          department: dept.name,
          total: apps.length,
          hodForwarded: apps.filter(
            (a) =>
              !a.requiresIndependentReview &&
              (a.approvalStatus === 'Forwarded to Principal' ||
                isApprovedStatus(a.approvalStatus) ||
                a.approvalStatus === 'Rejected by Principal')
          ).length,
          principalApproved: apps.filter((a) => isApprovedStatus(a.approvalStatus)).length,
          rejected: apps.filter((a) => isRejectedStatus(a.approvalStatus)).length,
        };
      }),
    [submittedApps]
  );

  const facultySummary = useMemo(
    () =>
      facultyDirectory
        .filter(
          (f) =>
            Boolean(f.employeeId) &&
            (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty'))
        )
        .map((fac) => {
          const apps = submittedApps.filter((a) => a.facultyId === fac.employeeId);
          const approved = apps.filter((a) => isApprovedStatus(a.approvalStatus)).length;
          const pending = apps.filter((a) => isPendingPipelineStatus(a.approvalStatus)).length;
          const rejected = apps.filter((a) => isRejectedStatus(a.approvalStatus)).length;
          const coversTaken = coverAssignments.filter(
            (c) => c.substituteId === fac.employeeId
          ).length;
          return {
            employeeId: fac.employeeId,
            name: fac.name,
            department: fac.department,
            total: apps.length,
            approved,
            pending,
            rejected,
            coversTaken,
          };
        }),
    [coverAssignments, facultyDirectory, submittedApps]
  );

  const leaveTypeDist = useMemo(
    () =>
      LEAVE_TYPES.map((type) => ({
        type,
        count: submittedApps.filter((a) => a.leaveType === type).length,
      })),
    [submittedApps]
  );

  const monthlyTrends = useMemo(() => {
    const map = new Map();
    submittedApps.forEach((app) => {
      const m = app.leaveDate.slice(0, 7);
      const curr = map.get(m) || { month: m, total: 0, approved: 0, rejected: 0 };
      curr.total += 1;
      if (isApprovedStatus(app.approvalStatus)) curr.approved += 1;
      if (isRejectedStatus(app.approvalStatus)) curr.rejected += 1;
      map.set(m, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [submittedApps]);

  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  const stats = [
    {
      id: 'pr-total',
      label: 'Total Institutional Applications',
      value: String(submittedApps.length),
      note: getBackendConfig().isApiEnabled ? 'Live data' : 'Demonstration data',
      tone: 'navy',
    },
    {
      id: 'pr-hod',
      label: 'HOD Endorsed / Forwarded',
      value: String(hodApprovedCount),
      note: `Pending Principal: ${pendingFinalCount}`,
      tone: 'sky',
    },
    {
      id: 'pr-pri',
      label: 'Principal Approved',
      value: String(principalApprovedCount),
      note: `Total rejected: ${totalRejectedCount}`,
      tone: 'teal',
    },
    {
      id: 'pr-cov',
      label: 'Class-Cover Assignments',
      value: String(coverAssignments.length),
      note: 'Confirmed peer covers',
      tone: 'slate',
    },
  ];

  const handleDownloadCsv = () => {
    const header = [
      'Application ID',
      'Faculty Name',
      'Department',
      'Leave Date',
      'Leave Type',
      'Classes Covered',
      'HOD Decision By',
      'Principal Decision By',
      'Final Status',
    ];
    const rows = submittedApps.map((app) => {
      const prog = getLeaveCoverProgress(app.id);
      return [
        app.id,
        app.facultyName,
        app.department,
        formatLeaveDateRange(app.leaveDate, app.leaveEndDate),
        app.leaveType,
        `${prog.accepted}/${prog.total}`,
        app.hodActionBy || 'Pending',
        app.principalActionBy || 'Pending',
        app.approvalStatus,
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mic-institutional-leave-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell
      welcomeTitle="Institutional Leave Reports"
      welcomeSubtitle="College-wide analytics across departments, faculty rosters, approvals, and class coverage (Frontend Demonstration Data)."
      navItems={navItems}
      stats={stats}
    >
      <section className="dash-quick-bar no-print" aria-label="Institutional Report Export">
        <div>
          <div className="dash-quick-bar__label">Export Institutional Report</div>
          <div className="dash-quick-bar__sub">
            All statistics reflect local browser demonstration records only.
          </div>
        </div>
        <div className="dash-quick-bar__buttons">
          <button
            type="button"
            className="dash-action-btn dash-action-btn--navy"
            onClick={() => window.print()}
          >
            <Printer size={15} aria-hidden="true" />
            Print Report
          </button>
          <button
            type="button"
            className="dash-action-btn dash-action-btn--teal"
            onClick={handleDownloadCsv}
          >
            <Download size={15} aria-hidden="true" />
            Download CSV
          </button>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-rep-dept">
        <div className="dash-panel__header">
          <h2 id="pri-rep-dept" className="dash-panel__title">
            <Building2 size={16} aria-hidden="true" />
            Department-wise Leave Summary (Demonstration Data)
          </h2>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Department</th>
                <th scope="col">Total Applications</th>
                <th scope="col">HOD Forwarded</th>
                <th scope="col">Principal Approved</th>
                <th scope="col">Rejected</th>
              </tr>
            </thead>
            <tbody>
              {deptSummary.map((d) => (
                <tr key={d.department}>
                  <td className="dash-table__strong">{d.department}</td>
                  <td>{d.total}</td>
                  <td>{d.hodForwarded}</td>
                  <td>{d.principalApproved}</td>
                  <td>{d.rejected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="pri-rep-type">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-rep-type" className="dash-panel__title">
              <BarChart3 size={16} aria-hidden="true" />
              Leave-Type Distribution (Demo Data)
            </h2>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Leave Category</th>
                  <th scope="col">Count</th>
                </tr>
              </thead>
              <tbody>
                {leaveTypeDist.map((row) => (
                  <tr key={row.type}>
                    <td className="dash-table__strong">{row.type}</td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="dash-panel" aria-labelledby="pri-rep-monthly">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="pri-rep-monthly" className="dash-panel__title">
              <FileBarChart2 size={16} aria-hidden="true" />
              Monthly Leave Trends (Demo Data)
            </h2>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Total</th>
                  <th scope="col">Approved</th>
                  <th scope="col">Rejected</th>
                </tr>
              </thead>
              <tbody>
                {monthlyTrends.map((m) => (
                  <tr key={m.month}>
                    <td className="dash-table__strong">{m.month}</td>
                    <td>{m.total}</td>
                    <td>{m.approved}</td>
                    <td>{m.rejected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="dash-panel" aria-labelledby="pri-rep-faculty">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="pri-rep-faculty" className="dash-panel__title">
            <Users size={16} aria-hidden="true" />
            Faculty-wise Leave &amp; Class-Cover Summary (Demonstration Data)
          </h2>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Faculty</th>
                <th scope="col">Department</th>
                <th scope="col">Total</th>
                <th scope="col">Approved</th>
                <th scope="col">Pending</th>
                <th scope="col">Rejected</th>
                <th scope="col">Covers Taken</th>
              </tr>
            </thead>
            <tbody>
              {facultySummary.map((f, idx) => (
                <tr key={f.id || f.employeeId || `${f.name}-${idx}`}>
                  <td className="dash-table__strong">{f.employeeId}</td>
                  <td>{f.name}</td>
                  <td>{f.department}</td>
                  <td>{f.total}</td>
                  <td>{f.approved}</td>
                  <td>{f.pending}</td>
                  <td>{f.rejected}</td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}>
                      <CalendarCheck2 size={13} aria-hidden="true" />
                      {f.coversTaken}
                    </span>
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
