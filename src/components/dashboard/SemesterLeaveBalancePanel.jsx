import React from 'react';
import { ShieldCheck } from 'lucide-react';

/**
 * Shared semester leave balance card used on Faculty Dashboard for both
 * Casual Leave (CL: 6 days) and Special Casual Leave (SCL: 8 days).
 */
export function SemesterLeaveBalancePanel({
  headingId,
  title,
  code,
  semesterShortLabel,
  summary,
}) {
  if (!summary) return null;

  const overQuotaDays = Math.max(0, summary.usedDays - summary.entitlementDays);

  return (
    <section className="dash-panel" aria-labelledby={headingId}>
      <div className="dash-panel__header">
        <h2 id={headingId} className="dash-panel__title">
          <ShieldCheck size={16} aria-hidden="true" />
          {title}
        </h2>
        <span className="dash-panel__sub">{semesterShortLabel}</span>
      </div>
      <div
        className="dash-panel__body"
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
      >
        <div className="cl-metric-strip cl-metric-strip--4">
          <div className="cl-metric-item">
            <span className="cl-metric-item__label">Semester Entitlement</span>
            <span className="cl-metric-item__value">{summary.entitlementDays} days</span>
          </div>
          <div className="cl-metric-item">
            <span className="cl-metric-item__label">Used {code}</span>
            <span className="cl-metric-item__value">{summary.usedDays} days</span>
          </div>
          <div
            className={`cl-metric-item ${
              summary.remainingDays === 0 ? 'cl-metric-item--warn' : 'cl-metric-item--highlight'
            }`}
          >
            <span className="cl-metric-item__label">Remaining {code}</span>
            <span className="cl-metric-item__value">{summary.remainingDays} days</span>
          </div>
          <div className="cl-metric-item">
            <span className="cl-metric-item__label">Pending {code} Requests</span>
            <span className="cl-metric-item__value">
              {summary.pendingDays} d ({summary.pendingCount})
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
          <div
            className="cl-progress-track"
            role="progressbar"
            aria-label={`${title} utilization`}
            aria-valuenow={Math.min(summary.usedDays, summary.entitlementDays)}
            aria-valuemin={0}
            aria-valuemax={summary.entitlementDays}
          >
            <div
              className={`cl-progress-fill ${
                summary.usedDays >= summary.entitlementDays ? 'cl-progress-fill--full' : ''
              }`}
              style={{ width: `${summary.usagePercent}%` }}
            />
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: 'var(--space-1) var(--space-2)',
              fontSize: '0.75rem',
              color: 'var(--dash-muted)',
            }}
          >
            <span>
              {summary.usedDays} of {summary.entitlementDays} {code} days utilized ({summary.usagePercent}
              %)
              {overQuotaDays > 0 ? ` · ${overQuotaDays}d above ${summary.entitlementDays}-day quota` : ''}
            </span>
            <span>Pending {code} requests do not reduce remaining balance until final approval</span>
          </div>
        </div>
      </div>
    </section>
  );
}
