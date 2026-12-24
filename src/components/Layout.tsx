import React, { useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckSquare,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AdminPage } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { ThemeMode, useTheme } from '../context/ThemeContext';
import { formatDateShort, getIstDateString } from '../lib/utils';

const NAV_ITEMS: { id: AdminPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
  { id: 'schedule', label: 'Schedule Manager', icon: CalendarClock },
  { id: 'attendance', label: 'Attendance', icon: CheckSquare },
  { id: 'fees', label: 'Fee Ledger', icon: Wallet },
  { id: 'parents', label: 'Parents & Students', icon: Users },
  { id: 'tests', label: 'Tests & Results', icon: Trophy },
  { id: 'notices', label: 'Notices', icon: Megaphone },
  { id: 'notes', label: 'Study Notes', icon: FileText },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings & Backups', icon: Settings },
];

const SIDEBAR_KEY = 'atc_dashboard_sidebar_collapsed';

export const Layout: React.FC<{
  activePage: AdminPage;
  onNavigate: (page: AdminPage) => void;
  children: React.ReactNode;
}> = ({ activePage, onNavigate, children }) => {
  const { profile, unreadCount, signOut } = useAuth();
  const { themeMode, setThemeMode } = useTheme();

  // Desktop collapse state (icon rail vs full)
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Mobile/tablet slide-over drawer state
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const currentMeta = NAV_ITEMS.find((i) => i.id === activePage) ?? NAV_ITEMS[0];

  const handleSelectNav = (page: AdminPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const nextThemeMode = (): ThemeMode => {
    if (themeMode === 'light') return 'dark';
    if (themeMode === 'dark') return 'system';
    return 'light';
  };

  const renderSidebarContent = (isCompact: boolean, isMobileDrawer: boolean) => (
    <>
      {/* Brand header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-[var(--border-color)] ${
          isCompact ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className={`flex items-center ${isCompact ? '' : 'gap-3 min-w-0'}`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-1 shadow-sm">
            <img src={`${import.meta.env.BASE_URL}logo.png`} alt="ATC Logo" className="h-full w-full object-contain" />
          </div>
          {!isCompact ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-black tracking-tight">ATC Dashboard</p>
              <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                Aravind Tuition Center
              </p>
            </div>
          ) : null}
        </div>
        {isMobileDrawer ? (
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-main)]"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      {/* Nav links */}
      <nav className={`flex-1 space-y-1 overflow-y-auto py-4 ${isCompact ? 'px-2' : 'px-3'}`}>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectNav(item.id)}
              title={isCompact ? item.label : undefined}
              className={`relative flex w-full items-center rounded-xl text-sm font-semibold transition-all ${
                isCompact ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5'
              } ${
                active
                  ? 'bg-[#F0EEFC] text-[#5E4ED8] dark:bg-[#2E2A4A] dark:text-[#A99BF9]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-main)]'
              }`}
            >
              <span className={`flex items-center ${isCompact ? '' : 'gap-3 min-w-0'}`}>
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!isCompact ? <span className="truncate">{item.label}</span> : null}
              </span>
              {item.id === 'notifications' && unreadCount > 0 ? (
                isCompact ? (
                  <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[#FFAEC6]" />
                ) : (
                  <span className="rounded-full bg-[#FFAEC6] px-2 py-0.5 text-[10px] font-extrabold text-[#15161E]">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Bottom theme switcher & admin card */}
      <div className={`border-t border-[var(--border-color)] space-y-2.5 ${isCompact ? 'p-2' : 'p-3'}`}>
        {isCompact ? (
          <button
            onClick={() => setThemeMode(nextThemeMode())}
            title={`Theme: ${themeMode} (click to switch)`}
            className="flex w-full items-center justify-center rounded-xl bg-[var(--bg-surface-alt)] p-2.5 text-[var(--text-secondary)] hover:text-[#5E4ED8] dark:hover:text-[#A99BF9] transition"
          >
            {themeMode === 'light' ? (
              <Sun className="h-4 w-4" />
            ) : themeMode === 'dark' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
          </button>
        ) : (
          <div className="flex items-center justify-between rounded-xl bg-[var(--bg-surface-alt)] p-1">
            {(
              [
                ['light', Sun, 'Light'],
                ['dark', Moon, 'Dark'],
                ['system', Monitor, 'Auto'],
              ] as const
            ).map(([mode, Icon, label]) => {
              const active = themeMode === mode;
              return (
                <button
                  key={mode}
                  onClick={() => setThemeMode(mode)}
                  title={label}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[#5E4ED8] shadow-sm dark:text-[#A99BF9]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {isCompact ? (
          <div className="flex flex-col items-center gap-2">
            <div
              title={profile?.name ?? 'ATC Admin'}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FCD574] text-xs font-black text-[#15161E]"
            >
              {(profile?.name ?? 'A').charAt(0).toUpperCase()}
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="flex w-full items-center justify-center rounded-xl bg-[var(--bg-surface-alt)] p-2 text-[var(--text-muted)] hover:bg-[#FFEBF1] hover:text-[#B5335E] dark:hover:bg-[#3A232B] dark:hover:text-[#FFAEC6] transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl bg-[var(--bg-surface-alt)] px-3 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FCD574] text-xs font-black text-[#15161E]">
              {(profile?.name ?? 'A').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold">{profile?.name ?? 'ATC Admin'}</p>
              <p className="truncate text-[10px] text-[var(--text-muted)]">Administrator</p>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[#FFEBF1] hover:text-[#B5335E] dark:hover:bg-[#3A232B] dark:hover:text-[#FFAEC6] transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-main)]">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col border-r border-[var(--border-color)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(collapsed, false)}
      </aside>

      {/* Mobile / Tablet slide-over drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-200 ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarContent(false, true)}
        </aside>
      </div>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-4 sm:px-5 lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile drawer toggle */}
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:border-[#8E7CF0] transition"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop collapse toggle */}
            <button
              onClick={toggleCollapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:border-[#8E7CF0] hover:text-[var(--text-main)] transition"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-extrabold tracking-tight">
                {currentMeta.label}
              </h1>
              <p className="truncate text-[11px] sm:text-xs text-[var(--text-muted)]">
                IST Today · {formatDateShort(getIstDateString())}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7E0B4] bg-[#EAF6E9] px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold text-[#2E7330] dark:border-[#3C5C3D] dark:bg-[#203122] dark:text-[#8AC985]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
              <span className="hidden sm:inline">Live Sync</span>
              <span className="sm:hidden">Live</span>
            </span>
            <button
              onClick={() => handleSelectNav('notifications')}
              aria-label="Notifications"
              className="relative rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] p-2 text-[var(--text-secondary)] hover:border-[#8E7CF0] transition"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FFAEC6] px-1 text-[10px] font-extrabold text-[#15161E]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : null}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 lg:p-7">
          {children}
        </main>
      </div>
    </div>
  );
};
