'use client';
import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { User, LoginInput, RegisterInput } from '@/lib/types';

interface AuthContextType {
  user: User | null; isAuthenticated: boolean; isLoading: boolean; error: string | null;
  login: (input: LoginInput) => Promise<{ success: boolean; error?: string }>;
  register: (input: RegisterInput) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<boolean>;
}
const AuthContext = createContext<AuthContextType | undefined>(undefined);
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const clearSession = useCallback(() => { queryClient.clear(); setUser(null); setError(null); }, [queryClient]);
  useEffect(() => {
    let active = true;
    // Retire data from the old browser-token implementation.
    localStorage.removeItem('auth_token'); localStorage.removeItem('auth_user');
    void api.getMe().then(response => { if (active) { setUser(response.success ? response.data || null : null); setIsLoading(false); } });
    window.addEventListener('sms-session-expired', clearSession);
    return () => { active = false; window.removeEventListener('sms-session-expired', clearSession); };
  }, [clearSession]);
  const authenticate = useCallback(async (input: LoginInput | RegisterInput, register = false) => {
    setIsLoading(true); setError(null);
    try {
      const response = await (register ? api.register(input) : api.login(input));
      if (!response.success || !response.data) { const error = response.error || 'Authentication failed'; setError(error); return { success: false, error }; }
      queryClient.clear(); setUser(response.data.user); return { success: true };
    } finally { setIsLoading(false); }
  }, [queryClient]);
  const logout = useCallback(async () => { const response = await api.logout(); if (response.success) { clearSession(); return true; } setError(response.error || 'Logout failed'); return false; }, [clearSession]);
  return <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, error, login: input => authenticate(input), register: input => authenticate(input, true), logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() { const context = useContext(AuthContext); if (!context) throw new Error('useAuth must be used within AuthProvider'); return context; }
