import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, enabledProviders } from '../supabase';
import { apiFetch } from '../lib/api';

export interface DbUserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  monthlyEmailOptIn: boolean;
  anonymisedSharingDefault: boolean;
  poolConsentAt?: string | null;
  lastDigestSentAt: string | null;
}

/** The signed-in person, in the shape the components use. */
export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

function toAuthUser(u: User | null | undefined): AuthUser | null {
  if (!u) return null;
  const meta = (u.user_metadata || {}) as { full_name?: string; name?: string };
  return {
    uid: u.id,
    email: u.email ?? null,
    displayName: meta.full_name || meta.name || null,
    emailVerified: Boolean(u.email_confirmed_at),
  };
}

interface AuthContextValue {
  authUser: AuthUser | null;
  profile: DbUserProfile | null;
  loading: boolean;
  authError: string | null;
  /** True when Google sign-in is switched on in Supabase. */
  googleEnabled: boolean;
  /** True after the person opened a password-reset link and must choose a new password. */
  passwordRecovery: boolean;
  signInWithGoogle: () => Promise<void>;
  /** Returns true when the person must confirm their email before signing in. */
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  setNewPassword: (password: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  /** Deletes all server-side data, then the sign-in account itself. */
  deleteAccount: () => Promise<void>;
  /** Opens the sign-in / create-account dialog. */
  requestSignIn: (reason?: string) => void;
  closeSignIn: () => void;
  signInPrompt: { open: boolean; reason?: string };
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePreferences: (prefs: {
    monthlyEmailOptIn?: boolean;
    anonymisedSharingDefault?: boolean;
    displayName?: string;
    consentVersion?: string;
  }) => Promise<void>;
}

/** Turns Supabase Auth error codes into plain English. */
export function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const map: Record<string, string> = {
    user_already_exists: 'An account already exists for that email. Try signing in instead.',
    email_exists: 'An account already exists for that email. Try signing in instead.',
    email_address_invalid: 'That email address does not look right.',
    validation_failed: 'That email address does not look right.',
    weak_password: 'Use a password of at least 8 characters.',
    invalid_credentials: 'Email or password is incorrect.',
    email_not_confirmed: 'Please confirm your email first: click the link we sent you, then sign in.',
    over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
    over_email_send_rate_limit: 'We have sent too many emails just now. Please wait a few minutes and try again.',
    email_provider_disabled: 'Email sign-up is not switched on for this site yet.',
    signup_disabled: 'New sign-ups are paused for the moment.',
    same_password: 'Choose a password different from your current one.',
    session_not_found: 'Your session has expired. Please sign in again.',
  };
  return map[code] || (err instanceof Error ? err.message : 'Something went wrong. Please try again.');
}

const AuthContext = createContext<AuthContextValue | null>(null);

const redirectTo = () => (typeof window !== 'undefined' ? window.location.origin : undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<DbUserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [signInPrompt, setSignInPrompt] = useState<{ open: boolean; reason?: string }>({ open: false });

  const syncProfile = useCallback(async (user: AuthUser | null) => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch<{ user: DbUserProfile }>('/api/me');
      setProfile(data.user);
      setAuthError(null);
    } catch (err) {
      console.error('Account sync error:', err);
      setAuthError(err instanceof Error ? err.message : 'Unable to sync account.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    enabledProviders().then((p) => setGoogleEnabled(p.google));

    let lastUid: string | null | undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
        setSignInPrompt({ open: true });
      }
      const next = toAuthUser(session?.user);
      setAuthUser(next);
      // Token refreshes fire this too; only reload the profile when the person changes.
      if (next?.uid !== lastUid) {
        lastUid = next?.uid ?? null;
        // Run outside the auth callback, as Supabase recommends.
        setTimeout(() => syncProfile(next), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [syncProfile]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo(), queryParams: { prompt: 'select_account' } },
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
  };

  const signUpWithEmail = async (email: string, password: string, displayName?: string) => {
    setAuthError(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: redirectTo(),
        data: displayName?.trim() ? { full_name: displayName.trim().slice(0, 120) } : undefined,
      },
    });
    if (error) throw error;
    // With email confirmation on, Supabase doesn't reveal whether the address is
    // already registered; an existing account comes back with no identities.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      throw Object.assign(new Error('exists'), { code: 'user_already_exists' });
    }
    return !data.session;
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() });
    if (error) throw error;
  };

  const setNewPassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    setPasswordRecovery(false);
  };

  const resendVerification = async () => {
    const email = authUser?.email;
    if (!email) return;
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo() } });
    if (error) throw error;
  };

  const deleteAccount = async () => {
    if (!authUser) return;
    await apiFetch<{ authDeleted?: boolean }>('/api/me', { method: 'DELETE' });
    // The server removed the sign-in account; clear this browser's copy.
    await supabase.auth.signOut({ scope: 'local' });
    setProfile(null);
  };

  const requestSignIn = (reason?: string) => setSignInPrompt({ open: true, reason });
  const closeSignIn = () => {
    setSignInPrompt({ open: false });
    setPasswordRecovery(false);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  const refreshProfile = async () => {
    await syncProfile(authUser);
  };

  const updatePreferences = async (prefs: {
    monthlyEmailOptIn?: boolean;
    anonymisedSharingDefault?: boolean;
    displayName?: string;
    consentVersion?: string;
  }) => {
    const data = await apiFetch<{ user: DbUserProfile }>('/api/me/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    });
    setProfile(data.user);
  };

  return (
    <AuthContext.Provider
      value={{
        authUser,
        profile,
        loading,
        authError,
        googleEnabled,
        passwordRecovery,
        signInWithGoogle,
        signUpWithEmail,
        signInWithEmail,
        resetPassword,
        setNewPassword,
        resendVerification,
        deleteAccount,
        requestSignIn,
        closeSignIn,
        signInPrompt,
        logout,
        refreshProfile,
        updatePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
