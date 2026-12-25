import React, { useMemo, useState } from 'react';
import { KeyRound, RotateCcw, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { AvatarFanOut } from '../../../components/common/AvatarFanOut';
import { CollapseTd } from '../../../components/common/CollapseTd';
import { LiquidCopyPill } from '../../../components/common/LiquidCopyPill';
import { OdometerNumber } from '../../../components/common/OdometerNumber';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import {
  CreateDirectoryUserModal,
  DeleteDirectoryUserModal,
  EditDirectoryPasswordModal,
  canDeleteDirectoryMember,
  getMemberRoleMeta,
} from '../../../components/dashboard/DirectoryAccountModals';
import { buildPrincipalNavItems } from '../../../components/dashboard/principalNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { DEPARTMENTS } from '../../../data/institutionalData';
import { isPendingPrincipalQueueStatus } from '../../../utils/leaveHelpers';

export function PrincipalFacultyDirectoryPage() {
  const { user, deletedAccountCount, restoreDeletedAccounts } = useAuth();
  const {
    facultyDirectory,
    leaveApplications,
    notifications,
    deleteFacultyDirectoryMember,
    deletedDirectoryCount,
    restoreDeletedDirectoryMembers,
  } = useLeaveManagement();

  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [collapsingKeys, setCollapsingKeys] = useState(() => new Set());
  const [feedback, setFeedback] = useState('');

  const handleDeferredDirectoryDelete = (deletedMember) => {
    const key = deletedMember.id || deletedMember.employeeId || deletedMember.email;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !key) {
      deleteFacultyDirectoryMember(deletedMember);
      return;
    }
    setCollapsingKeys((prev) => new Set(prev).add(key));
    window.setTimeout(() => {
      deleteFacultyDirectoryMember(deletedMember);
      setCollapsingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }, 310);
  };

  const filteredFaculty = useMemo(() => {
    const q = query.trim().toLowerCase();
    return facultyDirectory.filter((f) => {
      if (deptFilter !== 'ALL' && f.department !== deptFilter) return false;
      if (q) {
        const subjects = (f.assignedSubjects || f.expertise || []).join(' ').toLowerCase();
        const match =
          f.name.toLowerCase().includes(q) ||
          (f.employeeId || '').toLowerCase().includes(q) ||
          f.department.toLowerCase().includes(q) ||
          subjects.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [deptFilter, facultyDirectory, query]);

  const pendingFinalCount = leaveApplications.filter((a) =>
    isPendingPrincipalQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildPrincipalNavItems({ pendingFinalCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Institutional Faculty Directory"
      welcomeSubtitle="College-wide directory of faculty members, teaching staff, and Heads of Department across MIC College of Technology."
      navItems={navItems}
      actionNotice={feedback}
      onClearNotice={() => setFeedback('')}
      primaryAction={{
        label: 'Create New User',
        icon: <UserPlus size={16} aria-hidden="true" />,
        onClick: () => setShowCreateModal(true),
      }}
    >
      <section className="dash-panel" aria-label="Search Institutional Directory">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 className="dash-panel__title">
            <Search size={16} aria-hidden="true" />
            Search &amp; Department Filter
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
            <span
              key={filteredFaculty.length}
              className={`ui-search-bud ${query || deptFilter !== 'ALL' ? 'ui-search-bud--active' : ''}`}
            >
              <OdometerNumber value={filteredFaculty.length} />{' '}
              {filteredFaculty.length === 1 ? 'match' : 'matches'}
            </span>
            {(query || deptFilter !== 'ALL') && (
              <button
                type="button"
                className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                onClick={() => {
                  setQuery('');
                  setDeptFilter('ALL');
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>
        <div className="dash-panel__body">
          <div className="faculty-form-grid faculty-form-grid--2">
            <div className="faculty-field">
              <label htmlFor="pri-dir-search" className="faculty-field__label">
                Search Name, Employee ID, or Subject Expertise
              </label>
              <input
                id="pri-dir-search"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., D. Prasad, DTI, 1382"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="pri-dir-dept" className="faculty-field__label">
                Department
              </label>
              <select
                id="pri-dir-dept"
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
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="pri-dir-table">
        <div className="dash-panel__header">
          <h2 id="pri-dir-table" className="dash-panel__title">
            <Users size={16} aria-hidden="true" />
            Institution-Wide Faculty Directory
          </h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <AvatarFanOut
              people={filteredFaculty.map((f) => ({
                id: f.id || f.employeeId,
                name: f.name,
                role: f.isTeachingHod ? 'HOD' : f.designation,
                tone: f.isTeachingHod
                  ? 'hod'
                  : f.role === 'Principal'
                  ? 'principal'
                  : String(f.designation || '').toLowerCase().includes('intern')
                  ? 'intern'
                  : 'faculty',
              }))}
              label="Institutional Faculty Roster"
              size="sm"
            />
            <span className="dash-panel__sub">
              Manage faculty accounts &amp; password resets
            </span>
            {(deletedAccountCount > 0 || deletedDirectoryCount > 0) && (
              <button
                type="button"
                className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                style={{ backgroundColor: 'var(--dash-surface)' }}
                onClick={async () => {
                  await restoreDeletedAccounts();
                  await restoreDeletedDirectoryMembers();
                  setFeedback('Restored deleted demonstration accounts to the institutional directory.');
                }}
              >
                <RotateCcw size={13} aria-hidden="true" />
                Restore Deleted Accounts
              </button>
            )}
          </div>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table dash-table--directory">
            <thead>
              <tr>
                <th scope="col">Faculty Name</th>
                <th scope="col">Employee ID</th>
                <th scope="col">Designation</th>
                <th scope="col">Department</th>
                <th scope="col">Subject Expertise</th>
                <th scope="col">Demo Email</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredFaculty.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--dash-muted)', padding: 'var(--space-3)' }}>
                    No faculty records match the current search or department filter.
                  </td>
                </tr>
              ) : (
                filteredFaculty.map((f) => {
                  const isPendingId = f.hasMissingEmployeeId || !f.employeeId;
                  const roleMeta = getMemberRoleMeta(f);
                  const deleteCheck = canDeleteDirectoryMember(f, user);
                  const rowKey = f.id || f.employeeId || f.email;
                  const isCollapsing = collapsingKeys.has(rowKey);
                  return (
                    <tr
                      key={rowKey}
                      className={isCollapsing ? 'ui-row-collapsing' : undefined}
                    >
                      <CollapseTd className="dash-table__strong">{f.name}</CollapseTd>
                      <CollapseTd>
                        {isPendingId ? (
                          <span className="dash-status-pill dash-status-pill--pending">
                            Pending ID
                          </span>
                        ) : (
                          <LiquidCopyPill value={f.employeeId} compact />
                        )}
                      </CollapseTd>
                      <CollapseTd>
                        <span className={`dash-role-pill ${roleMeta.className}`}>
                          {roleMeta.label}
                        </span>
                      </CollapseTd>
                      <CollapseTd>{f.department}</CollapseTd>
                      <CollapseTd>{(f.assignedSubjects || f.expertise || []).join(', ') || '—'}</CollapseTd>
                      <CollapseTd>{f.email}</CollapseTd>
                      <CollapseTd>
                        <span
                          className={`dash-status-pill ${
                            isPendingId ? 'dash-status-pill--pending' : 'dash-status-pill--approved'
                          }`}
                        >
                          {f.accountStatus || f.employmentStatus || 'Active'}
                        </span>
                      </CollapseTd>
                      <CollapseTd>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="dash-action-btn dash-action-btn--amber dash-action-btn--sm"
                            onClick={() => setPasswordTarget(f)}
                            aria-label={`Edit Password for ${f.name}`}
                          >
                            <KeyRound size={13} aria-hidden="true" />
                            Edit Password
                          </button>
                          {deleteCheck.allowed ? (
                            <button
                              type="button"
                              className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                              onClick={() => setDeleteTarget(f)}
                              aria-label={`Delete ${f.name}`}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              Delete
                            </button>
                          ) : (
                            <span className="dash-status-pill dash-status-pill--info">
                              {deleteCheck.reason}
                            </span>
                          )}
                        </div>
                      </CollapseTd>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <CreateDirectoryUserModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        lockedDepartment={null}
        allowHodRole
        onCreated={(msg) => setFeedback(msg)}
      />

      <EditDirectoryPasswordModal
        member={passwordTarget}
        onClose={() => setPasswordTarget(null)}
        onUpdated={(msg) => setFeedback(msg)}
      />

      <DeleteDirectoryUserModal
        member={deleteTarget}
        actingUser={user}
        onClose={() => setDeleteTarget(null)}
        onDeleted={(msg) => setFeedback(msg)}
        onCommitDirectoryDelete={handleDeferredDirectoryDelete}
      />
    </DashboardShell>
  );
}
