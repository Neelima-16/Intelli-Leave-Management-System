import React, { useState } from 'react';
import { AlertCircle, Info, Layers, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { AnimatedCheckmark } from './AnimatedCheckmark';

/**
 * Toast Stack: notifications compress into an interactive pile at rest,
 * and fan out cleanly on hover, focus, or explicit toggle expansion.
 */
export function ToastStack() {
  const { toasts, dismissToast, pauseTimers, resumeTimers } = useToast();
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const expanded = hoverExpanded || pinnedExpanded;

  if (!toasts || toasts.length === 0) {
    return (
      <div
        className="ui-toast-stack"
        role="region"
        aria-label="Activity Notifications"
        aria-live="polite"
      />
    );
  }

  return (
    <div
      className={`ui-toast-stack ${expanded ? 'ui-toast-stack--expanded' : ''}`}
      role="region"
      aria-label="Activity Notifications"
      aria-live="polite"
      onMouseEnter={() => {
        setHoverExpanded(true);
        pauseTimers();
      }}
      onMouseLeave={() => {
        setHoverExpanded(false);
        if (!pinnedExpanded) resumeTimers();
      }}
      onFocus={() => {
        setHoverExpanded(true);
        pauseTimers();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setHoverExpanded(false);
          if (!pinnedExpanded) resumeTimers();
        }
      }}
    >
      {toasts.length > 1 && (
        <button
          type="button"
          className="ui-toast-stack__pill"
          onClick={() => {
            setPinnedExpanded((prev) => {
              const next = !prev;
              if (!next) {
                setHoverExpanded(false);
                resumeTimers();
              } else {
                pauseTimers();
              }
              return next;
            });
          }}
          aria-expanded={expanded}
        >
          <Layers size={12} aria-hidden="true" />
          {pinnedExpanded
            ? 'Collapse Stack'
            : `${toasts.length} Notifications (Hover/Pin)`}
        </button>
      )}

      <div className="ui-toast-stack__list">
        {toasts.map((toast, idx) => {
          const isHiddenDepth = !expanded && idx >= 3;
          return (
            <div
              key={toast.id}
              className={`ui-toast-item ui-toast-item--${toast.tone} ${
                isHiddenDepth ? 'ui-toast-item--capped' : ''
              }`}
              style={{ '--stack-idx': Math.min(idx, 2), zIndex: 20 - idx }}
            >
              <span className="ui-toast-item__icon" aria-hidden="true">
                {toast.tone === 'success' ? (
                  <AnimatedCheckmark size={18} strokeWidth={2.4} />
                ) : toast.tone === 'error' ? (
                  <AlertCircle size={17} />
                ) : (
                  <Info size={17} />
                )}
              </span>

              <div className="ui-toast-item__body">
                {toast.title && <div className="ui-toast-item__title">{toast.title}</div>}
                {toast.message && <div className="ui-toast-item__msg">{toast.message}</div>}
              </div>

              <button
                type="button"
                className="ui-toast-item__close"
                onClick={() => dismissToast(toast.id)}
                aria-label={`Dismiss ${toast.title || 'notification'}`}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
