import React, { useMemo, useState } from 'react';
import { Calendar } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { CalendarDayLeavesModal } from '../../../components/dashboard/CalendarDayLeavesModal';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { DEPARTMENTS } from '../../../data/institutionalData';
import {
  doesDateOverlapApplication,
  doesMonthOverlapApplication,
  formatLeaveDateRange,
  getCalendarShortStatus,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingPrincipalQueueStatus,
  isRejectedStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalLeaveCalendarPage() {
  const { user } = useAuth();
  const { leaveApplications, notifications, getLeaveCoverProgress } = useLeaveManagement();

  const [monthFilter, setMonthFilter] = useState('2026-12');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [selectedDay, setSelectedDay] = useState(null);

  const submittedApps = useMemo(
    () =>
      leaveApplications.filter(
        (a) => a.approvalStatus !== 'Draft' && !isCancelledOrWithdrawnStatus(a.approvalStatus)
      ),
    [leaveApplications]
  );

  const filteredLeaves = useMemo(
    () =>
      submittedApps
        .filter((app) => {
          if (monthFilter && !doesMonthOverlapApplication(monthFilter, app)) return false;
          if (deptFilter !== 'ALL' && app.department !== deptFilter) return false;
          return true;
        })
        .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate)),
    [deptFilter, monthFilter, submittedApps]
  );

  const calendarDays = useMemo(() => {
    const [y, m] = (monthFilter || '2026-12').split('-').map(Number);
    if (!y || !m) return [];
    const firstDay = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i += 1) {
      cells.push({ empty: true, key: `pad-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const leavesOnDay = filteredLeaves.filter((l) => doesDateOverlapApplication(dateStr, l));
      cells.push({ empty: false, key: dateStr, day: d, dateStr, leavesOnDay });
    }
    return cells;
  }, [filteredLeaves, monthFilter]);

  const pendingFinalCount = submittedApps.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Institutional Leave Calendar"
      welcomeSubtitle="Monitor Principal-approved faculty leaves, pending Principal approvals, and department-wise absences."
      navItems={navItems}
    >
      <section className="dash-panel" aria-label="Calendar Filters">
        <div className="dash-panel__body">
          <div className="faculty-form-grid faculty-form-grid--2">
            <div className="faculty-field">
              <label htmlFor="pri-cal-month" className="faculty-field__label">
                Filter by Month
              </label>
              <input
                id="pri-cal-month"
                type="month"
                className="faculty-field__input"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-cal-dept" className="faculty-field__label">
                Filter by Department
              </label>
              <select
                id="pri-cal-dept"
                className="faculty-field__select"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <option value="ALL">All Departments</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', marginTop: 'var(--space-2)' }}>
            <span className="dash-status-pill dash-status-pill--approved">Approved Leave</span>
            <span className="dash-status-pill dash-status-pill--pending">
              Pending Principal Approval
            </span>
            <span className="dash-status-pill dash-status-pill--info">In HOD Review</span>
            <span className="dash-status-pill dash-status-pill--rejected">Rejected</span>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-cal-grid">
        <div className="dash-panel__header">
          <h2 id="pri-cal-grid" className="dash-panel__title">
            <Calendar size={16} aria-hidden="true" />
            Institutional Monthly Calendar ({monthFilter})
          </h2>
          <span className="dash-panel__sub">
            {filteredLeaves.length} leave(s) in view · Click any day to view faculty leaves
          </span>
        </div>

        <div className="dash-panel__body">
          <div
            className="dash-cal-scroll"
            tabIndex={0}
            role="region"
            aria-label="Institutional monthly leave calendar"
          >
            <div className="dash-cal-weekdays">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="dash-cal-grid">
            {calendarDays.map((cell) =>
              cell.empty ? (
                <div key={cell.key} className="dash-cal-cell--empty" />
              ) : (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() =>
                    setSelectedDay({ dateStr: cell.dateStr, leaves: cell.leavesOnDay })
                  }
                  className={`dash-cal-cell ${
                    cell.leavesOnDay.length > 0 ? 'dash-cal-cell--interactive' : ''
                  }`}
                  aria-label={`${cell.dateStr}: ${cell.leavesOnDay.length} faculty leave(s). Click to view details.`}
                >
                  <div className="dash-cal-cell__head">
                    <span className="dash-cal-cell__day">{cell.day}</span>
                    {cell.leavesOnDay.length > 0 && (
                      <span className="dash-cal-cell__count">{cell.leavesOnDay.length}</span>
                    )}
                  </div>
                  {cell.leavesOnDay.slice(0, 2).map((lv, idx) => {
                    const approved = isApprovedStatus(lv.approvalStatus);
                    const pendingPri = isPendingPrincipalQueueStatus(lv.approvalStatus);
                    const rejected = isRejectedStatus(lv.approvalStatus);
                    const variant = approved
                      ? 'approved'
                      : pendingPri
                      ? 'pending'
                      : rejected
                      ? 'rejected'
                      : 'info';

                    return (
                      <span
                        key={`${lv.id}-${lv.facultyId || ''}-${idx}`}
                        className={`dash-cal-pill dash-cal-pill--${variant}`}
                      >
                        {lv.facultyName.split(' ').slice(-1)[0]} ·{' '}
                        {getCalendarShortStatus(lv.approvalStatus)}
                      </span>
                    );
                  })}
                  {cell.leavesOnDay.length > 2 && (
                    <span
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        color: 'var(--dash-link)',
                      }}
                    >
                      +{cell.leavesOnDay.length - 2} more on leave
                    </span>
                  )}
                </button>
              )
            )}
            </div>
          </div>
        </div>
      </section>

      <CalendarDayLeavesModal
        selectedDay={selectedDay}
        onClose={() => setSelectedDay(null)}
        applicationRoutePrefix="/principal/application"
        showDepartment
        getLeaveCoverProgress={getLeaveCoverProgress}
      />

      <section className="dash-panel" aria-labelledby="pri-cal-list">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 id="pri-cal-list" className="dash-panel__title">
            <Calendar size={16} aria-hidden="true" />
            Scheduled Institutional Absences ({monthFilter})
          </h2>
        </div>
        {filteredLeaves.length === 0 ? (
          <div className="faculty-empty">No leaves matching the selected month and department.</div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Faculty</th>
                  <th scope="col">Department</th>
                  <th scope="col">Leave Type</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeaves.map((lv, idx) => (
                  <tr key={`${lv.id}-${lv.facultyId || ''}-${idx}`}>
                    <td className="dash-table__strong">
                      {formatLeaveDateRange(lv.leaveDate, lv.leaveEndDate)}
                    </td>
                    <td>{lv.facultyName}</td>
                    <td>{lv.department}</td>
                    <td>{lv.leaveType}</td>
                    <td>
                      <span
                        className={`dash-status-pill dash-status-pill--${getStatusTone(
                          lv.approvalStatus
                        )}`}
                      >
                        {lv.approvalStatus}
                      </span>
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
