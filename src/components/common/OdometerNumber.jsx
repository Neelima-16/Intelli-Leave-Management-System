import React, { useEffect, useRef, useState } from 'react';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function OdometerDigit({ digit, animateOnMount = false }) {
  const target = Number(digit);
  const [current, setCurrent] = useState(() => (animateOnMount ? 0 : target));
  const [rolling, setRolling] = useState(false);
  const prevRef = useRef(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setCurrent(target);
      setRolling(false);
      prevRef.current = target;
      return undefined;
    }

    if (prevRef.current === target && !animateOnMount) {
      setCurrent(target);
      return undefined;
    }

    prevRef.current = target;
    setRolling(true);
    const frame = window.requestAnimationFrame(() => {
      setCurrent(target);
    });
    const done = window.setTimeout(() => setRolling(false), 380);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(done);
    };
  }, [target, animateOnMount]);

  return (
    <span className={`ui-odometer__window ${rolling ? 'ui-odometer__window--rolling' : ''}`} aria-hidden="true">
      <span
        className="ui-odometer__reel"
        style={{ transform: `translate3d(0, ${-current * 10}%, 0)` }}
      >
        {DIGITS.map((d) => (
          <span key={d} className="ui-odometer__digit">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Number Odometer: aligns numerals tabularly and smoothly rolls digits with `--ease-out`
 * when counts change (or when `animateOnMount` is opted in), with reduced-motion fallback.
 */
export function OdometerNumber({ value, className = '', animateOnMount = false }) {
  const str = String(value ?? '');
  const tokens = Array.from(str);

  return (
    <span className={`ui-odometer ${className}`.trim()} aria-label={str}>
      {tokens.map((char, idx) =>
        char >= '0' && char <= '9' ? (
          <OdometerDigit key={`d-${idx}`} digit={char} animateOnMount={animateOnMount} />
        ) : (
          <span key={`c-${idx}`} className="ui-odometer__static" aria-hidden="true">
            {char}
          </span>
        )
      )}
    </span>
  );
}
