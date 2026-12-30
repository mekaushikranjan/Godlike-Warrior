'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  Home,
  Trophy,
  HelpCircle,
  Sun,
  Moon,
  UserCircle2,
  Menu,
  LogOut,
  PanelLeftClose,
  X,
  LayoutDashboard,
  GraduationCap,
  Building2,
  Users,
  Scale,
  Gamepad2,
  Handshake,
  Megaphone,
  UserCog,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useSidebar } from './app-shell';
import { NotificationBell } from './notification-bell';

interface NavItem {
  href: string;
  label: string;
  fullLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/tournaments', label: 'Tournaments', icon: Trophy },
  { href: '/colleges', label: 'Colleges', icon: GraduationCap },
  { href: '/sponsors', label: 'Sponsors', icon: Handshake },
  { href: '/about', label: 'About', icon: HelpCircle },
];

const DASHBOARD_NAV_ITEM: NavItem = {
  href: '/dashboard',
  label: 'Dashboard',
  icon: LayoutDashboard,
};

const CAMPUS_ADMIN_NAV_ITEM: NavItem = {
  href: '/apply-campus-admin',
  label: 'Campus Admin',
  icon: Building2,
};

const SUPER_ADMIN_NAV_ITEMS: NavItem[] = [
  { href: '/super-admin', label: 'Home', fullLabel: 'Home', icon: Home },
  { href: '/super-admin/colleges', label: 'Colleges', fullLabel: 'Colleges & Docs', icon: GraduationCap },
  { href: '/super-admin/players', label: 'Players', fullLabel: 'Players & Teams', icon: Users },
  { href: '/super-admin/tournaments', label: 'Events', fullLabel: 'Tournaments', icon: Trophy },
  { href: '/super-admin/disputes', label: 'Disputes', fullLabel: 'Disputes & Four-Eyes', icon: Scale },
  { href: '/super-admin/games', label: 'Games', fullLabel: 'Games & Seasons', icon: Gamepad2 },
  { href: '/super-admin/sponsors', label: 'Sponsors', fullLabel: 'Sponsors', icon: Handshake },
  { href: '/super-admin/content', label: 'Broadcasts', fullLabel: 'Content & Broadcasts', icon: Megaphone },
  { href: '/super-admin/users', label: 'Users', fullLabel: 'Users & Staff', icon: UserCog },
  { href: '/super-admin/settings', label: 'Settings', fullLabel: 'Settings & Audit', icon: SlidersHorizontal },
];

export function Navbar() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const { user, loading, showCampusAdmin, logout } = useAuth();
  const { sidebarOpen, toggleSidebar } = useSidebar();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isSuperAdminRoute = pathname.startsWith('/super-admin');
  const isProtectedRoute =
    isSuperAdminRoute ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/apply-campus-admin');
  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || (loading && !user && isSuperAdminRoute);
  const authPendingOnProtected = loading && !user && isProtectedRoute;

  const isActive = (href: string) =>
    href === '/' || href === '/super-admin' ? pathname === href : pathname.startsWith(href);

  const navItems = isSuperAdmin
    ? SUPER_ADMIN_NAV_ITEMS
    : authPendingOnProtected
      ? []
      : user
        ? [
            ...PUBLIC_NAV_ITEMS,
            DASHBOARD_NAV_ITEM,
            ...(showCampusAdmin ? [CAMPUS_ADMIN_NAV_ITEM] : []),
          ]
        : PUBLIC_NAV_ITEMS;

  return (
    <>
      {/* Floating Triple-Line Button to Open Desktop Sidebar when Closed */}
      {!sidebarOpen && (
        <button
          onClick={toggleSidebar}
          aria-label="Open sidebar"
          title="Open sidebar"
          className="fixed left-4 top-4 z-50 hidden h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-900 shadow-lg transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-black dark:text-white dark:hover:bg-neutral-900 md:flex cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
      )}

      {/* Desktop Fixed Left Icon Rail (Fixed Top Logo + Scrollable Middle Nav + Fixed Bottom Actions) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 hidden w-[104px] flex-col overflow-visible border-r border-neutral-200 bg-white transition-transform duration-200 dark:border-neutral-800 dark:bg-black md:flex ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Fixed Top Logo */}
        <Link
          href={isSuperAdmin ? '/super-admin' : '/'}
          className="flex h-22 shrink-0 items-center justify-center border-b border-neutral-200 bg-black p-2 dark:border-neutral-800"
          title="Godlike Warriors"
        >
          <img
            src="/images/logo.jpg"
            alt="Godlike Warriors Logo"
            className="h-16 w-16 object-contain" decoding="async"
          />
        </Link>

        {/* Scrollable Middle Navigation */}
        <nav className="flex flex-1 min-h-0 flex-col gap-1 overflow-y-auto py-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.fullLabel || item.label}
                className={`group mx-2 flex shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-3 text-center text-[11px] font-semibold tracking-tight transition-colors ${
                  active
                    ? 'bg-amber-500/10 text-amber-700 dark:bg-[#c6a15b]/15 dark:text-[#f3d383]'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-6 w-6 shrink-0 stroke-[1.8]" />
                <span className="leading-tight">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Fixed Bottom Controls (Close, Alerts, Profile Hover Menu) */}
        <div className="flex shrink-0 flex-col bg-white dark:bg-black">
          <button
            onClick={toggleSidebar}
            className="flex flex-col items-center justify-center gap-1.5 border-t border-neutral-200 py-3 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
            aria-label="Close sidebar"
            title="Close sidebar"
          >
            <PanelLeftClose className="h-6 w-6 stroke-[1.8]" />
            <span>Close</span>
          </button>

          {(user || authPendingOnProtected) && !authPendingOnProtected && (
            <NotificationBell variant="sidebar" />
          )}

          {/* Profile Icon with Hover Popover (Profile, Theme Toggle, Logout / Login) */}
          <div className="group/profile relative border-t border-neutral-200 dark:border-neutral-800">
            {user || authPendingOnProtected ? (
              <Link
                href={!isSuperAdmin && !authPendingOnProtected ? '/profile' : '#'}
                onClick={(e) => {
                  if (isSuperAdmin || authPendingOnProtected) e.preventDefault();
                }}
                className={`flex w-full flex-col items-center justify-center gap-1.5 py-3.5 text-[11px] font-semibold transition-colors ${
                  isActive('/profile')
                    ? 'bg-amber-500/10 text-amber-700 dark:bg-[#c6a15b]/15 dark:text-[#f3d383]'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white'
                }`}
                aria-label="Profile menu"
              >
                <UserCircle2 className="h-6 w-6 stroke-[1.8]" />
                <span>Profile</span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="flex w-full flex-col items-center justify-center gap-1.5 py-3.5 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white"
                aria-label="Profile and login menu"
              >
                <UserCircle2 className="h-6 w-6 stroke-[1.8]" />
                <span>Profile</span>
              </Link>
            )}

            {/* Hover Popover Card */}
            <div className="pointer-events-none absolute bottom-1 left-full z-50 pl-2 opacity-0 transition-all duration-150 group-hover/profile:pointer-events-auto group-hover/profile:opacity-100 group-focus-within/profile:pointer-events-auto group-focus-within/profile:opacity-100">
              <div className="w-52 rounded-xl border border-neutral-200 bg-white p-2 shadow-2xl dark:border-neutral-800 dark:bg-neutral-950">
                {user && (
                  <div className="mb-1.5 border-b border-neutral-200 px-2.5 py-2 dark:border-neutral-800">
                    <p className="truncate text-xs font-bold text-neutral-900 dark:text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#c6a15b]">
                      {user.role.replace(/_/g, ' ')}
                    </p>
                  </div>
                )}

                {user && !isSuperAdmin && !authPendingOnProtected && (
                  <Link
                    href="/profile"
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white"
                  >
                    <UserCircle2 className="h-4 w-4 text-[#c6a15b]" />
                    <span>View Profile</span>
                  </Link>
                )}

                <button
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
                  aria-label="Toggle theme"
                >
                  <span className="flex items-center gap-2.5">
                    <Sun className="hidden h-4 w-4 text-[#c6a15b] dark:block" />
                    <Moon className="block h-4 w-4 text-[#c6a15b] dark:hidden" />
                    <span>Theme</span>
                  </span>
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
                    <span className="hidden dark:inline">Dark</span>
                    <span className="inline dark:hidden">Light</span>
                  </span>
                </button>

                {user || authPendingOnProtected ? (
                  <button
                    onClick={logout}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="mt-1 flex w-full items-center gap-2.5 rounded-lg bg-[#c6a15b] px-2.5 py-2 text-xs font-bold text-black transition hover:bg-[#d4b06a]"
                  >
                    <UserCircle2 className="h-4 w-4" />
                    <span>Sign In</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar with Triple-Line Open Toggle */}
      <header className="sticky top-0 z-50 flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-black md:hidden">
        <div className="flex items-center gap-2.5">
          {!mobileOpen && (
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-neutral-200 p-2 text-neutral-700 dark:border-neutral-800 dark:text-white cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <Link
            href={isSuperAdmin ? '/super-admin' : '/'}
            className="flex items-center gap-2 font-display text-xl font-black italic tracking-tight text-neutral-950 dark:text-white"
          >
            <img
              src="/images/logo.jpg"
              alt="Godlike Warriors Logo"
              className="h-9 w-9 rounded-md bg-black object-contain" decoding="async"
            />
            <span>
              GODLIKE <span className="text-[#c6a15b]">WARRIORS</span>
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1">
          <NotificationBell variant="mobile" />
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="rounded-lg p-2 text-neutral-700 dark:text-white cursor-pointer"
            aria-label="Toggle theme"
          >
            <Sun className="hidden h-4 w-4 dark:block" />
            <Moon className="block h-4 w-4 dark:hidden" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Out Sidebar Drawer (Fixed Top Header + Scrollable Middle + Fixed Footer) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-full w-64 flex-col overflow-hidden border-r border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-black">
            <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <Link
                href={isSuperAdmin ? '/super-admin' : '/'}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 font-display text-lg font-black italic"
              >
                <img
                  src="/images/logo.jpg"
                  alt="Godlike Warriors Logo"
                  className="h-8 w-8 rounded bg-black object-contain" decoding="async"
                />
                <span>
                  GODLIKE <span className="text-[#c6a15b]">WARRIORS</span>
                </span>
              </Link>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close sidebar"
                className="rounded-lg border border-neutral-200 p-1.5 text-neutral-700 dark:border-neutral-800 dark:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 min-h-0 flex-col gap-1 overflow-y-auto py-3 text-sm font-medium text-neutral-800 dark:text-white">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-neutral-100 dark:hover:bg-neutral-900 ${
                    isActive(item.href)
                      ? 'bg-amber-500/10 text-amber-700 dark:bg-[#c6a15b]/15 dark:text-[#f3d383]'
                      : ''
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span>{item.fullLabel || item.label}</span>
                </Link>
              ))}
            </div>

            <div className="shrink-0 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              {user ? (
                <div className="flex flex-col gap-2">
                  {!isSuperAdmin && (
                    <Link
                      href="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-neutral-100 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white"
                    >
                      <UserCircle2 className="h-4 w-4 text-[#c6a15b]" />
                      Profile ({user.name})
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      logout();
                    }}
                    className="flex items-center justify-center gap-2 rounded-lg border border-neutral-800 bg-black py-2.5 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-lg bg-black py-3 text-xs font-bold uppercase tracking-wider text-white border border-neutral-800"
                >
                  <UserCircle2 className="h-4 w-4" />
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
