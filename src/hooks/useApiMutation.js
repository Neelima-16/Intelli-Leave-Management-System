import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Reusable mutation hook adding duplicate-submit guarding, loading state,
 * normalized error state, and unmount safety around any async service or context action.
 */
export function useApiMutation(mutationFn) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearError = useCallback(() => {
    if (mountedRef.current) setError('');
  }, []);

  const execute = useCallback(
    async (...args) => {
      if (inFlightRef.current) {
        return { ok: false, code: 'IN_FLIGHT', message: 'Request already in progress.' };
      }

      inFlightRef.current = true;
      if (mountedRef.current) {
        setIsLoading(true);
        setError('');
      }

      try {
        const result = await mutationFn(...args);
        if (mountedRef.current && result && result.ok === false && result.message) {
          setError(result.message);
        }
        return result;
      } catch (err) {
        const message = err?.message || 'Unexpected request error.';
        if (mountedRef.current) {
          setError(message);
        }
        return { ok: false, code: err?.code || 'MUTATION_ERROR', message };
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [mutationFn]
  );

  return { execute, isLoading, error, clearError };
}
