import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Building2,
  ClipboardCheck,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CAMPUS_DEPARTMENTS, INSTITUTION_STATS } from '../../data/landingData';
import { OdometerNumber } from '../common/OdometerNumber';
import './HeroSection.css';

const STAT_ICONS = {
  Building2,
  ShieldCheck,
  Users,
  ClipboardCheck,
};

export function HeroSection() {
  const marqueeList = [...CAMPUS_DEPARTMENTS, ...CAMPUS_DEPARTMENTS];

  return (
    <>
      <section id="home" className="hero" aria-labelledby="hero-heading">
        <img
          src="/mic-campus.jpg"
          alt="DVR & Dr. HS MIC College of Technology Main Academic Campus"
          className="hero__bg-img"
        />
        <div className="hero__overlay" aria-hidden="true" />

        <div className="container hero__content">
          <div className="hero__center">
            <h1 id="hero-heading" className="hero__title">
              Faculty Leave &amp; Class Cover Portal
            </h1>

            <p className="hero__description">
              Submit casual or academic leave, assign substitute faculty per timetable period,
              and route approvals cleanly from HOD to Principal.
            </p>

            <div className="hero__actions">
              <Link to="/login" className="hero__cta-primary">
                <span>Portal Sign In</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a href="#about" className="hero__cta-secondary">
                <BookOpen size={15} aria-hidden="true" />
                <span>System Overview</span>
              </a>
            </div>
          </div>
        </div>

        <div className="container hero__strip" aria-label="Academic departments covered">
          <div className="hero__strip-label">Academic departments covered across MIC College</div>
          <div className="hero__marquee-wrap">
            <div className="hero__marquee">
              {marqueeList.map((dept, index) => (
                <span key={`${dept}-${index}`} className="hero__marquee-item">
                  {dept}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="stats-strip" aria-label="Institutional platform summary">
        <div className="container">
          <div className="stats-strip__grid">
            {INSTITUTION_STATS.map((stat) => {
              const IconComp = STAT_ICONS[stat.icon] || Building2;
              return (
                <article key={stat.label} className="stat-tile">
                  <span className="stat-tile__icon" aria-hidden="true">
                    <IconComp size={22} />
                  </span>
                  <div className="stat-tile__value">
                    {/\d/.test(stat.value) ? <OdometerNumber value={stat.value} /> : stat.value}
                  </div>
                  <div className="stat-tile__label">{stat.label}</div>
                  <div className="stat-tile__sub">{stat.sub}</div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
