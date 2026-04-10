"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface QuestionGroup {
  id: string;
  name: string;
  order: number;
}

export async function listGroups(
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<ActionResult<QuestionGroup[]>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const snap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups`,
      )
      .orderBy("order", "asc")
      .get();

    const groups: QuestionGroup[] = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        name: d.name,
        order: d.order ?? 0,
      } as QuestionGroup;
    });

    return { success: true, data: groups };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to list groups";
    return { success: false, error: msg };
  }
}

export async function createGroup(
  orgId: string,
  jobId: string,
  interviewId: string,
  name: string,
  order: number,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin(orgId);

    if (!name.trim()) {
      return { success: false, error: "Group name is required" };
    }

    const ref = adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups`,
      )
      .doc();

    await ref.set({
      name: name.trim(),
      order,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true, data: { id: ref.id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create group";
    return { success: false, error: msg };
  }
}

export async function updateGroup(
  orgId: string,
  jobId: string,
  interviewId: string,
  groupId: string,
  data: Partial<Omit<QuestionGroup, "id">>,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    const ref = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups/${groupId}`,
    );

    const updateData: any = {
      updated_at: FieldValue.serverTimestamp(),
    };

    if (data.name !== undefined) {
      if (!data.name.trim()) {
        return { success: false, error: "Group name cannot be empty" };
      }
      updateData.name = data.name.trim();
    }

    if (data.order !== undefined) {
      updateData.order = data.order;
    }

    await ref.update(updateData);

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update group";
    return { success: false, error: msg };
  }
}

export async function deleteGroup(
  orgId: string,
  jobId: string,
  interviewId: string,
  groupId: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    // Cascading Delete: Option B requested by user.
    // Fetch and delete all questions belonging to this group.
    const questionsSnap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
      )
      .where("groupId", "==", groupId)
      .get();

    const batch = adminDb.batch();
    let batchCount = 0;

    for (const qDoc of questionsSnap.docs) {
      batch.delete(qDoc.ref.collection("grading").doc("secret"));
      batch.delete(qDoc.ref);
      batchCount += 2;
      
      if (batchCount >= 400) {
        await batch.commit();
        batchCount = 0;
      }
    }

    if (batchCount > 0) {
      await batch.commit();
    }

    const ref = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups/${groupId}`,
    );

    await ref.delete();

    // Remove from blueprint if it exists
    const interviewRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`,
    );
    const intSnap = await interviewRef.get();
    if (intSnap.exists) {
        const config = intSnap.data()?.config;
        if (config?.blueprint) {
            const newBlueprint = config.blueprint.filter((rule: any) => rule.groupId !== groupId);
            if (newBlueprint.length !== config.blueprint.length) {
                await interviewRef.update({
                    "config.blueprint": newBlueprint,
                    updated_at: FieldValue.serverTimestamp()
                });
            }
        }
    }

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete group";
    return { success: false, error: msg };
  }
}
