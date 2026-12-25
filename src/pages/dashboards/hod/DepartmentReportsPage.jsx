import React, { useMemo } from 'react';
import { BarChart3, CalendarCheck2, Download, FileBarChart2, Printer, Users } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { getBackendConfig } from '../../../services/apiClient';
import { LEAVE_TYPES } from '../../../data/institutionalData';
import {
  escapeCsvCell,
  formatLeaveDateRange,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingHodQueueStatus,
  isRejectedStatus,
} from '../../../utils/leaveHelpers';

export function DepartmentReportsPage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    coverAssignments,
    notifications,
    getLeaveCoverProgress,
  } = useLeaveManagement();

  const deptApps = useMemo(
    () =>
      leaveApplications.filter(
        (app) =>
          app.department === user?.department &&
          app.approvalStatus !== 'Draft' &&
          !isCancelledOrWithdrawnStatus(app.approvalStatus)
      ),
    [leaveApplications, user?.department]
  );

  const deptAppIds = useMemo(() => new Set(deptApps.map((a) => a.id)), [deptApps]);

  const deptCovers = useMemo(
    () => coverAssignments.filter((ca) => deptAppIds.has(ca.leaveApplicationId)),
    [coverAssignments, deptAppIds]
  );

  const deptFaculty = useMemo(
    () =>
      facultyDirectory.filter(
        (f) =>
          f.department === user?.department &&
          Boolean(f.employeeId) &&
          (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty'))
      ),
    [facultyDirectory, user?.department]
  );

  const leaveTypeDist = useMemo(
    () =>
      LEAVE_TYPES.map((type) => ({
        type,
        count: deptApps.filter((a) => a.leaveType === type).length,
      })),
    [deptApps]
  );

  const facultySummary = useMemo(
    () =>
      deptFaculty.map((fac) => {
        const apps = deptApps.filter((a) => a.facultyId === fac.employeeId);
        const approved = apps.filter(
          (a) =>
            isApprovedStatus(a.approvalStatus) || a.approvalStatus === 'Forwarded to Principal'
        ).length;
        const pending = apps.filter((a) => isPendingHodQueueStatus(a.approvalStatus)).length;
        const rejected = apps.filter((a) => isRejectedStatus(a.approvalStatus)).length;
        const coversTaken = deptCovers.filter((c) => c.substituteId === fac.employeeId).length;
        return {
          employeeId: fac.employeeId,
          name: fac.name,
          total: apps.length,
          approved,
          pending,
          rejected,
          coversTaken,
        };
      }),
    [deptApps, deptCovers, deptFaculty]
  );

  const monthlyStats = useMemo(() => {
    const map = new Map();
    deptApps.forEach((app) => {
      const month = app.leaveDate.slice(0, 7);
      const curr = map.get(month) || { month, total: 0, approvedOrForwarded: 0, pending: 0, rejected: 0 };
      curr.total += 1;
      if (isApprovedStatus(app.approvalStatus) || app.approvalStatus === 'Forwarded to Principal') {
        curr.approvedOrForwarded += 1;
      } else if (isPendingHodQueueStatus(app.approvalStatus)) {
        curr.pending += 1;
      } else if (isRejectedStatus(app.approvalStatus)) {
        curr.rejected += 1;
      }
      map.set(month, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [deptApps]);

  const approvedOrForwardedCount = deptApps.filter(
    (a) => a.approvalStatus === 'Forwarded to Principal' || isApprovedStatus(a.approvalStatus)
  ).length;
  const pendingCount = deptApps.filter((a) => isPendingHodQueueStatus(a.approvalStatus)).length;
  const rejectedCount = deptApps.filter((a) => isRejectedStatus(a.approvalStatus)).length;
  const returnedCount = deptApps.filter(
    (a) => a.approvalStatus === 'Returned for Modification'
  ).length;

  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildHodNavItems({
    pendingApprovalsCount: pendingCount,
    unreadNotifications,
  });

  const stats = [
    { id: 'hr-total', label: 'Total Leave Applications', value: String(deptApps.length), note: getBackendConfig().isApiEnabled ? 'Live data' : 'Demonstration data', tone: 'navy' },
    { id: 'hr-approved', label: 'Forwarded / Approved', value: String(approvedOrForwardedCount), note: `Returned: ${returnedCount}`, tone: 'teal' },
    { id: 'hr-pending', label: 'Pending HOD Review', value: String(pendingCount), note: `Rejected: ${rejectedCount}`, tone: 'sky' },
    { id: 'hr-covers', label: 'Class-Cover Assignments', value: String(deptCovers.length), note: 'Confirmed peer substitutes', tone: 'slate' },
  ];

  const handleDownloadCsv = () => {
    const header = [
      'Application ID',
      'Faculty Name',
      'Employee ID',
      'Leave Date',
      'Leave Type',
      'Classes Covered',
      'Approval Status',
      'HOD Remarks',
    ];
    const rows = deptApps.map((app) => {
      const prog = getLeaveCoverProgress(app.id);
      return [
        app.id,
        app.facultyName,
        app.facultyId,
        formatLeaveDateRange(app.leaveDate, app.leaveEndDate),
        app.leaveType,
        `${prog.accepted}/${prog.total}`,
        app.approvalStatus,
        app.hodRemarks || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cse-department-leave-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell
      welcomeTitle="Department Leave Reports"
      welcomeSubtitle={`Consolidated analytical summary for ${user?.department} (Frontend Demonstration Data).`}
      navItems={navItems}
      stats={stats}
    >
      <section className="dash-quick-bar no-print" aria-label="Department Report Export">
        <div>
          <div className="dash-quick-bar__label">Export Department Report</div>
          <div className="dash-quick-bar__sub">
            All metrics reflect frontend demonstration records stored in local browser storage.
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

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="rep-type-dist">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="rep-type-dist" className="dash-panel__title">
              <BarChart3 size={16} aria-hidden="true" />
              Leave Type Distribution (Demo Data)
            </h2>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Leave Category</th>
                  <th scope="col">Applications</th>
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

        <section className="dash-panel" aria-labelledby="rep-monthly">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="rep-monthly" className="dash-panel__title">
              <FileBarChart2 size={16} aria-hidden="true" />
              Monthly Leave Statistics (Demo Data)
            </h2>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Total</th>
                  <th scope="col">Forwarded / Approved</th>
                  <th scope="col">Pending</th>
                  <th scope="col">Rejected</th>
                </tr>
              </thead>
              <tbody>
                {monthlyStats.map((m) => (
                  <tr key={m.month}>
                    <td className="dash-table__strong">{m.month}</td>
                    <td>{m.total}</td>
                    <td>{m.approvedOrForwarded}</td>
                    <td>{m.pending}</td>
                    <td>{m.rejected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="dash-panel" aria-labelledby="rep-faculty-summary">
        <div className="dash-panel__header">
          <h2 id="rep-faculty-summary" className="dash-panel__title">
            <Users size={16} aria-hidden="true" />
            Faculty-wise Leave &amp; Cover Summary (Demonstration Data)
          </h2>
          <span className="dash-panel__sub">{user?.department}</span>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Employee ID</th>
                <th scope="col">Faculty Name</th>
                <th scope="col">Leaves Filed</th>
                <th scope="col">HOD Approved / Final</th>
                <th scope="col">Pending</th>
                <th scope="col">Rejected</th>
                <th scope="col">Classes Covered for Peers</th>
              </tr>
            </thead>
            <tbody>
              {facultySummary.map((row, idx) => (
                <tr key={row.id || row.employeeId || `${row.name}-${idx}`}>
                  <td className="dash-table__strong">{row.employeeId}</td>
                  <td>{row.name}</td>
                  <td>{row.total}</td>
                  <td>{row.approved}</td>
                  <td>{row.pending}</td>
                  <td>{row.rejected}</td>
                  <td>{row.coversTaken}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="rep-cover-summary">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="rep-cover-summary" className="dash-panel__title">
            <CalendarCheck2 size={16} aria-hidden="true" />
            Class-Cover Assignment Log (Demonstration Data)
          </h2>
          <span className="dash-panel__sub">{deptCovers.length} records</span>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Date</th>
                <th scope="col">Class</th>
                <th scope="col">Subject</th>
                <th scope="col">Time</th>
                <th scope="col">Substitute Faculty</th>
              </tr>
            </thead>
            <tbody>
              {deptCovers.map((ca) => (
                <tr key={ca.id}>
                  <td className="dash-table__strong">{ca.leaveApplicationId}</td>
                  <td>{ca.leaveDate}</td>
                  <td>{ca.className}</td>
                  <td>{ca.subject}</td>
                  <td>
                    {ca.startTime}–{ca.endTime}
                  </td>
                  <td>{ca.substituteName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardShell>
  );
}
