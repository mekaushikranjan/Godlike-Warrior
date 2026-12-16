import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-neutral-200 bg-white p-5 text-neutral-950 shadow-sm dark:border-neutral-800 dark:bg-black dark:text-white',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const variants = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50',
    secondary:
      'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 dark:border dark:border-neutral-700 dark:bg-black dark:text-white dark:hover:bg-neutral-900',
    outline:
      'border border-neutral-300 bg-transparent text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-black dark:text-white dark:hover:bg-neutral-900',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50',
    ghost: 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-900',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors cursor-pointer disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-amber-500 focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:placeholder:text-neutral-400',
        props.className
      )}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-amber-500 focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:placeholder:text-neutral-400',
        props.className
      )}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-amber-500 focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white',
        props.className
      )}
    />
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'gold';
}) {
  const tones = {
    neutral:
      'border border-neutral-200 bg-neutral-100 text-neutral-800 dark:border-neutral-700 dark:bg-black dark:text-neutral-100',
    success:
      'border border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-black dark:text-emerald-300',
    warning:
      'border border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-600 dark:bg-black dark:text-amber-300',
    danger:
      'border border-rose-200 bg-rose-100 text-rose-800 dark:border-rose-700 dark:bg-black dark:text-rose-300',
    info:
      'border border-indigo-200 bg-indigo-100 text-indigo-800 dark:border-indigo-700 dark:bg-black dark:text-indigo-300',
    gold:
      'border border-[#c6a15b]/40 bg-[#c6a15b]/15 text-amber-900 dark:border-[#c6a15b]/50 dark:bg-black dark:text-[#f3d383]',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone])}>
      {children}
    </span>
  );
}

export function statusTone(status: string): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  if (['APPROVED', 'VERIFIED', 'PUBLISHED', 'ACTIVE', 'RESOLVED', 'QUALIFIED_ACCEPTED', 'LOCKED'].includes(status)) {
    return 'success';
  }
  if (['SUBMITTED', 'UNDER_REVIEW', 'PENDING', 'IN_PROGRESS', 'REGISTRATION_OPEN', 'QUALIFIED_OFFERED', 'PENDING_SECOND_ADMIN'].includes(status)) {
    return 'info';
  }
  if (['NEEDS_INFORMATION', 'RENEWAL_DUE', 'WAITLISTED', 'PLANNING', 'CONFIRMED'].includes(status)) {
    return 'warning';
  }
  if (['REJECTED', 'SUSPENDED', 'DISPUTED', 'CANCELLED', 'WITHDRAWN', 'QUALIFIED_DECLINED'].includes(status)) {
    return 'danger';
  }
  return 'neutral';
}
