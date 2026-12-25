import React from 'react';
import { Building2, CalendarCheck2, FileText, ShieldCheck } from 'lucide-react';
import { AvatarFanOut } from '../common/AvatarFanOut';
import { SectionHeader } from '../common/SectionHeader';
import { ABOUT_GOVERNANCE_CARDS, INSTITUTION_ROLES } from '../../data/landingData';
import './AboutSection.css';

const PILLAR_ICONS = {
  CalendarCheck2,
  Building2,
  ShieldCheck,
  FileText,
};

const GOVERNANCE_CHAIN_AVATARS = [
  { id: 'av-fac', name: 'Ms. Ch. Sai Sirisha', initials: 'FAC', role: 'Teaching Faculty', tone: 'faculty' },
  { id: 'av-int', name: 'Teaching Intern / Staff', initials: 'INT', role: 'Teaching Intern', tone: 'intern' },
  { id: 'av-hod', name: 'Dr. D. Prasad', initials: 'HOD', role: 'Head of Department (CSE)', tone: 'hod' },
  { id: 'av-pri', name: 'Dr. T. Vamsee Kiran', initials: 'PRI', role: 'Principal', tone: 'principal' },
];

export function AboutSection() {
  return (
    <section id="about" className="section section--primary" aria-labelledby="about-heading">
      <div className="container">
        <div className="about__split">
          <div>
            <SectionHeader
              headingId="about-heading"
              align="left"
              eyebrow="Institutional governance"
              title="Built for Academic Continuity at MIC College"
            />

            <div className="about__narrative">
              <p>
                At <strong>DVR &amp; Dr. HS MIC College of Technology (Autonomous)</strong>,
                academic excellence relies on uninterrupted classroom instruction and accountable
                departmental administration.
              </p>
              <p>
                <strong>Intelli Leave Management System</strong> replaces manual leave registers,
                paper routing slips, and ad-hoc timetable adjustments with a unified digital
                platform connecting faculty applicants, substitute colleagues, Heads of Department,
                and the Principal.
              </p>
              <p>
                Every leave request records verified peer class coverage before entering the
                institutional approval pipeline, ensuring complete transparency across departments.
              </p>
            </div>
          </div>

          <div className="about__grid-2x2" aria-label="Institutional pillars">
            {ABOUT_GOVERNANCE_CARDS.map((card) => {
              const IconComp = PILLAR_ICONS[card.icon] || CalendarCheck2;
              return (
                <article key={card.title} className="about__pillar-box">
                  <span className="about__pillar-icon" aria-hidden="true">
                    <IconComp size={18} />
                  </span>
                  <h3 className="about__pillar-title">{card.title}</h3>
                  <p className="about__pillar-detail">{card.detail}</p>
                </article>
              );
            })}
          </div>
        </div>

        <div className="role-directory" aria-label="Institutional role portals">
          <div className="role-directory__head">
            <h3 className="role-directory__heading">Institutional Role Architecture</h3>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
              <AvatarFanOut
                people={GOVERNANCE_CHAIN_AVATARS}
                label="Institutional Governance Chain"
                size="sm"
              />
              <span className="role-directory__sub">Three dedicated role-based portals</span>
            </div>
          </div>

          <div className="role-directory__rows">
            {INSTITUTION_ROLES.map((item) => (
              <div key={item.role} className="role-directory__cell">
                <div className="role-directory__tier">{item.tier}</div>
                <h4 className="role-directory__name">{item.role}</h4>
                <p className="role-directory__desc">{item.responsibility}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
