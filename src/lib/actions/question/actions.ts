"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

export type QuestionType = "MCQ" | "MULTI_SELECT" | "TEXT" | "CODE";

export type QuestionDifficulty = "easy" | "medium" | "hard";

export interface Question {
  id: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  text: string;
  options?: string[]; // For MCQ / MULTI_SELECT
  correctAnswers?: string[]; // For MCQ / MULTI_SELECT
  codeLanguage?: string; // For CODE
  order: number;
  points: number; // Max score for this question
  groupId: string; // strictly required
}

export async function listQuestions(
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<ActionResult<Question[]>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const snap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
      )
      .orderBy("order", "asc")
      .get();

    const questions: Question[] = await Promise.all(
      snap.docs.map(async (doc) => {
        const d = doc.data();
        let correctAnswers = d.correctAnswers;

        // Fetch from secret subcollection if it exists there (to preserve UI editing capabilities)
        const secretSnap = await doc.ref
          .collection("grading")
          .doc("secret")
          .get();
        if (secretSnap.exists) {
          correctAnswers = secretSnap.data()?.correctAnswers;
        }

        return {
          id: doc.id,
          type: d.type,
          text: d.text,
          options: d.options,
          correctAnswers: correctAnswers, // Stitched back for the admin UI
          codeLanguage: d.codeLanguage,
          order: d.order,
          points: d.points ?? 10,
          groupId: d.groupId || "",
          difficulty: d.difficulty || "medium",
        } as Question;
      }),
    );

    return { success: true, data: questions };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to list questions";
    return { success: false, error: msg };
  }
}

export async function createQuestion(
  orgId: string,
  jobId: string,
  interviewId: string,
  question: Omit<Question, "id">,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin(orgId);

    const ref = adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
      )
      .doc();

    const { correctAnswers, ...restQuestionData } = question;

    const cleanData = Object.fromEntries(
      Object.entries(restQuestionData).filter(([_, v]) => v !== undefined),
    );

    await ref.set({
      ...cleanData,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    if (correctAnswers) {
      await ref.collection("grading").doc("secret").set({
        correctAnswers,
        updated_at: FieldValue.serverTimestamp(),
      });
    }

    return { success: true, data: { id: ref.id } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to create question";
    return { success: false, error: msg };
  }
}

export async function updateQuestion(
  orgId: string,
  jobId: string,
  interviewId: string,
  questionId: string,
  question: Partial<Omit<Question, "id">>,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    const ref = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions/${questionId}`,
    );

    const { correctAnswers, ...restQuestionData } = question;

    const updateData = Object.fromEntries(
      Object.entries(restQuestionData).filter(([_, v]) => v !== undefined),
    );

    if (Object.keys(updateData).length > 0) {
      await ref.update({
        ...updateData,
        updated_at: FieldValue.serverTimestamp(),
      });
    }

    if (correctAnswers !== undefined) {
      await ref.collection("grading").doc("secret").set(
        {
          correctAnswers,
          updated_at: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to update question";
    return { success: false, error: msg };
  }
}

export async function deleteQuestion(
  orgId: string,
  jobId: string,
  interviewId: string,
  questionId: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    const ref = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions/${questionId}`,
    );

    // 1. Delete grading/secret subcollection if it exists to avoid ghosting
    await ref.collection("grading").doc("secret").delete();

    // 2. Delete parent question document
    await ref.delete();

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to delete question";
    return { success: false, error: msg };
  }
}

export async function migrateQuestionsToSecretSubcollection(
  orgId: string,
): Promise<ActionResult<{ migrated: number }>> {
  try {
    await requireAdmin(orgId);
    let count = 0;

    // Get all jobs in the org
    const jobsSnap = await adminDb
      .collection(`organizations/${orgId}/jobs`)
      .get();

    for (const jobDoc of jobsSnap.docs) {
      // Get all interviews in the job
      const interviewsSnap = await jobDoc.ref.collection("interviews").get();

      for (const intDoc of interviewsSnap.docs) {
        // Get all questions in the interview
        const questionsSnap = await intDoc.ref.collection("questions").get();

        for (const qDoc of questionsSnap.docs) {
          const qData = qDoc.data();

          if (qData.correctAnswers) {
            // Write correctAnswers to grading/secret subcollection
            await qDoc.ref.collection("grading").doc("secret").set(
              {
                correctAnswers: qData.correctAnswers,
                updated_at: FieldValue.serverTimestamp(),
              },
              { merge: true },
            );

            // Remove correctAnswers from the public question document
            await qDoc.ref.update({
              correctAnswers: FieldValue.delete(),
            });

            count++;
          }
        }
      }
    }

    return { success: true, data: { migrated: count } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to migrate questions";
    return { success: false, error: msg };
  }
}
