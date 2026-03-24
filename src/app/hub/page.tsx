"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  HiOutlinePlus,
  HiOutlineOfficeBuilding,
  HiOutlineLogout,
  HiOutlineMoon,
  HiOutlineSun,
  HiOutlineChevronRight,
  HiOutlineCalendar,
  HiOutlineMenu,
  HiOutlineX,
} from "react-icons/hi";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearUser } from "@/store/modules/auth/slice";
import { clearOrg, setMemberships } from "@/store/modules/organization/slice";
import { toggleTheme } from "@/store/modules/theme/slice";
import { signOutClient } from "@/lib/firebase-client";
import { logoutUser, checkSession } from "@/lib/actions/auth/actions";
import { setUser } from "@/store/modules/auth/slice";

export default function HomePage() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const memberships = useAppSelector((s) => s.organization.memberships);
  const themeMode = useAppSelector((s) => s.theme.mode);
  const [isLoading, setIsLoading] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Restore session on mount
  useEffect(() => {
    const restore = async () => {
      if (user) {
        setIsLoading(false);
        return;
      }

      const result = await checkSession();
      if (result.success && result.data) {
        dispatch(
          setUser({
            uid: result.data.uid,
            email: result.data.email,
            displayName: result.data.displayName,
          }),
        );
        dispatch(
          setMemberships(
            result.data.orgMemberships.map((m) => ({
              orgId: m.orgId,
              orgName: m.orgName,
              role: m.role,
            })),
          ),
        );
      } else {
        router.push("/login");
      }
      setIsLoading(false);
    };
    restore();
  }, [dispatch, router, user]);

  const handleLogout = async () => {
    await signOutClient();
    await logoutUser();
    dispatch(clearUser());
    dispatch(clearOrg());
    toast.success("Signed out");
    router.push("/login");
  };

  const handleOrgClick = (orgId: string) => {
    router.push(`/org/${orgId}`);
  };

  if (isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
        <div className="flex flex-col items-center gap-3">
          <svg className="animate-spin h-8 w-8 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-sm text-[var(--color-text-secondary)]">Loading…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-50 bg-[var(--color-bg)]/80 backdrop-blur-md border-b border-[var(--color-border)]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity group z-20" title="Return to Landing Page">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md group-hover:shadow-indigo-500/50 transition-all">
              <span className="text-sm font-bold text-white">IP</span>
            </div>
            <span className="text-lg font-bold text-[var(--color-text)] tracking-tight">
              IntelliProctor
            </span>
          </Link>

          {/* Desktop Links */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={() => dispatch(toggleTheme())}
              className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition"
              title="Toggle theme"
            >
              {themeMode === "dark" ? <HiOutlineSun className="w-5 h-5" /> : <HiOutlineMoon className="w-5 h-5" />}
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-[var(--color-text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition"
            >
              <HiOutlineLogout className="w-4 h-4" />
              Sign out
            </button>
          </div>

          {/* Mobile Hamburger toggle */}
          <div className="flex md:hidden items-center gap-3 z-20">
            <button
              onClick={() => dispatch(toggleTheme())}
              className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition"
            >
              {themeMode === "dark" ? <HiOutlineSun className="w-5 h-5" /> : <HiOutlineMoon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition"
            >
              {isMobileMenuOpen ? <HiOutlineX size={24} /> : <HiOutlineMenu size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown */}
        {isMobileMenuOpen && (
          <div className="md:hidden absolute top-16 left-0 right-0 bg-[var(--color-bg)] border-b border-[var(--color-border)] px-6 py-6 shadow-2xl animate-slide-in flex flex-col gap-4">
            <button
              onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition font-semibold text-sm"
            >
              <HiOutlineLogout size={20} />
              Sign Out
            </button>
          </div>
        )}
      </header>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="mb-10">
          <h1 className="text-3xl font-bold text-[var(--color-text)]">
            Hi, {user?.displayName || user?.email?.split("@")[0] || "there"} 👋
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            What would you like to do?
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Your Organizations
            </h2>

            {memberships.length === 0 ? (
              <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 text-center">
                <HiOutlineOfficeBuilding className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3" />
                <p className="text-[var(--color-text-secondary)]">
                  No organizations yet
                </p>
                <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                  Create one to start managing interviews
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {memberships.map((m) => (
                  <button
                    key={m.orgId}
                    onClick={() => handleOrgClick(m.orgId)}
                    className="w-full flex items-center justify-between p-4 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl hover:border-[var(--color-primary)] hover:bg-[var(--color-bg-tertiary)] transition group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/10 to-violet-600/10 flex items-center justify-center">
                        <HiOutlineOfficeBuilding className="w-5 h-5 text-[var(--color-primary)]" />
                      </div>
                      <div className="text-left">
                        <p className="font-medium text-[var(--color-text)]">
                          {m.orgName}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {m.role.replace("_", " ")}
                        </p>
                      </div>
                    </div>
                    <HiOutlineChevronRight className="w-5 h-5 text-[var(--color-text-secondary)] group-hover:text-[var(--color-primary)] transition" />
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => router.push("/org/create")}
              className="w-full flex items-center gap-3 p-4 border-2 border-dashed border-[var(--color-border)] rounded-xl text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition"
            >
              <HiOutlinePlus className="w-5 h-5" />
              <span className="font-medium">Create new organization</span>
            </button>
          </div>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Candidate Dashboard
            </h2>
            <button
              onClick={() => router.push("/dashboard")}
              className="w-full flex items-center justify-between p-4 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl hover:border-[var(--color-primary)] hover:bg-[var(--color-bg-tertiary)] transition group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500/10 to-emerald-600/10 flex items-center justify-center">
                  <HiOutlineCalendar className="w-5 h-5 text-green-500" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-[var(--color-text)]">
                    My Interviews
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    View upcoming interviews, history & calendar
                  </p>
                </div>
              </div>
              <HiOutlineChevronRight className="w-5 h-5 text-[var(--color-text-secondary)] group-hover:text-green-500 transition" />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
