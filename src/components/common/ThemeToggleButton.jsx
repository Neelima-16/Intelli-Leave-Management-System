import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function ThemeToggleButton({ className = '', showLabel = false }) {
  const { theme, toggleTheme } = useTheme();
  const [squashing, setSquashing] = useState(false);
  const isDark = theme === 'dark';
  const nextLabel = `Switch to ${isDark ? 'light' : 'dark'} theme`;

  useEffect(() => {
    if (!squashing) return undefined;
    const id = window.setTimeout(() => setSquashing(false), 420);
    return () => window.clearTimeout(id);
  }, [squashing]);

  const handleClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSquashing(true);
    toggleTheme({
      originX: Math.round(rect.left + rect.width / 2),
      originY: Math.round(rect.top + rect.height / 2),
    });
  };

  return (
    <button
      type="button"
      className={`theme-toggle-btn ui-theme-pill ${
        isDark ? 'ui-theme-pill--lunar' : 'ui-theme-pill--solar'
      } ${squashing ? 'theme-toggle-btn--squashing' : ''} ${className}`.trim()}
      onClick={handleClick}
      aria-label={nextLabel}
      title={nextLabel}
      aria-pressed={isDark}
    >
      <span className="ui-theme-pill__track" aria-hidden="true">
        <span className="ui-theme-pill__orb">
          {isDark ? (
            <Sun size={14} className="ui-theme-pill__glyph" />
          ) : (
            <Moon size={14} className="ui-theme-pill__glyph" />
          )}
        </span>
      </span>
      {showLabel && (
        <span className="ui-theme-pill__label">{isDark ? 'Light' : 'Dark'}</span>
      )}
    </button>
  );
}
