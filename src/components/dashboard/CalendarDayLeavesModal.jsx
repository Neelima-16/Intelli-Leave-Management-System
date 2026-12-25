import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Eye } from 'lucide-react';
import { AvatarFanOut } from '../common/AvatarFanOut';
import { Modal } from '../common/Modal';
import {
  formatLeaveDateRange,
  getLeaveCategoryBadgeTone,
  getStatusTone,
} from '../../utils/leaveHelpers';

function formatHumanDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function CalendarDayLeavesModal({
  selectedDay,
  onClose,
  applicationRoutePrefix = '/principal/application',
  showDepartment = true,
  getLeaveCoverProgress = null,
}) {
  const leaves = selectedDay?.leaves || [];
  const covers = selectedDay?.covers || [];

  return (
    <Modal
      isOpen={Boolean(selectedDay)}
      onClose={onClose}
      icon={<Calendar size={18} />}
      title={selectedDay ? `Faculty Leaves — ${formatHumanDate(selectedDay.dateStr)}` : 'Faculty Leaves'}
      subtitle={
        selectedDay
          ? `${leaves.length} leave application(s)${
              covers.length > 0 ? ` · ${covers.length} substitute cover assignment(s)` : ''
            } on ${selectedDay.dateStr}`
          : ''
      }
      size="lg"
      footer={
        <button
          type="button"
          className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
          onClick={onClose}
        >
          Close
        </button>
      }
    >
      {leaves.length === 0 ? (
        <div className="faculty-empty" style={{ padding: '16px' }}>
          No faculty leave applications recorded on this date.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <AvatarFanOut
              people={leaves.map((lv) => ({
                id: lv.id,
                name: lv.facultyName,
                role: lv.department || 'Faculty',
                tone: 'faculty',
              }))}
              label="Faculty on leave on this date"
            />
            <span style={{ fontSize: '0.76rem', color: 'var(--dash-muted)', fontWeight: 600 }}>
              Hover avatars to fan out {leaves.length} absent faculty member(s)
            </span>
          </div>
          <ul
            className="dash-list"
            data-testid="calendar-day-leaves-list"
            style={{
              border: '1px solid var(--dash-border)',
              borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
              overflow: 'hidden',
            }}
          >
          {leaves.map((lv, idx) => {
            const coverProg = getLeaveCoverProgress ? getLeaveCoverProgress(lv.id) : null;
            return (
              <li key={`${lv.id}-${lv.facultyId || ''}-${idx}`} className="dash-list__item">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="dash-list__title" style={{ marginBottom: 0 }}>
                      {lv.facultyName}
                    </span>
                    <span
                      className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                        lv.leaveType
                      )}`}
                    >
                      {lv.leaveType}
                    </span>
                    <span
                      className={`dash-status-pill dash-status-pill--${getStatusTone(
                        lv.approvalStatus
                      )}`}
                    >
                      {lv.approvalStatus}
                    </span>
                  </div>

                  <div className="dash-list__meta">
                    <strong>ID:</strong> {lv.id} · <strong>Faculty ID:</strong> {lv.facultyId}
                    {showDepartment && lv.department ? ` · ${lv.department}` : ''}
                  </div>
                  <div className="dash-list__meta">
                    <strong>Leave Dates:</strong>{' '}
                    {formatLeaveDateRange(lv.leaveDate, lv.leaveEndDate)}
                    {coverProg
                      ? ` · Cover: ${coverProg.accepted}/${coverProg.total} Confirmed`
                      : ''}
                  </div>
                  {lv.reason && (
                    <div className="dash-list__meta">
                      <strong>Reason:</strong> {lv.reason}
                    </div>
                  )}
                </div>

                <Link
                  to={`${applicationRoutePrefix}/${lv.id}`}
                  className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                  onClick={onClose}
                >
                  <Eye size={13} aria-hidden="true" />
                  Inspect Application
                </Link>
              </li>
            );
          })}
          </ul>
        </>
      )}

      {covers.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--dash-text)' }}>
            Substitute Class Coverage on {selectedDay?.dateStr}
          </div>
          <ul
            className="dash-list"
            style={{
              border: '1px solid var(--dash-border)',
              borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
              overflow: 'hidden',
            }}
          >
            {covers.map((ca) => (
              <li key={ca.id} className="dash-list__item">
                <div>
                  <div className="dash-list__title">
                    {ca.substituteName} → {ca.className} ({ca.subject})
                  </div>
                  <div className="dash-list__meta">
                    {ca.startTime}–{ca.endTime} · Application Ref: {ca.leaveApplicationId}
                  </div>
                </div>
                <span className="dash-status-pill dash-status-pill--pending">Substitute</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
