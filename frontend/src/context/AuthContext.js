import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

const TOKEN_KEY = 'tor_ai_token';
const USER_KEY = 'tor_ai_user';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    let mounted = true;

    async function refreshUser() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const me = await api.auth.me(token);
        if (!mounted) {
          return;
        }
        setUser(me);
        localStorage.setItem(USER_KEY, JSON.stringify(me));
      } catch (error) {
        if (mounted) {
          logout();
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    refreshUser();

    return () => {
      mounted = false;
    };
  }, [token]);

  async function login(credentials) {
    const result = await api.auth.login(credentials);
    localStorage.setItem(TOKEN_KEY, result.access_token);
    setToken(result.access_token);

    const me = await api.auth.me(result.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(me));
    setUser(me);
    return me;
  }

  async function register(payload) {
    return api.auth.register(payload);
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
    setLoading(false);
  }

  const value = useMemo(() => ({
    user,
    token,
    loading,
    login,
    register,
    logout,
    isAuthenticated: Boolean(token && user)
  }), [user, token, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
