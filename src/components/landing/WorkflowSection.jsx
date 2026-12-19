import React, { useState } from 'react';
import {
  Award,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Send,
  UserCheck,
} from 'lucide-react';
import { SectionHeader } from '../common/SectionHeader';
import { WORKFLOW_STEPS } from '../../data/landingData';
import './WorkflowSection.css';

const STEP_ICONS = {
  Send,
  CalendarCheck2,
  UserCheck,
  Award,
  CheckCircle2,
};

export function WorkflowSection() {
  const [activeIndex, setActiveIndex] = useState(2);
  const stepCount = WORKFLOW_STEPS.length;

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + stepCount) % stepCount);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % stepCount);

  return (
    <section id="workflow" className="section section--primary" aria-labelledby="workflow-heading">
      <div className="container">
        <SectionHeader
          headingId="workflow-heading"
          eyebrow="Approval pipeline"
          title="Institutional Leave & Cover Workflow"
          subtitle="Every application follows a verified five-step route from initial submission to final Principal sanction. Focus any stage below."
        />

        <div
          className="workflow-depth-carousel"
          role="region"
          aria-roledescription="carousel"
          aria-label="Leave approval workflow timeline"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              goPrev();
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              goNext();
            }
          }}
        >
          <div className="workflow-depth-stage" role="list">
            {WORKFLOW_STEPS.map((item, idx) => {
              const IconComp = STEP_ICONS[item.icon] || CheckCircle2;
              let rel = idx - activeIndex;
              // Wrap circularly around 5 steps so 2 left, 1 center, 2 right always remain balanced
              if (rel > 2) rel -= stepCount;
              if (rel < -2) rel += stepCount;

              const absRel = Math.abs(rel);
              const depthClass =
                rel === 0
                  ? 'workflow-depth-card--center'
                  : absRel === 1
                  ? 'workflow-depth-card--near'
                  : 'workflow-depth-card--far';

              return (
                <article
                  key={item.step}
                  role="listitem"
                  className={`timeline-card workflow-depth-card ${depthClass}`}
                  style={{ '--slot-rel': rel, zIndex: 10 - absRel }}
                  aria-current={rel === 0 ? 'step' : undefined}
                  onClick={() => setActiveIndex(idx)}
                >
                  <div className="workflow-depth-card__top">
                    <span className="timeline-node" aria-hidden="true">
                      {idx + 1}
                    </span>
                    <div className="timeline-card__actor">
                      <IconComp size={14} aria-hidden="true" />
                      {item.actor}
                    </div>
                  </div>

                  <h3 className="timeline-card__title">{item.title}</h3>
                  <p className="timeline-card__desc">{item.description}</p>
                </article>
              );
            })}
          </div>

          <div className="workflow-depth-controls">
            <button
              type="button"
              className="workflow-depth-btn"
              onClick={goPrev}
              aria-label="Previous workflow stage"
            >
              <ChevronLeft size={16} aria-hidden="true" />
              Prev Stage
            </button>

            <div className="workflow-depth-dots" role="tablist" aria-label="Select workflow stage">
              {WORKFLOW_STEPS.map((item, idx) => (
                <button
                  key={item.step}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeIndex}
                  aria-label={`Stage ${idx + 1}: ${item.title}`}
                  className={`workflow-depth-dot ${
                    idx === activeIndex ? 'workflow-depth-dot--active' : ''
                  }`}
                  onClick={() => setActiveIndex(idx)}
                >
                  {item.step}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="workflow-depth-btn"
              onClick={goNext}
              aria-label="Next workflow stage"
            >
              Next Stage
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="workflow-summary-strip" aria-label="Process flow summary">
          {['Faculty', 'Class Cover', 'HOD Approval', 'Principal Approval', 'Final Status'].map(
            (label, idx) => (
              <React.Fragment key={label}>
                <button
                  type="button"
                  className={`workflow-summary-step ${
                    idx === activeIndex ? 'workflow-summary-step--active' : ''
                  }`}
                  onClick={() => setActiveIndex(idx)}
                >
                  {label}
                </button>
                {idx < 4 && (
                  <span className="workflow-summary-strip__arrow" aria-hidden="true">
                    →
                  </span>
                )}
              </React.Fragment>
            )
          )}
        </div>
      </div>
    </section>
  );
}
