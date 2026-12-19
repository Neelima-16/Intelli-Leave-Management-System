import React, { useMemo } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { SwipeActionRow } from '../../../components/common/SwipeActionRow';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';

export function NotificationsPage() {
  const { user } = useAuth();
  const {
    coverRequests,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useLeaveManagement();

  const myNotifications = useMemo(
    () => notifications.filter((n) => n.recipientId === user?.employeeId),
    [notifications, user?.employeeId]
  );

  const unreadCount = myNotifications.filter((n) => !n.read).length;
  const pendingIncomingCount = coverRequests.filter(
    (cr) => cr.substituteId === user?.employeeId && cr.status === 'Pending'
  ).length;
  const navItems = buildFacultyNavItems({
    pendingIncomingCount,
    unreadNotifications: unreadCount,
  });

  return (
    <DashboardShell
      welcomeTitle="Notifications"
      welcomeSubtitle="Track class-cover confirmations, incoming requests, and institutional approval status updates."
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
      <section className="dash-panel" aria-labelledby="notifications-list-heading">
        <div className="dash-panel__header">
          <h2 id="notifications-list-heading" className="dash-panel__title">
            <Bell size={16} aria-hidden="true" />
            Institutional Activity Alerts
          </h2>
          <span className="dash-panel__sub">{unreadCount} unread</span>
        </div>

        {myNotifications.length === 0 ? (
          <div className="faculty-empty">No notifications found for your account.</div>
        ) : (
          <ul className="dash-list">
            {myNotifications.map((note) => (
              <SwipeActionRow
                key={note.id}
                actionLabel="Mark Read"
                canSwipe={!note.read}
                onAction={() => markNotificationRead(note.id)}
                style={{
                  backgroundColor: note.read ? 'var(--dash-surface)' : 'var(--dash-surface-unread)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="dash-list__title">{note.title}</span>
                    <span className="dash-status-pill dash-status-pill--info">
                      {note.type}
                    </span>
                    {!note.read && (
                      <span className="dash-status-pill dash-status-pill--approved">Unread</span>
                    )}
                  </div>
                  <div className="dash-list__meta" style={{ marginTop: '4px' }}>
                    {note.message}
                  </div>
                </div>

                <div className="dash-notification-actions">
                  <span className="dash-list__time">
                    {new Date(note.timestamp).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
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
