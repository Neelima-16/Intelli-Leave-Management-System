import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import {
  CL_ENTITLEMENT_PER_SEMESTER,
  SCL_ENTITLEMENT_PER_SEMESTER,
  calculateFacultyClSummary,
  calculateFacultySclSummary,
  getApplicationDurationDays,
  isApprovedStatus,
  resolveSemesterForDate,
} from '../../utils/leaveHelpers';

/**
 * Shared Casual Leave (6-day CL) and Special Casual Leave (8-day SCL) entitlement
 * visibility panel for HOD and Principal application reviews.
 */
export function ClEntitlementSummaryPanel({ app, leaveApplications }) {
  if (!app) return null;

  const semester = app.semesterId
    ? { id: app.semesterId, label: app.semesterLabel || resolveSemesterForDate(app.leaveDate).label }
    : resolveSemesterForDate(app.leaveDate);

  const liveClBeforeApp = calculateFacultyClSummary({
    facultyId: app.facultyId,
    leaveApplications,
    semesterId: semester.id,
    excludeAppId: app.id,
  });

  const liveSclBeforeApp = calculateFacultySclSummary({
    facultyId: app.facultyId,
    leaveApplications,
    semesterId: semester.id,
    excludeAppId: app.id,
  });

  const clSnapshot = app.clEntitlementSnapshot;
  const sclSnapshot = app.sclEntitlementSnapshot;
  const isCl = app.leaveType === 'Casual Leave';
  const isSalaryDeduction = app.leaveType === 'Leave with Salary Deduction';
  const isScl = app.leaveType === 'Special Casual Leave';
  const requestedDays = getApplicationDurationDays(app);

  // Authoritative CL before-application metrics
  const clUsedBefore =
    isApprovedStatus(app.approvalStatus) && clSnapshot
      ? clSnapshot.usedBeforeApplication
      : liveClBeforeApp.usedDays;
  const clRemainingBefore =
    isApprovedStatus(app.approvalStatus) && clSnapshot
      ? clSnapshot.remainingBeforeApplication
      : liveClBeforeApp.remainingDays;

  // Authoritative SCL before-application metrics
  const sclUsedBefore =
    isApprovedStatus(app.approvalStatus) && sclSnapshot
      ? sclSnapshot.usedBeforeApplication
      : liveSclBeforeApp.usedDays;
  const sclRemainingBefore =
    isApprovedStatus(app.approvalStatus) && sclSnapshot
      ? sclSnapshot.remainingBeforeApplication
      : liveSclBeforeApp.remainingDays;

  const excessClDays = isCl ? Math.max(0, requestedDays - clRemainingBefore) : 0;
  const coveredClDays = isCl ? Math.min(requestedDays, clRemainingBefore) : 0;
  const overSclQuotaDays = isScl ? Math.max(0, requestedDays - sclRemainingBefore) : 0;
  const acknowledged = Boolean(
    app.salaryDeductionAcknowledged || clSnapshot?.salaryDeductionAcknowledged
  );

  const metrics = isScl
    ? [
        { label: 'Semester SCL Entitlement', value: `${SCL_ENTITLEMENT_PER_SEMESTER} days` },
        { label: 'SCL Used Before App', value: `${sclUsedBefore} days` },
        {
          label: 'SCL Remaining Before App',
          value: `${sclRemainingBefore} days`,
          className: sclRemainingBefore === 0 ? 'cl-metric-item--warn' : 'cl-metric-item--highlight',
        },
        {
          label: 'Requested Duration',
          value: `${requestedDays} day${requestedDays === 1 ? '' : 's'}`,
        },
        {
          label: 'Over 8-Day SCL Quota',
          value: `${overSclQuotaDays} day${overSclQuotaDays === 1 ? '' : 's'}`,
          className: overSclQuotaDays > 0 ? 'cl-metric-item--warn' : '',
        },
      ]
    : [
        { label: 'Semester Entitlement', value: `${CL_ENTITLEMENT_PER_SEMESTER} days` },
        { label: 'CL Used Before App', value: `${clUsedBefore} days` },
        {
          label: 'CL Remaining Before App',
          value: `${clRemainingBefore} days`,
          className: 'cl-metric-item--highlight',
        },
        {
          label: 'Requested Duration',
          value: `${requestedDays} day${requestedDays === 1 ? '' : 's'}`,
        },
        {
          label: 'Excess CL Days',
          value: `${excessClDays} day${excessClDays === 1 ? '' : 's'}`,
          className: excessClDays > 0 ? 'cl-metric-item--warn' : '',
        },
      ];

  return (
    <section className="dash-panel" aria-labelledby="cl-review-visibility">
      <div className="dash-panel__header dash-panel__header--light">
        <h2 id="cl-review-visibility" className="dash-panel__title">
          <ShieldCheck size={16} color="#0d9488" aria-hidden="true" />
          {isScl
            ? 'Special Casual Leave (SCL) Balance & Policy Verification'
            : 'Casual Leave (CL) Entitlement & Balance Verification'}
        </h2>
        <span className="cl-entitlement-panel__sem">{semester.label}</span>
      </div>

      <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <div className="cl-metric-strip">
          {metrics.map((metric) => (
            <div key={metric.label} className={`cl-metric-item ${metric.className || ''}`.trim()}>
              <span className="cl-metric-item__label">{metric.label}</span>
              <span className="cl-metric-item__value">{metric.value}</span>
            </div>
          ))}
        </div>

        {isCl ? (
          excessClDays > 0 ? (
            <div className="cl-excess-box" role="status">
              <div className="cl-excess-box__title">
                <AlertTriangle size={16} aria-hidden="true" />
                Exceeds Semester CL Entitlement ({coveredClDays}d Paid CL + {excessClDays}d Excess)
              </div>
              <div className="cl-excess-box__text">
                <strong>Salary Deduction Acknowledgement Status:</strong>{' '}
                {acknowledged
                  ? 'Acknowledged by faculty ("I understand that the requested leave exceeds my available Casual Leave balance and I agree to salary deduction for the excess days.")'
                  : 'Not acknowledged'}
                . Only {coveredClDays} day(s) will deduct from CL entitlement; {excessClDays} excess day(s) remain flagged as salary-deduction leave upon final approval.
              </div>
            </div>
          ) : (
            <div className="dash-action-notice dash-action-notice--success">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} aria-hidden="true" />
                Within semester CL entitlement ({requestedDays} of {clRemainingBefore} remaining days). Salary deduction acknowledgement: Not required.
              </span>
            </div>
          )
        ) : isSalaryDeduction ? (
          <div className="cl-excess-box" role="status">
            <div className="cl-excess-box__title">
              <AlertTriangle size={16} aria-hidden="true" />
              Leave with Salary Deduction ({requestedDays} Day{requestedDays === 1 ? '' : 's'}) — No CL Deduction
            </div>
            <div className="cl-excess-box__text">
              <strong>Salary Deduction Acknowledgement Status:</strong>{' '}
              {acknowledged ? 'Acknowledged by faculty' : 'Not acknowledged'}.
              <br />
              These {requestedDays} day(s) do <strong>not</strong> deduct from the faculty member&apos;s {CL_ENTITLEMENT_PER_SEMESTER}-day Casual Leave balance. Routes Faculty → HOD → Principal (no monetary/payroll amount calculated).
            </div>
          </div>
        ) : isScl ? (
          <div
            className={`dash-action-notice ${
              overSclQuotaDays > 0 ? '' : 'dash-action-notice--success'
            }`.trim()}
            role="status"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {overSclQuotaDays > 0 ? (
                <Info size={16} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={16} aria-hidden="true" />
              )}
              <span>
                <strong>Special Casual Leave (SCL):</strong>{' '}
                {overSclQuotaDays > 0
                  ? `Exceeds 8-day semester SCL quota by ${overSclQuotaDays} day(s) (tracking only — no salary deduction). `
                  : `Within 8-day semester SCL quota (${requestedDays} of ${sclRemainingBefore} remaining SCL days). `}
                Does <strong>not</strong> deduct from Casual Leave ({liveClBeforeApp.remainingDays} of{' '}
                {CL_ENTITLEMENT_PER_SEMESTER} CL days remaining).{' '}
                {app.requiresIndependentReview
                  ? 'HOD self-application routed directly to Principal for final decision.'
                  : 'Routes Faculty → HOD Review → Principal Final Decision.'}
              </span>
            </span>
          </div>
        ) : (
          <div style={{ fontSize: '0.82rem', color: 'var(--dash-muted)' }}>
            Application is filed under <strong>{app.leaveType}</strong> and does not deduct from the faculty member&apos;s {CL_ENTITLEMENT_PER_SEMESTER}-day Casual Leave entitlement shown above.
          </div>
        )}

        {!isScl && (
          <div style={{ fontSize: '0.76rem', color: 'var(--dash-muted)' }}>
            <strong>Special Casual Leave (SCL) Balance:</strong> {liveSclBeforeApp.usedDays} used ·{' '}
            {liveSclBeforeApp.remainingDays} of {SCL_ENTITLEMENT_PER_SEMESTER} days remaining in{' '}
            {semester.label} ({liveSclBeforeApp.pendingDays}d pending).
          </div>
        )}
      </div>
    </section>
  );
}
