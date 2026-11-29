import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearSession, getSession, saveSession, subscribeSession } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(getSession);

  useEffect(() => subscribeSession(setSession), []);

  // Keep the stored profile in sync with the server, but only when someone is signed in,
  // so a logged-out visitor never triggers an authenticated request.
  const hasSession = Boolean(session?.accessToken);
  useEffect(() => {
    if (!hasSession) return undefined;
    const controller = new AbortController();
    api
      .get('/auth/me', { signal: controller.signal })
      .then((data) => {
        const current = getSession();
        if (current) saveSession({ ...current, user: data.user });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hasSession]);

  const startSession = useCallback((data) => {
    saveSession({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data.user;
  }, []);

  const login = useCallback(
    async (email, password) =>
      startSession(await api.post('/auth/login', { email, password }, { auth: false })),
    [startSession]
  );

  const register = useCallback(
    async (payload) => startSession(await api.post('/auth/register', payload, { auth: false })),
    [startSession]
  );

  const logout = useCallback(async () => {
    const refreshToken = getSession()?.refreshToken;
    clearSession();
    if (refreshToken) {
      try {
        await api.post('/auth/logout', { refreshToken }, { auth: false });
      } catch {
        // The local session is already gone; a failed revoke call shouldn't block logout.
      }
    }
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user || null,
      isAuthenticated: Boolean(session?.user && session?.accessToken),
      login,
      register,
      logout,
    }),
    [session, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside an AuthProvider');
  return ctx;
}
