import { useCallback, useState } from 'react';
import { getBackendConfig } from '../services/apiClient';
import { supportService } from '../services/supportService';

/**
 * Exposes active frontend data-source configuration (`mock` vs `api`) and an optional
 * backend `/health` probe helper.
 */
export function useBackendStatus() {
  const config = getBackendConfig();
  const [health, setHealth] = useState({
    checked: false,
    reachable: null,
    details: null,
  });

  const checkHealth = useCallback(async () => {
    if (!config.isApiEnabled) {
      const mockState = { checked: true, reachable: null, mode: 'mock', details: null };
      setHealth(mockState);
      return mockState;
    }

    try {
      const data = await supportService.checkHealth();
      const next = { checked: true, reachable: true, mode: 'api', details: data };
      setHealth(next);
      return next;
    } catch (err) {
      const next = {
        checked: true,
        reachable: false,
        mode: 'api',
        details: { message: err?.message || 'Backend unreachable' },
      };
      setHealth(next);
      return next;
    }
  }, [config.isApiEnabled]);

  return {
    ...config,
    health,
    checkHealth,
  };
}
