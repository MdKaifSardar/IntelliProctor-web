"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter, useParams } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectOrg } from "@/store/modules/organization/slice";
import { setUser } from "@/store/modules/auth/slice";
import { setMemberships } from "@/store/modules/organization/slice";
import { getOrganization } from "@/lib/actions/org/actions";
import { checkSession } from "@/lib/actions/auth/actions";
import Sidebar, { MobileMenuButton } from "@/components/Sidebar";

const SIDEBAR_KEY = "sidebar_collapsed";

export default function OrgLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const params = useParams();
  const orgId = params.orgId as string;
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const currentOrgId = useAppSelector((s) => s.organization.currentOrgId);
  const currentOrgName = useAppSelector((s) => s.organization.currentOrgName);
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [isLoading, setIsLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Restore collapsed state from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_KEY);
      if (saved === "true") setSidebarCollapsed(true);
    } catch {
      // localStorage unavailable, use default
    }
  }, []);

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const init = async () => {
      // Restore session if needed
      if (!user) {
        const session = await checkSession();
        if (!session.success || !session.data) {
          router.push("/login");
          return;
        }
        dispatch(
          setUser({
            uid: session.data.uid,
            email: session.data.email,
            displayName: session.data.displayName,
          }),
        );
        dispatch(
          setMemberships(
            session.data.orgMemberships.map((m) => ({
              orgId: m.orgId,
              orgName: m.orgName,
              role: m.role,
            })),
          ),
        );
      }

      // Load org data if not already loaded
      if (currentOrgId !== orgId) {
        const result = await getOrganization(orgId);
        if (!result.success || !result.data) {
          router.push("/home");
          return;
        }
        dispatch(
          selectOrg({
            orgId: result.data.id,
            orgName: result.data.name,
            role: result.data.currentUserRole,
          }),
        );
      }

      setIsLoading(false);
    };

    init();
  }, [orgId, user, currentOrgId, dispatch, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
        <div className="flex flex-col items-center gap-3">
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
          <p className="text-sm text-[var(--color-text-secondary)]">
            Loading organization…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-bg)]">
      <Sidebar
        orgId={orgId}
        orgName={currentOrgName ?? ""}
        currentRole={currentRole ?? ""}
        collapsed={sidebarCollapsed}
        onToggle={handleToggleSidebar}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <MobileMenuButton onClick={() => setMobileOpen(true)} />
      <main className="flex-1 overflow-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 md:pl-8 pt-16 md:pt-8">
          {children}
        </div>
      </main>
    </div>
  );
}
