import { createContext, useContext, useState } from 'react';
import { authService } from '../services/authService';
import {
  COMPANY_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
} from '../services/apiClient';
import { ROLE_PERMISSIONS } from '../data/mockUsers';

const AuthContext = createContext(null);

const USER_STORAGE_KEY = 'fintechpulse_user';

function getStoredUser() {
  try {
    const raw =
      localStorage.getItem(USER_STORAGE_KEY) ||
      sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(false);

  const persistSession = (
    userData,
    token,
    rememberMe = true,
    companyId = null,
    refreshToken = null
  ) => {
    const targetStorage = rememberMe ? localStorage : sessionStorage;
    const otherStorage = rememberMe ? sessionStorage : localStorage;
    otherStorage.removeItem(USER_STORAGE_KEY);
    otherStorage.removeItem(TOKEN_STORAGE_KEY);
    otherStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    otherStorage.removeItem(COMPANY_STORAGE_KEY);
    targetStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));
    targetStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (refreshToken) {
      targetStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken);
      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken);
    }
    if (companyId) {
      targetStorage.setItem(COMPANY_STORAGE_KEY, companyId);
      localStorage.setItem(COMPANY_STORAGE_KEY, companyId);
    }
    setUser(userData);
  };

  const login = async ({ email, password, rememberMe = true }) => {
    setLoading(true);
    try {
      const response = await authService.login({ email, password });
      persistSession(
        response.user,
        response.accessToken,
        rememberMe,
        response.companyId || response.user?.companyId || null,
        response.refreshToken || null
      );
      sessionStorage.setItem('garment_connect_voice_popup', '1');
      return response.user;
    } finally {
      setLoading(false);
    }
  };

  const register = async ({ fullName, email, password, companyName = '', role = 'Analyst' }) => {
    setLoading(true);
    try {
      const response = await authService.register({ fullName, email, password, companyName, role });
      if (response.requiresEmailConfirmation || !response.accessToken) {
        return { requiresEmailConfirmation: true, user: response.user };
      }
      persistSession(
        response.user,
        response.accessToken,
        true,
        response.companyId || null,
        response.refreshToken || null
      );
      return { requiresEmailConfirmation: false, user: response.user };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    localStorage.removeItem(COMPANY_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(COMPANY_STORAGE_KEY);
    setUser(null);
  };

  // Demonstration helper to preview role-based UI visibility from Settings or User menu
  const switchDemoRole = (newRole) => {
    if (!user) return;
    const updated = { ...user, role: newRole };
    setUser(updated);
    if (localStorage.getItem(USER_STORAGE_KEY)) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
    } else {
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
    }
  };

  const permissions = user ? ROLE_PERMISSIONS[user.role] || ROLE_PERMISSIONS.Viewer : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        permissions,
        login,
        register,
        logout,
        switchDemoRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
