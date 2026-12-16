import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from './api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('token'));

  // The free server sleeps and takes up to a minute to wake: keep trying instead of logging the person out.
  const refresh = useCallback(async () => {
    for (let i = 0; i < 25; i++) {
      try {
        const { data } = await api.get('/auth/me');
        setUser(data.user);
        break;
      } catch (err) {
        const st = err.response?.status;
        if (st && st < 500) { localStorage.removeItem('token'); setUser(null); break; }
        await new Promise((r) => setTimeout(r, 3000));
        if (i === 24) setUser(null);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (localStorage.getItem('token')) refresh();
  }, [refresh]);

  const authenticate = async (path, body) => {
    const { data } = await api.post(`/auth/${path}`, body);
    localStorage.setItem('token', data.token);
    setUser(data.user);
  };

  const login = (body) => authenticate('login', body);
  const register = (body) => authenticate('register', body);
  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}
