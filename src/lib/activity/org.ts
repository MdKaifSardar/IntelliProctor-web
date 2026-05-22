"use server";

import { adminDb } from "@/lib/db/db";
import { getCurrentUser } from "./auth";

export type OrgRole = "ORG_OWNER" | "ORG_ADMIN" | "HIRING_MANAGER";

/**
 * Verify that the current user is a member of the given org.
 * Returns the member's role, or null if not a member.
 */
import { cache } from "react";

const getCachedOrgMembership = cache(async (uid: string, orgId: string) => {
  const memberDoc = await adminDb
    .doc(`organizations/${orgId}/members/${uid}`)
    .get();

  if (!memberDoc.exists) return null;
  return memberDoc.data()?.role as OrgRole;
});

export async function verifyOrgMembership(
  uid: string,
  orgId: string,
): Promise<OrgRole | null> {
  return getCachedOrgMembership(uid, orgId);
}

/**
 * RBAC gate — throws if user doesn't have one of the allowed roles.
 * Use this at the top of any org-scoped Server Action.
 */
export async function requireRole(
  orgId: string,
  allowedRoles: OrgRole[],
): Promise<{ uid: string; email: string; role: OrgRole }> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");

  const role = await verifyOrgMembership(user.uid, orgId);
  if (!role) throw new Error("Not a member of this organization");
  if (!allowedRoles.includes(role)) throw new Error("Insufficient permissions");

  return { uid: user.uid, email: user.email, role };
}

/**
 * Check if the user is at least an admin (ORG_OWNER or ORG_ADMIN).
 */
export async function requireAdmin(orgId: string) {
  return requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN"]);
}
