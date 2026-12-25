import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarCheck2, CheckCircle2, Eye } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  formatLeaveDateRange,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingHodQueueStatus,
} from '../../../utils/leaveHelpers';

export function ClassCoverVerificationPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    verifyApplicationCoverIntegrity,
  } = useLeaveManagement();

  const [filterTab, setFilterTab] = useState('ALL');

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

  const enrichedApps = useMemo(
    () =>
      deptApps.map((app) => ({
        app,
        integrity: verifyApplicationCoverIntegrity(app.id),
      })),
    [deptApps, verifyApplicationCoverIntegrity]
  );

  const filteredList = useMemo(() => {
    if (filterTab === 'PENDING') {
      return enrichedApps.filter((e) => isPendingHodQueueStatus(e.app.approvalStatus));
    }
    if (filterTab === 'VERIFIED') {
      return enrichedApps.filter((e) => e.integrity.isValid);
    }
    if (filterTab === 'INCOMPLETE') {
      return enrichedApps.filter((e) => !e.integrity.isValid);
    }
    return enrichedApps;
  }, [enrichedApps, filterTab]);

  const pendingApprovalsCount = deptApps.filter((a) =>
    isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildHodNavItems({ pendingApprovalsCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Class Cover Verification"
      welcomeSubtitle={`Audit substitute assignments against the ${user?.department} timetable and verify coverage before approving requests.`}
      navItems={navItems}
    >
      <section className="dash-quick-bar" aria-label="Filter Cover Verification View">
        <div>
          <div className="dash-quick-bar__label">Verification Filter</div>
          <div className="dash-quick-bar__sub">
            Cross-checks substitute department, timetable slots, and double-booking conflicts
          </div>
        </div>
        <div className="dash-quick-bar__buttons">
          {[
            { id: 'ALL', label: `All (${enrichedApps.length})` },
            {
              id: 'PENDING',
              label: `Pending Review (${enrichedApps.filter((e) => isPendingHodQueueStatus(e.app.approvalStatus)).length})`,
            },
            {
              id: 'VERIFIED',
              label: `Fully Covered (${enrichedApps.filter((e) => e.integrity.isValid).length})`,
            },
            {
              id: 'INCOMPLETE',
              label: `Incomplete / Issues (${enrichedApps.filter((e) => !e.integrity.isValid).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`dash-action-btn dash-action-btn--sm ${
                filterTab === tab.id ? 'dash-action-btn--teal' : 'dash-action-btn--outline'
              }`}
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {filteredList.length === 0 ? (
        <section className="dash-panel">
          <div className="faculty-empty">No applications found in this verification category.</div>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredList.map(({ app, integrity }, idx) => (
            <section
              key={`${app.id}-${app.facultyId || ''}-${idx}`}
              className="dash-panel"
              aria-label={`Verification for ${app.id}`}
            >
              <div className="dash-panel__header dash-panel__header--light">
                <div>
                  <h2 className="dash-panel__title">
                    <CalendarCheck2 size={16} aria-hidden="true" />
                    {app.id} · {app.facultyName} —{' '}
                    {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)} ({app.leaveType})
                  </h2>
                  <div className="dash-panel__sub">
                    Application Status: <strong>{app.approvalStatus}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
                  <span
                    className={`dash-status-pill dash-status-pill--${
                      integrity.isValid ? 'approved' : 'rejected'
                    }`}
                  >
                    {integrity.isValid
                      ? 'Verified · Eligible for Approval'
                      : isApprovedStatus(app.approvalStatus)
                      ? 'Cover Audit Alert'
                      : 'Blocked · Cover Issue'}
                  </span>
                  <Link
                    to={`/hod/application/${app.id}`}
                    className="dash-action-btn dash-action-btn--navy dash-action-btn--sm"
                  >
                    <Eye size={13} aria-hidden="true" />
                    Inspect Application
                  </Link>
                </div>
              </div>

              <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {integrity.isValid ? (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      color: 'var(--dash-teal-text)',
                    }}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Timetable consistency check passed for all {integrity.slotChecks.length} affected
                    classes.
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      color: 'var(--dash-rose-text)',
                    }}
                  >
                    <AlertTriangle size={16} aria-hidden="true" />
                    {integrity.issues.join(' | ')}
                  </div>
                )}

                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th scope="col">Class</th>
                        <th scope="col">Subject</th>
                        <th scope="col">Day &amp; Time</th>
                        <th scope="col">Assigned Substitute</th>
                        <th scope="col">Timetable Audit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {integrity.slotChecks.map((slot) => (
                        <tr key={slot.id}>
                          <td className="dash-table__strong">{slot.className}</td>
                          <td>{slot.subject}</td>
                          <td>
                            {slot.dayName} · {slot.startTime}–{slot.endTime}
                          </td>
                          <td>
                            {slot.assignment
                              ? `${slot.assignment.substituteName} (${slot.assignment.substituteId})`
                              : 'Unassigned'}
                          </td>
                          <td>
                            <span
                              className={`dash-status-pill dash-status-pill--${getStatusTone(
                                slot.isSlotValid ? 'Accepted' : 'Invalid'
                              )}`}
                            >
                              {slot.isSlotValid ? 'Consistent' : slot.slotIssues[0] || 'Incomplete'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
