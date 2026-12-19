import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Code2, LayoutDashboard, LogIn, LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import { Button } from '../common/Button';
import { useAuth } from '../../context/AuthContext';
import { NAV_LINKS } from '../../data/landingData';
import './Navbar.css';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, getAuthorizedDashboard, logout } = useAuth();
  const isLanding = location.pathname === '/';
  const overHeroTop = isLanding && !scrolled && !mobileOpen;
  const dashboardPath = user ? getAuthorizedDashboard(user.role) : '/login';

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isLanding || typeof IntersectionObserver === 'undefined') {
      setActiveSection('');
      return undefined;
    }

    const sectionIds = ['home', 'about', 'features', 'workflow', 'contact'];
    const els = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
    if (els.length === 0) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) {
          setActiveSection(visible.target.id);
        }
      },
      { rootMargin: '-28% 0px -55% 0px', threshold: [0.05, 0.25, 0.5] }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [isLanding]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const resolveNavTarget = (href) => (isLanding ? href : `/${href}`);

  return (
    <header
      className={`site-header ${overHeroTop ? 'site-header--hero-top' : 'site-header--solid'}`}
    >
      <div className="site-header__inner">
        <Link to="/" className="site-header__brand" aria-label="MIC College Intelli Leave Home">
          <BrandLogo overHeroTop={overHeroTop} />
        </Link>

        <nav className="site-nav" aria-label="Primary Navigation">
          {NAV_LINKS.map((item) => {
            const targetId = item.href.replace(/^#/, '');
            const isSectionActive = isLanding && activeSection === targetId;
            return isLanding ? (
              <a
                key={item.label}
                href={item.href}
                className={`site-nav__link ${isSectionActive ? 'site-nav__link--active' : ''}`}
                aria-current={isSectionActive ? 'true' : undefined}
              >
                {item.label}
              </a>
            ) : (
              <Link key={item.label} to={resolveNavTarget(item.href)} className="site-nav__link">
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="site-header__actions">
          <ThemeToggleButton />

          <Link
            to="/developers"
            className="theme-toggle-btn"
            aria-label="Developer Recognition"
            title="Developer Recognition"
          >
            <Code2 size={16} aria-hidden="true" />
          </Link>

          {isAuthenticated && user ? (
            <>
              <Link
                to={dashboardPath}
                className="site-header__login-pill"
                aria-label={`Go to ${user.role} Dashboard`}
              >
                <LayoutDashboard size={15} aria-hidden="true" />
                {user.role} Dashboard
              </Link>
              <button
                type="button"
                className="theme-toggle-btn"
                onClick={handleLogout}
                aria-label="Logout"
                title="Logout"
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </>
          ) : (
            <Link to="/login" className="site-header__login-pill" aria-label="Navigate to Login page">
              <LogIn size={15} aria-hidden="true" />
              Login
            </Link>
          )}
        </div>

        <div className="mobile-controls">
          <ThemeToggleButton />

          <Link
            to="/developers"
            className="theme-toggle-btn"
            aria-label="Developer Recognition"
            title="Developer Recognition"
          >
            <Code2 size={16} aria-hidden="true" />
          </Link>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div
        id="mobile-navigation"
        className={`mobile-drawer ${mobileOpen ? 'mobile-drawer--open' : ''}`}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen ? '' : undefined}
      >
        <nav className="mobile-drawer__links" aria-label="Mobile Navigation">
          {NAV_LINKS.map((item) =>
            isLanding ? (
              <a
                key={item.label}
                href={item.href}
                className="mobile-drawer__link"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                to={resolveNavTarget(item.href)}
                className="mobile-drawer__link"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            )
          )}
          <Link
            to="/developers"
            className="mobile-drawer__link"
            onClick={() => setMobileOpen(false)}
          >
            Developers
          </Link>
        </nav>
        {isAuthenticated && user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Button to={dashboardPath} variant="primary" className="btn--pill" style={{ width: '100%' }}>
              <LayoutDashboard size={16} aria-hidden="true" />
              Go to {user.role} Dashboard
            </Button>
            <Button
              type="button"
              variant="outline"
              className="btn--pill"
              style={{ width: '100%' }}
              onClick={handleLogout}
            >
              <LogOut size={16} aria-hidden="true" />
              Logout
            </Button>
          </div>
        ) : (
          <Button to="/login" variant="primary" className="btn--pill" style={{ width: '100%' }}>
            <LogIn size={16} aria-hidden="true" />
            Login to Portal
          </Button>
        )}
      </div>
    </header>
  );
}
