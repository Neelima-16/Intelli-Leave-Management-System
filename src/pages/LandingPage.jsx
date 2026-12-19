import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { HeroSection } from '../components/landing/HeroSection';
import { AboutSection } from '../components/landing/AboutSection';
import { FeaturesSection } from '../components/landing/FeaturesSection';
import { WorkflowSection } from '../components/landing/WorkflowSection';
import { ContactSection } from '../components/landing/ContactSection';

export function LandingPage() {
  const { hash } = useLocation();
  const mainRef = useRef(null);

  useEffect(() => {
    if (!hash) return;
    const id = hash.replace(/^#/, '');
    const target = document.getElementById(id);
    if (!target) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, [hash]);

  // One-shot GPU reveal for below-the-fold sections (zero layout thrash, hero immediate)
  useEffect(() => {
    const container = mainRef.current;
    if (!container) return undefined;

    const sections = Array.from(container.querySelectorAll('section[id]:not(#home)'));
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      sections.forEach((s) => {
        s.dataset.revealed = 'true';
      });
      return undefined;
    }

    sections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        section.dataset.revealed = 'true';
      } else if (!section.dataset.revealed) {
        section.classList.add('landing-reveal');
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.dataset.revealed = 'true';
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0, rootMargin: '0px 0px 40px 0px' }
    );

    sections.forEach((section) => {
      if (section.dataset.revealed !== 'true') {
        observer.observe(section);
      }
    });

    return () => observer.disconnect();
  }, []);

  return (
    <main ref={mainRef} id="main-content">
      <HeroSection />
      <AboutSection />
      <FeaturesSection />
      <WorkflowSection />
      <ContactSection />
    </main>
  );
}
