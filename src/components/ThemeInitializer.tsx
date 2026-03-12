"use client";

import { useEffect } from "react";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { setTheme } from "@/store/modules/theme/slice";

/**
 * Reads theme from localStorage on mount and syncs the `dark` class on <html>.
 */
export default function ThemeInitializer() {
  const mode = useAppSelector((s) => s.theme.mode);
  const dispatch = useAppDispatch();

  // Load saved theme on mount
  useEffect(() => {
    const saved = localStorage.getItem("theme") as "light" | "dark" | null;
    if (saved) dispatch(setTheme(saved));
  }, [dispatch]);

  // Sync class + persist
  useEffect(() => {
    document.documentElement.classList.toggle("dark", mode === "dark");
    localStorage.setItem("theme", mode);
  }, [mode]);

  return null;
}
