import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Info, Send, Sparkles } from 'lucide-react';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildFacultyNavItems } from '../../../components/dashboard/facultyNav';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { useSupportActions } from '../../../hooks';
import { getBackendConfig } from '../../../services/apiClient';
import { formatLeaveDateRange } from '../../../utils/leaveHelpers';

const PRESET_PROMPTS = [
  { id: 'status', label: 'Check my leave application status' },
  { id: 'colleagues', label: 'Show available colleagues for an uncovered class' },
  { id: 'process', label: 'Explain the leave approval process' },
  { id: 'letter', label: 'Draft a leave letter' },
];

export function AiAssistantPage() {
  const { user } = useAuth();
  const { askAssistant } = useSupportActions();
  const isApiEnabled = getBackendConfig().isApiEnabled;
  const {
    leaveApplications,
    coverRequests,
    notifications,
    getLeaveCoverProgress,
    getColleagueAvailability,
  } = useLeaveManagement();

  const myApps = useMemo(
    () => leaveApplications.filter((a) => a.facultyId === user?.employeeId),
    [leaveApplications, user?.employeeId]
  );

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'assistant',
      text: isApiEnabled
        ? `Hello ${user?.name}. Ask me anything about your leave balances, application status, available colleagues, or approval SOP — replies are grounded in your live institutional records.`
        : `Hello ${user?.name}. I am the Intelli Leave Demonstration Assistant (predefined local responses only — not connected to any external AI service). Choose one of the quick prompts below to inspect your leave status, available colleagues, approval steps, or a sample leave letter.`,
    },
  ]);

  const [customPrompt, setCustomPrompt] = useState('');
  const [isResponding, setIsResponding] = useState(false);
  const timerRef = useRef(null);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );
  const pendingIncomingCount = coverRequests.filter(
    (cr) => cr.substituteId === user?.employeeId && cr.status === 'Pending'
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildFacultyNavItems({ pendingIncomingCount, unreadNotifications });

  const buildPredefinedReply = (promptId) => {
    if (promptId === 'status') {
      if (myApps.length === 0) {
        return 'You currently have no leave applications on record.';
      }
      const lines = myApps.slice(0, 4).map((app) => {
        const prog = getLeaveCoverProgress(app.id);
        return `• ${app.id} (${formatLeaveDateRange(app.leaveDate, app.leaveEndDate)}, ${app.leaveType}): ${app.approvalStatus} — Class Cover ${prog.accepted}/${prog.total}`;
      });
      return `Here is your current leave application summary:\n${lines.join('\n')}`;
    }

    if (promptId === 'colleagues') {
      const draftOrActive =
        myApps.find(
          (a) => a.approvalStatus === 'Draft' || a.approvalStatus === 'Returned for Modification'
        ) || myApps[0];

      if (!draftOrActive) {
        return 'No active leave application found. Please create a leave draft first to check slot-by-slot colleague availability.';
      }

      const prog = getLeaveCoverProgress(draftOrActive.id);
      const uncoveredSlot =
        prog.slots.find((s) => s.coverStatus !== 'Accepted') || prog.slots[0];

      if (!uncoveredSlot) {
        return `No scheduled classes are affected for ${draftOrActive.id}.`;
      }

      const slotDate = uncoveredSlot.date || draftOrActive.leaveDate;
      const { available } = getColleagueAvailability(
        user?.employeeId,
        user?.department,
        slotDate,
        uncoveredSlot,
        draftOrActive.timetableSemester || null
      );

      if (available.length === 0) {
        return `All ${user?.department} colleagues have timetable or cover conflicts for ${uncoveredSlot.className} (${uncoveredSlot.startTime}–${uncoveredSlot.endTime}) on ${slotDate}.`;
      }

      return `For ${draftOrActive.id} (${slotDate}) — ${uncoveredSlot.className} ${uncoveredSlot.subject} (${uncoveredSlot.startTime}–${uncoveredSlot.endTime}), recommended colleagues in ${user?.department}:\n${available
        .slice(0, 6)
        .map((c) => `• [${c.priorityLabel}] ${c.name} (${c.expertise.join(', ')}) — ${c.recommendationReason}`)
        .join('\n')}`;
    }

    if (promptId === 'process') {
      return [
        'MIC College Intelli Leave Approval Process:',
        '1. Faculty submits a single-day or multi-day leave draft with dates, leave category, and reason.',
        '2. System extracts affected classes from the timetable and suggests available colleagues from the same department.',
        '3. Every affected class must receive an Accepted substitute confirmation (Pending or Declined requests block submission).',
        '4. Once 100% covered, the faculty confirms the Final Review screen to submit the application to the HOD.',
        '5. HOD reviews departmental impact and forwards to the Principal for final institutional sanction.',
      ].join('\n');
    }

    if (promptId === 'letter') {
      return [
        `To: The Head of Department (${user?.department}) & The Principal`,
        'DVR & Dr. HS MIC College of Technology (Autonomous)',
        '',
        `Subject: Request for Leave — ${user?.name} (${user?.employeeId})`,
        '',
        'Respected Sir/Madam,',
        `I kindly request leave on [Leave Date(s)] due to [Reason]. All scheduled lectures and lab sessions have been coordinated with available colleagues in the ${user?.department} department via the Intelli Leave Management System.`,
        '',
        'Yours sincerely,',
        `${user?.name} (${user?.employeeId})`,
      ].join('\n');
    }

    return 'Please select one of the four predefined assistant actions.';
  };

  const handlePromptClick = async (prompt) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const baseTime = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${baseTime}`, sender: 'user', text: prompt.label },
    ]);
    setIsResponding(true);

    const apiResult = await askAssistant({
      promptId: prompt.id,
      promptText: prompt.label,
      context: {
        facultyId: user?.employeeId,
        department: user?.department,
      },
    });

    if (apiResult.ok && apiResult.reply) {
      setIsResponding(false);
      setMessages((prev) => [
        ...prev,
        { id: `a-${baseTime + 1}`, sender: 'assistant', text: apiResult.reply },
      ]);
      return;
    }

    const reply = buildPredefinedReply(prompt.id);
    timerRef.current = window.setTimeout(() => {
      setIsResponding(false);
      setMessages((prev) => [
        ...prev,
        { id: `a-${baseTime + 1}`, sender: 'assistant', text: reply },
      ]);
    }, 180);
  };

  const handleCustomSubmit = async (e) => {
    e.preventDefault();
    const trimmed = customPrompt.trim();
    if (!trimmed || isResponding) return;
    setCustomPrompt('');
    await handlePromptClick({ id: 'custom', label: trimmed });
  };

  return (
    <DashboardShell
      welcomeTitle={isApiEnabled ? 'AI Assistant' : 'Demo AI Assistant'}
      welcomeSubtitle={
        isApiEnabled
          ? 'Live institutional helper grounded in your leave balances, cover availability, and approval rules.'
          : 'Predefined local helper for checking leave status, colleague availability, approval rules, and sample leave letters.'
      }
      navItems={navItems}
    >
      <div className="dash-action-notice" role="note">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Info size={16} aria-hidden="true" />
          {isApiEnabled
            ? 'Connected to live institutional backend. Responses are grounded in your database records.'
            : 'Demonstration Assistant Only: Uses predefined local responses and mock records. Not connected to any external AI service.'}
        </span>
      </div>

      <section className="dash-panel" aria-labelledby="ai-assistant-heading">
        <div className="dash-panel__header">
          <h2 id="ai-assistant-heading" className="dash-panel__title">
            <Bot size={16} aria-hidden="true" />
            {isApiEnabled ? 'Intelli Leave Assistant' : 'Intelli Leave Demo Assistant'}
          </h2>
          <span className="dash-panel__sub">
            {isApiEnabled ? 'Quick prompts + custom questions' : '4 predefined query templates'}
          </span>
        </div>

        <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {PRESET_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                onClick={() => handlePromptClick(prompt)}
              >
                <Sparkles size={13} aria-hidden="true" />
                {prompt.label}
              </button>
            ))}
          </div>

          <div
            style={{
              border: '1px solid var(--dash-border)',
              borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
              backgroundColor: 'var(--dash-surface-alt)',
              padding: 'var(--space-2)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
              maxHeight: '420px',
              overflowY: 'auto',
            }}
            aria-live="polite"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.sender === 'user' ? 'dash-chat-bubble--user' : ''}
                style={{
                  alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  padding: 'var(--space-2)',
                  borderRadius: 'var(--radius-md)', cornerShape: 'var(--corner-curve)',
                  ...(msg.sender === 'user'
                    ? {}
                    : {
                        backgroundColor: 'var(--dash-surface)',
                        color: 'var(--dash-text)',
                        border: '1px solid var(--dash-border)',
                      }),
                  fontSize: '0.88rem',
                  lineHeight: 1.55,
                  whiteSpace: 'pre-line',
                }}
              >
                {msg.text}
              </div>
            ))}
            {isResponding && (
              <div className="ui-skeleton-card" aria-label="Generating assistant response">
                <div className="ui-skeleton-line" style={{ width: '72%' }} />
                <div className="ui-skeleton-line" style={{ width: '54%' }} />
              </div>
            )}
          </div>

          {isApiEnabled ? (
            <form
              onSubmit={handleCustomSubmit}
              style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
            >
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Ask about your leave balance, cover options, or approval SOP..."
                disabled={isResponding}
                aria-label="Ask AI Assistant"
                style={{
                  flex: 1,
                  padding: 'var(--space-1) var(--space-2)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--dash-border)',
                  backgroundColor: 'var(--dash-surface)',
                  color: 'var(--dash-text)',
                  fontSize: '0.88rem',
                }}
              />
              <button
                type="submit"
                className="dash-action-btn dash-action-btn--teal dash-action-btn--sm"
                disabled={isResponding || !customPrompt.trim()}
              >
                <Send size={13} aria-hidden="true" />
                Send
              </button>
            </form>
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.78rem',
                color: 'var(--dash-muted)',
              }}
            >
              <Send size={13} aria-hidden="true" />
              Select any predefined prompt button above to generate an instant demonstration response.
            </div>
          )}
        </div>
      </section>
    </DashboardShell>
  );
}
