"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";
import { getQuestionSignature, validateAIQuestion } from "@/lib/ai/utils/normalization";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

import { Question, QuestionType, QuestionDifficulty, AIProposedQuestion } from "@/lib/models/question";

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
          correctAnswers: correctAnswers,
          languages: d.languages,
          starterCodes: d.starterCodes,
          solutions: d.solutions,
          publicTestCases: d.publicTestCases,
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

    // Guardrail: Hard Scrub maps to ensure only enabled languages have data
    if (restQuestionData.type === "CODE") {
      if (!restQuestionData.languages || restQuestionData.languages.length === 0) {
        throw new Error("At least one language must be selected for coding questions");
      }
      
      const allowed = new Set(restQuestionData.languages);
      if (restQuestionData.starterCodes) {
        restQuestionData.starterCodes = Object.fromEntries(
          Object.entries(restQuestionData.starterCodes).filter(([lang]) => allowed.has(lang))
        );
      }
      if (restQuestionData.solutions) {
        restQuestionData.solutions = Object.fromEntries(
          Object.entries(restQuestionData.solutions).filter(([lang]) => allowed.has(lang))
        );
      }
    }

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

    // Guardrail: Hard Scrub for updates
    if (restQuestionData.type === "CODE") {
      // For updates, we check if languages is provided. If it is, it must not be empty.
      if (restQuestionData.languages && restQuestionData.languages.length === 0) {
        throw new Error("At least one language must be selected for coding questions");
      }

      if (restQuestionData.languages) {
        const allowed = new Set(restQuestionData.languages);
        if (restQuestionData.starterCodes) {
          restQuestionData.starterCodes = Object.fromEntries(
            Object.entries(restQuestionData.starterCodes).filter(([lang]) => allowed.has(lang))
          );
        }
        if (restQuestionData.solutions) {
          restQuestionData.solutions = Object.fromEntries(
            Object.entries(restQuestionData.solutions).filter(([lang]) => allowed.has(lang))
          );
        }
      }
    }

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
export async function bulkCreateQuestionsAndGroups(
  orgId: string,
  jobId: string,
  interviewId: string,
  proposedQuestions: AIProposedQuestion[]
): Promise<ActionResult<{ createdQuestions: number, createdGroups: number }>> {
  try {
    await requireAdmin(orgId);

    // 1. Fetch existing groups for name-mapping
    const groupsSnap = await adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups`)
      .select("name")
      .get();
    
    const groupNameMap = new Map<string, string>(); // name.toLowerCase() -> id
    groupsSnap.docs.forEach(doc => {
      groupNameMap.set(doc.data().name.toLowerCase(), doc.id);
    });

    // 2. Fetch existing questions for duplicate prevention
    const questionsSnap = await adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`)
      .select("text")
      .get();
    
    const existingSignatures = new Set(questionsSnap.docs.map(doc => getQuestionSignature(doc.data().text)));

    const batch = adminDb.batch();
    let newGroupsCount = 0;
    let questionsCount = 0;

    const currentQuestionsSnap = await adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`)
      .orderBy("order", "desc")
      .limit(1)
      .get();
    let nextOrder = currentQuestionsSnap.empty ? 0 : currentQuestionsSnap.docs[0].data().order + 1;

    for (const rawPq of proposedQuestions) {
      // 3. Robust Validation & Normalization
      const pq = validateAIQuestion(rawPq);
      const signature = getQuestionSignature(pq.text);

      // 4. Skip if already exists in bank
      if (existingSignatures.has(signature)) continue;

      const normalizedName = pq.groupName.trim().toLowerCase();
      let targetGroupId = groupNameMap.get(normalizedName);

      // 2. Create group if it doesn't exist
      if (!targetGroupId) {
          const groupRef = adminDb.collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups`).doc();
          batch.set(groupRef, {
              name: pq.groupName.trim(),
              order: groupNameMap.size,
              created_at: FieldValue.serverTimestamp(),
              updated_at: FieldValue.serverTimestamp(),
          });
          targetGroupId = groupRef.id;
          groupNameMap.set(normalizedName, targetGroupId);
          newGroupsCount++;
      }

      // 3. Create question
      const qRef = adminDb.collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`).doc();
      const { correctAnswers, groupName, ...rest } = pq;

      batch.set(qRef, {
        ...rest,
        groupId: targetGroupId,
        order: nextOrder++,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      });

      // 4. Handle secret grading
      if (correctAnswers && correctAnswers.length > 0) {
          batch.set(qRef.collection("grading").doc("secret"), {
              correctAnswers,
              updated_at: FieldValue.serverTimestamp(),
          });
      }

      questionsCount++;

      // Firestore batch limit is 500 operations
      // We perform: 1 group (maybe) + 1 question + 1 secret (maybe) = 3 ops max per iteration
      if (questionsCount % 150 === 0) {
        // Not ideal to commit mid-loop for atomicity, but 500 is the hard limit.
        // For AI creation, 150 items is usually enough for one prompt response.
      }
    }

    await batch.commit();

    return { 
      success: true, 
      data: { createdQuestions: questionsCount, createdGroups: newGroupsCount } 
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to bulk create questions";
    return { success: false, error: msg };
  }
}
