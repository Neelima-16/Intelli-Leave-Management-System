import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, KeyRound, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLeaveManagement } from '../../context/LeaveManagementContext';
import { LiquidCopyPill } from '../common/LiquidCopyPill';
import './DemoCredentials.css';

export function DemoCredentials({ onSelectCredential }) {
  const [showAllCse, setShowAllCse] = useState(false);
  const [search, setSearch] = useState('');
  const {
    allAccounts,
    deletedAccountCount,
    restoreDeletedAccounts,
    hasPasswordOverride,
    hasAnyPasswordOverride,
    restoreDemoPasswords,
  } = useAuth();
  const { restoreDeletedDirectoryMembers } = useLeaveManagement();

  // Filter quick-login cards strictly against active (non-deleted) accounts
  const featuredAccounts = useMemo(() => {
    const accounts = allAccounts || [];
    const sampleFaculty =
      accounts.find((acc) => acc.employeeId === '2159') ||
      accounts.find((acc) => acc.role === 'Faculty');
    const hodAccount = accounts.find((acc) => acc.employeeId === '1382');
    const principalAccount = accounts.find((acc) => acc.employeeId === 'MIC-PRI-001');
    return [sampleFaculty, hodAccount, principalAccount].filter(Boolean);
  }, [allAccounts]);

  const allDirectoryDemoList = useMemo(() => {
    const accounts = allAccounts || [];
    return accounts.filter((acc) => acc.employeeId !== 'MIC-PRI-001');
  }, [allAccounts]);

  const filteredCse = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allDirectoryDemoList;
    return allDirectoryDemoList.filter(
      (acc) =>
        acc.name.toLowerCase().includes(q) ||
        (acc.employeeId && acc.employeeId.toLowerCase().includes(q)) ||
        (acc.email && acc.email.toLowerCase().includes(q)) ||
        (acc.assignedSubjects || []).some((s) => s.toLowerCase().includes(q)) ||
        (acc.assignedSections || []).some((sec) => sec.toLowerCase().includes(q))
    );
  }, [search, allDirectoryDemoList]);

  return (
    <section className="demo-creds" aria-labelledby="demo-credentials-heading">
      <div className="demo-creds__header">
        <h2 id="demo-credentials-heading" className="demo-creds__title">
          <KeyRound size={15} aria-hidden="true" />
          Demo Institutional Accounts
        </h2>
        <div className="demo-creds__header-actions">
          {deletedAccountCount > 0 && (
            <button
              type="button"
              className="demo-creds__reset-btn"
              onClick={async () => {
                await restoreDeletedAccounts();
                await restoreDeletedDirectoryMembers();
              }}
            >
              <RotateCcw size={12} aria-hidden="true" />
              Restore Deleted Accounts ({deletedAccountCount})
            </button>
          )}
          {hasAnyPasswordOverride && (
            <button
              type="button"
              className="demo-creds__reset-btn"
              onClick={restoreDemoPasswords}
            >
              <RotateCcw size={12} aria-hidden="true" />
              Restore Demo Passwords
            </button>
          )}
          <span className="demo-creds__disclaimer">Frontend Demonstration Only</span>
        </div>
      </div>

      <div className="demo-creds__list">
        {featuredAccounts.map((account) => {
          const roleLabel = account.isTeachingHod
            ? 'HOD (CSE) + Faculty'
            : account.role;
          const roleClass =
            account.role === 'Principal'
              ? 'dash-role-pill--principal'
              : account.isTeachingHod || account.role === 'HOD'
              ? 'dash-role-pill--hod'
              : 'dash-role-pill--faculty';
          const isOverridden = hasPasswordOverride(account.id);
          return (
            <div key={account.id} className="demo-cred-card">
              <div>
                <div style={{ marginBottom: 'var(--space-1)' }}>
                  <span className={`dash-role-pill ${roleClass}`}>{roleLabel}</span>
                </div>
                <div className="demo-cred-card__line">
                  <strong>Name:</strong> {account.name}
                </div>
                <div className="demo-cred-card__line">
                  <strong>Email:</strong> {account.email}
                </div>
                <div
                  className="demo-cred-card__line"
                  style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', flexWrap: 'wrap' }}
                >
                  <strong>ID:</strong>
                  <LiquidCopyPill value={account.employeeId} compact />
                </div>
                <div className="demo-cred-card__line">
                  <strong>Pass:</strong>{' '}
                  {isOverridden ? (
                    <span className="demo-cred-card__custom-badge">Custom password active</span>
                  ) : (
                    account.password
                  )}
                </div>
                {account.department && (
                  <div className="demo-cred-card__line">
                    <strong>Dept:</strong> CSE
                  </div>
                )}
              </div>

              <button
                type="button"
                className="demo-cred-card__btn"
                onClick={() =>
                  onSelectCredential(
                    isOverridden ? { ...account, password: '' } : account
                  )
                }
              >
                Fill {account.employeeId} {isOverridden ? 'ID' : 'Login'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="demo-creds__cse-bar">
        <button
          type="button"
          className="demo-creds__toggle-btn"
          aria-expanded={showAllCse}
          onClick={() => setShowAllCse((prev) => !prev)}
        >
          <span>
            All CSE III-Year Faculty &amp; HOD Logins ({allDirectoryDemoList.length})
          </span>
          {showAllCse ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        <div
          className={`demo-creds__expander ${
            showAllCse ? 'demo-creds__expander--open' : ''
          }`}
          inert={!showAllCse ? '' : undefined}
        >
          <div className="demo-creds__expander-inner">
            <div className="demo-creds__cse-panel">
              <div className="demo-creds__search-row">
                <Search size={14} aria-hidden="true" />
                <input
                  type="text"
                  className="demo-creds__search-input"
                  placeholder="Search by ID (e.g. 1382, 2159), name, subject, or section (CSE III-C)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <span key={filteredCse.length} className="ui-search-bud ui-search-bud--compact">
                  {filteredCse.length}
                </span>
              </div>

              <div className="demo-creds__cse-grid">
                {filteredCse.map((acc) => {
                  const isOverridden = hasPasswordOverride(acc.id);
                  const isCustomCreated = !acc.password;
                  return (
                    <div key={acc.id} className="demo-cred-mini">
                      <div className="demo-cred-mini__top">
                        <strong>{acc.name}</strong>
                        <span className="demo-cred-mini__id">
                          {acc.isTeachingHod
                            ? `HOD · ${acc.employeeId}`
                            : `ID: ${acc.employeeId}`}
                        </span>
                      </div>
                      <div className="demo-cred-mini__meta">
                        {(acc.assignedSections || []).join(', ') || acc.designation} ·{' '}
                        {(acc.assignedSubjects || []).join(', ') || acc.department || 'Portal User'}
                      </div>
                      <div className="demo-cred-mini__creds">
                        <code>{acc.email}</code>
                        {isOverridden || isCustomCreated ? (
                          <span className="demo-cred-card__custom-badge">Custom password</span>
                        ) : (
                          <span>Pass: <code>{acc.password}</code></span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="demo-cred-card__btn"
                        onClick={() =>
                          onSelectCredential(
                            isOverridden || isCustomCreated ? { ...acc, password: '' } : acc
                          )
                        }
                      >
                        Fill {acc.employeeId} {isOverridden || isCustomCreated ? 'ID' : 'Login'}
                      </button>
                    </div>
                  );
                })}
                {filteredCse.length === 0 && (
                  <p className="demo-cred-mini__empty">No matching CSE faculty accounts found.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
