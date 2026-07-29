import { useEffect, useState } from 'react';
import { secureStorage } from '@services/index';
import { StorageKeys } from '@constants/index';
import { useAppDispatch } from '@store/hooks';
import { clearCredentials, setCredentials } from '@store/slices/auth.slice';
import { authApi } from '../services/auth.api';

export interface UseAuthBootstrapResult {
  /** True from mount until the stored session (if any) has been checked against the backend. */
  isBootstrapping: boolean;
}

/**
 * Runs once per app start (after redux-persist has rehydrated) to decide
 * whether a stored session is still valid: if SecureStore has an access
 * token, calls `GET /auth/me` to both confirm it and (re)populate the
 * Redux `user`/`permissions` used by role/permission gating — this is
 * what makes "session restore" a real check against the server rather
 * than trusting a persisted `isAuthenticated` flag that could be stale
 * (token revoked, password changed elsewhere, etc.).
 */
export function useAuthBootstrap(): UseAuthBootstrapResult {
  const dispatch = useAppDispatch();
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [triggerGetMe] = authApi.useLazyGetMeQuery();

  useEffect(() => {
    let cancelled = false;

    async function bootstrap(): Promise<void> {
      try {
        const accessToken = await secureStorage.getItem(StorageKeys.ACCESS_TOKEN);

        if (!accessToken) {
          if (!cancelled) {
            dispatch(clearCredentials());
          }
          return;
        }

        try {
          const user = await triggerGetMe().unwrap();
          if (!cancelled) {
            dispatch(setCredentials({ user }));
          }
        } catch {
          // Stored token is expired/invalid and axiosInstance's own refresh
          // attempt (triggered by the 401 from /auth/me) also failed —
          // there's no valid session to restore.
          await secureStorage.removeItem(StorageKeys.ACCESS_TOKEN);
          await secureStorage.removeItem(StorageKeys.REFRESH_TOKEN);
          if (!cancelled) {
            dispatch(clearCredentials());
          }
        }
      } finally {
        // Runs whether the SecureStore read itself failed, the getMe
        // check failed, or everything succeeded — the loading screen
        // must never hang indefinitely on an unexpected error here.
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
    // Intentionally run once per mount — re-running on every dispatch/query
    // identity change would re-trigger the session check needlessly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { isBootstrapping };
}
