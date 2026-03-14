"use client";

import { useRouter, usePathname } from "next/navigation";
import {
  HiOutlineHome,
  HiOutlineUsers,
  HiOutlineBriefcase,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineMoon,
  HiOutlineSun,
  HiOutlineLogout,
  HiOutlineX,
  HiOutlineMenu,
} from "react-icons/hi";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { toggleTheme } from "@/store/modules/theme/slice";
import { clearUser } from "@/store/modules/auth/slice";
import { clearOrg } from "@/store/modules/organization/slice";
import { signOutClient } from "@/lib/firebase-client";
import { logoutUser } from "@/lib/actions/auth/actions";

interface SidebarProps {
  orgId: string;
  orgName: string;
  currentRole: string;
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

const navItems = [
  {
    label: "Overview",
    icon: HiOutlineHome,
    path: "",
    roles: ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"],
  },
  {
    label: "Members",
    icon: HiOutlineUsers,
    path: "/members",
    roles: ["ORG_OWNER", "ORG_ADMIN"],
  },
  {
    label: "Jobs",
    icon: HiOutlineBriefcase,
    path: "/jobs",
    roles: ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"],
  },
];

export default function Sidebar({
  orgId,
  orgName,
  currentRole,
  collapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
}: SidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);

  const basePath = `/org/${orgId}`;

  const handleLogout = async () => {
    await signOutClient();
    await logoutUser();
    dispatch(clearUser());
    dispatch(clearOrg());
    router.push("/login");
  };

  const handleNav = (fullPath: string) => {
    router.push(fullPath);
    onMobileClose();
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      {/* Header / Back */}
      <div className="p-4 border-b border-[var(--color-border)]">
        {/* Mobile close button */}
        <div className="flex items-center justify-between md:hidden mb-3">
          <span className="text-sm font-medium text-[var(--color-text)]">
            Menu
          </span>
          <button
            onClick={onMobileClose}
            className="p-1.5 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition"
          >
            <HiOutlineX className="w-5 h-5" />
          </button>
        </div>

        <button
          onClick={() => handleNav("/home")}
          className={`flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-3 ${collapsed && !isMobile ? "justify-center" : ""}`}
          title="All Organizations"
        >
          <HiOutlineChevronLeft className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>All Organizations</span>}
        </button>
        <div
          className={`flex items-center gap-3 ${collapsed && !isMobile ? "justify-center" : ""}`}
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0">
            <span className="text-sm font-bold text-white">
              {orgName.charAt(0).toUpperCase()}
            </span>
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="font-semibold text-[var(--color-text)] truncate">
                {orgName}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {currentRole.replace("_", " ")}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1">
        {navItems
          .filter((item) => item.roles.includes(currentRole))
          .map((item) => {
            const fullPath = `${basePath}${item.path}`;
            const isActive =
              item.path === ""
                ? pathname === basePath
                : pathname.startsWith(fullPath);

            return (
              <button
                key={item.path}
                onClick={() => handleNav(fullPath)}
                title={collapsed && !isMobile ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition ${
                  collapsed && !isMobile ? "justify-center" : ""
                } ${
                  isActive
                    ? "bg-[var(--color-primary)]/10 text-[var(--color-primary)] font-medium"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                }`}
              >
                <item.icon className="w-5 h-5 shrink-0" />
                {(!collapsed || isMobile) && <span>{item.label}</span>}
              </button>
            );
          })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-[var(--color-border)] space-y-1">
        <button
          onClick={() => dispatch(toggleTheme())}
          title={
            collapsed && !isMobile
              ? themeMode === "dark"
                ? "Light mode"
                : "Dark mode"
              : undefined
          }
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition ${collapsed && !isMobile ? "justify-center" : ""}`}
        >
          {themeMode === "dark" ? (
            <HiOutlineSun className="w-5 h-5 shrink-0" />
          ) : (
            <HiOutlineMoon className="w-5 h-5 shrink-0" />
          )}
          {(!collapsed || isMobile) &&
            (themeMode === "dark" ? "Light mode" : "Dark mode")}
        </button>
        <button
          onClick={handleLogout}
          title={collapsed && !isMobile ? "Sign out" : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-red-400 transition ${collapsed && !isMobile ? "justify-center" : ""}`}
        >
          <HiOutlineLogout className="w-5 h-5 shrink-0" />
          {(!collapsed || isMobile) && "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:block h-screen sticky top-0 bg-[var(--color-sidebar)] border-r border-[var(--color-border)] transition-all duration-300 ease-in-out relative group ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        {renderSidebarContent(false)}

        {/* Floating collapse toggle on right edge — visible on hover */}
        <button
          onClick={onToggle}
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

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onMobileClose}
          />
          {/* Drawer — isMobile=true so labels always visible */}
          <aside className="relative w-72 h-full bg-[var(--color-sidebar)] border-r border-[var(--color-border)] shadow-2xl animate-slide-in">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}

// Export hamburger button for use in layout
export function MobileMenuButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="md:hidden fixed top-4 left-4 z-40 p-2 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] shadow-lg transition"
      aria-label="Open menu"
    >
      <HiOutlineMenu className="w-5 h-5" />
    </button>
  );
}
