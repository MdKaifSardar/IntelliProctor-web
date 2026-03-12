"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  HiOutlineHome,
  HiOutlineClipboardCheck,
  HiOutlineCalendar,
  HiOutlineBell,
  HiOutlineLogout,
  HiOutlineMoon,
  HiOutlineSun,
} from "react-icons/hi";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { setUser, clearUser } from "@/store/modules/auth/slice";
import { toggleTheme } from "@/store/modules/theme/slice";
import { checkSession, logoutUser } from "@/lib/actions/auth/actions";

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

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);
  const user = useAppSelector((s) => s.auth.user);
  const [sessionLoaded, setSessionLoaded] = useState(false);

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
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    dispatch(clearUser());
    router.replace("/login");
  };

  if (!sessionLoaded) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[var(--color-bg)]">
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

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)]">
      {/* Sidebar */}
      <aside className="w-64 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] flex flex-col">
        {/* Logo */}
        <div className="px-6 py-5 border-b border-[var(--color-border)]">
          <h1 className="text-xl font-bold bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">
            IntelliProctor
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            Candidate Portal
          </p>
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
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? "bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <item.icon className="w-5 h-5 shrink-0" />
                    {item.label}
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
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition w-full"
          >
            {themeMode === "dark" ? (
              <HiOutlineSun className="w-5 h-5" />
            ) : (
              <HiOutlineMoon className="w-5 h-5" />
            )}
            {themeMode === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-red-400 hover:bg-red-500/10 transition w-full"
          >
            <HiOutlineLogout className="w-5 h-5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-6 py-8">{children}</div>
      </main>
    </div>
  );
}
