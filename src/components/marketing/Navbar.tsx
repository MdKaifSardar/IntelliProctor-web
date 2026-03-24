"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { HiOutlineMoon, HiOutlineSun, HiUser, HiOutlineLogout, HiOutlineMenu, HiOutlineX } from "react-icons/hi";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { toggleTheme } from "@/store/modules/theme/slice";
import { checkSession, logoutUser } from "@/lib/actions/auth/actions";
import { setUser, clearUser } from "@/store/modules/auth/slice";
import { clearOrg } from "@/store/modules/organization/slice";
import { signOutClient } from "@/lib/firebase-client";

export default function Navbar() {
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);
  const user = useAppSelector((s) => s.auth.user);
  const [isAuthLoaded, setIsAuthLoaded] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    
    if (user) {
      if (isMounted) setIsAuthLoaded(true);
      return;
    }
    
    const restoreSession = async () => {
      try {
        const res = await checkSession();
        if (isMounted && res.success && res.data) {
          dispatch(setUser({
            uid: res.data.uid,
            email: res.data.email,
            displayName: res.data.displayName,
          }));
        }
      } catch (e) {
        // Silent catch for marketing page
      } finally {
        if (isMounted) setIsAuthLoaded(true);
      }
    };
    
    restoreSession();
    return () => { isMounted = false; };
  }, [dispatch, user]);

  const handleLogout = async () => {
    setIsAuthLoaded(false); 
    try {
      await signOutClient();
      await logoutUser();
      dispatch(clearUser());
      dispatch(clearOrg());
      toast.success("Successfully logged out");
    } catch (e) {
      toast.error("Failed to log out");
    } finally {
      setIsAuthLoaded(true);
    }
  };

  return (
    <nav className="fixed w-full top-0 z-50 bg-[var(--color-bg)]/80 backdrop-blur-md border-b border-[var(--color-border)] transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 group z-20">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md group-hover:shadow-[var(--color-primary)]/50 transition-shadow">
            <span className="text-xs font-bold text-white">IP</span>
          </div>
          <span className="text-lg font-bold text-[var(--color-text)] tracking-tight">
            IntelliProctor
          </span>
        </Link>

        {/* Desktop Menu */}
        <div className="hidden md:flex items-center gap-4">
          <button
            onClick={() => dispatch(toggleTheme())}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition"
            title="Toggle theme"
          >
            {themeMode === "dark" ? <HiOutlineSun size={20} /> : <HiOutlineMoon size={20} />}
          </button>
          
          <div className="flex items-center transition-all duration-300">
            {!isAuthLoaded ? (
              <div className="w-[160px] h-9 animate-pulse bg-[var(--color-bg-tertiary)] rounded-full" />
            ) : user ? (
              <div className="flex items-center gap-3 animate-slide-in">
                <Link href="/hub" className="px-5 py-2 text-sm font-medium text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] rounded-xl transition shadow-lg shadow-[var(--color-primary)]/20">
                  Go to Hub
                </Link>
                
                <button
                  onClick={handleLogout}
                  className="flex items-center justify-center p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition group"
                  title="Log out"
                >
                  <HiOutlineLogout size={20} className="group-hover:-translate-x-0.5 transition-transform" />
                </button>

                <div className="flex items-center justify-center w-9 h-9 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]/40 transition-colors">
                  {user.displayName ? <span className="text-xs font-bold">{user.displayName.charAt(0).toUpperCase()}</span> : <HiUser size={16} />}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 animate-slide-in">
                <Link href="/login" className="text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition">
                  Login
                </Link>
                <Link href="/signup" className="px-5 py-2 text-sm font-medium text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] rounded-xl transition shadow-lg shadow-[var(--color-primary)]/20">
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="md:hidden flex items-center gap-3 z-20">
          <button
            onClick={() => dispatch(toggleTheme())}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition"
          >
            {themeMode === "dark" ? <HiOutlineSun size={20} /> : <HiOutlineMoon size={20} />}
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition"
          >
            {isMobileMenuOpen ? <HiOutlineX size={24} /> : <HiOutlineMenu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {isMobileMenuOpen && (
        <div className="md:hidden absolute top-16 left-0 right-0 bg-[var(--color-bg)] border-b border-[var(--color-border)] px-6 py-6 shadow-2xl animate-slide-in flex flex-col gap-4">
          {!isAuthLoaded ? (
            <div className="w-full h-12 animate-pulse bg-[var(--color-bg-tertiary)] rounded-xl" />
          ) : user ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 p-3 bg-[var(--color-bg-secondary)] rounded-xl border border-[var(--color-border)]">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 text-[var(--color-primary)]">
                  {user.displayName ? <span className="text-sm font-bold">{user.displayName.charAt(0).toUpperCase()}</span> : <HiUser size={20} />}
                </div>
                <div className="flex flex-col">
                  <span className="text-[var(--color-text)] font-semibold text-sm">{user.displayName || "User"}</span>
                  <span className="text-[var(--color-text-secondary)] text-xs truncate max-w-[200px]">{user.email}</span>
                </div>
              </div>
              <Link onClick={() => setIsMobileMenuOpen(false)} href="/hub" className="text-center py-3 font-semibold text-white bg-[var(--color-primary)] rounded-xl transition shadow-lg shadow-[var(--color-primary)]/20">
                Go to Hub
              </Link>
              <button
                onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition font-medium"
              >
                <HiOutlineLogout size={20} />
                Log out
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <Link onClick={() => setIsMobileMenuOpen(false)} href="/signup" className="text-center py-3 font-semibold text-white bg-[var(--color-primary)] rounded-xl transition shadow-lg shadow-[var(--color-primary)]/20">
                Get Started Free
              </Link>
              <Link onClick={() => setIsMobileMenuOpen(false)} href="/login" className="text-center py-3 font-semibold text-[var(--color-text)] bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl hover:bg-[var(--color-bg-tertiary)] transition">
                Sign In
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
