'use client';

/**
 * Login Page
 * Authentication form with email/password login
 */

import { Icon } from '@/lib/components/ui/Icon';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading: authLoading, error } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated && !authLoading) {
      router.push('/');
    }
  }, [isAuthenticated, authLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setIsSubmitting(true);

    // Client-side validation
    if (!email || !password) {
      setLocalError('Please enter both email and password');
      setIsSubmitting(false);
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setLocalError('Please enter a valid email address');
      setIsSubmitting(false);
      return;
    }

    // Attempt login
    const result = await login({ email, password });

    if (result.success) {
      router.push('/');
    }
    setIsSubmitting(false);
  };

  // Show loading while checking auth state
  if (authLoading) {
    return (
      <div className="app-theme min-h-[calc(100dvh-4rem)] flex items-center justify-center bg-canvas">
        <div className="animate-pulse text-muted">Loading...</div>
      </div>
    );
  }

  // Don't show form if already authenticated (will redirect)
  if (isAuthenticated) {
    return null;
  }

  const displayError = localError || error;

  return (
    <div className="app-theme min-h-[calc(100dvh-4rem)] flex items-center justify-center bg-canvas py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-xl sm:p-8">
        {/* Header */}
        <div>
          <div className="mx-auto flex h-12 w-12 items-center justify-center"><Icon name="smartphone" size={40} /></div>
          <h1 className="mt-6 text-center text-3xl font-bold tracking-tight text-primary">
            SMS Platform
          </h1>
          <p className="mt-2 text-center text-sm text-secondary">
            Sign in to manage your SMS campaigns
          </p>
        </div>

        {/* Login Form */}
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm space-y-4">
            {/* Email Field */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-secondary mb-1">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="appearance-none relative block w-full px-3 py-2 border border-line-strong placeholder:text-muted text-primary rounded-lg focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus focus:z-10 sm:text-sm"
                placeholder="you@example.com"
                disabled={isSubmitting}
              />
            </div>

            {/* Password Field */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-secondary mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none relative block w-full px-3 py-2 border border-line-strong placeholder:text-muted text-primary rounded-lg focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus focus:z-10 sm:text-sm pr-10"
                  placeholder="••••••••"
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted hover:text-primary cursor-pointer z-20"
                >
                  {showPassword ? (
                    <Icon name="eye-off" size={20} className="h-5 w-5" />
                  ) : (
                    <Icon name="eye" size={20} className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Error Message */}
          {displayError && (
            <div className="rounded-md bg-danger-soft p-3">
              <div className="flex">
                <div className="flex-shrink-0">
                  <Icon name="alert-circle" size={20} className="h-5 w-5 text-danger" />
                </div>
                <div className="ml-3">
                  <p className="text-sm text-danger">{displayError}</p>
                </div>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="group relative w-full flex justify-center py-2.5 px-4 border border-line-strong text-sm font-medium rounded-lg text-action-foreground bg-action hover:bg-action-hover focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSubmitting ? (
                <span className="flex items-center">
                  <Icon name="loader" size={20} className="animate-spin -ml-1 mr-3 h-5 w-5 text-action-foreground" />
                  Signing in...
                </span>
              ) : (
                'Sign in'
              )}
            </button>
          </div>

        </form>
        <p className="text-center text-xs text-muted">Forgot your password? Ask your administrator for a private recovery link.</p>

      </div>
    </div>
  );
}