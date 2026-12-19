import React, { useMemo } from 'react';
import { History } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';

export function LeaveHistoryPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    coverRequests,
    notifications,
    approvalHistory,
  } = useLeaveManagement();

  const myAppIds = useMemo(
    () =>
      new Set(
        leaveApplications
          .filter((a) => a.facultyId === user?.employeeId)
          .map((a) => a.id)
      ),
    [leaveApplications, user?.employeeId]
  );

  const myHistory = useMemo(
    () =>
      approvalHistory
        .filter((item) => myAppIds.has(item.leaveApplicationId))
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [approvalHistory, myAppIds]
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
      welcomeTitle="Chronological Leave History"
      welcomeSubtitle="Complete audit trail showing timestamps, actions, and responsible faculty or institutional officers."
      navItems={navItems}
    >
      <section className="dash-panel" aria-labelledby="leave-history-heading">
        <div className="dash-panel__header">
          <h2 id="leave-history-heading" className="dash-panel__title">
            <History size={16} aria-hidden="true" />
            Application Action Log ({myHistory.length} events)
          </h2>
          <span className="dash-panel__sub">Chronological order (newest first)</span>
        </div>

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Application ID</th>
                <th scope="col">Action</th>
                <th scope="col">Responsible Person</th>
                <th scope="col">Role</th>
                <th scope="col">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {myHistory.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {new Date(entry.timestamp).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="dash-table__strong">{entry.leaveApplicationId}</td>
                  <td>{entry.action}</td>
                  <td>{entry.actor}</td>
                  <td>
                    <span className="dash-status-pill dash-status-pill--info">
                      {entry.actorRole}
                    </span>
                  </td>
                  <td>{entry.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardShell>
  );
}
