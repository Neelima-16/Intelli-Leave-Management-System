import React, { createContext, Suspense, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

export const SidebarMotionContext = createContext(null);

const timings = { page: 200, sidebar: 250, workspace: 240 };
const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function playMotion(element, kind, frames) {
  if (!element?.animate || document.documentElement.dataset.inputModality === 'keyboard' ||
      !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  return element.animate(frames, { duration: timings[kind], easing });
}

// Keep navigation history above the individual pages, which remount on section changes.
export function RouteMotion({ children, fallback }) {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const sidebar = useRef(null);

  // A new bundle gets its own boundary so slow sign-ins never leave a blank page.
  // Sections in the same portal keep their sidebar history and switch synchronously.
  return (
    <SidebarMotionContext.Provider value={sidebar}>
      <Suspense key={pathname.split('/')[1]} fallback={fallback}>
        {children}
        <PageEntrance previousPath={previousPath} sidebar={sidebar} />
      </Suspense>
    </SidebarMotionContext.Provider>
  );
}

function PageEntrance({ previousPath, sidebar }) {
  const { pathname, hash } = useLocation();
  const navigation = useNavigationType();

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (!hash && navigation !== 'POP') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    const main = document.getElementById('main-content');
    if (!main?.classList.contains('dash-workspace')) sidebar.current = null;

    // Leave the dashboard frame stationary. Translate independently of collapse transforms.
    const surfaces = main?.classList.contains('dash-workspace') ? main.children : [main];
    const animations = Array.from(surfaces, surface => playMotion(surface, 'page', [
      { opacity: 0.55, translate: '0 7px' },
      { opacity: 1, translate: '0 0' },
    ]));
    return () => animations.forEach(animation => animation?.cancel());
  }, [pathname, hash, navigation, previousPath, sidebar]);

  return null;
}
