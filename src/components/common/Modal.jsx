import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import './Modal.css';

/**
 * Shared accessible native modal dialog with light-dismiss and scroll-chain containment.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  subtitle = '',
  icon = null,
  size = 'md',
  tone = 'default',
  footer = null,
  closeLabel = 'Close modal',
  children,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
      const autoFocusEl = dialog.querySelector('[data-autofocus="true"]');
      if (autoFocusEl && typeof autoFocusEl.focus === 'function') {
        autoFocusEl.focus();
      }
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      if (isOpen) {
        onClose?.();
      }
    };

    dialog.addEventListener('close', handleNativeClose);

    // Fallback light-dismiss for browsers lacking closedby="any" support (e.g., Safari)
    let cleanupFallback = null;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutsideContent = (event) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (event) => {
        pressedOutside = dialog.open && isOutsideContent(event);
      };
      const onPointerUp = (event) => {
        if (pressedOutside && dialog.open && isOutsideContent(event)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (cleanupFallback) cleanupFallback();
    };
  }, [isOpen, onClose]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className={`app-modal app-modal--${size} ${tone !== 'default' ? `app-modal--${tone}` : ''}`.trim()}
    >
      {isOpen && (
        <div className="app-modal__surface">
          <header className="app-modal__header">
            <div className="app-modal__heading-wrap">
              {icon && (
                <span className="app-modal__icon" aria-hidden="true">
                  {icon}
                </span>
              )}
              <div>
                <h2 id={titleId} className="app-modal__title">
                  {title}
                </h2>
                {subtitle && <p className="app-modal__subtitle">{subtitle}</p>}
              </div>
            </div>
            <button
              type="button"
              className="app-modal__close"
              onClick={() => onClose?.()}
              aria-label={closeLabel}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          <div className="app-modal__body">{children}</div>

          {footer && <footer className="app-modal__footer">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
