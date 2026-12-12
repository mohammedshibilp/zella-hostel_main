import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { User, UserRole, AuthState } from '../types';
import { authService } from '../services/authService';

interface AuthContextType extends AuthState {
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
  isStaff: boolean;
  isDeveloperUnlocked: boolean;
  unlockDeveloper: (password: string) => Promise<void>;
  lockDeveloper: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('hostel_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('hostel_token'));
  const [role, setRole] = useState<UserRole | null>(() => (localStorage.getItem('hostel_role') as UserRole) || null);
  const [isDeveloperUnlocked, setIsDeveloperUnlocked] = useState<boolean>(
    () => sessionStorage.getItem('hostel_dev_unlocked') === 'true'
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const lockDeveloper = useCallback(() => {
    sessionStorage.removeItem('hostel_dev_unlocked');
    setIsDeveloperUnlocked(false);
  }, []);

  const unlockDeveloper = useCallback(async (password: string) => {
    await authService.verifyDeveloperPassword(password);
    sessionStorage.setItem('hostel_dev_unlocked', 'true');
    setIsDeveloperUnlocked(true);
  }, []);

  const logout = useCallback(() => {
    void import('../utils/receiptPdfService')
      .then((m) => m.clearReceiptPdfCache())
      .catch(() => {});
    localStorage.removeItem('hostel_token');
    localStorage.removeItem('hostel_role');
    localStorage.removeItem('hostel_user');
    sessionStorage.removeItem('hostel_dev_unlocked');
    setUser(null);
    setToken(null);
    setRole(null);
    setIsDeveloperUnlocked(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const currentToken = localStorage.getItem('hostel_token');
    if (currentToken?.startsWith('temp-mock-token-')) {
      const saved = localStorage.getItem('hostel_user');
      const savedRole = (localStorage.getItem('hostel_role') as UserRole) || 'ADMIN';
      if (saved) {
        try {
          setUser(JSON.parse(saved));
          setRole(savedRole);
          setIsLoading(false);
          return;
        } catch {
          // ignore parse error
        }
      }
      const fallbackUser: User = {
        id: savedRole === 'STAFF' ? 2 : 1,
        username: savedRole === 'STAFF' ? 'staff' : 'admin',
        email: null,
        full_name: savedRole === 'STAFF' ? 'Zella Staff' : 'Hostel Administrator',
        role: savedRole,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      setUser(fallbackUser);
      setRole(savedRole);
      setIsLoading(false);
      return;
    }

    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
      setRole(currentUser.role);
      localStorage.setItem('hostel_role', currentUser.role);
      localStorage.setItem('hostel_user', JSON.stringify(currentUser));
    } catch (err) {
      logout();
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    if (token) {
      refreshUser();
    } else {
      setIsLoading(false);
    }
  }, [token, refreshUser]);

  const login = useCallback(async (username: string, password: string) => {
    setIsLoading(true);
    try {
      const cleanUsername = username.trim().toLowerCase();
      const data = await authService.login(cleanUsername, password.trim());
      localStorage.setItem('hostel_token', data.access_token);
      localStorage.setItem('hostel_role', data.role);
      sessionStorage.removeItem('hostel_dev_unlocked');
      setIsDeveloperUnlocked(false);
      setToken(data.access_token);
      setRole(data.role as UserRole);

      const immediateUser: User = {
        id: data.role === 'ADMIN' ? 1 : 2,
        username: data.username || cleanUsername,
        email: data.email || null,
        full_name: data.user_name || (data.role === 'ADMIN' ? 'Hostel Administrator' : 'Staff User'),
        role: data.role as UserRole,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      setUser(immediateUser);
      localStorage.setItem('hostel_user', JSON.stringify(immediateUser));

      if (!data.access_token.startsWith('temp-mock-token-')) {
        try {
          const currentUser = await authService.getCurrentUser();
          if (currentUser) {
            setUser(currentUser);
            localStorage.setItem('hostel_user', JSON.stringify(currentUser));
          }
        } catch (err) {
          console.warn('Background sync of /auth/me deferred:', err);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  const isAdmin = role === 'ADMIN';
  const isStaff = role === 'STAFF' || role === 'ADMIN';

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      token,
      role,
      isAuthenticated: !!token && !!user,
      isLoading,
      login,
      logout,
      isAdmin,
      isStaff,
      isDeveloperUnlocked,
      unlockDeveloper,
      lockDeveloper,
      refreshUser,
    }),
    [
      user,
      token,
      role,
      isLoading,
      login,
      logout,
      isAdmin,
      isStaff,
      isDeveloperUnlocked,
      unlockDeveloper,
      lockDeveloper,
      refreshUser,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
