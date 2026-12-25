import { useCallback, useEffect, useRef } from 'react';
import { getBackendConfig, getStoredAccessToken } from '../services/apiClient';

const DEFAULT_REALTIME_EVENTS = [
  'leave.updated',
  'cover.updated',
  'notification.created',
  'timetable.updated',
  'directory.updated',
  'sync.required',
];

/**
 * Connects cleanly to backend SSE (`/api/v1/events`) or WebSocket (`VITE_WS_URL`)
 * when API mode & authentication are active, invoking `onEvent(type, payload)` cleanly.
 * Automatically backs off on disconnects and remains inert in frontend Mock Mode.
 */
export function useRealtimeEvents({
  enabled = true,
  onEvent,
  eventNames = DEFAULT_REALTIME_EVENTS,
}) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const eventKey = eventNames.join('|');

  const dispatchEventPayload = useCallback((type, rawData) => {
    let parsed = rawData;
    if (typeof rawData === 'string') {
      try {
        parsed = JSON.parse(rawData);
      } catch {
        parsed = { raw: rawData };
      }
    }
    onEventRef.current?.(type, parsed);
  }, []);

  useEffect(() => {
    const config = getBackendConfig();
    if (!enabled || !config.isApiEnabled || config.realtimeTransport === 'off') {
      return undefined;
    }

    let disposed = false;
    let activeSocket = null;
    let activeSource = null;
    let reconnectTimer = null;
    let attempt = 0;

    const scheduleReconnect = () => {
      if (disposed) return;
      const delayMs = Math.min(30000, 1000 * Math.pow(2, attempt));
      attempt += 1;
      reconnectTimer = window.setTimeout(connect, delayMs);
    };

    const connect = () => {
      if (disposed) return;

      if (config.realtimeTransport === 'ws' && config.wsUrl) {
        try {
          const token = getStoredAccessToken();
          if (config.authStrategy !== 'cookie' && !token) return;
          const wsTarget = token
            ? `${config.wsUrl}${config.wsUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
            : config.wsUrl;
          activeSocket = new WebSocket(wsTarget);
          activeSocket.onopen = () => {
            attempt = 0;
          };
          activeSocket.onmessage = (msg) => {
            let payload = null;
            try {
              payload = JSON.parse(msg.data);
            } catch {
              payload = { raw: msg.data };
            }
            const evtType = payload?.type || 'sync.required';
            dispatchEventPayload(evtType, payload?.data ?? payload);
          };
          activeSocket.onerror = () => {
            activeSocket?.close();
          };
          activeSocket.onclose = () => {
            activeSocket = null;
            scheduleReconnect();
          };
        } catch {
          scheduleReconnect();
        }
        return;
      }

      // Default SSE transport (`/api/v1/events`, cookie-authenticated + optional token query for proxies)
      if (typeof EventSource === 'undefined') return;
      try {
        const sseBase = `${config.apiBaseUrl}/events`;
        const token = getStoredAccessToken();
        if (config.authStrategy !== 'cookie' && !token) return;
        const sseUrl =
          token && config.authStrategy !== 'cookie'
            ? `${sseBase}?token=${encodeURIComponent(token)}`
            : sseBase;

        activeSource = new EventSource(sseUrl, {
          withCredentials: config.authStrategy !== 'bearer',
        });

        activeSource.onopen = () => {
          attempt = 0;
        };

        eventNames.forEach((evtName) => {
          activeSource?.addEventListener(evtName, (event) => {
            dispatchEventPayload(evtName, event.data);
          });
        });

        activeSource.onmessage = (event) => {
          dispatchEventPayload('message', event.data);
        };

        activeSource.onerror = () => {
          activeSource?.close();
          activeSource = null;
          scheduleReconnect();
        };
      } catch {
        scheduleReconnect();
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (activeSource) activeSource.close();
      if (activeSocket) activeSocket.close();
    };
  }, [dispatchEventPayload, enabled, eventKey, eventNames]);
}
