import React, { useMemo } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { SwipeActionRow } from '../../../components/common/SwipeActionRow';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { formatDateTime, isPendingHodQueueStatus } from '../../../utils/leaveHelpers';

export function HodNotificationsPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useLeaveManagement();

  const myNotifications = useMemo(
    () => notifications.filter((n) => n.recipientId === user?.employeeId),
    [notifications, user?.employeeId]
  );

  const unreadCount = myNotifications.filter((n) => !n.read).length;
  const pendingApprovalsCount = leaveApplications.filter(
    (a) => a.department === user?.department && isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const navItems = buildHodNavItems({
    pendingApprovalsCount,
    unreadNotifications: unreadCount,
  });

  return (
    <DashboardShell
      welcomeTitle="HOD Notifications"
      welcomeSubtitle={`Departmental alerts for ${user?.department}: new submissions, resubmissions, cover checks, and review outcomes.`}
      navItems={navItems}
      primaryAction={
        unreadCount > 0
          ? {
              label: 'Mark All as Read',
              icon: <CheckCheck size={16} aria-hidden="true" />,
              onClick: () => markAllNotificationsRead(user?.employeeId),
            }
          : null
      }
    >
      <section className="dash-panel" aria-labelledby="hod-notif-heading">
        <div className="dash-panel__header">
          <h2 id="hod-notif-heading" className="dash-panel__title">
            <Bell size={16} aria-hidden="true" />
            Departmental Alerts
          </h2>
          <span className="dash-panel__sub">{unreadCount} unread</span>
        </div>

        {myNotifications.length === 0 ? (
          <div className="faculty-empty">No notifications found.</div>
        ) : (
          <ul className="dash-list">
            {myNotifications.map((note) => (
              <SwipeActionRow
                key={note.id}
                actionLabel="Mark Read"
                canSwipe={!note.read}
                onAction={() => markNotificationRead(note.id)}
                style={{ backgroundColor: note.read ? 'var(--dash-surface)' : 'var(--dash-surface-unread)' }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="dash-list__title">{note.title}</span>
                    <span className="dash-status-pill dash-status-pill--info">{note.type}</span>
                    {!note.read && (
                      <span className="dash-status-pill dash-status-pill--approved">Unread</span>
                    )}
                  </div>
                  <div className="dash-list__meta" style={{ marginTop: '4px' }}>
                    {note.message}
                  </div>
                </div>

                <div className="dash-notification-actions">
                  <span className="dash-list__time">{formatDateTime(note.timestamp)}</span>
                  {!note.read && (
                    <button
                      type="button"
                      className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                      onClick={() => markNotificationRead(note.id)}
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </SwipeActionRow>
            ))}
          </ul>
        )}
      </section>
    </DashboardShell>
  );
}
