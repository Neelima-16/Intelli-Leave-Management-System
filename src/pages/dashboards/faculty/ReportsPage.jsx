import React, { useMemo } from 'react';
import { CalendarCheck2, Download, FileBarChart2, Printer } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { getBackendConfig } from '../../../services/apiClient';
import {
  escapeCsvCell,
  formatLeaveDateRange,
  isApprovedStatus,
  isPendingPipelineStatus,
  isRejectedStatus,
} from '../../../utils/leaveHelpers';

export function ReportsPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    coverRequests,
    coverAssignments,
    notifications,
    getLeaveCoverProgress,
  } = useLeaveManagement();

  const myApps = useMemo(
    () => leaveApplications.filter((a) => a.facultyId === user?.employeeId),
    [leaveApplications, user?.employeeId]
  );

  const myAppIds = useMemo(() => new Set(myApps.map((a) => a.id)), [myApps]);

  const myCoverAssignments = useMemo(
    () => coverAssignments.filter((ca) => myAppIds.has(ca.leaveApplicationId)),
    [coverAssignments, myAppIds]
  );

  const approvedCount = myApps.filter((a) => isApprovedStatus(a.approvalStatus)).length;
  const pendingCount = myApps.filter((a) => isPendingPipelineStatus(a.approvalStatus)).length;
  const rejectedCount = myApps.filter((a) => isRejectedStatus(a.approvalStatus)).length;

  const pendingIncomingCount = coverRequests.filter(
    (cr) => cr.substituteId === user?.employeeId && cr.status === 'Pending'
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildFacultyNavItems({ pendingIncomingCount, unreadNotifications });

  const stats = [
    { id: 'r-total', label: 'Total Applications', value: String(myApps.length), note: getBackendConfig().isApiEnabled ? 'Live data' : 'Demonstration data', tone: 'navy' },
    { id: 'r-approved', label: 'Approved Leaves', value: String(approvedCount), note: 'Final sanction granted', tone: 'teal' },
    { id: 'r-pending', label: 'Pending / Draft', value: String(pendingCount), note: 'In progress', tone: 'sky' },
    { id: 'r-covers', label: 'Confirmed Class Covers', value: String(myCoverAssignments.length), note: `Rejected leaves: ${rejectedCount}`, tone: 'slate' },
  ];

  const handleDownloadCsv = () => {
    const header = [
      'Application ID',
      'Faculty Name',
      'Department',
      'Leave Date',
      'Leave Type',
      'Reason',
      'Classes Covered',
      'Approval Status',
    ];
    const rows = myApps.map((app) => {
      const prog = getLeaveCoverProgress(app.id);
      return [
        app.id,
        app.facultyName,
        app.department,
        formatLeaveDateRange(app.leaveDate, app.leaveEndDate),
        app.leaveType,
        app.reason,
        `${prog.accepted}/${prog.total}`,
        app.approvalStatus,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `intelli-leave-report-${user?.employeeId || 'faculty'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell
      welcomeTitle="Faculty Leave & Cover Reports"
      welcomeSubtitle="Summary report of your leave applications and class-cover assignments (Frontend Demonstration Data)."
      navItems={navItems}
      stats={stats}
    >
      <section className="dash-quick-bar no-print" aria-label="Report Export Actions">
        <div>
          <div className="dash-quick-bar__label">Export Demonstration Report</div>
          <div className="dash-quick-bar__sub">
            All figures reflect local browser demonstration records only.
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

      <section className="dash-panel" aria-labelledby="report-app-summary">
        <div className="dash-panel__header">
          <h2 id="report-app-summary" className="dash-panel__title">
            <FileBarChart2 size={16} aria-hidden="true" />
            Leave Application Summary (Demonstration Data)
          </h2>
          <span className="dash-panel__sub">{myApps.length} applications</span>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Date</th>
                <th scope="col">Type</th>
                <th scope="col">Reason</th>
                <th scope="col">Cover Ratio</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {myApps.map((app, idx) => {
                const prog = getLeaveCoverProgress(app.id);
                return (
                  <tr key={`${app.id}-${idx}`}>
                    <td className="dash-table__strong">{app.id}</td>
                    <td>{formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}</td>
                    <td>{app.leaveType}</td>
                    <td>{app.reason}</td>
                    <td>
                      {prog.accepted}/{prog.total}
                    </td>
                    <td>{app.approvalStatus}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="report-cover-summary">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="report-cover-summary" className="dash-panel__title">
            <CalendarCheck2 size={16} aria-hidden="true" />
            Confirmed Class-Cover Summary (Demonstration Data)
          </h2>
          <span className="dash-panel__sub">{myCoverAssignments.length} assignments</span>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Date</th>
                <th scope="col">Time</th>
                <th scope="col">Class</th>
                <th scope="col">Subject</th>
                <th scope="col">Substitute Faculty</th>
              </tr>
            </thead>
            <tbody>
              {myCoverAssignments.map((ca) => (
                <tr key={ca.id}>
                  <td className="dash-table__strong">{ca.leaveApplicationId}</td>
                  <td>{ca.leaveDate}</td>
                  <td>
                    {ca.startTime}–{ca.endTime}
                  </td>
                  <td>{ca.className}</td>
                  <td>{ca.subject}</td>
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
