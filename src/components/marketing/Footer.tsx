"use client";
import Link from "next/link";
import { HiOutlineHeart } from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";

export default function Footer() {
  const user = useAppSelector((s) => s.auth.user);

  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-bg)] py-12 relative z-10">
      <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center opacity-80">
            <span className="text-xs font-bold text-white">IP</span>
          </div>
          <span className="text-lg font-bold text-[var(--color-text)] tracking-tight">
            IntelliProctor
          </span>
        </div>
        
        <p className="text-[var(--color-text-secondary)] text-sm flex items-center gap-2">
          Designed with <HiOutlineHeart className="text-rose-500" /> for academic integrity
        </p>

        <div className="flex gap-6 text-sm">
          {!user && (
            <>
              <Link href="/login" className="text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition">
                Login
              </Link>
              <Link href="/signup" className="text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </footer>
  );
}
