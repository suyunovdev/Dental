import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as authApi from '@/api/auth';
import type { LoginDto, Me } from '@/api/auth';
import { refreshAccessToken, setAccessToken, setOnSessionExpired } from '@/api/client';
import { queryClient } from '@/app/queryClient';
import { AuthContext, type AuthState, type AuthStatus } from './context';

/**
 * Ilova ochilganda sessiyani tiklaydi: refresh → me.
 * Modul darajasida bitta promise: StrictMode effektni ikki marta chaqirsa ham
 * refresh bir marta ketadi (aks holda cookie rotatsiyasi ikkinchisini rad etadi).
 */
let restoring: Promise<Me | null> | null = null;
function restoreSession(): Promise<Me | null> {
  restoring ??= refreshAccessToken()
    .then(() => authApi.getMe())
    .catch(() => {
      setAccessToken(null);
      return null;
    });
  return restoring;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<Me | null>(null);
  const [loggedOut, setLoggedOut] = useState(false);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    queryClient.clear();
    setUser(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    setOnSessionExpired(clearSession);
    let active = true;
    restoreSession().then((me) => {
      if (!active) return;
      setUser(me);
      setStatus(me ? 'authenticated' : 'anonymous');
    });
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (dto: LoginDto) => {
    const res = await authApi.login(dto);
    setAccessToken(res.accessToken);
    queryClient.clear();
    setLoggedOut(false);
    setUser(res.user);
    setStatus('authenticated');
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // server javob bermasa ham lokal sessiya tozalanadi
    }
    restoring = null;
    setLoggedOut(true);
    clearSession();
  }, [clearSession]);

  const reloadUser = useCallback(async () => {
    const me = await authApi.getMe();
    setUser(me);
    return me;
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, user, loggedOut, login, logout, reloadUser }),
    [status, user, loggedOut, login, logout, reloadUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
