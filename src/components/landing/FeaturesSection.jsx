import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  ChevronRight,
  ClipboardCheck,
  FileText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { SectionHeader } from '../common/SectionHeader';
import { FEATURES_LIST } from '../../data/landingData';
import './FeaturesSection.css';

const ICON_MAP = {
  FileText,
  Users,
  Building2,
  ClipboardCheck,
  ShieldCheck,
  BarChart3,
};

export function FeaturesSection() {
  const [activeId, setActiveId] = useState(FEATURES_LIST[0].id);
  const activeIndex = FEATURES_LIST.findIndex((f) => f.id === activeId);
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;
  const activeFeature = FEATURES_LIST[safeIndex];
  const ActiveIcon = ICON_MAP[activeFeature.icon] || FileText;

  const listRef = useRef(null);
  const [gliderStyle, setGliderStyle] = useState({ top: 0, height: 0, ready: false });

  useEffect(() => {
    const updateGlider = () => {
      const container = listRef.current;
      if (!container) return;
      const activeTabEl = container.querySelector('[role="tab"][aria-selected="true"]');
      if (!activeTabEl) return;
      setGliderStyle({
        top: activeTabEl.offsetTop,
        height: activeTabEl.offsetHeight,
        ready: true,
      });
    };

    updateGlider();
    const container = listRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(updateGlider);
    ro.observe(container);
    return () => ro.disconnect();
  }, [safeIndex]);

  const handleTabKeyDown = (event, index) => {
    let nextIndex = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (index + 1) % FEATURES_LIST.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + FEATURES_LIST.length) % FEATURES_LIST.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = FEATURES_LIST.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextFeature = FEATURES_LIST[nextIndex];
    setActiveId(nextFeature.id);
    const tablist = event.currentTarget.parentElement;
    tablist?.querySelectorAll('[role="tab"]')?.[nextIndex]?.focus();
  };

  return (
    <section id="features" className="section section--secondary" aria-labelledby="features-heading">
      <div className="container">
        <SectionHeader
          headingId="features-heading"
          eyebrow="Platform capabilities"
          title="Structured Modules for Academic Administration"
          subtitle="Select any module below to inspect how Intelli Leave coordinates faculty requests, peer class cover, and multi-tier approvals."
        />

        <div className="features-explorer">
          <div
            ref={listRef}
            className="features-explorer__list"
            role="tablist"
            aria-label="Core Platform Modules"
          >
            <div
              className={`features-tabs__glider ${
                gliderStyle.ready ? 'features-tabs__glider--visible' : ''
              }`}
              style={{
                transform: `translate3d(0, ${gliderStyle.top}px, 0) scaleY(${
                  Math.max(48, gliderStyle.height) / 72
                })`,
              }}
              aria-hidden="true"
            />
            {FEATURES_LIST.map((feature, index) => {
              const isSelected = feature.id === activeFeature.id;
              return (
                <button
                  key={feature.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  className={`feature-tab feature-tab--tone-${index % 6} ${
                    isSelected ? 'feature-tab--active' : ''
                  }`}
                  onClick={() => setActiveId(feature.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                >
                  <div className="feature-tab__left">
                    <span className="feature-tab__code">{feature.code}</span>
                    <div>
                      <div className="feature-tab__title">{feature.title}</div>
                      <div className="feature-tab__tag">{feature.tag}</div>
                    </div>
                  </div>
                  <ChevronRight size={17} className="feature-tab__chevron" aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div
            key={activeFeature.id}
            className="features-explorer__detail"
            role="tabpanel"
            aria-label={activeFeature.title}
          >
            <div>
              <div className="feature-detail__top">
                <span className="feature-detail__icon" aria-hidden="true">
                  <ActiveIcon size={24} />
                </span>
                <span className="feature-detail__actor">{activeFeature.actor}</span>
              </div>

              <h3 className="feature-detail__title">{activeFeature.title}</h3>
              <p className="feature-detail__summary">{activeFeature.summary}</p>

              <div className="feature-detail__checkpoints-label">Key functions</div>
              <ul className="feature-detail__checkpoints">
                {activeFeature.checkpoints.map((point) => (
                  <li key={point} className="feature-detail__checkpoint">
                    <span className="feature-detail__bullet" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="feature-detail__foot">
              <span>Module {activeFeature.code} of 06</span>
              <span>MIC College Leave Governance Standard</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
