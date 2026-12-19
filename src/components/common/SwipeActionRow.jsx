import React, { useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Swipe Actions Row: foreground row slides left on pointer swipe or reveal click
 * while action controls stretch smoothly into place behind it.
 */
export function SwipeActionRow({
  children,
  actionLabel = 'Mark Read',
  actionTone = 'emerald',
  canSwipe = true,
  onAction,
  className = '',
  style,
}) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const dragRef = useRef(null);
  const revealWidth = 122;

  const startDrag = (e) => {
    if (!canSwipe || (e.button !== undefined && e.button !== 0)) return;
    if (e.target.closest('button, a, input, select, textarea')) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOffset: isOpen ? -revealWidth : 0,
      lockedHorizontal: false,
      aborted: false,
    };
  };

  const moveDrag = (e) => {
    const state = dragRef.current;
    if (!state || state.aborted || e.pointerId !== state.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.lockedHorizontal) {
      if (Math.abs(dy) > Math.abs(dx) + 8) {
        state.aborted = true;
        return;
      }
      if (Math.abs(dx) > 8) {
        state.lockedHorizontal = true;
        setIsDragging(true);
      } else {
        return;
      }
    }

    const nextX = Math.max(-revealWidth - 28, Math.min(0, state.baseOffset + dx));
    setDragX(nextX);
  };

  const endDrag = (e) => {
    const state = dragRef.current;
    dragRef.current = null;
    if (!state || state.aborted || !state.lockedHorizontal) {
      setIsDragging(false);
      return;
    }
    setIsDragging(false);
    const currentOffset = Math.max(-revealWidth - 28, Math.min(0, state.baseOffset + (e.clientX - state.startX)));
    if (currentOffset <= -revealWidth * 0.45) {
      setIsOpen(true);
      setDragX(-revealWidth);
    } else {
      setIsOpen(false);
      setDragX(0);
    }
  };

  const toggleReveal = () => {
    if (!canSwipe) return;
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    setDragX(nextOpen ? -revealWidth : 0);
  };

  const handleActionTrigger = () => {
    setIsOpen(false);
    setDragX(0);
    onAction?.();
  };

  const progress = Math.min(1, Math.max(0.001, Math.abs(dragX) / revealWidth));

  return (
    <li className={`ui-swipe-row ${isOpen ? 'ui-swipe-row--open' : ''} ${className}`.trim()}>
      {canSwipe && (
        <div
          className="ui-swipe-row__behind"
          style={{
            transform: `scaleX(${isOpen || isDragging ? Math.max(0.18, progress) : 0})`,
            opacity: isOpen || isDragging ? Math.min(1, 0.35 + progress * 0.65) : 0,
          }}
        >
          <button
            type="button"
            className={`ui-swipe-row__action ui-swipe-row__action--${actionTone}`}
            onClick={handleActionTrigger}
            tabIndex={isOpen ? 0 : -1}
            aria-label={actionLabel}
          >
            <Check size={14} aria-hidden="true" />
            <span>{actionLabel}</span>
          </button>
        </div>
      )}

      <div
        className={`dash-list__item ui-swipe-row__card ${
          isDragging ? 'ui-swipe-row__card--dragging' : ''
        }`}
        style={{
          ...style,
          transform: `translate3d(${dragX}px, 0, 0)`,
        }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {children}
        {canSwipe && (
          <button
            type="button"
            className="ui-swipe-row__handle-btn"
            onClick={toggleReveal}
            aria-label={isOpen ? 'Hide swipe actions' : 'Swipe or reveal quick actions'}
            aria-expanded={isOpen}
            title={isOpen ? 'Close action tray' : 'Slide to reveal action'}
          >
            {isOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        )}
      </div>
    </li>
  );
}
