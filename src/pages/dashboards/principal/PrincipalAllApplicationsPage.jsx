import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, Search } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { DEPARTMENTS } from '../../../data/institutionalData';
import {
  doesDateOverlapApplication,
  formatLeaveDateRange,
  getLeaveCategoryBadgeTone,
  getStatusTone,
  isPendingPrincipalQueueStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalAllApplicationsPage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    notifications,
    getLeaveCoverProgress,
  } = useLeaveManagement();

  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const submittedApps = useMemo(
    () => leaveApplications.filter((a) => a.approvalStatus !== 'Draft'),
    [leaveApplications]
  );

  const facultyOptions = useMemo(
    () =>
      facultyDirectory.filter(
        (f) =>
          (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty')) &&
          (deptFilter === 'ALL' || f.department === deptFilter)
      ),
    [deptFilter, facultyDirectory]
  );

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submittedApps.filter((app) => {
      if (deptFilter !== 'ALL' && app.department !== deptFilter) return false;
      if (facultyFilter !== 'ALL' && app.facultyId !== facultyFilter) return false;
      if (dateFilter && !doesDateOverlapApplication(dateFilter, app)) return false;
      if (statusFilter !== 'ALL' && app.approvalStatus !== statusFilter) return false;
      if (q) {
        const match =
          app.id.toLowerCase().includes(q) ||
          app.facultyName.toLowerCase().includes(q) ||
          app.department.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [dateFilter, deptFilter, facultyFilter, searchQuery, statusFilter, submittedApps]);

  const pendingFinalCount = submittedApps.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  const resetFilters = () => {
    setSearchQuery('');
    setDeptFilter('ALL');
    setFacultyFilter('ALL');
    setDateFilter('');
    setStatusFilter('ALL');
  };

  return (
    <DashboardShell
      welcomeTitle="All Institutional Leave Applications"
      welcomeSubtitle="Read-only oversight of leave applications across all academic departments at MIC College of Technology."
      navItems={navItems}
    >
      <section className="dash-panel" aria-label="Filter Institutional Applications">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 className="dash-panel__title">
            <Search size={16} aria-hidden="true" />
            Institutional Filters
          </h2>
          <button
            type="button"
            className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
            onClick={resetFilters}
          >
            Reset Filters
          </button>
        </div>

        <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div className="faculty-form-grid faculty-form-grid--2">
            <div className="faculty-field">
              <label htmlFor="pri-all-search" className="faculty-field__label">
                Search ID, Faculty, or Department
              </label>
              <input
                id="pri-all-search"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., LV-2026-038, CSE, Pratyusha"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-all-dept" className="faculty-field__label">
                Department
              </label>
              <select
                id="pri-all-dept"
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
          </div>

          <div className="faculty-form-grid">
            <div className="faculty-field">
              <label htmlFor="pri-all-fac" className="faculty-field__label">
                Faculty
              </label>
              <select
                id="pri-all-fac"
                className="faculty-field__select"
                value={facultyFilter}
                onChange={(e) => setFacultyFilter(e.target.value)}
              >
                <option value="ALL">All Faculty</option>
                {facultyOptions
                  .filter((f) => Boolean(f.employeeId))
                  .map((f) => (
                    <option key={f.id || f.employeeId} value={f.employeeId}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-all-date" className="faculty-field__label">
                Leave Date
              </label>
              <input
                id="pri-all-date"
                type="date"
                className="faculty-field__input"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-all-status" className="faculty-field__label">
                Status
              </label>
              <select
                id="pri-all-status"
                className="faculty-field__select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="Awaiting HOD Approval">Awaiting HOD Approval</option>
                <option value="Awaiting Independent Review">Awaiting Independent Review</option>
                <option value="Returned for Modification">Returned for Modification</option>
                <option value="Forwarded to Principal">Forwarded to Principal</option>
                <option value="Approved by Principal">Approved by Principal</option>
                <option value="Rejected by Principal">Rejected by Principal</option>
                <option value="Rejected">Rejected by HOD</option>
                <option value="Withdrawn">Withdrawn</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-all-table">
        <div className="dash-panel__header">
          <h2 id="pri-all-table" className="dash-panel__title">
            <FileText size={16} aria-hidden="true" />
            Institutional Applications ({filteredApps.length})
          </h2>
          <span className="dash-panel__sub">
            Principal cannot modify faculty details or override HOD stage
          </span>
        </div>

        {filteredApps.length === 0 ? (
          <div className="faculty-empty">No applications match the selected filters.</div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Faculty</th>
                  <th scope="col">Department</th>
                  <th scope="col">Leave Date</th>
                  <th scope="col">Type</th>
                  <th scope="col">Cover</th>
                  <th scope="col">Status</th>
                  <th scope="col">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filteredApps.map((app, idx) => {
                  const prog = getLeaveCoverProgress(app.id);
                  return (
                    <tr key={`${app.id}-${app.facultyId || ''}-${idx}`}>
                      <td className="dash-table__strong">{app.id}</td>
                      <td>{app.facultyName}</td>
                      <td>{app.department}</td>
                      <td>{formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}</td>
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
                        {prog.accepted}/{prog.total}
                      </td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${getStatusTone(
                            app.approvalStatus
                          )}`}
                        >
                          {app.approvalStatus}
                        </span>
                      </td>
                      <td>
                        <Link
                          to={`/principal/application/${app.id}`}
                          className="dash-action-btn dash-action-btn--navy dash-action-btn--sm"
                        >
                          <Eye size={13} aria-hidden="true" />
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
