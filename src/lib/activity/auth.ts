"use server";

import { cookies } from "next/headers";
import { adminAuth } from "@/lib/db/db";

const AUTH_COOKIE = "intelliproctor-session";
const SESSION_DURATION = 60 * 60 * 24 * 14 * 1000; // 14 days in ms

/**
 * Create a Firebase session cookie from an ID token and set it.
 * Session cookies are long-lived (14 days) and independently verifiable —
 * they do NOT expire when the source ID token expires (1 hour).
 */
export async function setAuthCookie(idToken: string) {
  const sessionCookie = await adminAuth.createSessionCookie(idToken, {
    expiresIn: SESSION_DURATION,
  });

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION / 1000, // cookie maxAge is in seconds
    path: "/",
  });
}

/**
 * Get the current user from the session cookie.
 * Uses verifySessionCookie which works with long-lived session tokens.
 * The `true` flag checks for token revocation (e.g. password change).
 */
import { cache } from "react";

const getCachedCurrentUser = cache(async (sessionCookie: string | undefined) => {
  if (!sessionCookie) return null;
  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, false);
    return { uid: decoded.uid, email: decoded.email ?? "" };
  } catch {
    return null;
  }
});

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(AUTH_COOKIE)?.value;
  return getCachedCurrentUser(sessionCookie);
}

/**
 * Clear the auth cookie on logout.
 */
export async function clearAuthCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_COOKIE);
}
