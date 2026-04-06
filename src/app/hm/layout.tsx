"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  HiOutlineHome,
  HiOutlineLogout,
  HiOutlineMoon,
  HiOutlineSun,
} from "react-icons/hi";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { setUser, clearUser } from "@/store/modules/auth/slice";
import { toggleTheme } from "@/store/modules/theme/slice";
import { checkSession, logoutUser } from "@/lib/actions/auth/actions";
import { signOutClient } from "@/lib/firebase-client";

export default function HMLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);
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
    await signOutClient();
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
        <div className="px-6 py-5 border-b border-[var(--color-border)]">
          <h1 className="text-xl font-bold bg-gradient-to-r from-teal-500 to-cyan-600 bg-clip-text text-transparent">
            IntelliProctor
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            Hiring Manager
          </p>
        </div>

        <nav className="flex-1 px-3 py-4">
          <ul className="space-y-1">
            <li>
              <Link
                href="/hm"
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  pathname === "/hm"
                    ? "bg-teal-500/10 text-teal-500"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                }`}
              >
                <HiOutlineHome className="w-5 h-5 shrink-0" />
                My Jobs
              </Link>
            </li>
          </ul>
        </nav>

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

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-6 py-8">{children}</div>
      </main>
    </div>
  );
}
