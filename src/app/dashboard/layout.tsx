"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  HiOutlineHome,
  HiOutlineClipboardCheck,
  HiOutlineCalendar,
  HiOutlineBell,
  HiOutlineLogout,
  HiOutlineMoon,
  HiOutlineSun,
  HiOutlineMenu,
  HiOutlineX,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
} from "react-icons/hi";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { setUser, clearUser } from "@/store/modules/auth/slice";
import { toggleTheme } from "@/store/modules/theme/slice";
import { checkSession, logoutUser } from "@/lib/actions/auth/actions";
import { signOutClient } from "@/lib/firebase-client";

const SIDEBAR_KEY = "candidate_sidebar_collapsed";

const navItems = [
  { href: "/dashboard", label: "Home", icon: HiOutlineHome },
  {
    href: "/dashboard/interviews",
    label: "Interviews",
    icon: HiOutlineClipboardCheck,
  },
  { href: "/dashboard/calendar", label: "Calendar", icon: HiOutlineCalendar },
  {
    href: "/dashboard/notifications",
    label: "Notifications",
    icon: HiOutlineBell,
  },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Restore collapsed state from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_KEY);
      if (saved === "true") setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  useEffect(() => {
    (async () => {
      const res = await checkSession();
      if (res.success && res.data) {
        dispatch(
          setUser({
            uid: res.data.uid,
            email: res.data.email,
            displayName: res.data.displayName,
          }),
        );
      } else {
        router.replace("/login");
        return;
      }
      setSessionLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    await signOutClient();
    await logoutUser();
    dispatch(clearUser());
    router.replace("/login");
  };

  if (!sessionLoaded) {
    return (
      <div className="flex items-center justify-center h-screen bg-[var(--color-bg)]">
        <svg
          className="animate-spin h-8 w-8 text-[var(--color-primary)]"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      </div>
    );
  }

  // ── Shared sidebar content (desktop + mobile drawer) ──────────────────────
  const sidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className={`p-4 border-b border-[var(--color-border)] ${collapsed && !isMobile ? "" : ""}`}
      >
        {/* Mobile close row */}
        {isMobile && (
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-[var(--color-text)]">
              Menu
            </span>
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition"
            >
              <HiOutlineX className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Back link */}
        <Link
          href="/hub"
          className={`flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-3 ${collapsed && !isMobile ? "justify-center" : ""}`}
          title="Back to Hub"
        >
          <HiOutlineChevronLeft className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Back to Hub</span>}
        </Link>

        {/* Logo / brand */}
        <div
          className={`flex items-center gap-3 ${collapsed && !isMobile ? "justify-center" : ""}`}
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0">
            <span className="text-sm font-bold text-white">IP</span>
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="font-semibold text-[var(--color-text)] truncate leading-tight">
                IntelliProctor
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Candidate Portal
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => isMobile && setMobileOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition
                    ${collapsed && !isMobile ? "justify-center" : ""}
                    ${
                      isActive
                        ? "bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                    }`}
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                  {(!collapsed || isMobile) && <span>{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t border-[var(--color-border)] space-y-1">
        <button
          onClick={() => dispatch(toggleTheme())}
          title={
            collapsed && !isMobile
              ? themeMode === "dark"
                ? "Light mode"
                : "Dark mode"
              : undefined
          }
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition
            ${collapsed && !isMobile ? "justify-center" : ""}`}
        >
          {themeMode === "dark" ? (
            <HiOutlineSun className="w-5 h-5 shrink-0" />
          ) : (
            <HiOutlineMoon className="w-5 h-5 shrink-0" />
          )}
          {(!collapsed || isMobile) &&
            (themeMode === "dark" ? "Light Mode" : "Dark Mode")}
        </button>
        <button
          onClick={handleLogout}
          title={collapsed && !isMobile ? "Logout" : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-red-400 hover:bg-red-500/10 transition
            ${collapsed && !isMobile ? "justify-center" : ""}`}
        >
          <HiOutlineLogout className="w-5 h-5 shrink-0" />
          {(!collapsed || isMobile) && "Logout"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-bg)]">
      {/* ── Desktop sidebar ── */}
      <aside
        className={`hidden md:block h-full shrink-0 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] transition-all duration-300 ease-in-out relative group
          ${collapsed ? "w-16" : "w-64"}`}
      >
        {sidebarContent(false)}

        {/* Floating collapse toggle (same as org Sidebar) — visible on hover */}
        <button
          onClick={handleToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute top-1/2 -translate-y-1/2 -right-3 z-10 w-6 h-6 rounded-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          {collapsed ? (
            <HiOutlineChevronRight className="w-3.5 h-3.5" />
          ) : (
            <HiOutlineChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>
      </aside>

      {/* ── Mobile sidebar drawer ── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 h-full bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] shadow-2xl flex flex-col">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* ── Mobile hamburger ── */}
      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-4 left-4 z-40 p-2 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] shadow-lg transition"
        aria-label="Open menu"
      >
        <HiOutlineMenu className="w-5 h-5" />
      </button>

      {/* ── Main content ── */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pt-16 md:pt-8">
          {children}
        </div>
      </main>
    </div>
  );
}
