import React, { useState } from 'react';
import { useTheme } from '../../context/ThemeContext';

export function BrandLogo({ overHeroTop = false, showPortalTag = true, compact = false }) {
  const [imgError, setImgError] = useState(false);
  const { isDark } = useTheme();
  const useLightTextOnHero = overHeroTop && isDark;

  return (
    <div
      className={`brand-logo ${compact ? 'brand-logo--compact' : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 'var(--space-1)' : 'var(--space-2)',
        minWidth: 0,
      }}
    >
      {!imgError ? (
        <img
          src="/mic-logo.png"
          alt="DVR & Dr. HS MIC College of Technology Crest"
          className="brand-logo__img"
          onError={() => setImgError(true)}
          style={{
            width: compact ? '42px' : '48px',
            height: compact ? '42px' : '48px',
            objectFit: 'contain',
            borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
            flexShrink: 0,
            backgroundColor: 'rgba(255,255,255,0.92)',
            padding: 0,
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          style={{
            width: '46px',
            height: '46px',
            borderRadius: 'var(--radius-md)', cornerShape: 'var(--corner-curve)',
            background: 'var(--accent)',
            color: 'var(--accent-contrast)',
            display: 'grid',
            placeItems: 'center',
            fontFamily: 'var(--font-crest)',
            fontWeight: 700,
            fontSize: '0.95rem',
            flexShrink: 0,
          }}
        >
          MIC
        </div>
      )}

      <div
        className="brand-logo__college"
        style={{
          fontFamily: 'var(--font-crest)',
          textAlign: 'center',
          lineHeight: 1.15,
          letterSpacing: '0.02em',
        }}
      >
        <div
          style={{
            fontSize: '10.5px',
            fontWeight: 700,
            color: useLightTextOnHero ? '#F8FAFC' : 'var(--mic-red)',
          }}
        >
          DVR &amp; Dr. HS
        </div>
        <div
          style={{
            fontSize: '12px',
            fontWeight: 700,
            color: useLightTextOnHero ? '#F8FAFC' : 'var(--mic-blue)',
          }}
        >
          MIC College of Technology
        </div>
        <div
          style={{
            fontSize: '10.5px',
            fontWeight: 700,
            color: useLightTextOnHero ? '#F8FAFC' : 'var(--mic-red)',
          }}
        >
          AUTONOMOUS
        </div>
      </div>

      {showPortalTag && (
        <div
          className="brand-portal-divider brand-logo__portal"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-1)',
            minWidth: 0,
          }}
        >
          <span
            className="brand-logo__divider"
            aria-hidden="true"
            style={{
              width: '1px',
              height: '28px',
              backgroundColor: useLightTextOnHero ? '#334155' : 'var(--border-color)',
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
            <span
              style={{
                fontFamily: 'var(--font-heading)',
                fontWeight: 800,
                fontSize: '0.95rem',
                color: useLightTextOnHero ? '#F8FAFC' : 'var(--text-primary)',
                letterSpacing: '0.02em',
                textTransform: 'uppercase',
              }}
            >
              INTELLI <span style={{ color: useLightTextOnHero ? '#38BDF8' : 'var(--accent)' }}>LEAVE</span>
            </span>
            <span
              style={{
                fontSize: '0.6rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: useLightTextOnHero ? '#94A3B8' : 'var(--text-muted)',
              }}
            >
              MANAGEMENT SYSTEM
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
