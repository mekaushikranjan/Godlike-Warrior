'use client';

import React, { useState } from 'react';
import { Plus, Minus } from 'lucide-react';

export interface FaqItem {
  id: string;
  title: string;
  body: string;
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  return (
    <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id} className="py-4">
            <button
              type="button"
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
              aria-expanded={isOpen}
            >
              <span className="text-sm font-bold text-neutral-950 dark:text-white sm:text-base">
                {item.title}
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-neutral-700 dark:border-neutral-700 dark:text-neutral-200">
                {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              </span>
            </button>
            {isOpen && (
              <p className="mt-3 pr-8 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                {item.body}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
