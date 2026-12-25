import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Home,
  Info,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getBackendConfig } from '../../services/apiClient';
import { prefetchPortalRoutes } from '../../utils/portalPrefetch';
import { playMotion, SidebarMotionContext } from '../common/RouteMotion';
import { OdometerNumber } from '../common/OdometerNumber';
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import './DashboardShell.css';

const NAV_ICONS = [LayoutDashboard, FileText, Users, ClipboardCheck, BarChart3, CalendarCheck2];
const SIDEBAR_STORAGE_KEY = 'intelli_leave_sidebar_collapsed';
const MOBILE_BREAKPOINT_QUERY = '(max-width: 1020px)';
export function DashboardShell({
  welcomeTitle,
  welcomeSubtitle,
  navItems = [],
  primaryAction = null,
  stats = [],
  actionNotice,
  onClearNotice,
  children,
}) {
  const { user, logout } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [internalNotice, setInternalNotice] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
      : false
  );
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const lastPushedNoticeRef = useRef('');
  const headerRef = useRef(null);
  const sidebarRef = useRef(null);
  const navListRef = useRef(null);
  const sidebarMotion = useContext(SidebarMotionContext);
  const workspaceMotion = useRef(null);
  const backdropRef = useRef(null);
  const drawerExit = useRef([]);
  const gliderRef = useRef(null);
  const mainStageRef = useRef(null);
  const hamburgerBtnRef = useRef(null);
  const mobileCloseBtnRef = useRef(null);
  const swipeGestureRef = useRef({});

  const isMenuExpanded = isMobileViewport ? mobileMenuOpen : !desktopCollapsed;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const updateViewport = (e) => {
      setIsMobileViewport(e.matches);
      if (!e.matches) {
        setMobileMenuOpen(false);
      }
    };
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', updateViewport);
    return () => mq.removeEventListener('change', updateViewport);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(desktopCollapsed));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [desktopCollapsed]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (sidebarRef.current) {
      sidebarRef.current.inert = isMobileViewport ? !mobileMenuOpen : desktopCollapsed;
    }
    if (mainStageRef.current) {
      mainStageRef.current.inert = isMobileViewport && mobileMenuOpen;
    }
  }, [isMobileViewport, mobileMenuOpen, desktopCollapsed]);

  useEffect(() => {
    if (!isMobileViewport || !mobileMenuOpen) return undefined;
    const header = headerRef.current;
    header.inert = true;
    mobileCloseBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileMenuOpen(false);
      } else if (event.key === 'Tab') {
        const first = mobileCloseBtnRef.current;
        const last = sidebarRef.current.querySelector('.dash-sidebar__home');
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      header.inert = false;
      hamburgerBtnRef.current?.focus({ preventScroll: true });
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileViewport, mobileMenuOpen]);

  const closeMobileDrawer = () => setMobileMenuOpen(false);

  const handleToggleMenu = () => {
    if (isMobileViewport) {
      drawerExit.current.forEach(animation => animation?.cancel());
      setMobileMenuOpen((prev) => !prev);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const workspaceEl = mainStageRef.current?.querySelector('.dash-workspace');

    if (prefersReduced || !workspaceEl) {
      setDesktopCollapsed((prev) => !prev);
      return;
    }

    // 1-shot GPU FLIP: compute single layout shift once, then glide purely on transform: translate3d
    const prevRect = workspaceEl.getBoundingClientRect();
    workspaceMotion.current?.cancel();
    flushSync(() => {
      setDesktopCollapsed((prev) => !prev);
    });
    const nextRect = workspaceEl.getBoundingClientRect();
    const dx = prevRect.left - nextRect.left;

    if (Math.abs(dx) >= 1) {
      workspaceMotion.current = playMotion(workspaceEl, 'workspace', [
        { transform: `translateX(${dx}px)` },
        { transform: 'translateX(0)' },
      ]);
    }
  };

  const handleNavSelection = (event) => {
    if (isMobileViewport) {
      // The pathname effect closes the drawer on navigation. Close same-page links here.
      if (event.currentTarget.pathname === location.pathname) setMobileMenuOpen(false);
    }
  };

  const handleDrawerPointerDown = (e) => {
    if (!isMobileViewport || !mobileMenuOpen || e.pointerType === 'mouse') return;
    swipeGestureRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY };
  };

  const handleDrawerPointerUp = (e) => {
    if (swipeGestureRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - swipeGestureRef.current.startX;
    const dy = e.clientY - swipeGestureRef.current.startY;
    swipeGestureRef.current = {};
    if (dx <= -48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      closeMobileDrawer();
    }
  };

  const userRoles =
    Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role];
  const hasDualHodFacultyRole =
    userRoles.includes('HOD') && userRoles.includes('Faculty');
  const isFacultyRoute = location.pathname.startsWith('/faculty');
  const isHodRoute = location.pathname.startsWith('/hod');
  const portalKey = isFacultyRoute ? 'faculty' : isHodRoute ? 'hod' : 'principal';
  useEffect(() => {
    if (!hasDualHodFacultyRole) return undefined;
    const siblingPortalKey = isHodRoute ? 'faculty' : 'hod';

    // Idle prefetch the companion portal bundle for dual HOD/Faculty accounts
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = window.requestIdleCallback(() => prefetchPortalRoutes(siblingPortalKey), {
        timeout: 350,
      });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = window.setTimeout(() => prefetchPortalRoutes(siblingPortalKey), 80);
    return () => window.clearTimeout(timer);
  }, [hasDualHodFacultyRole, isHodRoute]);

  useLayoutEffect(() => {
    const list = navListRef.current;
    const indicator = gliderRef.current;
    const row = list.querySelector('.dash-nav-item--active')?.closest('li');
    if (!row) {
      indicator.style.opacity = '0';
      sidebarMotion.current = null;
      return;
    }

    const scroller = list.closest('.dash-sidebar__inner');
    const previous = sidebarMotion.current;
    const drawer = sidebarRef.current;
    const desktop = !isMobileViewport;
    // A route remount replaces the drawer before its CSS close transition can finish.
    if (!desktop && previous?.drawerOpen) {
      scroller.scrollTop = previous.scrollTop;
      drawerExit.current = [
        playMotion(drawer, 'page', [
          { visibility: 'visible', transform: 'translateX(0)', opacity: 1 },
          { visibility: 'visible', transform: 'translateX(-104%)', opacity: 0 },
        ]),
        playMotion(backdropRef.current, 'page', [
          { visibility: 'visible', opacity: 1 },
          { visibility: 'visible', opacity: 0 },
        ]),
      ];
    }
    const continuous = desktop && previous?.portalKey === portalKey;
    if (continuous) scroller.scrollTop = previous.scrollTop;

    const align = () => {
      const top = row.offsetTop;
      const height = row.offsetHeight;
      indicator.style.height = `${height}px`;
      indicator.style.transform = `translateY(${top}px)`;
      indicator.style.opacity = '1';
      return { top, height };
    };
    const target = align();
    if (continuous && target.height && Math.abs(previous.top - target.top) > 0.5) {
      playMotion(indicator, 'sidebar', [
        { transform: `translateY(${previous.top}px) scaleY(${previous.height / target.height})` },
        { transform: `translateY(${target.top}px) scaleY(1)` },
      ]);
    }

    // Wrapped labels and late font loads can move the active row.
    const observer = new ResizeObserver(align);
    observer.observe(list);
    observer.observe(row);
    return () => {
      observer.disconnect();
      // Capture the rendered position before React removes the outgoing sidebar.
      if (!desktop) {
        sidebarMotion.current = {
          drawerOpen: drawer.classList.contains('dash-sidebar--mobile-open'),
          scrollTop: scroller.scrollTop,
        };
        return;
      }
      const matrix = getComputedStyle(indicator).transform;
      const transform = matrix === 'none' ? null : new DOMMatrixReadOnly(matrix);
      sidebarMotion.current = transform && {
        portalKey,
        top: transform.m42,
        height: parseFloat(indicator.style.height) * transform.m22,
        scrollTop: scroller.scrollTop,
      };
    };
  }, [location.pathname, portalKey, navItems.length, sidebarMotion, isMobileViewport]);

  const activeRoleLabel = hasDualHodFacultyRole
    ? 'HOD · Faculty'
    : user?.role;
  const roleVariantClass =
    user?.role === 'Principal'
      ? 'dash-role-pill--principal'
      : isHodRoute || hasDualHodFacultyRole || user?.role === 'HOD'
      ? 'dash-role-pill--hod'
      : String(user?.designation || '').toLowerCase().includes('intern') ||
        String(user?.designation || '').toLowerCase().includes('staff')
      ? 'dash-role-pill--intern'
      : 'dash-role-pill--faculty';
  const menuHeading = isFacultyRoute
    ? 'Teaching Faculty Menu'
    : isHodRoute
    ? 'CSE HOD Menu'
    : `${user?.role || ''} Menu`;

  const activeNotice = actionNotice || internalNotice;

  useEffect(() => {
    if (!activeNotice) {
      lastPushedNoticeRef.current = '';
      return;
    }
    if (lastPushedNoticeRef.current === activeNotice) return;
    lastPushedNoticeRef.current = activeNotice;
    const isErr = /error|failed|unable|cannot|blocked/i.test(activeNotice);
    pushToast({
      title: isErr ? 'Action Required' : 'Portal Update',
      message: activeNotice,
      tone: isErr ? 'error' : 'success',
    });
  }, [activeNotice, pushToast]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const clearNotice = () => {
    setInternalNotice('');
    if (onClearNotice) onClearNotice();
  };

  const profile = (
    <>
      <div className="dash-user-meta">
        <div className="dash-user-meta__name">{user?.name}</div>
        <div className="dash-user-meta__dept">
          {user?.department || 'All Institutional Departments'}
        </div>
      </div>

      <span className={`dash-role-badge dash-role-pill ${roleVariantClass}`}>
        {activeRoleLabel}
      </span>
    </>
  );

  return (
    <div className="dash-shell">
      <img
        src="/mic-campus.jpg"
        alt="DVR & Dr. HS MIC College of Technology Campus"
        className="dash-shell__bg"
      />
      <div className="dash-shell__overlay" aria-hidden="true" />

      <header ref={headerRef} className="dash-header">
        <div className="dash-header__inner">
          <div className="dash-header__brand">
            <button
              ref={hamburgerBtnRef}
              type="button"
              id="dash-hamburger-btn"
              className={`dash-hamburger-btn ${
                isMenuExpanded ? 'dash-hamburger-btn--expanded' : ''
              } ${isMobileViewport ? 'dash-hamburger-btn--mobile' : 'dash-hamburger-btn--desktop'}`}
              onClick={handleToggleMenu}
              aria-expanded={isMenuExpanded}
              aria-controls="dash-sidebar-nav"
              aria-label={
                isMenuExpanded
                  ? 'Collapse left navigation menu'
                  : 'Expand left navigation menu'
              }
              title={isMenuExpanded ? 'Collapse left menu' : 'Expand left menu'}
            >
              <span className="dash-hamburger-icon" aria-hidden="true">
                <span className="dash-hamburger-line dash-hamburger-line--1" />
                <span className="dash-hamburger-line dash-hamburger-line--2" />
                <span className="dash-hamburger-line dash-hamburger-line--3" />
              </span>
            </button>

            <img
              src="/mic-logo.png"
              alt="MIC College of Technology Logo"
              className="dash-header__logo"
            />
            <div className="dash-header__titles">
              <div className="dash-header__app-title">{isMobileViewport ? 'Intelli Leave' : 'INTELLI LEAVE MANAGEMENT SYSTEM'}</div>
              <div className="dash-header__college">
                {isMobileViewport ? 'MIC College of Technology' : 'DVR & Dr. HS MIC COLLEGE OF TECHNOLOGY'}
              </div>
            </div>
          </div>

          <div className="dash-header__user-bar">
            {!isMobileViewport && profile}
            <ThemeToggleButton className="dash-theme-btn" />

            <button type="button" className="dash-logout-btn" aria-label="Logout" title="Logout" onClick={handleLogout}>
              <LogOut size={15} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div
        className={`dash-body ${
          !isMobileViewport && desktopCollapsed ? 'dash-body--collapsed' : ''
        }`}
      >
        <div
          ref={backdropRef}
          className={`dash-sidebar-backdrop ${
            isMobileViewport && mobileMenuOpen ? 'dash-sidebar-backdrop--visible' : ''
          }`}
          onClick={closeMobileDrawer}
          aria-hidden="true"
        />

        <aside
          ref={sidebarRef}
          id="dash-sidebar-nav"
          className={`dash-sidebar ${
            isMobileViewport && mobileMenuOpen ? 'dash-sidebar--mobile-open' : ''
          }`}
          role={isMobileViewport && mobileMenuOpen ? 'dialog' : undefined}
          aria-modal={isMobileViewport && mobileMenuOpen ? 'true' : undefined}
          aria-label="Role Navigation"
          aria-hidden={isMobileViewport ? !mobileMenuOpen : desktopCollapsed}
          onPointerDown={handleDrawerPointerDown}
          onPointerUp={handleDrawerPointerUp}
          onPointerCancel={() => { swipeGestureRef.current = {}; }}
        >
          <div className="dash-sidebar__inner">
            <div className="dash-sidebar__mobile-head">
              <span className="dash-sidebar__mobile-title">Portal Navigation</span>
              <button
                ref={mobileCloseBtnRef}
                type="button"
                className="dash-sidebar__close-btn"
                onClick={closeMobileDrawer}
                aria-label="Close navigation menu"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {isMobileViewport && <div className="dash-sidebar__profile">{profile}</div>}

            {hasDualHodFacultyRole && (
              <div className="dash-role-switcher" role="group" aria-label="Switch Responsibility Workspace">
                <div className="dash-role-switcher__label">Responsibility Workspace</div>
                <div className="dash-role-switcher__tabs">
                  <Link
                    to="/hod/dashboard"
                    onClick={handleNavSelection}
                    className={`dash-role-switcher__tab ${
                      isHodRoute ? 'dash-role-switcher__tab--active' : ''
                    }`}
                  >
                    <ShieldCheck size={14} aria-hidden="true" />
                    HOD Portal
                  </Link>
                  <Link
                    to="/faculty/dashboard"
                    onClick={handleNavSelection}
                    className={`dash-role-switcher__tab ${
                      isFacultyRoute ? 'dash-role-switcher__tab--active' : ''
                    }`}
                  >
                    <GraduationCap size={14} aria-hidden="true" />
                    Faculty Portal
                  </Link>
                </div>
              </div>
            )}

            <div className="dash-sidebar__section-label">{menuHeading}</div>

            <ul ref={navListRef} className="dash-nav-list">
              <li
                ref={gliderRef}
                className="dash-nav-glider"
                aria-hidden="true"
              />
              {navItems.map((item, index) => {
                if (typeof item === 'string') {
                  const IconComp = NAV_ICONS[index % NAV_ICONS.length];
                  const isActive = index === 0;
                  return (
                    <li
                      key={item}
                      className={`dash-nav-item ${isActive ? 'dash-nav-item--active' : ''}`}
                    >
                      <span className="dash-nav-item__label">
                        <IconComp size={15} className="dash-nav-item__icon" aria-hidden="true" />
                        <span>{item}</span>
                      </span>
                      <span className="dash-nav-item__tag">
                        {isActive ? 'Active' : 'Menu'}
                      </span>
                    </li>
                  );
                }

                const ItemIcon = item.icon || NAV_ICONS[index % NAV_ICONS.length];
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={handleNavSelection}
                      className={({ isActive }) =>
                        `dash-nav-link ${isActive ? 'dash-nav-item--active' : ''}`
                      }
                    >
                      <span className="dash-nav-item__label">
                        <ItemIcon size={15} className="dash-nav-item__icon" aria-hidden="true" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge ? (
                        <span className="dash-nav-count">{item.badge}</span>
                      ) : null}
                    </NavLink>
                  </li>
                );
              })}
            </ul>

            <div className="dash-sidebar__footer">
              <Link to="/" className="dash-sidebar__home" onClick={handleNavSelection}>
                <Home size={15} aria-hidden="true" />
                Public Landing Page
              </Link>
            </div>
          </div>
        </aside>

        <div ref={mainStageRef} className="dash-main-stage">
          <main id="main-content" className="dash-workspace">
          <div className="dash-workspace__head">
            <div>
              <div className="dash-workspace__title-row">
                <h1 className="dash-workspace__title">{welcomeTitle}</h1>
                {!getBackendConfig().isApiEnabled && (
                  <span className="dash-demo-pill">Demonstration data</span>
                )}
              </div>
              <p className="dash-workspace__welcome">{welcomeSubtitle}</p>
            </div>

            {primaryAction && (
              <div className="dash-workspace__actions no-print">
                {primaryAction.to ? (
                  <Link to={primaryAction.to} className="dash-action-btn dash-action-btn--teal">
                    {primaryAction.icon}
                    {primaryAction.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="dash-action-btn dash-action-btn--teal"
                    onClick={() =>
                      primaryAction.onClick
                        ? primaryAction.onClick()
                        : setInternalNotice(
                            `Action notice: "${primaryAction.label}" handler is not configured.`
                          )
                    }
                  >
                    {primaryAction.icon}
                    {primaryAction.label}
                  </button>
                )}
              </div>
            )}
          </div>

          <div key={location.pathname} className="dash-workspace__stage">
            {activeNotice && (
              <div className="dash-action-notice no-print" role="status">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Info size={16} aria-hidden="true" />
                  {activeNotice}
                </span>
                <button
                  type="button"
                  className="dash-action-notice__close"
                  onClick={clearNotice}
                  aria-label="Dismiss notice"
                >
                  Dismiss
                </button>
              </div>
            )}

            {stats.length > 0 && (
              <section className="dash-kpi-grid" aria-label="Dashboard Summary Metrics">
                {stats.map((item) => (
                  <article
                    key={item.id}
                    className={`dash-kpi-card dash-kpi-card--${item.tone}`}
                  >
                    <div className="dash-kpi-card__label">{item.label}</div>
                    <div className="dash-kpi-card__value">
                      {/^\d+(\s*[%/d+].*)?$/.test(String(item.value).trim()) ? (
                        <OdometerNumber value={item.value} />
                      ) : (
                        item.value
                      )}
                    </div>
                    <div className="dash-kpi-card__note">{item.note}</div>
                  </article>
                ))}
              </section>
            )}

            {children}
          </div>
          </main>
        </div>
      </div>
    </div>
  );
}
