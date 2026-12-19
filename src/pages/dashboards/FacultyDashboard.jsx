import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CalendarCheck2, FilePlus2, FileText } from 'lucide-react';
import { DragReorderPanel } from '../../components/common/DragReorderPanel';
import { DashboardShell } from '../../components/dashboard/DashboardShell';
import { SemesterLeaveBalancePanel } from '../../components/dashboard/SemesterLeaveBalancePanel';
import { buildFacultyNavItems } from '../../components/dashboard/facultyNav';
import { useAuth } from '../../context/AuthContext';
import { useLeaveManagement } from '../../context/LeaveManagementContext';
import {
  formatLeaveDateRange,
  getApprovalStageLabel,
  getCurrentSemester,
  getLeaveCategoryBadgeTone,
  getLocalTodayIso,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingPipelineStatus,
  isRejectedStatus,
} from '../../utils/leaveHelpers';

export function FacultyDashboard() {
  const { user } = useAuth();
  const {
    leaveApplications,
    coverRequests,
    notifications,
    getLeaveCoverProgress,
    getFacultyClSummary,
    getFacultySclSummary,
  } = useLeaveManagement();

  const currentSemester = useMemo(() => getCurrentSemester(), []);
  const clSummary = useMemo(
    () => getFacultyClSummary(user?.employeeId, currentSemester.id),
    [currentSemester.id, getFacultyClSummary, user?.employeeId]
  );
  const sclSummary = useMemo(
    () => getFacultySclSummary(user?.employeeId, currentSemester.id),
    [currentSemester.id, getFacultySclSummary, user?.employeeId]
  );

  const myApplications = useMemo(
    () => leaveApplications.filter((app) => app.facultyId === user?.employeeId),
    [leaveApplications, user?.employeeId]
  );

  const myIncomingRequests = useMemo(
    () => coverRequests.filter((cr) => cr.substituteId === user?.employeeId),
    [coverRequests, user?.employeeId]
  );

  const pendingIncoming = useMemo(
    () => myIncomingRequests.filter((cr) => cr.status === 'Pending'),
    [myIncomingRequests]
  );

  const myNotifications = useMemo(
    () => notifications.filter((n) => n.recipientId === user?.employeeId),
    [notifications, user?.employeeId]
  );

  const unreadCount = useMemo(
    () => myNotifications.filter((n) => !n.read).length,
    [myNotifications]
  );

  const pendingApps = myApplications.filter((a) => isPendingPipelineStatus(a.approvalStatus));
  const approvedApps = myApplications.filter((a) => isApprovedStatus(a.approvalStatus));
  const rejectedApps = myApplications.filter((a) => isRejectedStatus(a.approvalStatus));

  const todayIso = getLocalTodayIso();
  const upcomingLeave = myApplications
    .filter(
      (a) =>
        (a.leaveEndDate || a.leaveDate) >= todayIso &&
        !isRejectedStatus(a.approvalStatus) &&
        !isCancelledOrWithdrawnStatus(a.approvalStatus)
    )
    .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate))[0];

  const stats = [
    {
      id: 'total',
      label: 'Leave applications',
      value: String(myApplications.length),
      note: 'All recorded requests',
      tone: 'navy',
    },
    {
      id: 'pending',
      label: 'Pending requests',
      value: String(pendingApps.length),
      note: 'Draft, Returned, or In Review',
      tone: 'sky',
    },
    {
      id: 'approved',
      label: 'Approved leaves',
      value: String(approvedApps.length),
      note: 'Sanctioned by institution',
      tone: 'teal',
    },
    {
      id: 'rejected',
      label: 'Rejected leaves',
      value: String(rejectedApps.length),
      note: 'Declined applications',
      tone: 'rose',
    },
    {
      id: 'upcoming',
      label: 'Upcoming leave',
      value: upcomingLeave
        ? formatLeaveDateRange(upcomingLeave.leaveDate, upcomingLeave.leaveEndDate)
        : 'None',
      note: upcomingLeave ? `${upcomingLeave.leaveType}` : 'No scheduled upcoming leave',
      tone: 'slate',
    },
    {
      id: 'cover-pending',
      label: 'Incoming cover requests',
      value: String(pendingIncoming.length),
      note: 'Peer substitute queue',
      tone: 'sky',
    },
  ];

  const activeDraftOrPending =
    myApplications.find((app) => app.approvalStatus === 'Draft') ||
    myApplications.find((app) => app.approvalStatus === 'Returned for Modification') ||
    myApplications.find((app) => isPendingPipelineStatus(app.approvalStatus));
  const activeCoverProgress = activeDraftOrPending
    ? getLeaveCoverProgress(activeDraftOrPending.id)
    : null;

  const navItems = buildFacultyNavItems({
    pendingIncomingCount: pendingIncoming.length,
    unreadNotifications: unreadCount,
  });

  const assignedSummary =
    user?.assignedSections?.length || user?.assignedSubjects?.length
      ? `ID: ${user.employeeId} · Sections: ${(user.assignedSections || []).join(', ')} · Subjects: ${(user.assignedSubjects || []).join(', ')}`
      : 'Manage your leave applications, coordinate peer class coverage, and respond to substitute requests.';

  return (
    <DashboardShell
      welcomeTitle={`Welcome, ${user?.name}`}
      welcomeSubtitle={assignedSummary}
      navItems={navItems}
      primaryAction={{
        label: 'Apply for Leave',
        to: '/faculty/apply-leave',
        icon: <FilePlus2 size={16} aria-hidden="true" />,
      }}
      stats={stats}
    >
      {/* Semester Casual Leave (CL) & Special Casual Leave (SCL) Balance Tables */}
      <SemesterLeaveBalancePanel
        headingId="faculty-cl-balance"
        title={`Casual Leave (CL) Balance — ${currentSemester.id}`}
        code="CL"
        semesterShortLabel={currentSemester.shortLabel}
        summary={clSummary}
      />

      <SemesterLeaveBalancePanel
        headingId="faculty-scl-balance"
        title={`Special Casual Leave (SCL) Balance — ${currentSemester.id}`}
        code="SCL"
        semesterShortLabel={currentSemester.shortLabel}
        summary={sclSummary}
      />

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="faculty-cover-status">
          <div className="dash-panel__header">
            <h2 id="faculty-cover-status" className="dash-panel__title">
              <CalendarCheck2 size={16} aria-hidden="true" />
              Class Cover Status
            </h2>
            <Link to="/faculty/class-cover" className="dash-panel__sub">
              Manage Covers →
            </Link>
          </div>

          {activeCoverProgress && activeCoverProgress.slots.length > 0 ? (
            <ul className="dash-list">
              {activeCoverProgress.slots.map((slot) => (
                <li key={slot.id} className="dash-list__item">
                  <div>
                    <div className="dash-list__title">
                      {slot.className} — {slot.subject}
                    </div>
                    <div className="dash-list__meta">
                      {slot.date || activeDraftOrPending.leaveDate} · {slot.startTime}–{slot.endTime} ·{' '}
                      {slot.assignment
                        ? `Covered by ${slot.assignment.substituteName}`
                        : slot.latestRequest
                        ? `Requested: ${slot.latestRequest.substituteName}`
                        : 'Substitute not assigned'}
                    </div>
                  </div>
                  <span className={`dash-status-pill dash-status-pill--${getStatusTone(slot.coverStatus)}`}>
                    {slot.coverStatus}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="faculty-empty">No active leave cover slots found.</div>
          )}
        </section>

        <section className="dash-panel" aria-labelledby="faculty-notifications">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="faculty-notifications" className="dash-panel__title">
              <Bell size={16} aria-hidden="true" />
              Notifications
            </h2>
            <Link to="/faculty/notifications" className="dash-panel__sub">
              View All ({unreadCount} unread) →
            </Link>
          </div>
          <ul className="dash-list">
            {myNotifications.slice(0, 4).map((note) => (
              <li key={note.id} className="dash-list__item">
                <div>
                  <div className="dash-list__title">{note.title}</div>
                  <div className="dash-list__meta">{note.message}</div>
                </div>
                <span className="dash-list__time">
                  {new Date(note.timestamp).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="dash-panel" aria-labelledby="faculty-recent-leaves">
        <div className="dash-panel__header">
          <h2 id="faculty-recent-leaves" className="dash-panel__title">
            <FileText size={16} aria-hidden="true" />
            Recent Leave Applications
          </h2>
          <Link to="/faculty/leave-requests" className="dash-panel__sub">
            View All Requests <ArrowRight size={12} style={{ display: 'inline' }} aria-hidden="true" />
          </Link>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Leave Date</th>
                <th scope="col">Leave Type</th>
                <th scope="col">Class Cover</th>
                <th scope="col">Approval Status</th>
              </tr>
            </thead>
            <tbody>
              {myApplications.slice(0, 5).map((app, idx) => {
                const progress = getLeaveCoverProgress(app.id);
                return (
                  <tr key={`${app.id}-${idx}`}>
                    <td className="dash-table__strong">{app.id}</td>
                    <td>
                      {app.leaveDate}
                      {app.leaveEndDate && app.leaveEndDate !== app.leaveDate
                        ? ` to ${app.leaveEndDate}`
                        : ''}
                    </td>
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
                      {progress.accepted}/{progress.total} Covered
                    </td>
                    <td>
                      <span
                        className={`dash-status-pill dash-status-pill--${getStatusTone(
                          app.approvalStatus
                        )}`}
                      >
                        {app.approvalStatus}
                      </span>
                      <div style={{ fontSize: '0.72rem', color: 'var(--dash-muted)', marginTop: '3px' }}>
                        {getApprovalStageLabel(app)}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <DragReorderPanel
        storageKey={`fac_priorities_${user?.employeeId || 'demo'}`}
        title="Faculty Worklist Priorities"
        subtitle="Drag any task handle (or use arrows) to prioritize your actions"
        initialItems={[
          {
            id: 'fac-p-cover',
            title: `Respond to Pending Incoming Cover Requests (${pendingIncoming.length})`,
            meta: 'Accept or decline peer class-cover invitations promptly',
            to: '/faculty/incoming-cover',
          },
          {
            id: 'fac-p-apply',
            title: 'Coordinate Substitute Coverage Before Applying',
            meta: 'Verify timetable slots and confirm peer substitute coverage',
            to: '/faculty/class-cover',
          },
          {
            id: 'fac-p-req',
            title: 'Monitor Submitted Leave & Approval Progress',
            meta: `Current CL Remaining: ${clSummary.remainingDays} day(s) in ${currentSemester.id}`,
            to: '/faculty/leave-requests',
          },
        ]}
      />
    </DashboardShell>
  );
}
