/**
 * Initializes lightweight pointer/keyboard modality tracking on documentElement
 * without attaching continuous per-frame pointermove transforms or card-tilt effects.
 */
export function initInteractiveFx() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const root = document.documentElement;
  const setKeyboard = () => {
    root.dataset.inputModality = 'keyboard';
  };
  const setPointer = () => {
    root.dataset.inputModality = 'pointer';
  };

  window.addEventListener('keydown', setKeyboard, { passive: true });
  window.addEventListener('pointerdown', setPointer, { passive: true });

  return () => {
    window.removeEventListener('keydown', setKeyboard);
    window.removeEventListener('pointerdown', setPointer);
  };
}
