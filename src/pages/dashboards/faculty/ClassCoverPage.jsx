import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  FilePlus2,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { AttachmentLink } from '../../../components/common/AttachmentLink';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { LEAVE_CATEGORIES } from '../../../data/institutionalData';
import {
  calculateLeaveDurationDays,
  formatLeaveDateRange,
  getLeaveCategoryBadgeTone,
  resolveSemesterForDate,
} from '../../../utils/leaveHelpers';

function getCoverBadgeTone(status) {
  if (status === 'Accepted') return 'approved';
  if (status === 'Declined') return 'rejected';
  if (status === 'Pending') return 'pending';
  return 'info';
}

export function ClassCoverPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    leaveApplications,
    coverRequests,
    notifications,
    getFacultyClSummary,
    getColleagueAvailability,
    getLeaveCoverProgress,
    sendCoverRequest,
    respondToCoverRequest,
    submitLeaveToHOD,
    updateReturnedApplication,
  } = useLeaveManagement();

  const myApplications = useMemo(
    () => leaveApplications.filter((a) => a.facultyId === user?.employeeId),
    [leaveApplications, user?.employeeId]
  );

  const requestedAppId = searchParams.get('appId');
  const selectedApp =
    myApplications.find((a) => a.id === requestedAppId) ||
    myApplications.find(
      (a) => a.approvalStatus === 'Draft' || a.approvalStatus === 'Returned for Modification'
    ) ||
    myApplications[0] ||
    null;

  const [selectedPeers, setSelectedPeers] = useState({});
  const [tierFilters, setTierFilters] = useState({});
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [showReviewScreen, setShowReviewScreen] = useState(false);
  const [editedLeaveType, setEditedLeaveType] = useState(selectedApp?.leaveType || 'Casual Leave');
  const [editedLeaveDate, setEditedLeaveDate] = useState(selectedApp?.leaveDate || '');
  const [editedLeaveEndDate, setEditedLeaveEndDate] = useState(
    selectedApp?.leaveEndDate || selectedApp?.leaveDate || ''
  );
  const [editedReason, setEditedReason] = useState(selectedApp?.reason || '');
  const [editedSalaryAck, setEditedSalaryAck] = useState(
    Boolean(selectedApp?.salaryDeductionAcknowledged)
  );

  useEffect(() => {
    if (selectedApp) {
      setEditedLeaveType(selectedApp.leaveType);
      setEditedLeaveDate(selectedApp.leaveDate || '');
      setEditedLeaveEndDate(selectedApp.leaveEndDate || selectedApp.leaveDate || '');
      setEditedReason(selectedApp.reason);
      setEditedSalaryAck(Boolean(selectedApp.salaryDeductionAcknowledged));
      setSelectedPeers({});
      setTierFilters({});
    }
  }, [selectedApp]);

  const progress = useMemo(
    () => (selectedApp ? getLeaveCoverProgress(selectedApp.id) : null),
    [getLeaveCoverProgress, selectedApp]
  );

  const pendingIncomingCount = coverRequests.filter(
    (cr) => cr.substituteId === user?.employeeId && cr.status === 'Pending'
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildFacultyNavItems({ pendingIncomingCount, unreadNotifications });

  const isEditable =
    selectedApp &&
    (selectedApp.approvalStatus === 'Draft' ||
      selectedApp.approvalStatus === 'Returned for Modification');

  const handleSendCover = async (slot) => {
    setBanner({ type: '', text: '' });
    const chosenId = selectedPeers[slot.id];
    if (!chosenId) {
      setBanner({
        type: 'error',
        text: `Please select an available colleague for ${slot.className} (${slot.subject}).`,
      });
      return;
    }

    const { available } = getColleagueAvailability(
      selectedApp.facultyId,
      selectedApp.department,
      slot.date || selectedApp.leaveDate,
      slot,
      selectedApp.timetableSemester || null
    );
    const colleague = available.find((c) => c.employeeId === chosenId);
    if (!colleague) {
      setBanner({
        type: 'error',
        text: 'Selected colleague is no longer available for this slot.',
      });
      return;
    }

    const res = await sendCoverRequest({
      leaveApplicationId: selectedApp.id,
      slot,
      substitute: colleague,
    });

    if (!res.ok) {
      setBanner({ type: 'error', text: res.message });
      return;
    }

    setSelectedPeers((prev) => ({ ...prev, [slot.id]: '' }));
    setBanner({
      type: 'success',
      text: `Demo cover request sent to ${colleague.name} for ${slot.className} (${slot.startTime}–${slot.endTime}). Status is Pending until accepted.`,
    });
  };

  const handleSimulateResponse = async (coverRequestId, decision) => {
    setBanner({ type: '', text: '' });
    const res = await respondToCoverRequest(coverRequestId, decision);
    if (!res.ok) {
      setBanner({ type: 'error', text: res.message });
      return;
    }
    setBanner({
      type: decision === 'Accepted' ? 'success' : 'error',
      text:
        decision === 'Accepted'
          ? 'Peer cover acceptance recorded. Availability updated across slots.'
          : 'Peer declined the cover request. You may now assign another available colleague.',
    });
  };

  const handleSaveReturnedEdits = async () => {
    if (!selectedApp) return;
    const res = await updateReturnedApplication({
      leaveApplicationId: selectedApp.id,
      actorUser: user,
      leaveType: editedLeaveType,
      leaveDate: editedLeaveDate,
      leaveEndDate: editedLeaveEndDate || editedLeaveDate,
      reason: editedReason,
      salaryDeductionAcknowledged: editedSalaryAck,
    });
    if (!res.ok) {
      setBanner({ type: 'error', text: res.message });
      return;
    }
    setBanner({
      type: 'success',
      text: `Updated leave details for ${selectedApp.id}. Verify any class covers below and resubmit along the ${editedLeaveType} approval route.`,
    });
  };

  const handleConfirmSubmission = async () => {
    if (!selectedApp) return;
    const res = await submitLeaveToHOD(selectedApp.id);
    if (!res.ok) {
      setBanner({ type: 'error', text: res.message });
      setShowReviewScreen(false);
      return;
    }
    setShowReviewScreen(false);
    setBanner({
      type: 'success',
      text: res.isHodSelfApplication
        ? `Application ${selectedApp.id} submitted successfully. Status updated to Awaiting Independent Review (self-approval restriction active; routed to Principal).`
        : `Application ${selectedApp.id} submitted successfully. Status updated to Awaiting HOD Approval.`,
    });
  };

  return (
    <DashboardShell
      welcomeTitle="Class Cover Management"
      welcomeSubtitle="Arrange substitute faculty from your department for each affected class before submitting your leave application to the HOD."
      navItems={navItems}
      primaryAction={{
        label: 'Apply for Leave',
        to: '/faculty/apply-leave',
        icon: <FilePlus2 size={16} aria-hidden="true" />,
      }}
    >
      {banner.text && (
        <div
          className={`dash-action-notice ${
            banner.type === 'error'
              ? 'dash-action-notice--error'
              : 'dash-action-notice--success'
          }`}
          role={banner.type === 'error' ? 'alert' : 'status'}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className="dash-action-notice__close"
            onClick={() => setBanner({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      {myApplications.length === 0 ? (
        <section className="dash-panel">
          <div className="faculty-empty">
            No leave applications found. Create a leave draft first to arrange class coverage.
          </div>
        </section>
      ) : (
        <>
          {/* Application Selector & Coverage Progress Bar */}
          <section className="dash-quick-bar" aria-label="Select Leave Application">
            <div>
              <div className="dash-quick-bar__label">
                Selected Application: {selectedApp.id} (
                {formatLeaveDateRange(selectedApp.leaveDate, selectedApp.leaveEndDate)})
              </div>
              <div className="dash-quick-bar__sub">
                {selectedApp.leaveType} · Status: <strong>{selectedApp.approvalStatus}</strong> ·
                Cover Progress:{' '}
                <strong>
                  {progress.accepted} of {progress.total} Classes Covered
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', alignItems: 'center' }}>
              <label htmlFor="select-leave-app" className="faculty-field__label">
                Switch Application:
              </label>
              <select
                id="select-leave-app"
                className="faculty-field__select"
                style={{ width: 'auto', minWidth: '230px' }}
                value={selectedApp.id}
                onChange={(e) => {
                  setShowReviewScreen(false);
                  setSearchParams({ appId: e.target.value });
                }}
              >
                {myApplications.map((app, idx) => (
                  <option key={`${app.id}-${idx}`} value={app.id}>
                    {app.id} — {formatLeaveDateRange(app.leaveDate, app.leaveEndDate)} ({app.approvalStatus})
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Return Comments & Editable Revision Panel */}
          {selectedApp.approvalStatus === 'Returned for Modification' && (() => {
            const editCategoryOptions = LEAVE_CATEGORIES.includes(editedLeaveType)
              ? LEAVE_CATEGORIES
              : [editedLeaveType, ...LEAVE_CATEGORIES];
            const editSem = resolveSemesterForDate(editedLeaveDate || selectedApp.leaveDate);
            const editCl = getFacultyClSummary(user?.employeeId, editSem.id, selectedApp.id);
            const editDays = calculateLeaveDurationDays(
              editedLeaveDate || selectedApp.leaveDate,
              editedLeaveEndDate || editedLeaveDate || selectedApp.leaveDate
            );
            const editExcess =
              editedLeaveType === 'Casual Leave'
                ? Math.max(0, editDays - editCl.remainingDays)
                : 0;
            const needsAck =
              editedLeaveType === 'Leave with Salary Deduction' || editExcess > 0;

            return (
              <section className="dash-panel" aria-label="Returned Application Revision">
                <div className="dash-panel__header">
                  <h2 className="dash-panel__title">
                    <RotateCcw size={16} aria-hidden="true" />
                    Returned by {selectedApp.returnedByRole === 'Principal' ? 'Principal' : 'HOD'} for Modification
                  </h2>
                  <span className="dash-panel__sub">Update details and resubmit cleanly</span>
                </div>
                <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {selectedApp.principalRemarks && (
                    <div className="dash-action-notice">
                      <span>
                        <strong>Principal Comments ({selectedApp.principalActionBy || 'Principal'}):</strong>{' '}
                        {selectedApp.principalRemarks}
                      </span>
                    </div>
                  )}
                  {selectedApp.hodRemarks && (
                    <div className="dash-action-notice">
                      <span>
                        <strong>HOD Comments ({selectedApp.hodActionBy || 'HOD'}):</strong>{' '}
                        {selectedApp.hodRemarks}
                      </span>
                    </div>
                  )}

                  <div className="faculty-form-grid">
                    <div className="faculty-field">
                      <label htmlFor="edit-leave-type" className="faculty-field__label">
                        Leave Category
                      </label>
                      <select
                        id="edit-leave-type"
                        className="faculty-field__select"
                        value={editedLeaveType}
                        onChange={(e) => {
                          setEditedLeaveType(e.target.value);
                          setEditedSalaryAck(false);
                        }}
                      >
                        {editCategoryOptions.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="faculty-field">
                      <label htmlFor="edit-leave-date" className="faculty-field__label">
                        From Date
                      </label>
                      <input
                        id="edit-leave-date"
                        type="date"
                        className="faculty-field__input"
                        value={editedLeaveDate}
                        onChange={(e) => {
                          const v = e.target.value;
                          setEditedLeaveDate(v);
                          if (!editedLeaveEndDate || v > editedLeaveEndDate) {
                            setEditedLeaveEndDate(v);
                          }
                        }}
                      />
                    </div>

                    <div className="faculty-field">
                      <label htmlFor="edit-leave-end-date" className="faculty-field__label">
                        To Date ({editDays} calendar day{editDays === 1 ? '' : 's'})
                      </label>
                      <input
                        id="edit-leave-end-date"
                        type="date"
                        className="faculty-field__input"
                        value={editedLeaveEndDate}
                        min={editedLeaveDate || undefined}
                        onChange={(e) => setEditedLeaveEndDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="edit-leave-reason" className="faculty-field__label">
                      Updated Reason for Leave
                    </label>
                    <input
                      id="edit-leave-reason"
                      type="text"
                      className="faculty-field__input"
                      value={editedReason}
                      onChange={(e) => setEditedReason(e.target.value)}
                    />
                  </div>

                  {needsAck && (
                    <label className="cl-excess-ack">
                      <input
                        type="checkbox"
                        checked={editedSalaryAck}
                        onChange={(e) => setEditedSalaryAck(e.target.checked)}
                      />
                      <span>
                        {editedLeaveType === 'Leave with Salary Deduction'
                          ? 'I understand and acknowledge that the requested Leave with Salary Deduction will involve salary deduction.'
                          : `I understand that the requested leave exceeds my available Casual Leave balance by ${editExcess} day(s) and I agree to salary deduction for the excess days.`}
                      </span>
                    </label>
                  )}

                  <div>
                    <button
                      type="button"
                      className="dash-action-btn dash-action-btn--navy dash-action-btn--sm"
                      onClick={handleSaveReturnedEdits}
                    >
                      <Save size={14} aria-hidden="true" />
                      Save Modifications
                    </button>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Final Review Screen (Step 6) */}
          {showReviewScreen && isEditable && progress.isComplete ? (
            <section className="dash-panel" aria-labelledby="final-review-heading">
              <div className="dash-panel__header">
                <h2 id="final-review-heading" className="dash-panel__title">
                  <ShieldCheck size={16} aria-hidden="true" />
                  Final Review Before Submission to{' '}
                  {user?.isTeachingHod || user?.roles?.includes('HOD') ? 'Principal' : 'HOD'}
                </h2>
                  <span className="dash-panel__sub">
                    {progress.total === 0
                      ? 'No affected timetable classes'
                      : `All ${progress.total} classes confirmed`}
                  </span>
              </div>

              <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <div className="dash-kpi-grid">
                  <div className="dash-kpi-card">
                    <div className="dash-kpi-card__label">Faculty Applicant</div>
                    <div className="dash-kpi-card__value" style={{ fontSize: '1.05rem' }}>
                      {selectedApp.facultyName}
                    </div>
                    <div className="dash-kpi-card__note">
                      {selectedApp.facultyId} · {selectedApp.department}
                    </div>
                  </div>
                  <div className="dash-kpi-card dash-kpi-card--sky">
                    <div className="dash-kpi-card__label">Leave Details</div>
                    <div className="dash-kpi-card__value" style={{ fontSize: '1.05rem' }}>
                      {selectedApp.leaveDate}
                      {selectedApp.leaveEndDate && selectedApp.leaveEndDate !== selectedApp.leaveDate
                        ? ` to ${selectedApp.leaveEndDate}`
                        : ''}
                    </div>
                    <div className="dash-kpi-card__note">
                      <span
                        className={`dash-status-pill dash-status-pill--${getLeaveCategoryBadgeTone(
                          selectedApp.leaveType
                        )}`}
                      >
                        {selectedApp.leaveType}
                      </span>{' '}
                      · {selectedApp.durationDays || 1} day(s)
                      {selectedApp.salaryDeductionAcknowledged
                        ? ' · Salary deduction acknowledged'
                        : ''}
                    </div>
                  </div>
                  <div className="dash-kpi-card dash-kpi-card--teal">
                    <div className="dash-kpi-card__label">Reason</div>
                    <div className="dash-kpi-card__value" style={{ fontSize: '0.96rem' }}>
                      {selectedApp.reason}
                    </div>
                    {selectedApp.supportingDocName && (
                      <div className="dash-kpi-card__note" style={{ marginTop: 'var(--space-1)' }}>
                        <AttachmentLink app={selectedApp} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Time</th>
                        <th scope="col">Class</th>
                        <th scope="col">Subject</th>
                        <th scope="col">Assigned Substitute</th>
                        <th scope="col">Confirmation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {progress.slots.map((slot) => (
                        <tr key={slot.id}>
                          <td>{slot.date || selectedApp.leaveDate}</td>
                          <td>
                            {slot.startTime}–{slot.endTime}
                          </td>
                          <td className="dash-table__strong">{slot.className}</td>
                          <td>{slot.subject}</td>
                          <td>{slot.assignment?.substituteName}</td>
                          <td>
                            <span className="dash-status-pill dash-status-pill--approved">
                              {slot.coverStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="dash-action-btn dash-action-btn--outline"
                    onClick={() => setShowReviewScreen(false)}
                  >
                    Back to Class Cover
                  </button>
                  <button
                    type="button"
                    className="dash-action-btn dash-action-btn--teal"
                    onClick={handleConfirmSubmission}
                  >
                    <Send size={15} aria-hidden="true" />
                    {user?.isTeachingHod || user?.roles?.includes('HOD')
                      ? 'Confirm & Route to Principal'
                      : 'Confirm & Submit to HOD'}
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* Affected Classes Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {progress.slots.map((slot) => {
                  const {
                    available,
                    tierCounts,
                    primaryTier,
                  } = getColleagueAvailability(
                    selectedApp.facultyId,
                    selectedApp.department,
                    slot.date || selectedApp.leaveDate,
                    slot,
                    selectedApp.timetableSemester || null
                  );
                  const activeTierFilter = tierFilters[slot.id] || 'ALL';
                  const declinedSubId =
                    slot.coverStatus === 'Declined' ? slot.latestRequest?.substituteId : null;
                  const baseCandidates =
                    activeTierFilter === 'ALL'
                      ? available
                      : available.filter(
                          (c) => String(c.priorityLevel) === activeTierFilter
                        );
                  const filteredCandidates = declinedSubId
                    ? [
                        ...baseCandidates.filter((c) => c.employeeId !== declinedSubId),
                        ...baseCandidates.filter((c) => c.employeeId === declinedSubId),
                      ]
                    : baseCandidates;
                  const selectedColleague = available.find(
                    (c) => c.employeeId === selectedPeers[slot.id]
                  );
                  const canAssign =
                    isEditable &&
                    (slot.coverStatus === 'Uncovered' || slot.coverStatus === 'Declined');

                  return (
                    <section
                      key={slot.id}
                      className="dash-panel"
                      aria-label={`Class cover for ${slot.className}`}
                    >
                      <div className="dash-panel__header dash-panel__header--light">
                        <div>
                          <h2 className="dash-panel__title">
                            <CalendarCheck2 size={16} aria-hidden="true" />
                            Period {slot.period} · {slot.startTime}–{slot.endTime} · {slot.className} —{' '}
                            {slot.subject}
                          </h2>
                          <div className="dash-panel__sub">
                            Date: {slot.date || selectedApp.leaveDate} · Same-Department Coverage ({selectedApp.department})
                          </div>
                        </div>

                        <span
                          className={`dash-status-pill dash-status-pill--${getCoverBadgeTone(
                            slot.coverStatus
                          )}`}
                        >
                          {slot.coverStatus}
                        </span>
                      </div>

                      <div className="dash-panel__body">
                        {slot.coverStatus === 'Accepted' && slot.assignment && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 'var(--space-1)',
                              color: 'var(--dash-teal-text)',
                              fontWeight: 600,
                              fontSize: '0.9rem',
                            }}
                          >
                            <UserCheck size={18} aria-hidden="true" />
                            Confirmed Substitute: {slot.assignment.substituteName} (
                            {slot.assignment.substituteId})
                          </div>
                        )}

                        {slot.coverStatus === 'Pending' && slot.latestRequest && (
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 'var(--space-2)',
                            }}
                          >
                            <div style={{ fontSize: '0.88rem', color: 'var(--dash-link)', fontWeight: 600 }}>
                              Request sent to <strong>{slot.latestRequest.substituteName}</strong>.
                              Pending requests do not count as covered until accepted.
                            </div>

                            {isEditable && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                <span style={{ fontSize: '0.75rem', color: 'var(--dash-muted)', fontWeight: 600 }}>
                                  Demo Peer Simulation:
                                </span>
                                <button
                                  type="button"
                                  className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                                  onClick={() =>
                                    handleSimulateResponse(slot.latestRequest.id, 'Accepted')
                                  }
                                >
                                  <CheckCircle2 size={14} aria-hidden="true" />
                                  Simulate Accept
                                </button>
                                <button
                                  type="button"
                                  className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                                  onClick={() =>
                                    handleSimulateResponse(slot.latestRequest.id, 'Declined')
                                  }
                                >
                                  <XCircle size={14} aria-hidden="true" />
                                  Simulate Decline
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {canAssign && (
                          <div className="cover-rec-box">
                            {slot.coverStatus === 'Declined' && slot.latestRequest && (
                              <div
                                style={{
                                  fontSize: '0.84rem',
                                  color: 'var(--dash-rose-text)',
                                  fontWeight: 600,
                                }}
                              >
                                Previous request to {slot.latestRequest.substituteName} was
                                declined. Select another recommended CSE colleague below.
                              </div>
                            )}

                            {/* Recommendation Tier Banner */}
                            {available.length === 0 ? (
                              <div className="cover-rec-summary cover-rec-summary--empty" role="alert">
                                <span>
                                  No suitable CSE substitute faculty is currently available for{' '}
                                  {slot.className} ({slot.startTime}–{slot.endTime}) on{' '}
                                  {slot.date || selectedApp.leaveDate}. All active CSE colleagues have a
                                  timetable, accepted cover, or approved leave conflict.
                                </span>
                              </div>
                            ) : (
                              <div className="cover-rec-summary">
                                <span>
                                  {primaryTier === 1 && (
                                    <>
                                      <strong>Top Recommendation: Priority 1 – Same Section</strong>{' '}
                                      ({tierCounts[1]} colleague(s) teaching {slot.className} free
                                      during {slot.startTime}–{slot.endTime})
                                    </>
                                  )}
                                  {primaryTier === 2 && (
                                    <>
                                      <strong>Fallback Recommendation: Priority 2 – Same Subject</strong>{' '}
                                      (No Priority 1 same-section colleague free; showing{' '}
                                      {tierCounts[2]} {slot.subject} faculty from other CSE sections)
                                    </>
                                  )}
                                  {primaryTier === 3 && (
                                    <>
                                      <strong>Fallback Recommendation: Priority 3 – Other Available CSE Faculty</strong>{' '}
                                      (No Priority 1 or Priority 2 candidates free; showing{' '}
                                      {tierCounts[3]} other available CSE colleague(s))
                                    </>
                                  )}
                                </span>

                                <div className="cover-rec-tabs" role="group" aria-label="Filter by recommendation priority">
                                  <button
                                    type="button"
                                    className={`cover-rec-tab ${
                                      activeTierFilter === 'ALL' ? 'cover-rec-tab--active' : ''
                                    }`}
                                    onClick={() =>
                                      setTierFilters((prev) => ({ ...prev, [slot.id]: 'ALL' }))
                                    }
                                  >
                                    All ({available.length})
                                  </button>
                                  <button
                                    type="button"
                                    className={`cover-rec-tab ${
                                      activeTierFilter === '1' ? 'cover-rec-tab--active' : ''
                                    }`}
                                    onClick={() =>
                                      setTierFilters((prev) => ({ ...prev, [slot.id]: '1' }))
                                    }
                                  >
                                    Priority 1 ({tierCounts[1]})
                                  </button>
                                  <button
                                    type="button"
                                    className={`cover-rec-tab ${
                                      activeTierFilter === '2' ? 'cover-rec-tab--active' : ''
                                    }`}
                                    onClick={() =>
                                      setTierFilters((prev) => ({ ...prev, [slot.id]: '2' }))
                                    }
                                  >
                                    Priority 2 ({tierCounts[2]})
                                  </button>
                                  <button
                                    type="button"
                                    className={`cover-rec-tab ${
                                      activeTierFilter === '3' ? 'cover-rec-tab--active' : ''
                                    }`}
                                    onClick={() =>
                                      setTierFilters((prev) => ({ ...prev, [slot.id]: '3' }))
                                    }
                                  >
                                    Priority 3 ({tierCounts[3]})
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Ranked Substitute Recommendation Cards */}
                            {available.length > 0 && (
                              <>
                                {filteredCandidates.length === 0 ? (
                                  <div className="faculty-empty">
                                    No candidates available in Priority {activeTierFilter} for this
                                    slot. Switch to All ({available.length}) or another priority tab.
                                  </div>
                                ) : (
                                  <div className="cover-rec-grid" role="list" aria-label="Recommended substitute faculty">
                                    {filteredCandidates.map((colleague) => {
                                      const isChosen =
                                        selectedPeers[slot.id] === colleague.employeeId;
                                      return (
                                        <article
                                          key={colleague.employeeId}
                                          role="listitem"
                                          className={`cover-rec-card ${
                                            isChosen ? 'cover-rec-card--selected' : ''
                                          }`}
                                        >
                                          <div>
                                            <div className="cover-rec-card__head">
                                              <div>
                                                <div className="cover-rec-card__name">
                                                  {colleague.name}
                                                </div>
                                                <div className="cover-rec-card__id">
                                                  Employee ID: {colleague.employeeId}
                                                  {colleague.isTeachingHod ? ' · CSE HOD' : ''}
                                                </div>
                                              </div>
                                              <span className="dash-status-pill dash-status-pill--approved">
                                                {colleague.availabilityStatus}
                                              </span>
                                            </div>

                                              <div className="cover-rec-card__badges">
                                                <span
                                                  className={`dash-status-pill dash-status-pill--${colleague.priorityTone}`}
                                                >
                                                  {colleague.priorityLabel}
                                                </span>
                                                {declinedSubId === colleague.employeeId && (
                                                  <span className="dash-status-pill dash-status-pill--rejected">
                                                    Declined Earlier
                                                  </span>
                                                )}
                                                {isChosen && (
                                                  <span className="dash-status-pill dash-status-pill--approved">
                                                    Selected
                                                  </span>
                                                )}
                                              </div>
                                          </div>

                                          <div className="cover-rec-card__meta">
                                            <div>
                                              <strong>Subjects:</strong>{' '}
                                              {colleague.expertise.join(', ')}
                                            </div>
                                            <div>
                                              <strong>Sections:</strong>{' '}
                                              {colleague.assignedSections.join(', ') || 'CSE'}
                                            </div>
                                          </div>

                                          <div className="cover-rec-card__reason">
                                            {colleague.recommendationReason}
                                          </div>

                                          <div className="cover-rec-card__foot">
                                            <button
                                              type="button"
                                              className={`dash-action-btn dash-action-btn--sm ${
                                                isChosen
                                                  ? 'dash-action-btn--teal'
                                                  : 'dash-action-btn--outline'
                                              }`}
                                              onClick={() =>
                                                setSelectedPeers((prev) => ({
                                                  ...prev,
                                                  [slot.id]: isChosen ? '' : colleague.employeeId,
                                                }))
                                              }
                                            >
                                              <CheckCircle2 size={14} aria-hidden="true" />
                                              {isChosen ? 'Selected ✓' : 'Select Candidate'}
                                            </button>
                                          </div>
                                        </article>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Compact Selection Indicator & Send Action Bar */}
                                <div className="cover-rec-actionbar">
                                  <div className="cover-rec-actionbar__status">
                                    {selectedColleague ? (
                                      <>
                                        <span className="dash-status-pill dash-status-pill--approved">
                                          Selected
                                        </span>
                                        <span>
                                          <strong>{selectedColleague.name}</strong> (ID:{' '}
                                          {selectedColleague.employeeId}) ·{' '}
                                          {selectedColleague.priorityLabel}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="cover-rec-actionbar__hint">
                                        Select one recommended faculty card above to enable sending.
                                      </span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    className="dash-action-btn dash-action-btn--navy"
                                    onClick={() => handleSendCover(slot)}
                                    disabled={!selectedColleague}
                                  >
                                    <Send size={15} aria-hidden="true" />
                                    Send Demo Cover Request
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>

              {/* Critical Business Rule Submission Bar */}
              {isEditable ? (
                <section className="dash-quick-bar" aria-label="Submission Gate">
                  <div>
                    <div className="dash-quick-bar__label">
                      {progress.isComplete ? (
                        <span style={{ color: 'var(--dash-teal-text)' }}>
                          {progress.total === 0
                            ? 'No scheduled classes fall on these dates. Ready for final review.'
                            : `All ${progress.total} affected classes have accepted replacements. Ready for final review.`}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--dash-rose-text)', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}>
                          <AlertTriangle size={16} aria-hidden="true" />
                          Submission Locked: {progress.accepted} of {progress.total} classes accepted.
                        </span>
                      )}
                    </div>
                    <div className="dash-quick-bar__sub">
                      {user?.isTeachingHod || user?.roles?.includes('HOD')
                        ? 'Every affected class must have an Accepted substitute before routing to Principal.'
                        : 'Every affected class must have an Accepted substitute before submitting to HOD.'}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="dash-action-btn dash-action-btn--teal"
                    disabled={!progress.isComplete}
                    onClick={() => setShowReviewScreen(true)}
                  >
                    <ShieldCheck size={16} aria-hidden="true" />
                    {user?.isTeachingHod || user?.roles?.includes('HOD')
                      ? 'Review & Submit to Principal'
                      : 'Review & Submit to HOD'}
                  </button>
                </section>
              ) : (
                <section className="dash-quick-bar">
                  <div>
                    <div className="dash-quick-bar__label">
                      Application {selectedApp.id} is {selectedApp.approvalStatus}
                    </div>
                    <div className="dash-quick-bar__sub">
                      Submitted on{' '}
                      {selectedApp.submittedAt
                        ? new Date(selectedApp.submittedAt).toLocaleString('en-IN')
                        : 'N/A'}
                    </div>
                  </div>
                  <Link to="/faculty/leave-requests" className="dash-action-btn dash-action-btn--outline">
                    View in My Leave Requests
                  </Link>
                </section>
              )}
            </>
          )}
        </>
      )}
    </DashboardShell>
  );
}
