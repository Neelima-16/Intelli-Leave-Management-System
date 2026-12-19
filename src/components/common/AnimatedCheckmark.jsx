import React from 'react';

/**
 * Checkmark Draw: SVG circle strokes shut clockwise before the check path draws itself inside.
 */
export function AnimatedCheckmark({
  size = 24,
  strokeWidth = 2.4,
  className = '',
  color = 'currentColor',
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className={`ui-check-draw ${className}`.trim()}
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        className="ui-check-draw__circle"
      />
      <path
        d="M8.8 14.5 L12.4 18.1 L19.4 10.6"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="ui-check-draw__tick"
      />
    </svg>
  );
}
