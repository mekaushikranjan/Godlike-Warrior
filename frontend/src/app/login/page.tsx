'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  type User as FirebaseUser,
} from 'firebase/auth';
import { apiFetch } from '@/lib/api';
import { getFirebaseClient } from '@/lib/firebase';
import { useAuth } from '@/lib/auth-context';
import { AuthShell, GoogleMark } from '@/components/auth-shell';

export default function LoginPage() {
  const router = useRouter();
  const { setTokenAndRefresh } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [pendingIdToken, setPendingIdToken] = useState<string | null>(null);
  const [unverifiedUser, setUnverifiedUser] = useState<FirebaseUser | null>(null);
  const [recoverMode, setRecoverMode] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function syncFirebaseTokenToDb(idToken: string, totp?: string) {
    const res = await apiFetch<any>('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        ...(totp ? { totpCode: totp } : {}),
      }),
    });
    if (res.requiresEmailVerification) {
      setError(res.message || 'Please verify your email address before signing in.');
      return false;
    }
    if (res.requiresTotp) {
      setPendingIdToken(idToken);
      setNeedsTotp(true);
      setInfo(res.message);
      return false;
    }
    await setTokenAndRefresh(res.token);
    router.push(res.user?.role === 'SUPER_ADMIN' ? '/super-admin' : '/dashboard');
    return true;
  }

  async function handleGoogleLogin() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { auth, googleProvider } = await getFirebaseClient();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await syncFirebaseTokenToDb(idToken);
    } catch (err: any) {
      setError(err?.message || 'Google login failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (needsTotp && pendingIdToken) {
        await syncFirebaseTokenToDb(pendingIdToken, totpCode);
        return;
      }

      const { auth } = await getFirebaseClient();
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (!cred.user.emailVerified) {
          setUnverifiedUser(cred.user);
          setError('Email not verified yet. Check your inbox or spam folder, or resend the verification email below.');
          return;
        }
        setUnverifiedUser(null);
        const idToken = await cred.user.getIdToken(true);
        await syncFirebaseTokenToDb(idToken, totpCode || undefined);
      } catch (fbErr: any) {
        // Fallback for backend-only seeded admin accounts if not yet in Firebase
        if (
          fbErr?.code === 'auth/invalid-credential' ||
          fbErr?.code === 'auth/user-not-found'
        ) {
          const res = await apiFetch<any>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              identifier: email,
              password,
              ...(totpCode ? { totpCode } : {}),
            }),
          });
          if (res.requiresTotp) {
            setNeedsTotp(true);
            setInfo(res.message);
            return;
          }
          await setTokenAndRefresh(res.token);
          router.push(res.user?.role === 'SUPER_ADMIN' ? '/super-admin' : '/dashboard');
          return;
        }
        throw fbErr;
      }
    } catch (err: any) {
      setError(err?.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (!unverifiedUser) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      try {
        await sendEmailVerification(unverifiedUser, {
          url: `${window.location.origin}/login`,
        });
      } catch (err: any) {
        if (
          err?.code === 'auth/unauthorized-continue-uri' ||
          err?.code === 'auth/invalid-continue-uri'
        ) {
          await sendEmailVerification(unverifiedUser);
        } else {
          throw err;
        }
      }
      setInfo(`Verification email sent to ${unverifiedUser.email}. Check your inbox and spam folder.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to resend verification email.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRecover(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { auth } = await getFirebaseClient();
      await sendPasswordResetEmail(auth, recoverEmail);
      setInfo('Password recovery email sent! Check your inbox.');
    } catch (err: any) {
      setError(err?.message || 'Unable to send recovery email.');
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = email.trim().length > 0 && password.length >= 6;

  return (
    <AuthShell>
      <div className="space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight">
            {recoverMode ? 'Recover Password' : 'Login'}
          </h1>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">
            {recoverMode
              ? 'Enter your email address to receive a password reset link.'
              : 'You can login quickly using our Google single sign-on.'}
          </p>
        </div>

        {error && (
          <div className="space-y-2 rounded-lg border border-rose-500/40 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-black dark:text-rose-300">
            <div>{error}</div>
            {unverifiedUser && (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={loading}
                className="font-bold underline hover:opacity-80 cursor-pointer"
              >
                Resend Verification Email
              </button>
            )}
          </div>
        )}
        {info && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-black dark:text-amber-300">
            {info}
          </div>
        )}

        {!recoverMode ? (
          <>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              aria-label="Continue with Google"
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-neutral-950 px-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:border dark:border-neutral-700 dark:bg-black dark:hover:bg-neutral-900 cursor-pointer"
            >
              <GoogleMark />
              <span>Continue with Google</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
              <span className="mx-3 shrink text-xs text-neutral-500 dark:text-neutral-400">
                or continue with
              </span>
              <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
            </div>

            <form onSubmit={handleLogin} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3.5 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:caret-white dark:placeholder:text-neutral-400 dark:focus:border-[#c6a15b] dark:focus:bg-neutral-950"
              />

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3.5 py-3 pr-10 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:caret-white dark:placeholder:text-neutral-400 dark:focus:border-[#c6a15b] dark:focus:bg-neutral-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-800 dark:text-neutral-300 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {needsTotp && (
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="6-digit 2FA TOTP code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3.5 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                />
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setRecoverMode(true);
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-xs font-medium text-neutral-600 underline hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading || !canSubmit}
                className={`w-full rounded-lg py-3 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  canSubmit
                    ? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-[#c6a15b] dark:text-black dark:hover:bg-[#d4af69]'
                    : 'bg-neutral-200 text-neutral-500 dark:border dark:border-neutral-800 dark:bg-black dark:text-neutral-400'
                }`}
              >
                {loading ? 'Signing in...' : 'LOGIN'}
              </button>

              <Link
                href="/signup"
                className="flex w-full items-center justify-center rounded-lg bg-neutral-100 py-3 text-xs font-bold uppercase tracking-wider text-neutral-900 transition hover:bg-neutral-200 dark:border dark:border-neutral-800 dark:bg-black dark:text-white dark:hover:bg-neutral-900"
              >
                CREATE A FREE GODLIKE WARRIORS ACCOUNT
              </Link>
            </form>

            <p className="text-center text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              By continuing, you agree to our{' '}
              <Link href="/about" className="underline hover:text-neutral-900 dark:hover:text-white">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="/about" className="underline hover:text-neutral-900 dark:hover:text-white">
                Privacy Policy
              </Link>
              .
            </p>
          </>
        ) : (
          <form onSubmit={handleRecover} className="space-y-3">
            <input
              type="email"
              required
              placeholder="Your email address"
              value={recoverEmail}
              onChange={(e) => setRecoverEmail(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3.5 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:caret-white dark:focus:border-[#c6a15b] dark:focus:bg-neutral-950"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-neutral-950 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 dark:bg-[#c6a15b] dark:text-black cursor-pointer"
            >
              {loading ? 'Sending...' : 'SEND RECOVERY EMAIL'}
            </button>
            <button
              type="button"
              onClick={() => setRecoverMode(false)}
              className="w-full rounded-lg bg-neutral-100 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-800 dark:border dark:border-neutral-800 dark:bg-black dark:text-white cursor-pointer"
            >
              Back to Login
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
