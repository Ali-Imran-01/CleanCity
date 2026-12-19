import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getToken, setToken, setUnauthorizedHandler } from '../services/api';
import * as authService from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // While a saved token is being checked we do not know yet whether the visitor is signed in.
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  const logout = useCallback(() => {
    setToken('');
    setUser(null);
  }, []);

  const startSession = useCallback((token, nextUser) => {
    setToken(token);
    setUser(nextUser);
  }, []);

  // An expired or revoked token (HTTP 401) signs the user out everywhere in the app.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Restore the session after a page reload.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    authService.getMe()
      .then((data) => { if (!cancelled) setUser(data.user); })
      .catch(() => { if (!cancelled) logout(); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [logout]);

  /**
   * Returns the server response. When `requiresOtp` (administrator) or `requiresEmailVerification` (citizen)
   * is true there is no session yet and the caller must ask for the emailed code.
   */
  const login = useCallback(async (email, password) => {
    const data = await authService.login({ email, password });
    if (!data.requiresOtp && !data.requiresEmailVerification) startSession(data.token, data.user);
    return data;
  }, [startSession]);

  const verifyOtp = useCallback(async (challengeToken, code) => {
    const data = await authService.verifyAdminOtp({ challengeToken, code });
    startSession(data.token, data.user);
    return data;
  }, [startSession]);

  /** With email verification on, the response has `requiresEmailVerification` and no session until verifyEmail() succeeds. */
  const register = useCallback(async (details) => {
    const data = await authService.register(details);
    if (!data.requiresEmailVerification) startSession(data.token, data.user);
    return data;
  }, [startSession]);

  const verifyEmail = useCallback(async (challengeToken, code) => {
    const data = await authService.verifyEmail({ challengeToken, code });
    startSession(data.token, data.user);
    return data;
  }, [startSession]);

  const value = useMemo(
    () => ({ user, loading, login, verifyOtp, register, verifyEmail, startSession, logout }),
    [user, loading, login, verifyOtp, register, verifyEmail, startSession, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
