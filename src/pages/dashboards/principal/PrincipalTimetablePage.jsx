import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Info, Search } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { DEPARTMENTS } from '../../../data/institutionalData';
import { isPendingPrincipalQueueStatus } from '../../../utils/leaveHelpers';
import { inferYearAndSemester, WORKING_DAYS } from '../../../utils/timetableHelpers';

export function PrincipalTimetablePage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    timetables,
    leaveApplications,
    notifications,
  } = useLeaveManagement();

  const [deptFilter, setDeptFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [dayFilter, setDayFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [tablePage, setTablePage] = useState(1);

  const TIMETABLE_PAGE_SIZE = 25;

  const facultyMap = useMemo(() => {
    const map = new Map();
    facultyDirectory.forEach((f) => {
      if (f.employeeId) map.set(f.employeeId, f);
    });
    return map;
  }, [facultyDirectory]);

  const enrichedTimetables = useMemo(
    () =>
      timetables.map((entry) => {
        const fac = entry.employeeId ? facultyMap.get(entry.employeeId) : null;
        const meta = inferYearAndSemester(entry.className, entry);
        return {
          ...entry,
          yearOfStudy: meta.yearOfStudy,
          semester: meta.semester,
          facultyName: fac?.name || entry.facultyName || entry.employeeId || 'Employee ID Pending',
          department: entry.department || fac?.department || 'Unknown',
        };
      }),
    [facultyMap, timetables]
  );

  const semesterOptions = useMemo(
    () => Array.from(new Set(enrichedTimetables.map((t) => t.semester).filter(Boolean))).sort(),
    [enrichedTimetables]
  );

  const facultyOptions = useMemo(
    () =>
      facultyDirectory.filter(
        (f) =>
          (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty')) &&
          Boolean(f.employeeId) &&
          !f.hasMissingEmployeeId &&
          (deptFilter === 'ALL' || f.department === deptFilter)
      ),
    [deptFilter, facultyDirectory]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedTimetables
      .filter((entry) => {
        if (deptFilter !== 'ALL' && entry.department !== deptFilter) return false;
        if (semesterFilter !== 'ALL' && entry.semester !== semesterFilter) return false;
        if (facultyFilter !== 'ALL' && entry.employeeId !== facultyFilter) return false;
        if (dayFilter !== 'ALL' && entry.day !== dayFilter) return false;
        if (q) {
          const match =
            entry.subject.toLowerCase().includes(q) ||
            entry.className.toLowerCase().includes(q) ||
            entry.facultyName.toLowerCase().includes(q) ||
            String(entry.employeeId || '').toLowerCase().includes(q) ||
            entry.semester.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          a.department.localeCompare(b.department) ||
          WORKING_DAYS.indexOf(a.day) - WORKING_DAYS.indexOf(b.day) ||
          a.startTime.localeCompare(b.startTime)
      );
  }, [dayFilter, deptFilter, enrichedTimetables, facultyFilter, searchQuery, semesterFilter]);

  useEffect(() => {
    setTablePage(1);
  }, [dayFilter, deptFilter, facultyFilter, searchQuery, semesterFilter]);

  const totalTablePages = Math.max(1, Math.ceil(filteredRows.length / TIMETABLE_PAGE_SIZE));
  const safeTablePage = Math.min(tablePage, totalTablePages);
  const paginatedRows = useMemo(() => {
    const start = (safeTablePage - 1) * TIMETABLE_PAGE_SIZE;
    return filteredRows.slice(start, start + TIMETABLE_PAGE_SIZE);
  }, [filteredRows, safeTablePage]);

  const pendingFinalCount = leaveApplications.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Institutional Timetable View"
      welcomeSubtitle="Read-only institutional view of faculty teaching schedules across all academic departments."
      navItems={navItems}
    >
      <div className="dash-action-notice" role="note">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Info size={16} aria-hidden="true" />
          Read-Only Institutional View: Timetables are maintained by respective Heads of
          Department.
        </span>
      </div>

      <section className="dash-panel" aria-label="Filter Institutional Timetable">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 className="dash-panel__title">
            <Search size={16} aria-hidden="true" />
            Search &amp; Filter Timetables
          </h2>
          <span className="dash-panel__sub">{filteredRows.length} entries shown</span>
        </div>

        <div className="dash-panel__body">
          <div className="faculty-form-grid faculty-form-grid--4">
            <div className="faculty-field">
              <label htmlFor="pri-tt-search" className="faculty-field__label">
                Search Subject or Section
              </label>
              <input
                id="pri-tt-search"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., Operating Systems, CSE III-A, 2159"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-tt-dept" className="faculty-field__label">
                Department
              </label>
              <select
                id="pri-tt-dept"
                className="faculty-field__select"
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setFacultyFilter('ALL');
                }}
              >
                <option value="ALL">All Departments</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-tt-semester" className="faculty-field__label">
                Semester
              </label>
              <select
                id="pri-tt-semester"
                className="faculty-field__select"
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
              >
                <option value="ALL">All Semesters</option>
                {semesterOptions.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-tt-fac" className="faculty-field__label">
                Faculty
              </label>
              <select
                id="pri-tt-fac"
                className="faculty-field__select"
                value={facultyFilter}
                onChange={(e) => setFacultyFilter(e.target.value)}
              >
                <option value="ALL">All Faculty</option>
                {facultyOptions.map((f) => (
                  <option key={f.id || f.employeeId} value={f.employeeId}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-tt-day" className="faculty-field__label">
                Day
              </label>
              <select
                id="pri-tt-day"
                className="faculty-field__select"
                value={dayFilter}
                onChange={(e) => setDayFilter(e.target.value)}
              >
                <option value="ALL">All Working Days</option>
                {WORKING_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-tt-table">
        <div className="dash-panel__header">
          <h2 id="pri-tt-table" className="dash-panel__title">
            <Clock size={16} aria-hidden="true" />
            Institutional Class Schedules ({filteredRows.length})
          </h2>
          <span className="dash-panel__sub">Read-only access</span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="faculty-empty">No timetable entries match your selected filters.</div>
        ) : (
          <>
            <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Department</th>
                  <th scope="col">Faculty</th>
                  <th scope="col">Day</th>
                  <th scope="col">Time</th>
                  <th scope="col">Year / Sem</th>
                  <th scope="col">Section</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Room</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.department}</td>
                    <td className="dash-table__strong">{row.facultyName}</td>
                    <td>{row.day}</td>
                    <td>
                      {row.startTime}–{row.endTime}
                    </td>
                    <td>
                      {row.yearOfStudy} · {row.semester}
                    </td>
                    <td>{row.className}</td>
                    <td>{row.subject}</td>
                    <td>{row.room || 'LH-101'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalTablePages > 1 && (
            <div className="dash-table-pagination" aria-label="Institutional timetable pagination">
              <span>
                Showing {(safeTablePage - 1) * TIMETABLE_PAGE_SIZE + 1}–
                {Math.min(safeTablePage * TIMETABLE_PAGE_SIZE, filteredRows.length)} of{' '}
                {filteredRows.length} entries
              </span>
              <div className="dash-table-pagination__controls">
                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                  disabled={safeTablePage <= 1}
                  onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className="dash-table-pagination__page">
                  Page {safeTablePage} of {totalTablePages}
                </span>
                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                  disabled={safeTablePage >= totalTablePages}
                  onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
          </>
        )}
      </section>
    </DashboardShell>
  );
}
