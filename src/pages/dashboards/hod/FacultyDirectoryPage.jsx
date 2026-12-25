import React, { useMemo, useState } from 'react';
import { AlertTriangle, KeyRound, RotateCcw, Search, Trash2, UserPlus, Users } from 'lucide-react';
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
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { isPendingHodQueueStatus } from '../../../utils/leaveHelpers';

export function FacultyDirectoryPage() {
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
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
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

  const deptMembers = useMemo(
    () => facultyDirectory.filter((f) => f.department === user?.department),
    [facultyDirectory, user?.department]
  );

  const sections = useMemo(() => {
    const allSecs = deptMembers.flatMap((f) => f.assignedSections || []);
    return Array.from(new Set(allSecs)).sort();
  }, [deptMembers]);

  const missingIdMembers = useMemo(
    () => deptMembers.filter((f) => f.hasMissingEmployeeId || !f.employeeId),
    [deptMembers]
  );
  const missingIdCount = missingIdMembers.length;

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deptMembers.filter((f) => {
      const acctStatus = f.accountStatus || f.employmentStatus || 'Active';
      if (statusFilter !== 'ALL' && acctStatus !== statusFilter) return false;
      if (sectionFilter !== 'ALL' && !(f.assignedSections || []).includes(sectionFilter)) {
        return false;
      }
      if (q) {
        const subjects = (f.assignedSubjects || f.expertise || []).join(' ').toLowerCase();
        const secs = (f.assignedSections || []).join(' ').toLowerCase();
        const statusStr = acctStatus.toLowerCase();
        const missingTag = f.hasMissingEmployeeId || !f.employeeId ? 'not assigned missing id' : '';
        const match =
          f.name.toLowerCase().includes(q) ||
          (f.employeeId || '').toLowerCase().includes(q) ||
          subjects.includes(q) ||
          secs.includes(q) ||
          statusStr.includes(q) ||
          missingTag.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [deptMembers, query, sectionFilter, statusFilter]);

  const pendingApprovalsCount = leaveApplications.filter(
    (a) => a.department === user?.department && isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildHodNavItems({ pendingApprovalsCount, unreadNotifications });

  return (
    <DashboardShell
      welcomeTitle="Department Faculty Directory"
      welcomeSubtitle={`Centralized CSE III-Year faculty roster, account credentials, and sections for ${user?.department}.`}
      navItems={navItems}
      actionNotice={feedback}
      onClearNotice={() => setFeedback('')}
      primaryAction={{
        label: 'Create New User',
        icon: <UserPlus size={16} aria-hidden="true" />,
        onClick: () => setShowCreateModal(true),
      }}
    >
      {missingIdCount > 0 && (
        <div className="dash-action-notice" role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} aria-hidden="true" />
            {missingIdCount} faculty member(s) in the supplied CSE timetable (
            {missingIdMembers.map((m) => m.name).join(', ')}) have no Employee ID on record and are
            flagged as Pending Employee ID. Use Edit Password to assign an ID &amp; password.
          </span>
        </div>
      )}

      <section className="dash-panel" aria-label="Search Faculty Directory">
        <div className="dash-panel__header dash-panel__header--light">
          <h2 className="dash-panel__title">
            <Search size={16} aria-hidden="true" />
            Search &amp; Filter CSE Faculty
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
            <span
              key={filteredMembers.length}
              className={`ui-search-bud ${query || sectionFilter !== 'ALL' || statusFilter !== 'ALL' ? 'ui-search-bud--active' : ''}`}
            >
              <OdometerNumber value={filteredMembers.length} />{' '}
              {filteredMembers.length === 1 ? 'match' : 'matches'}
            </span>
            {(query || sectionFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                onClick={() => {
                  setQuery('');
                  setSectionFilter('ALL');
                  setStatusFilter('ALL');
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>
        <div className="dash-panel__body">
          <div className="faculty-form-grid faculty-form-grid--3">
            <div className="faculty-field">
              <label htmlFor="dir-search" className="faculty-field__label">
                Search Name, ID, Subject, Section, or Status
              </label>
              <input
                id="dir-search"
                type="text"
                className="faculty-field__input"
                placeholder="e.g., Sai Sirisha, 2159, DBMS, CSE III-A, Pending"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="faculty-field">
              <label htmlFor="dir-section" className="faculty-field__label">
                Assigned Section
              </label>
              <select
                id="dir-section"
                className="faculty-field__select"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
              >
                <option value="ALL">All Sections</option>
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="faculty-field">
              <label htmlFor="dir-status" className="faculty-field__label">
                Account Status
              </label>
              <select
                id="dir-status"
                className="faculty-field__select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Pending Employee ID">Pending Employee ID</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="faculty-directory-table">
        <div className="dash-panel__header">
          <h2 id="faculty-directory-table" className="dash-panel__title">
            <Users size={16} aria-hidden="true" />
            {user?.department} Faculty Roster
          </h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <AvatarFanOut
              people={filteredMembers.map((m) => ({
                id: m.id || m.employeeId,
                name: m.name,
                role: m.isTeachingHod ? 'CSE HOD' : m.designation,
                tone: m.isTeachingHod
                  ? 'hod'
                  : String(m.designation || '').toLowerCase().includes('intern')
                  ? 'intern'
                  : 'faculty',
              }))}
              label="Department Roster Members"
              size="sm"
            />
            <span className="dash-panel__sub">
              Passwords stored salted (create user or update password cleanly)
            </span>
            {(deletedAccountCount > 0 || deletedDirectoryCount > 0) && (
              <button
                type="button"
                className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                style={{ backgroundColor: 'var(--dash-surface)' }}
                onClick={async () => {
                  await restoreDeletedAccounts();
                  await restoreDeletedDirectoryMembers();
                  setFeedback('Restored deleted demonstration accounts to the directory.');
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
                <th scope="col">Assigned Subjects</th>
                <th scope="col">Assigned Sections</th>
                <th scope="col">Department</th>
                <th scope="col">Demo Email</th>
                <th scope="col">Account Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--dash-muted)', padding: 'var(--space-3)' }}>
                    No CSE faculty members match the current search or filter selection.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => {
                const status = member.accountStatus || member.employmentStatus || 'Active';
                const isPendingId = member.hasMissingEmployeeId || !member.employeeId;
                const subjects = member.assignedSubjects || member.expertise || [];
                const memberSections = member.assignedSections || [];
                const roleMeta = getMemberRoleMeta(member);
                const deleteCheck = canDeleteDirectoryMember(member, user);
                const rowKey = member.id || member.employeeId || member.email;
                const isCollapsing = collapsingKeys.has(rowKey);

                return (
                  <tr
                    key={rowKey}
                    className={isCollapsing ? 'ui-row-collapsing' : undefined}
                  >
                    <CollapseTd className="dash-table__strong">
                      <div>{member.name}</div>
                      <div style={{ marginTop: 0 }}>
                        <span className={`dash-role-pill ${roleMeta.className}`}>
                          {roleMeta.label}
                        </span>
                      </div>
                    </CollapseTd>
                    <CollapseTd>
                      {isPendingId ? (
                        <span className="dash-status-pill dash-status-pill--pending">
                          Not Assigned
                        </span>
                      ) : (
                        <LiquidCopyPill value={member.employeeId} compact />
                      )}
                    </CollapseTd>
                    <CollapseTd>{subjects.length > 0 ? subjects.join(', ') : '—'}</CollapseTd>
                    <CollapseTd>{memberSections.length > 0 ? memberSections.join(', ') : '—'}</CollapseTd>
                    <CollapseTd>{member.department}</CollapseTd>
                    <CollapseTd>{member.email}</CollapseTd>
                    <CollapseTd>
                      <span
                        className={`dash-status-pill ${
                          isPendingId ? 'dash-status-pill--pending' : 'dash-status-pill--approved'
                        }`}
                      >
                        {status}
                      </span>
                    </CollapseTd>
                    <CollapseTd>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="dash-action-btn dash-action-btn--amber dash-action-btn--sm"
                          onClick={() => setPasswordTarget(member)}
                          aria-label={`Edit Password for ${member.name}`}
                        >
                          <KeyRound size={13} aria-hidden="true" />
                          Edit Password
                        </button>
                        {deleteCheck.allowed ? (
                          <button
                            type="button"
                            className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                            onClick={() => setDeleteTarget(member)}
                            aria-label={`Delete ${member.name}`}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            Delete
                          </button>
                        ) : (
                          <span
                            className="dash-status-pill dash-status-pill--info"
                            title={`${deleteCheck.reason} accounts cannot be deleted here`}
                          >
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
        lockedDepartment={user?.department}
        allowHodRole={false}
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
