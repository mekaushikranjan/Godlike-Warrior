'use client';

import React, { createContext, useContext, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Footer } from '@/components/footer';
import { GsapUserEffects } from '@/components/gsap-user-effects';

interface SidebarContextValue {
  sidebarOpen: boolean;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  sidebarOpen: true,
  setSidebarOpen: () => {},
  toggleSidebar: () => {},
});

export function useSidebar() {
  return useContext(SidebarContext);
}

const AUTH_ROUTES = ['/login', '/signup', '/register'];

export function AppShell({
  navbar,
  children,
}: {
  navbar: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggleSidebar = () => setSidebarOpen((prev) => !prev);
  const isAuthPage = AUTH_ROUTES.some((route) => pathname.startsWith(route));
  const isSuperAdmin = pathname.startsWith('/super-admin');

  return (
    <SidebarContext.Provider value={{ sidebarOpen, setSidebarOpen, toggleSidebar }}>
      {!isSuperAdmin && <GsapUserEffects />}
      {isAuthPage ? (
        children
      ) : (
        <>
          {navbar}
          <main
            className={`flex min-h-screen flex-col transition-all duration-200 ${
              sidebarOpen ? 'md:pl-[104px]' : 'md:pl-0'
            }`}
          >
            <div className="flex-1">{children}</div>
            <Footer />
          </main>
        </>
      )}
    </SidebarContext.Provider>
  );
}
