import React, { useMemo, useState } from 'react';
import { CheckCircle2, Inbox, XCircle } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';

function getStatusTone(status) {
  if (status === 'Accepted') return 'approved';
  if (status === 'Declined') return 'rejected';
  return 'pending';
}

export function IncomingCoverPage() {
  const { user } = useAuth();
  const { coverRequests, notifications, respondToCoverRequest } = useLeaveManagement();
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const incomingRequests = useMemo(
    () => coverRequests.filter((cr) => cr.substituteId === user?.employeeId),
    [coverRequests, user?.employeeId]
  );

  const pendingIncomingCount = incomingRequests.filter((cr) => cr.status === 'Pending').length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildFacultyNavItems({ pendingIncomingCount, unreadNotifications });

  const handleDecision = async (req, decision) => {
    setFeedback({ type: '', text: '' });
    const res = await respondToCoverRequest(req.id, decision);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.message });
      return;
    }

    setFeedback({
      type: decision === 'Accepted' ? 'success' : 'error',
      text:
        decision === 'Accepted'
          ? `Accepted cover request for ${req.requesterName} (${req.className} ${req.subject} on ${req.leaveDate}).`
          : `Declined cover request for ${req.requesterName}. The slot is now open for reassignment.`,
    });
  };

  return (
    <DashboardShell
      welcomeTitle="Incoming Cover Requests"
      welcomeSubtitle="Respond to peer class-cover requests from colleagues within your department."
      navItems={navItems}
    >
      {feedback.text && (
        <div
          className={`dash-action-notice ${
            feedback.type === 'error'
              ? 'dash-action-notice--error'
              : 'dash-action-notice--success'
          }`}
          role="status"
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className="dash-action-notice__close"
            onClick={() => setFeedback({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="dash-panel" aria-labelledby="incoming-cover-heading">
        <div className="dash-panel__header">
          <h2 id="incoming-cover-heading" className="dash-panel__title">
            <Inbox size={16} aria-hidden="true" />
            Requests Addressed to {user?.name}
          </h2>
          <span className="dash-panel__sub">{pendingIncomingCount} pending response</span>
        </div>

        {incomingRequests.length === 0 ? (
          <div className="faculty-empty">No incoming class-cover requests at this time.</div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Requesting Faculty</th>
                  <th scope="col">Leave Date</th>
                  <th scope="col">Class</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Time</th>
                  <th scope="col">Department</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {incomingRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="dash-table__strong">{req.requesterName}</td>
                    <td>{req.leaveDate}</td>
                    <td>{req.className}</td>
                    <td>{req.subject}</td>
                    <td>
                      {req.startTime}–{req.endTime}
                    </td>
                    <td>{req.department}</td>
                    <td>
                      <span className={`dash-status-pill dash-status-pill--${getStatusTone(req.status)}`}>
                        {req.status}
                      </span>
                    </td>
                    <td>
                      {req.status === 'Pending' ? (
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="dash-action-btn dash-action-btn--emerald dash-action-btn--sm"
                            onClick={() => handleDecision(req, 'Accepted')}
                          >
                            <CheckCircle2 size={13} aria-hidden="true" />
                            Accept
                          </button>
                          <button
                            type="button"
                            className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                            onClick={() => handleDecision(req, 'Declined')}
                          >
                            <XCircle size={13} aria-hidden="true" />
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--dash-muted)' }}>
                          Responded
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
