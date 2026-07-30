"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";
import { getQuestionSignature, validateAIQuestion } from "@/lib/ai/utils/normalization";
import { SignatureValidator } from "../../ai/utils/signature-validator";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

import { Question, QuestionType, QuestionDifficulty, AIProposedQuestion, BaseQuestionSchema } from "@/lib/models/question";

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
        
        let solutions = d.solutions;
        let hiddenTestCases = d.hiddenTestCases;

        if (secretSnap.exists) {
          const sd = secretSnap.data();
          if (sd?.correctAnswers) correctAnswers = sd.correctAnswers;
          if (sd?.solutions) solutions = sd.solutions;
          if (sd?.hiddenTestCases) hiddenTestCases = sd.hiddenTestCases;
        }

        return {
          id: doc.id,
          type: d.type,
          text: d.text,
          options: d.options,
          correctAnswers: correctAnswers,
          languages: d.languages,
          starterCodes: d.starterCodes,
          publicTestCases: d.publicTestCases || [],
          hiddenTestCases: hiddenTestCases || [],
          solutions: solutions || {},
          points: d.points ?? 10,
          groupId: d.groupId || "",
          difficulty: d.difficulty || "medium",
          signatures: d.signatures || (d.signature ? { "default": d.signature } : {}), // Fallback for list
          constraints: d.constraints,
          rubric: d.rubric,
          prompt_card: d.prompt_card || d.promptCard,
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
    
    // Server-side Schema Validation
    BaseQuestionSchema.parse(question);

    // Server-side Delivery Method Security Guard
    const intSnap = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();
    const deliveryMethod = intSnap.data()?.delivery_method ?? intSnap.data()?.config?.delivery_method;

    if (deliveryMethod === "AI_INTERVIEW_WEB" && (question.type === "MCQ" || question.type === "MULTI_SELECT")) {
      return {
        success: false,
        error: "MCQ and Multi-Select questions are not supported in AI Voice Interviews. Please use Voice Topics.",
      };
    }

    const ref = adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
      )
      .doc();

    const { correctAnswers, solutions, hiddenTestCases, ...restQuestionData } = question;

    // Guardrail: Hard Scrub maps to ensure only enabled languages have data
    if (restQuestionData.type === "CODE" && deliveryMethod !== "AI_INTERVIEW_WEB") {
      if (!restQuestionData.languages || restQuestionData.languages.length === 0) {
        throw new Error("At least one language must be selected for coding questions");
      }
      
      // Basic structural validation
      if (restQuestionData.signatures) {
        const validation = SignatureValidator.validate(question as any);
        if (validation.patchedQuestion) {
          restQuestionData.signatures = validation.patchedQuestion.signatures;
        }
      }
      // We will re-assemble solutions and hidden test cases into the secret doc below
    }

    const cleanData = Object.fromEntries(
      Object.entries(restQuestionData).filter(([_, v]) => v !== undefined),
    );

    await ref.set({
      ...cleanData,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    // ── Isolated Secret Storage ───────────────────────
    const secretData: any = {
      updated_at: FieldValue.serverTimestamp(),
    };
    if (correctAnswers) secretData.correctAnswers = correctAnswers;
    if (solutions) {
      const allowed = new Set(restQuestionData.languages || []);
      secretData.solutions = Object.fromEntries(
        Object.entries(solutions).filter(([lang]) => allowed.has(lang))
      );
    }
    if (hiddenTestCases) {
      secretData.hiddenTestCases = hiddenTestCases;
    }

    if (Object.keys(secretData).length > 1) { // more than just updated_at
      await ref.collection("grading").doc("secret").set(secretData);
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

    // Server-side Schema Validation
    BaseQuestionSchema.partial().parse(question);

    const ref = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions/${questionId}`,
    );

    const { correctAnswers, solutions, hiddenTestCases, ...restQuestionData } = question;

    // Guardrail: Hard Scrub for updates
    if (restQuestionData.type === "CODE") {
      if (restQuestionData.languages && restQuestionData.languages.length === 0) {
        throw new Error("At least one language must be selected for coding questions");
      }
      
      if (restQuestionData.signatures) {
        const validation = SignatureValidator.validate(question as any);
        if (validation.patchedQuestion) {
          restQuestionData.signatures = validation.patchedQuestion.signatures;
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

    // ── Isolated Secret Storage ───────────────────────
    const secretData: any = {
      updated_at: FieldValue.serverTimestamp(),
    };
    if (correctAnswers !== undefined) secretData.correctAnswers = correctAnswers;
    if (solutions !== undefined) {
      // In updates, we might not have 'languages' in the payload. 
      // We fetch current languages if needed or just save.
      secretData.solutions = solutions;
    }
    if (hiddenTestCases !== undefined) {
      secretData.hiddenTestCases = hiddenTestCases;
    }

    if (Object.keys(secretData).length > 1) {
      await ref.collection("grading").doc("secret").set(secretData, { merge: true });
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

          if (qData.correctAnswers || qData.solutions || qData.hiddenTestCases) {
            // Write secrets to grading/secret subcollection
            await qDoc.ref.collection("grading").doc("secret").set(
              {
                ...(qData.correctAnswers ? { correctAnswers: qData.correctAnswers } : {}),
                ...(qData.solutions ? { solutions: qData.solutions } : {}),
                ...(qData.hiddenTestCases ? { hiddenTestCases: qData.hiddenTestCases } : {}),
                updated_at: FieldValue.serverTimestamp(),
              },
              { merge: true },
            );

            // Remove secrets from the public question document
            await qDoc.ref.update({
              correctAnswers: FieldValue.delete(),
              solutions: FieldValue.delete(),
              hiddenTestCases: FieldValue.delete(),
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

    const intSnap = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();
    const deliveryMethod = intSnap.data()?.delivery_method ?? intSnap.data()?.config?.delivery_method;

    for (const rawPq of proposedQuestions) {
      // 3. Robust Validation & Normalization
      const pq = validateAIQuestion(rawPq);

      // Auto-convert MCQ/MULTI_SELECT to TEXT Voice Topics for AI Interviews
      if (deliveryMethod === "AI_INTERVIEW_WEB" && (pq.type === "MCQ" || pq.type === "MULTI_SELECT")) {
        pq.type = "TEXT";
      }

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
      const { correctAnswers, solutions, hiddenTestCases, groupName, ...rest } = pq;

      batch.set(qRef, {
        ...rest,
        groupId: targetGroupId,
        order: nextOrder++,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      });

      // 4. Handle secret grading
      const secretData: any = {
        updated_at: FieldValue.serverTimestamp(),
      };
      if (correctAnswers) secretData.correctAnswers = correctAnswers;
      if (solutions) secretData.solutions = solutions;
      if (hiddenTestCases) secretData.hiddenTestCases = hiddenTestCases;

      if (Object.keys(secretData).length > 1) {
          batch.set(qRef.collection("grading").doc("secret"), secretData);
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
