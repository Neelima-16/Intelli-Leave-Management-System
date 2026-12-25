import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Info } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { inferYearAndSemester, WORKING_DAYS } from '../../../utils/timetableHelpers';

export function FacultyTimetablePage() {
  const { user } = useAuth();
  const { timetables, coverRequests, notifications } = useLeaveManagement();
  const [semesterFilter, setSemesterFilter] = useState('ALL');

  const mySchedule = useMemo(
    () =>
      timetables
        .filter((entry) => entry.employeeId === user?.employeeId)
        .map((entry) => {
          const meta = inferYearAndSemester(entry.className, entry);
          return {
            ...entry,
            yearOfStudy: meta.yearOfStudy,
            semester: meta.semester,
          };
        })
        .sort(
          (a, b) =>
            WORKING_DAYS.indexOf(a.day) - WORKING_DAYS.indexOf(b.day) ||
            a.startTime.localeCompare(b.startTime)
        ),
    [timetables, user?.employeeId]
  );

  const semesterOptions = useMemo(
    () => Array.from(new Set(mySchedule.map((s) => s.semester).filter(Boolean))).sort(),
    [mySchedule]
  );

  const visibleSchedule = useMemo(
    () =>
      semesterFilter === 'ALL'
        ? mySchedule
        : mySchedule.filter((slot) => slot.semester === semesterFilter),
    [mySchedule, semesterFilter]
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
      welcomeTitle="My Weekly Timetable"
      welcomeSubtitle={`Personal instructional schedule for ${user?.name} (${user?.department}).`}
      navItems={navItems}
    >
      <div className="dash-action-notice" role="note">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Info size={16} aria-hidden="true" />
          Read-Only View: Timetable changes are managed by your Head of Department and
          automatically sync with leave &amp; class-cover availability.
        </span>
      </div>

      {mySchedule.length === 0 ? (
        <section className="dash-panel">
          <div className="faculty-empty">
            No timetable classes have been assigned to your account ({user?.employeeId}) yet. Please
            contact your Head of Department for schedule allocation.
          </div>
        </section>
      ) : (
        <>
          {semesterOptions.length > 1 && (
            <section className="dash-panel" aria-label="Filter My Weekly Timetable">
              <div
                className="dash-panel__body"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-2)',
                }}
              >
                <div className="faculty-field" style={{ minWidth: '240px', maxWidth: '320px' }}>
                  <label htmlFor="faculty-tt-semester" className="faculty-field__label">
                    Semester Filter
                  </label>
                  <select
                    id="faculty-tt-semester"
                    className="faculty-field__select"
                    value={semesterFilter}
                    onChange={(e) => setSemesterFilter(e.target.value)}
                  >
                    <option value="ALL">All Semesters ({semesterOptions.join(' & ')})</option>
                    {semesterOptions.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="dash-panel__sub">
                  Showing {visibleSchedule.length} of {mySchedule.length} assigned session(s)
                </span>
              </div>
            </section>
          )}

          <div className="dash-two-col">
            {WORKING_DAYS.map((day) => {
              const daySlots = visibleSchedule.filter((s) => s.day === day);
              return (
                <section key={day} className="dash-panel" aria-label={`${day} classes`}>
                  <div className="dash-panel__header dash-panel__header--light">
                    <h2 className="dash-panel__title">
                      <Calendar size={15} aria-hidden="true" />
                      {day}
                    </h2>
                    <span className="dash-panel__sub">{daySlots.length} session(s)</span>
                  </div>
                  {daySlots.length === 0 ? (
                    <div className="faculty-empty">No classes scheduled on {day}.</div>
                  ) : (
                    <ul className="dash-list">
                      {daySlots.map((slot) => (
                        <li key={slot.id} className="dash-list__item">
                          <div>
                            <div className="dash-list__title">
                              {slot.subject} ({slot.className})
                            </div>
                            <div className="dash-list__meta">
                              {slot.yearOfStudy} · {slot.semester} · Room: {slot.room || 'LH-101'} ·
                              Period {slot.period}
                            </div>
                          </div>
                          <span className="dash-status-pill dash-status-pill--pending">
                            {slot.startTime}–{slot.endTime}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          <section className="dash-panel" aria-labelledby="faculty-tt-table">
            <div className="dash-panel__header">
              <h2 id="faculty-tt-table" className="dash-panel__title">
                <Clock size={16} aria-hidden="true" />
                Complete Weekly Schedule ({visibleSchedule.length} Classes)
              </h2>
            </div>
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Timing</th>
                    <th scope="col">Year / Sem</th>
                    <th scope="col">Section</th>
                    <th scope="col">Subject</th>
                    <th scope="col">Room</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSchedule.map((slot) => (
                    <tr key={slot.id}>
                      <td className="dash-table__strong">{slot.day}</td>
                      <td>
                        {slot.startTime}–{slot.endTime}
                      </td>
                      <td>
                        {slot.yearOfStudy} · {slot.semester}
                      </td>
                      <td>{slot.className}</td>
                      <td>{slot.subject}</td>
                      <td>{slot.room || 'LH-101'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </DashboardShell>
  );
}
