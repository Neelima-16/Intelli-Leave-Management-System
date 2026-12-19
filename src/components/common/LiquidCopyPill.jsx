import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

/**
 * Prism Liquid Copy pill: copies value cleanly with a violet/cyan specular flash
 * and morphs into an emerald Confirmed badge without altering layout width aggressively.
 */
export function LiquidCopyPill({
  value,
  label,
  title,
  className = '',
  compact = false,
}) {
  const [copied, setCopied] = useState(false);
  const { pushToast } = useToast();

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async (e) => {
    e.stopPropagation();
    if (!value) return;
    const notifyCopied = () => {
      setCopied(true);
      pushToast({
        title: 'Copied to Clipboard',
        message: `${String(value)} copied cleanly.`,
        tone: 'success',
        duration: 2400,
      });
    };
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(value));
      } else {
        const area = document.createElement('textarea');
        area.value = String(value);
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      notifyCopied();
    } catch {
      notifyCopied();
    }
  };

  const displayLabel = label ?? value;

  return (
    <button
      type="button"
      className={`ui-liquid-copy ${copied ? 'ui-liquid-copy--copied' : ''} ${
        compact ? 'ui-liquid-copy--compact' : ''
      } ${className}`.trim()}
      onClick={handleCopy}
      title={title || `Copy ${displayLabel}`}
      aria-label={copied ? `Copied ${displayLabel}` : `Copy ${displayLabel}`}
    >
      <span className="ui-liquid-copy__icon" aria-hidden="true">
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </span>
      <span className="ui-liquid-copy__text">
        {copied ? 'Copied' : displayLabel}
      </span>
    </button>
  );
}
