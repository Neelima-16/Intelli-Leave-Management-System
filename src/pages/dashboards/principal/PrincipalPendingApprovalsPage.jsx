import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Eye, Search } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { DEPARTMENTS, LEAVE_TYPES } from '../../../data/institutionalData';
import {
  formatLeaveDateRange,
  formatShortDate,
  getLeaveCategoryBadgeTone,
  isPendingPrincipalQueueStatus,
} from '../../../utils/leaveHelpers';

export function PrincipalPendingApprovalsPage() {
  const { user } = useAuth();
  const {
    leaveApplications,
    notifications,
    verifyApplicationCoverIntegrity,
  } = useLeaveManagement();

  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  // Show all applications forwarded by HODs (CL, SCL, Leave with Salary Deduction) or HOD self-applications awaiting independent Principal review
  const forwardedApps = useMemo(
    () =>
      leaveApplications.filter((app) => isPendingPrincipalQueueStatus(app.approvalStatus)),
    [leaveApplications]
  );

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return forwardedApps.filter((app) => {
      if (deptFilter !== 'ALL' && app.department !== deptFilter) return false;
      if (typeFilter !== 'ALL' && app.leaveType !== typeFilter) return false;
      if (q) {
        const match =
          app.id.toLowerCase().includes(q) ||
          app.facultyName.toLowerCase().includes(q) ||
          (app.hodActionBy || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [deptFilter, forwardedApps, searchQuery, typeFilter]);

  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({
    pendingFinalCount: forwardedApps.length,
    unreadNotifications,
  });

  return (
    <DashboardShell
      welcomeTitle="Pending Final Approvals"
      welcomeSubtitle="Applications endorsed and forwarded by Heads of Department, awaiting final Principal decision."
      navItems={navItems}
    >
      <section className="dash-panel" aria-label="Filter Pending Final Approvals">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 className="dash-panel__title">
            <Search size={16} aria-hidden="true" />
            Search &amp; Filter Forwarded Requests
          </h2>
          <span className="dash-panel__sub">{filteredApps.length} pending final review</span>
        </div>
        <div className="dash-panel__body">
          <div className="faculty-form-grid">
            <div className="faculty-field">
              <label htmlFor="pri-pend-search" className="faculty-field__label">
                Search ID, Faculty, or HOD
              </label>
              <input
                id="pri-pend-search"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., LV-2026-038, Dr. D. Prasad, or Pratyusha"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-pend-dept" className="faculty-field__label">
                Department
              </label>
              <select
                id="pri-pend-dept"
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

            <div className="faculty-field">
              <label htmlFor="pri-pend-type" className="faculty-field__label">
                Leave Type
              </label>
              <select
                id="pri-pend-type"
                className="faculty-field__select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="ALL">All Leave Types</option>
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-pending-table">
        <div className="dash-panel__header">
          <h2 id="pri-pending-table" className="dash-panel__title">
            <ClipboardCheck size={16} aria-hidden="true" />
            Forwarded to Principal ({filteredApps.length})
          </h2>
          <span className="dash-panel__sub">Open an application to grant or reject final approval</span>
        </div>

        {filteredApps.length === 0 ? (
          <div className="faculty-empty">
            No applications with status &ldquo;Forwarded to Principal&rdquo; match your filters.
          </div>
        ) : (
          <div
            className="dash-table-wrap"
            tabIndex={0}
            role="region"
            aria-labelledby="pri-pending-table"
          >
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Faculty</th>
                  <th scope="col">Department</th>
                  <th scope="col">Leave Date</th>
                  <th scope="col">Type</th>
                  <th scope="col">HOD</th>
                  <th scope="col">HOD Approved</th>
                  <th scope="col">Class Cover</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredApps.map((app, idx) => {
                  const integrity = verifyApplicationCoverIntegrity(app.id);
                  return (
                    <tr key={`${app.id}-${app.facultyId || ''}-${idx}`}>
                      <td className="dash-table__strong">{app.id}</td>
                      <td>{app.facultyName}</td>
                      <td>{app.department}</td>
                      <td className="dash-table__date">
                        {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}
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
                        {app.requiresIndependentReview
                          ? 'Bypassed (HOD Self-App)'
                          : app.hodActionBy || 'Department HOD'}
                      </td>
                      <td>{formatShortDate(app.hodActionAt)}</td>
                      <td>
                        <span
                          className={`dash-status-pill dash-status-pill--${
                            integrity.isValid ? 'approved' : 'rejected'
                          }`}
                        >
                          {integrity.isValid ? 'Verified' : 'Issue'}
                        </span>
                      </td>
                      <td>
                        <span className="dash-status-pill dash-status-pill--approved">
                          {app.approvalStatus}
                        </span>
                      </td>
                      <td>
                        <Link
                          to={`/principal/application/${app.id}`}
                          className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                        >
                          <Eye size={13} aria-hidden="true" />
                          Review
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
