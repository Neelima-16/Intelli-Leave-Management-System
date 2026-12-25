import React, { useMemo, useState } from 'react';
import { Calendar, Users } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { CalendarDayLeavesModal } from '../../../components/dashboard/CalendarDayLeavesModal';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import {
  doesDateOverlapApplication,
  doesMonthOverlapApplication,
  formatLeaveDateRange,
  getCalendarShortStatus,
  getStatusTone,
  isApprovedStatus,
  isCancelledOrWithdrawnStatus,
  isPendingHodQueueStatus,
  isRejectedStatus,
} from '../../../utils/leaveHelpers';

export function LeaveCalendarPage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    coverAssignments,
    notifications,
    getLeaveCoverProgress,
  } = useLeaveManagement();

  const [monthFilter, setMonthFilter] = useState('2026-12');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [selectedDay, setSelectedDay] = useState(null);

  const deptFaculty = useMemo(
    () =>
      facultyDirectory.filter(
        (f) =>
          f.department === user?.department &&
          (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty'))
      ),
    [facultyDirectory, user?.department]
  );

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

  const filteredLeaves = useMemo(
    () =>
      deptApps
        .filter((app) => {
          if (monthFilter && !doesMonthOverlapApplication(monthFilter, app)) return false;
          if (facultyFilter !== 'ALL' && app.facultyId !== facultyFilter) return false;
          return true;
        })
        .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate)),
    [deptApps, facultyFilter, monthFilter]
  );

  const filteredSubstitutes = useMemo(
    () =>
      coverAssignments
        .filter((ca) => {
          if (!deptAppIds.has(ca.leaveApplicationId)) return false;
          if (monthFilter && !ca.leaveDate.startsWith(monthFilter)) return false;
          if (facultyFilter !== 'ALL' && ca.substituteId !== facultyFilter) return false;
          return true;
        })
        .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate)),
    [coverAssignments, deptAppIds, facultyFilter, monthFilter]
  );

  // Build monthly calendar grid cells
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
      const coversOnDay = filteredSubstitutes.filter((c) => c.leaveDate === dateStr);
      cells.push({ empty: false, key: dateStr, day: d, dateStr, leavesOnDay, coversOnDay });
    }
    return cells;
  }, [filteredLeaves, filteredSubstitutes, monthFilter]);

  const pendingApprovalsCount = deptApps.filter((a) =>
    isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildHodNavItems({ pendingApprovalsCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Department Leave Calendar"
      welcomeSubtitle={`View scheduled faculty absences, pending leave requests, approved leaves, and assigned substitutes for ${user?.department}.`}
      navItems={navItems}
    >
      <section className="dash-panel" aria-label="Calendar Filters">
        <div className="dash-panel__body">
          <div className="faculty-form-grid faculty-form-grid--2">
            <div className="faculty-field">
              <label htmlFor="cal-month" className="faculty-field__label">
                Filter by Month
              </label>
              <input
                id="cal-month"
                type="month"
                className="faculty-field__input"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="cal-faculty" className="faculty-field__label">
                Filter by Faculty
              </label>
              <select
                id="cal-faculty"
                className="faculty-field__select"
                value={facultyFilter}
                onChange={(e) => setFacultyFilter(e.target.value)}
              >
                <option value="ALL">All CSE Faculty</option>
                {deptFaculty
                  .filter((f) => Boolean(f.employeeId))
                  .map((f) => (
                    <option key={f.id || f.employeeId} value={f.employeeId}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', marginTop: 'var(--space-2)' }}>
            <span className="dash-status-pill dash-status-pill--approved">
              Approved / Forwarded Leave
            </span>
            <span className="dash-status-pill dash-status-pill--info">
              Pending HOD Review / Returned
            </span>
            <span className="dash-status-pill dash-status-pill--pending">
              Substitute Cover Assignment
            </span>
            <span className="dash-status-pill dash-status-pill--rejected">Rejected</span>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="monthly-cal-grid">
        <div className="dash-panel__header">
          <h2 id="monthly-cal-grid" className="dash-panel__title">
            <Calendar size={16} aria-hidden="true" />
            Monthly Schedule ({monthFilter})
          </h2>
          <span className="dash-panel__sub">
            {filteredLeaves.length} leave(s) · {filteredSubstitutes.length} cover slot(s) · Click
            any day to view faculty leaves
          </span>
        </div>

        <div className="dash-panel__body">
          <div
            className="dash-cal-scroll"
            tabIndex={0}
            role="region"
            aria-label="Departmental monthly leave calendar"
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
                    setSelectedDay({
                      dateStr: cell.dateStr,
                      leaves: cell.leavesOnDay,
                      covers: cell.coversOnDay,
                    })
                  }
                  className={`dash-cal-cell ${
                    cell.leavesOnDay.length > 0 || cell.coversOnDay.length > 0
                      ? 'dash-cal-cell--interactive'
                      : ''
                  }`}
                  aria-label={`${cell.dateStr}: ${cell.leavesOnDay.length} leave(s), ${cell.coversOnDay.length} cover slot(s). Click to view details.`}
                >
                  <div className="dash-cal-cell__head">
                    <span className="dash-cal-cell__day">{cell.day}</span>
                    {cell.leavesOnDay.length > 0 && (
                      <span className="dash-cal-cell__count">{cell.leavesOnDay.length}</span>
                    )}
                  </div>
                  {cell.leavesOnDay.slice(0, 2).map((lv, idx) => {
                    const approvedOrForwarded =
                      isApprovedStatus(lv.approvalStatus) ||
                      lv.approvalStatus === 'Forwarded to Principal';
                    const rejected = isRejectedStatus(lv.approvalStatus);
                    const variant = approvedOrForwarded
                      ? 'approved'
                      : rejected
                      ? 'rejected'
                      : 'pending';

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
                  {cell.coversOnDay.length > 0 && (
                    <span className="dash-cal-pill dash-cal-pill--info">
                      {cell.coversOnDay.length} Cover(s)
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
        applicationRoutePrefix="/hod/application"
        showDepartment={false}
        getLeaveCoverProgress={getLeaveCoverProgress}
      />

      <div className="dash-two-col">
        <section className="dash-panel" aria-labelledby="cal-leaves-list">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="cal-leaves-list" className="dash-panel__title">
              <Calendar size={16} aria-hidden="true" />
              Scheduled &amp; Pending Leaves ({monthFilter})
            </h2>
          </div>
          {filteredLeaves.length === 0 ? (
            <div className="faculty-empty">No leaves matching the selected filters.</div>
          ) : (
            <ul className="dash-list">
              {filteredLeaves.map((lv, idx) => (
                <li key={`${lv.id}-${lv.facultyId || ''}-${idx}`} className="dash-list__item">
                  <div>
                    <div className="dash-list__title">
                      {lv.facultyName} · {formatLeaveDateRange(lv.leaveDate, lv.leaveEndDate)}
                    </div>
                    <div className="dash-list__meta">
                      {lv.leaveType} · {lv.id}
                    </div>
                  </div>
                  <span className={`dash-status-pill dash-status-pill--${getStatusTone(lv.approvalStatus)}`}>
                    {lv.approvalStatus}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dash-panel" aria-labelledby="cal-substitutes-list">
          <div className="dash-panel__header dash-panel__header--light">
            <h2 id="cal-substitutes-list" className="dash-panel__title">
              <Users size={16} aria-hidden="true" />
              Faculty Assigned as Substitutes ({monthFilter})
            </h2>
          </div>
          {filteredSubstitutes.length === 0 ? (
            <div className="faculty-empty">No substitute assignments in this selection.</div>
          ) : (
            <ul className="dash-list">
              {filteredSubstitutes.map((ca) => (
                <li key={ca.id} className="dash-list__item">
                  <div>
                    <div className="dash-list__title">
                      {ca.substituteName} → {ca.className} ({ca.subject})
                    </div>
                    <div className="dash-list__meta">
                      {ca.leaveDate} · {ca.startTime}–{ca.endTime} · Ref: {ca.leaveApplicationId}
                    </div>
                  </div>
                  <span className="dash-status-pill dash-status-pill--pending">Substitute</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
