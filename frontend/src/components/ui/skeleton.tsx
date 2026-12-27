import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-neutral-200/80 dark:bg-neutral-800/80 ${className}`}
    />
  );
}

export function PageHeroSkeleton() {
  return (
    <div className="border-b border-neutral-200 bg-neutral-950 px-6 py-14 dark:border-neutral-800">
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton className="h-4 w-40 bg-neutral-800" />
        <Skeleton className="h-10 w-80 max-w-full bg-neutral-800" />
        <Skeleton className="h-4 w-96 max-w-full bg-neutral-800" />
      </div>
    </div>
  );
}

export function CardGridSkeleton({
  cards = 6,
  cols = 'sm:grid-cols-2 lg:grid-cols-3',
  withHero = true,
}: {
  cards?: number;
  cols?: string;
  withHero?: boolean;
}) {
  return (
    <div className="pb-16">
      {withHero && <PageHeroSkeleton />}
      <div className="mx-auto mt-8 max-w-6xl space-y-6 px-4">
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-10 w-44" />
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className={`grid gap-5 ${cols}`}>
          {Array.from({ length: cards }).map((_, i) => (
            <div
              key={i}
              className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black"
            >
              <Skeleton className="h-36 w-full rounded-xl" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex items-center justify-between pt-2">
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="pb-16">
      <PageHeroSkeleton />
      <div className="mx-auto mt-8 max-w-6xl space-y-6 px-4">
        <div className="flex flex-wrap gap-2 rounded-2xl border border-neutral-200 bg-white p-2 dark:border-neutral-800 dark:bg-black">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-black lg:col-span-2">
            <Skeleton className="h-6 w-48" />
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
          <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-black">
            <Skeleton className="h-6 w-40" />
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="pb-16">
      <PageHeroSkeleton />
      <div className="mx-auto mt-8 max-w-6xl space-y-6 px-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-black sm:p-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-11 w-44" />
      </div>
    </div>
  );
}
