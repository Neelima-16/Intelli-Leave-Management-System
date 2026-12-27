import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);

let toastSeq = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [paused, setPaused] = useState(false);
  const timersRef = useRef(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((tId) => window.clearTimeout(tId));
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((id) => {
    const tId = timersRef.current.get(id);
    if (tId) {
      window.clearTimeout(tId);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearTimer = (id) => {
    const tId = timersRef.current.get(id);
    if (tId) {
      window.clearTimeout(tId);
      timersRef.current.delete(id);
    }
  };

  const scheduleAutoDismiss = useCallback(
    (id, duration = 4200) => {
      clearTimer(id);
      if (!duration || duration <= 0) return;
      const tId = window.setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, tId);
    },
    [dismissToast]
  );

  const pushToast = useCallback(
    ({ title, message = '', tone = 'success', duration = 4200 }) => {
      if (!title && !message) return null;
      toastSeq = (toastSeq + 1) % 100000;
      const id = `toast-${Date.now()}-${toastSeq}`;
      setToasts((prev) => [{ id, title, message, tone, duration }, ...prev].slice(0, 5));
      if (!paused) {
        scheduleAutoDismiss(id, duration);
      }
      return id;
    },
    [paused, scheduleAutoDismiss]
  );

  const pauseTimers = useCallback(() => {
    setPaused(true);
    timersRef.current.forEach((tId) => window.clearTimeout(tId));
    timersRef.current.clear();
  }, []);

  const resumeTimers = useCallback(() => {
    setPaused(false);
    setToasts((current) => {
      current.forEach((t) => {
        scheduleAutoDismiss(t.id, t.duration ?? 4200);
      });
      return current;
    });
  }, [scheduleAutoDismiss]);

  const value = useMemo(
    () => ({
      toasts,
      pushToast,
      dismissToast,
      pauseTimers,
      resumeTimers,
    }),
    [toasts, pushToast, dismissToast, pauseTimers, resumeTimers]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toasts: [],
      pushToast: () => null,
      dismissToast: () => {},
      pauseTimers: () => {},
      resumeTimers: () => {},
    };
  }
  return ctx;
}
