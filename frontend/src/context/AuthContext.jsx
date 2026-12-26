import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi, notificationsApi } from '../api/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('sharecycle_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('sharecycle_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('sharecycle_token')));
  const [unreadCount, setUnreadCount] = useState(0);

  const clearSession = useCallback(() => {
    localStorage.removeItem('sharecycle_token');
    localStorage.removeItem('sharecycle_user');
    setToken(null);
    setUser(null);
    setUnreadCount(0);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!localStorage.getItem('sharecycle_token')) return;
    try {
      const res = await notificationsApi.list({ limit: 1 });
      setUnreadCount(res.data?.data?.unreadCount || 0);
    } catch {
      // ignore background badge failure
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem('sharecycle_token')) {
      setLoading(false);
      return;
    }
    try {
      const res = await authApi.me();
      const fetched = res.data?.data?.user;
      if (fetched) {
        setUser(fetched);
        localStorage.setItem('sharecycle_user', JSON.stringify(fetched));
        await refreshUnreadCount();
      }
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession, refreshUnreadCount]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('sharecycle:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('sharecycle:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const setSession = useCallback((newToken, newUser) => {
    localStorage.setItem('sharecycle_token', newToken);
    localStorage.setItem('sharecycle_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const { token: t, user: u } = res.data.data;
    setSession(t, u);
    await refreshUnreadCount();
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const { token: t, user: u } = res.data.data;
    setSession(t, u);
    return u;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // still clear client session even if token already expired
    } finally {
      clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'ADMIN',
        unreadCount,
        setUnreadCount,
        refreshUnreadCount,
        refreshUser,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
