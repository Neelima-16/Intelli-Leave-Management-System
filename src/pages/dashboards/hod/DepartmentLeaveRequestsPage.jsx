import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, Search } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { LEAVE_TYPES } from '../../../data/institutionalData';
import {
  doesDateOverlapApplication,
  formatLeaveDateRange,
  formatShortDate,
  getLeaveCategoryBadgeTone,
  getStatusTone,
  isCancelledOrWithdrawnStatus,
  isPendingHodQueueStatus,
} from '../../../utils/leaveHelpers';

const PAGE_SIZE = 6;

export function DepartmentLeaveRequestsPage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    notifications,
    getLeaveCoverProgress,
    verifyApplicationCoverIntegrity,
  } = useLeaveManagement();

  const [searchQuery, setSearchQuery] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [coverFilter, setCoverFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('submitted-desc');
  const [page, setPage] = useState(1);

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
        (app) => app.department === user?.department && app.approvalStatus !== 'Draft'
      ),
    [leaveApplications, user?.department]
  );

  const pendingApprovalsCount = deptApps.filter((a) =>
    isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;

  const navItems = buildHodNavItems({ pendingApprovalsCount, unreadNotifications });

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = deptApps.filter((app) => {
      if (q) {
        const match =
          app.id.toLowerCase().includes(q) ||
          app.facultyName.toLowerCase().includes(q) ||
          app.reason.toLowerCase().includes(q);
        if (!match) return false;
      }

      if (facultyFilter !== 'ALL' && app.facultyId !== facultyFilter) return false;
      if (dateFilter && !doesDateOverlapApplication(dateFilter, app)) return false;
      if (typeFilter !== 'ALL' && app.leaveType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && app.approvalStatus !== statusFilter) return false;

      if (coverFilter !== 'ALL') {
        const integrity = verifyApplicationCoverIntegrity(app.id);
        if (coverFilter === 'VERIFIED' && !integrity.isValid) return false;
        if (coverFilter === 'INCOMPLETE' && integrity.isValid) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'leave-asc') return a.leaveDate.localeCompare(b.leaveDate);
      if (sortBy === 'leave-desc') return b.leaveDate.localeCompare(a.leaveDate);
      if (sortBy === 'faculty-asc') return a.facultyName.localeCompare(b.facultyName);
      return new Date(b.submittedAt || b.applicationDate) - new Date(a.submittedAt || a.applicationDate);
    });
  }, [
    coverFilter,
    dateFilter,
    deptApps,
    facultyFilter,
    searchQuery,
    sortBy,
    statusFilter,
    typeFilter,
    verifyApplicationCoverIntegrity,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredApps.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedApps = filteredApps.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSearchQuery('');
    setFacultyFilter('ALL');
    setDateFilter('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setCoverFilter('ALL');
    setSortBy('submitted-desc');
    setPage(1);
  };

  return (
    <DashboardShell
      welcomeTitle="Department Leave Requests"
      welcomeSubtitle={`Showing leave applications submitted within ${user?.department} from the shared demonstration data store.`}
      navItems={navItems}
    >
      <section className="dash-panel" aria-label="Filter Department Applications">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 className="dash-panel__title">
            <Search size={16} aria-hidden="true" />
            Search, Filter &amp; Sort Applications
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
          <div className="faculty-form-grid">
            <div className="faculty-field">
              <label htmlFor="hod-req-search" className="faculty-field__label">
                Search ID, Faculty, or Reason
              </label>
              <input
                id="hod-req-search"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., LV-2026-036 or Prasanthi"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="hod-req-faculty" className="faculty-field__label">
                Faculty Name
              </label>
              <select
                id="hod-req-faculty"
                className="faculty-field__select"
                value={facultyFilter}
                onChange={(e) => {
                  setFacultyFilter(e.target.value);
                  setPage(1);
                }}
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

            <div className="faculty-field">
              <label htmlFor="hod-req-date" className="faculty-field__label">
                Leave Date
              </label>
              <input
                id="hod-req-date"
                type="date"
                className="faculty-field__input"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="faculty-form-grid faculty-form-grid--4">
            <div className="faculty-field">
              <label htmlFor="hod-req-type" className="faculty-field__label">
                Leave Type
              </label>
              <select
                id="hod-req-type"
                className="faculty-field__select"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Leave Types</option>
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="hod-req-status" className="faculty-field__label">
                Application Status
              </label>
              <select
                id="hod-req-status"
                className="faculty-field__select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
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

            <div className="faculty-field">
              <label htmlFor="hod-req-cover" className="faculty-field__label">
                Cover Status
              </label>
              <select
                id="hod-req-cover"
                className="faculty-field__select"
                value={coverFilter}
                onChange={(e) => {
                  setCoverFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Cover States</option>
                <option value="VERIFIED">Cover Verified</option>
                <option value="INCOMPLETE">Incomplete / Issue</option>
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="hod-req-sort" className="faculty-field__label">
                Sort By
              </label>
              <select
                id="hod-req-sort"
                className="faculty-field__select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="submitted-desc">Newest Submission</option>
                <option value="leave-desc">Leave Date (Latest)</option>
                <option value="leave-asc">Leave Date (Earliest)</option>
                <option value="faculty-asc">Faculty Name (A–Z)</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="hod-dept-requests-table">
        <div className="dash-panel__header">
          <h2 id="hod-dept-requests-table" className="dash-panel__title">
            <FileText size={16} aria-hidden="true" />
            {user?.department} Applications ({filteredApps.length})
          </h2>
          <span className="dash-panel__sub">
            Page {currentPage} of {totalPages}
          </span>
        </div>

        {pagedApps.length === 0 ? (
          <div className="faculty-empty">No applications match your current filter criteria.</div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Application ID</th>
                  <th scope="col">Faculty</th>
                  <th scope="col">Leave Date</th>
                  <th scope="col">Leave Type</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Class Cover</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedApps.map((app, idx) => {
                  const prog = getLeaveCoverProgress(app.id);
                  const integrity = verifyApplicationCoverIntegrity(app.id);
                  return (
                    <tr key={`${app.id}-${app.facultyId || ''}-${idx}`}>
                      <td className="dash-table__strong">{app.id}</td>
                      <td>{app.facultyName}</td>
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
                      <td>{formatShortDate(app.submittedAt || app.applicationDate)}</td>
                      <td>
                        {isCancelledOrWithdrawnStatus(app.approvalStatus) ? (
                          <span className="dash-status-pill dash-status-pill--pending">
                            Released
                          </span>
                        ) : (
                          <span
                            className={`dash-status-pill dash-status-pill--${
                              integrity.isValid ? 'approved' : 'rejected'
                            }`}
                          >
                            {prog.accepted}/{prog.total} {integrity.isValid ? 'Verified' : 'Issue'}
                          </span>
                        )}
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
                          to={`/hod/application/${app.id}`}
                          className="dash-action-btn dash-action-btn--navy dash-action-btn--sm"
                        >
                          <Eye size={13} aria-hidden="true" />
                          View Details
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div
            style={{
              padding: 'var(--space-2) var(--space-3)',
              borderTop: '1px solid #d7e3ef',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span style={{ fontSize: '0.82rem', color: 'var(--dash-muted)', fontWeight: 600 }}>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredApps.length)} of {filteredApps.length}
            </span>
            <button
              type="button"
              className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
