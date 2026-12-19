import React from 'react';
import { Briefcase, Github, Linkedin } from 'lucide-react';
import { DEVELOPERS_LIST } from '../data/landingData';
import './DevelopersPage.css';

function CircularDevEmblem({ tone = 'cobalt', name }) {
  return (
    <div className={`dev-emblem dev-emblem--${tone}`} aria-hidden="true">
      <svg viewBox="0 0 120 120" className="dev-emblem__svg">
        <defs>
          <linearGradient id={`grad-${tone}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--emblem-start)" />
            <stop offset="100%" stopColor="var(--emblem-end)" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="54" className="dev-emblem__ring-bg" />
        <path
          d="M 60 12 A 48 48 0 0 1 108 60"
          fill="none"
          stroke={`url(#grad-${tone})`}
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 102 78 A 46 46 0 0 1 20 84"
          fill="none"
          stroke="var(--emblem-mid)"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.82"
        />
        <circle cx="60" cy="60" r="26" fill="none" stroke="var(--emblem-inner)" strokeWidth="9" />
        <circle cx="60" cy="60" r="11" fill={`url(#grad-${tone})`} />
      </svg>
      <span className="sr-only">{name} emblem</span>
    </div>
  );
}

export function DevelopersPage() {
  return (
    <main id="main-content" className="developers-page">
      <div className="developers-page__glow" aria-hidden="true" />
      <section className="container developers-page__section" aria-labelledby="developers-heading">
        <header className="developers-hero">
          <span className="developers-eyebrow">Project contributors</span>
          <h1 id="developers-heading" className="developers-hero__title">
            System Build Team
          </h1>
          <p className="developers-hero__subtitle">
            Engineers and contributors behind the Intelli Leave Management System for DVR &amp; Dr.
            HS MIC College of Technology.
          </p>
        </header>

        <div
          className={`developers-grid ${
            DEVELOPERS_LIST.length === 1 ? 'developers-grid--single' : ''
          }`}
        >
          {DEVELOPERS_LIST.map((dev) => {
            const links = dev.links || {};
            return (
              <article key={dev.id} className="developer-card">
                <div className="developer-card__avatar-ring">
                  <CircularDevEmblem tone={dev.emblemTone || 'cobalt'} name={dev.name} />
                </div>

                <h2 className="developer-card__name">{dev.name}</h2>
                <div className="developer-card__role">{dev.role}</div>

                <div className="developer-card__divider" aria-hidden="true" />

                <div className="developer-card__links" aria-label={`${dev.name} links`}>
                  {links.portfolio && (
                    <a
                      href={links.portfolio}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="developer-social-btn"
                      aria-label={`${dev.name} Portfolio`}
                      title="Portfolio"
                    >
                      <Briefcase size={16} aria-hidden="true" />
                    </a>
                  )}
                  {links.github && (
                    <a
                      href={links.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="developer-social-btn"
                      aria-label={`${dev.name} GitHub`}
                      title="GitHub"
                    >
                      <Github size={16} aria-hidden="true" />
                    </a>
                  )}
                  {links.linkedin && (
                    <a
                      href={links.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="developer-social-btn"
                      aria-label={`${dev.name} LinkedIn`}
                      title="LinkedIn"
                    >
                      <Linkedin size={16} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
