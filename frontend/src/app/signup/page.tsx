'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithPopup,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { apiFetch } from '@/lib/api';
import { getFirebaseClient } from '@/lib/firebase';
import { useAuth } from '@/lib/auth-context';
import { AuthShell, GoogleMark } from '@/components/auth-shell';

async function sendVerificationEmailSafe(fbUser: FirebaseUser) {
  try {
    await sendEmailVerification(fbUser, {
      url: `${window.location.origin}/login`,
    });
  } catch (err: any) {
    // Fallback if continue URL domain is not in Firebase authorized domains
    if (err?.code === 'auth/unauthorized-continue-uri' || err?.code === 'auth/invalid-continue-uri') {
      await sendEmailVerification(fbUser);
      return;
    }
    throw err;
  }
}

export default function SignupPage() {
  const router = useRouter();
  const { setTokenAndRefresh } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingUser, setPendingUser] = useState<FirebaseUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function syncFirebaseSignupToDb(idToken: string, displayName?: string) {
    const res = await apiFetch<{
      token?: string;
      requiresEmailVerification?: boolean;
      message?: string;
    }>('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        ...(displayName ? { name: displayName } : {}),
      }),
    });
    if (res.requiresEmailVerification || !res.token) {
      return false;
    }
    await setTokenAndRefresh(res.token);
    router.push('/dashboard');
    return true;
  }

  async function handleGoogleSignup() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { auth, googleProvider } = await getFirebaseClient();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await syncFirebaseSignupToDb(idToken, cred.user.displayName || undefined);
    } catch (err: any) {
      setError(err?.message || 'Google sign up failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { auth } = await getFirebaseClient();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      await sendVerificationEmailSafe(cred.user);
      const idToken = await cred.user.getIdToken(true);
      await syncFirebaseSignupToDb(idToken, name.trim());
      setPendingUser(cred.user);
      setInfo(`Verification email sent to ${cred.user.email}. Please check your inbox and spam folder.`);
    } catch (err: any) {
      setError(err?.message || 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (!pendingUser) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await sendVerificationEmailSafe(pendingUser);
      setInfo(`Verification email re-sent to ${pendingUser.email}. Check your inbox and spam folder.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to resend verification email.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckVerified() {
    if (!pendingUser) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await pendingUser.reload();
      if (!pendingUser.emailVerified) {
        setError('Your email is not verified yet. Open the Firebase verification link in your inbox first.');
        return;
      }
      const idToken = await pendingUser.getIdToken(true);
      await syncFirebaseSignupToDb(idToken, name.trim() || pendingUser.displayName || undefined);
    } catch (err: any) {
      setError(err?.message || 'Unable to check verification status.');
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = name.trim().length >= 2 && email.includes('@') && password.length >= 6;

  return (
    <AuthShell>
      {pendingUser ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#c6a15b]/15 text-[#c6a15b]">
            <MailCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight">Verify Your Email</h1>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              We sent a verification link to{' '}
              <span className="font-semibold text-neutral-950 dark:text-white">
                {pendingUser.email}
              </span>
              . Click the link in your email to activate your account.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-black dark:text-rose-300">
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-black dark:text-emerald-300">
              {info}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={loading}
              className="w-full rounded-lg bg-neutral-950 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-[#c6a15b] dark:text-black dark:hover:bg-[#d4af69] cursor-pointer"
            >
              {loading ? 'Checking...' : "I'VE VERIFIED — CONTINUE"}
            </button>

            <button
              type="button"
              onClick={handleResendVerification}
              disabled={loading}
              className="w-full rounded-lg bg-neutral-100 py-3 text-xs font-bold uppercase tracking-wider text-neutral-900 transition hover:bg-neutral-200 disabled:opacity-50 dark:border dark:border-neutral-800 dark:bg-black dark:text-white dark:hover:bg-neutral-900 cursor-pointer"
            >
              RESEND VERIFICATION EMAIL
            </button>

            <Link
              href="/login"
              className="block pt-1 text-xs font-semibold text-neutral-600 underline hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
            >
              Go to Login
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight">Create Account</h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Sign up quickly with Google or create a free Godlike Warriors account.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-black dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignup}
            disabled={loading}
            aria-label="Sign up with Google"
            className="flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-neutral-950 px-4 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:border dark:border-neutral-700 dark:bg-black dark:hover:bg-neutral-900 cursor-pointer"
          >
            <GoogleMark />
            <span>Sign up with Google</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
            <span className="mx-3 shrink text-xs text-neutral-500 dark:text-neutral-400">
              or sign up with email
            </span>
            <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
          </div>

          <form onSubmit={handleSignup} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3.5 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:caret-white dark:placeholder:text-neutral-400 dark:focus:border-[#c6a15b] dark:focus:bg-neutral-950"
            />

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
                minLength={6}
                placeholder="Create password (min 6 characters)"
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

            <button
              type="submit"
              disabled={loading || !canSubmit}
              className={`w-full rounded-lg py-3 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                canSubmit
                  ? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-[#c6a15b] dark:text-black dark:hover:bg-[#d4af69]'
                  : 'bg-neutral-200 text-neutral-500 dark:border dark:border-neutral-800 dark:bg-black dark:text-neutral-400'
              }`}
            >
              {loading ? 'Creating account...' : 'CREATE FREE ACCOUNT'}
            </button>

            <Link
              href="/login"
              className="flex w-full items-center justify-center rounded-lg bg-neutral-100 py-3 text-xs font-bold uppercase tracking-wider text-neutral-900 transition hover:bg-neutral-200 dark:border dark:border-neutral-800 dark:bg-black dark:text-white dark:hover:bg-neutral-900"
            >
              ALREADY HAVE AN ACCOUNT? LOGIN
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
        </div>
      )}
    </AuthShell>
  );
}
