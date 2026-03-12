"use server";

import { adminDb } from "@/lib/db/db";

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  orgMemberships: { orgId: string; orgName: string; role: string }[];
}

/**
 * Used after login to determine which dashboard to show based on memberships/sessions.
 */
export async function resolveUserProfile(
  uid: string,
): Promise<UserProfile | null> {
  const userDoc = await adminDb.doc(`users/${uid}`).get();
  if (!userDoc.exists) return null;

  const data = userDoc.data()!;

  // Fetch all org memberships by querying each org's members subcollection
  // For efficiency, we store a top-level list of org IDs on the user doc
  const orgIds: string[] = data.org_ids ?? [];
  const memberships: UserProfile["orgMemberships"] = [];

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

  return {
    uid,
    email: data.email ?? "",
    displayName: data.displayName ?? "",
    orgMemberships: memberships,
  };
}
