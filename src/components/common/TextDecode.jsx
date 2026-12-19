import React, { useEffect, useRef, useState } from 'react';

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * Text Decode: renders text immediately on initial paint (zero load-time scramble friction)
 * and resolves smoothly when live `text` updates or when `animateOnMount` is explicitly enabled.
 */
export function TextDecode({ text, className = '', duration = 360, animateOnMount = false }) {
  const target = String(text || '');
  const [rendered, setRendered] = useState(target);
  const mountedRef = useRef(false);

  useEffect(() => {
    const isInitialMount = !mountedRef.current;
    mountedRef.current = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !target || (isInitialMount && !animateOnMount)) {
      setRendered(target);
      return undefined;
    }

    const totalFrames = Math.max(6, Math.round(duration / 32));
    let frame = 0;

    const timer = window.setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      const lockedCount = Math.floor(progress * target.length);

      let next = '';
      for (let i = 0; i < target.length; i += 1) {
        const ch = target[i];
        if (i < lockedCount || !/[A-Za-z0-9]/.test(ch)) {
          next += ch;
        } else {
          const randIdx = Math.floor(Math.random() * SCRAMBLE_CHARS.length);
          next += SCRAMBLE_CHARS[randIdx];
        }
      }
      setRendered(next);

      if (progress >= 1) {
        window.clearInterval(timer);
        setRendered(target);
      }
    }, 32);

    return () => window.clearInterval(timer);
  }, [target, duration, animateOnMount]);

  return (
    <span className={`ui-text-decode ${className}`.trim()} aria-label={target}>
      <span aria-hidden="true">{rendered}</span>
    </span>
  );
}
