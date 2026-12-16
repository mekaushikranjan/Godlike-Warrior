'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { ApiError, apiFetch, getStoredToken, setStoredToken } from './api';
import { getFirebaseClient } from './firebase';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  role: string;
  permissions: string[];
  totpEnabled: boolean;
  totpVerified: boolean;
  college: any;
  unreadNotifications: any[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  campusAdminInterested: boolean;
  showCampusAdmin: boolean;
  setCampusAdminInterest: (accepted: boolean) => void;
  refreshUser: () => Promise<void>;
  setTokenAndRefresh: (token: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  campusAdminInterested: false,
  showCampusAdmin: false,
  setCampusAdminInterest: () => {},
  refreshUser: async () => {},
  setTokenAndRefresh: async () => {},
  logout: async () => {},
});

const USER_SNAPSHOT_KEY = 'gw_user_snapshot';

function interestStorageKey(userId: string) {
  return `gw_campus_admin_interest_${userId}`;
}

function saveUserSnapshot(u: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (u) localStorage.setItem(USER_SNAPSHOT_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_SNAPSHOT_KEY);
  } catch {
    // ignore storage quota errors
  }
}

function readUserSnapshot(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [campusAdminInterested, setCampusAdminInterested] = useState(false);

  const hydrateFromUser = useCallback((u: AuthUser) => {
    setUser(u);
    saveUserSnapshot(u);
    if (typeof window !== 'undefined' && u?.id) {
      const stored = localStorage.getItem(interestStorageKey(u.id)) === 'true';
      setCampusAdminInterested(stored);
    }
  }, []);

  const clearSessionState = useCallback(() => {
    setStoredToken(null);
    saveUserSnapshot(null);
    setUser(null);
    setCampusAdminInterested(false);
  }, []);

  const tryRestoreFromFirebase = useCallback(async (): Promise<boolean> => {
    try {
      const { auth } = await getFirebaseClient();
      await auth.authStateReady();
      const fbUser = auth.currentUser;
      if (!fbUser) return false;

      const isPasswordOnly = fbUser.providerData.every((p) => p.providerId === 'password');
      if (isPasswordOnly && !fbUser.emailVerified) return false;

      const idToken = await fbUser.getIdToken();
      const fbRes = await apiFetch<{
        token?: string;
        requiresTotp?: boolean;
        requiresEmailVerification?: boolean;
      }>('/auth/firebase', {
        method: 'POST',
        token: null,
        body: JSON.stringify({ idToken, silentRestore: true }),
      });

      if (!fbRes.token || fbRes.requiresTotp || fbRes.requiresEmailVerification) {
        return false;
      }

      setStoredToken(fbRes.token);
      const meRes = await apiFetch<{ user: AuthUser }>('/auth/me', { token: fbRes.token });
      hydrateFromUser(meRes.user);
      return true;
    } catch {
      return false;
    }
  }, [hydrateFromUser]);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      const restored = await tryRestoreFromFirebase();
      if (!restored) {
        clearSessionState();
      }
      setLoading(false);
      return;
    }

    // Immediately restore cached user snapshot on mount so sidebar/UI never flicker during refresh
    const snapshot = readUserSnapshot();
    if (snapshot) {
      setUser((prev) => prev ?? snapshot);
      if (typeof window !== 'undefined' && snapshot.id) {
        setCampusAdminInterested(localStorage.getItem(interestStorageKey(snapshot.id)) === 'true');
      }
    }

    try {
      const res = await apiFetch<{ user: AuthUser }>('/auth/me', { token });
      hydrateFromUser(res.user);
    } catch (err) {
      const isAuthRejected = err instanceof ApiError && (err.status === 401 || err.status === 403);
      if (isAuthRejected) {
        setStoredToken(null);
        const restored = await tryRestoreFromFirebase();
        if (!restored) {
          clearSessionState();
        }
      }
    } finally {
      setLoading(false);
    }
  }, [clearSessionState, hydrateFromUser, tryRestoreFromFirebase]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setCampusAdminInterest = (accepted: boolean) => {
    setCampusAdminInterested(accepted);
    if (typeof window !== 'undefined' && user?.id) {
      if (accepted) {
        localStorage.setItem(interestStorageKey(user.id), 'true');
      } else {
        localStorage.removeItem(interestStorageKey(user.id));
      }
    }
  };

  const setTokenAndRefresh = async (token: string) => {
    setStoredToken(token);
    await refreshUser();
  };

  const logout = async () => {
    clearSessionState();
    try {
      const { auth } = await getFirebaseClient();
      await signOut(auth);
    } catch {
      // ignore signOut errors
    }
    router.replace('/');
  };

  const showCampusAdmin = Boolean(
    user &&
      (user.role === 'COLLEGE_ADMIN' ||
        user.role === 'SUPER_ADMIN' ||
        Boolean(user.college) ||
        campusAdminInterested)
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        campusAdminInterested,
        showCampusAdmin,
        setCampusAdminInterest,
        refreshUser,
        setTokenAndRefresh,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
