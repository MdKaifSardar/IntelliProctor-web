"use server";

import { adminDb, adminAuth } from "@/lib/db/db";
import {
  setAuthCookie,
  clearAuthCookie,
  getCurrentUser,
} from "@/lib/activity/auth";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

interface LoginData {
  uid: string;
  email: string;
  displayName: string;
  orgMemberships: { orgId: string; orgName: string; role: string }[];
}

/**
 * Fetch org memberships for a user given their uid and org_ids list.
 */
async function fetchOrgMemberships(
  uid: string,
  orgIds: string[],
): Promise<LoginData["orgMemberships"]> {
  const memberships: LoginData["orgMemberships"] = [];
  for (const orgId of orgIds) {
    const memberDoc = await adminDb
      .doc(`organizations/${orgId}/members/${uid}`)
      .get();
    if (memberDoc.exists) {
      const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
      memberships.push({
        orgId,
        orgName: orgDoc.data()?.name ?? "Unknown",
        role: memberDoc.data()?.role ?? "UNKNOWN",
      });
    }
  }
  return memberships;
}

/**
 * Login — only succeeds if the Firestore user doc already exists.
 * Does NOT auto-create accounts. Use signupUser() for new users.
 */
export async function loginUser(
  idToken: string,
): Promise<ActionResult<LoginData>> {
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const { uid, email } = decoded;

    if (!email) return { success: false, error: "Email not found in token" };

    // Check that the user has a Firestore doc (i.e. they signed up)
    const userRef = adminDb.doc(`users/${uid}`);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return {
        success: false,
        error: "No account found. Please sign up first.",
      };
    }

    // Set session cookie
    await setAuthCookie(idToken);

    const data = userDoc.data()!;
    const orgIds: string[] = data.org_ids ?? [];
    const orgMemberships = await fetchOrgMemberships(uid, orgIds);

    return {
      success: true,
      data: {
        uid,
        email,
        displayName: data.displayName ?? decoded.name ?? email.split("@")[0],
        orgMemberships,
      },
    };
  } catch (err) {
    console.error("loginUser error:", err);
    return { success: false, error: "Authentication failed" };
  }
}

/**
 * Signup — creates the Firestore user doc. Rejects if the doc already exists
 * (prevents double registration). Works for both email/password and Google OAuth.
 */
export async function signupUser(
  idToken: string,
  displayName: string,
): Promise<ActionResult<LoginData>> {
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const { uid, email } = decoded;

    if (!email) return { success: false, error: "Email not found in token" };

    // Validate displayName server-side
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      return { success: false, error: "Display name is required" };
    }
    if (trimmedName.length > 100) {
      return {
        success: false,
        error: "Display name must be 100 characters or fewer",
      };
    }

    // Check email uniqueness across ALL providers (not just this UID)
    const existingByEmail = await adminDb
      .collection("users")
      .where("email", "==", email)
      .limit(1)
      .get();

    if (!existingByEmail.empty) {
      return {
        success: false,
        error:
          "An account with this email already exists. Please log in instead.",
      };
    }

    // Also reject if this specific UID already has a doc
    const userRef = adminDb.doc(`users/${uid}`);
    const userDoc = await userRef.get();

    if (userDoc.exists) {
      return {
        success: false,
        error:
          "An account with this email already exists. Please log in instead.",
      };
    }

    // Create user document
    await userRef.set({
      email,
      displayName: trimmedName,
      photoURL: decoded.picture ?? "",
      org_ids: [],
      created_at: FieldValue.serverTimestamp(),
    });

    // Set session cookie
    await setAuthCookie(idToken);

    return {
      success: true,
      data: {
        uid,
        email,
        displayName: trimmedName,
        orgMemberships: [],
      },
    };
  } catch (err) {
    console.error("signupUser error:", err);
    return { success: false, error: "Signup failed" };
  }
}

/**
 * Log out — clear the server-side auth cookie.
 */
export async function logoutUser(): Promise<ActionResult> {
  try {
    await clearAuthCookie();
    return { success: true };
  } catch (err) {
    console.error("logoutUser error:", err);
    return { success: false, error: "Logout failed" };
  }
}

/**
 * Check if the current request is authenticated and return user data.
 * Used for initial page loads to restore session.
 */
export async function checkSession(): Promise<ActionResult<LoginData>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return { success: false, error: "Not authenticated" };

    const userDoc = await adminDb.doc(`users/${currentUser.uid}`).get();
    if (!userDoc.exists) return { success: false, error: "User not found" };

    const data = userDoc.data()!;
    const orgIds: string[] = data.org_ids ?? [];
    const orgMemberships = await fetchOrgMemberships(currentUser.uid, orgIds);

    return {
      success: true,
      data: {
        uid: currentUser.uid,
        email: currentUser.email,
        displayName: data.displayName ?? "",
        orgMemberships,
      },
    };
  } catch {
    return { success: false, error: "Session check failed" };
  }
}
