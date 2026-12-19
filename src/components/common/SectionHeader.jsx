import React from 'react';

export function SectionHeader({ eyebrow, title, subtitle, align = 'center', headingId }) {
  const alignClass = align === 'center' ? 'section-header--center' : '';

  return (
    <div className={`section-header ${alignClass}`.trim()}>
      {eyebrow && <span className="section-eyebrow">{eyebrow}</span>}
      <h2 id={headingId} className="section-title">
        {title}
      </h2>
      {subtitle && <p className="section-subtitle">{subtitle}</p>}
    </div>
  );
}
