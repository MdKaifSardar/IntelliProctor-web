import { adminDb } from "@/lib/db/db";
import { Question } from "../actions/question/actions";

const MAX_CONTEXT_QUESTIONS = 20;

export async function fetchContextData(
  orgId: string,
  jobId: string,
  interviewId: string,
  groupIds?: string[],
  specificQuestionIds?: string[],
): Promise<string> {
  let questions: any[] = [];

  // 1. Fetch from specific groups (Handling Firestore 30-item limit)
  if (groupIds && groupIds.length > 0) {
    const chunks = [];
    for (let i = 0; i < groupIds.length; i += 30) {
      chunks.push(groupIds.slice(i, i + 30));
    }

    const questionPromises = chunks.map((chunk) =>
      adminDb
        .collection(
          `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
        )
        .where("groupId", "in", chunk)
        .limit(MAX_CONTEXT_QUESTIONS) // Per chunk limit for safety
        .get(),
    );

    const snaps = await Promise.all(questionPromises);
    snaps.forEach((snap) => {
      snap.docs.forEach((doc) => questions.push({ id: doc.id, ...doc.data() }));
    });
  }

  // 2. Fetch specific individual questions
  if (specificQuestionIds && specificQuestionIds.length > 0) {
    const chunks = [];
    for (let i = 0; i < specificQuestionIds.length; i += 30) {
      chunks.push(specificQuestionIds.slice(i, i + 30));
    }

    const questionPromises = chunks.map((chunk) =>
      adminDb
        .collection(
          `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
        )
        .where("__name__", "in", chunk)
        .get(),
    );

    const snaps = await Promise.all(questionPromises);
    snaps.forEach((snap) => {
      snap.docs.forEach((doc) => questions.push({ id: doc.id, ...doc.data() }));
    });
  }

  // Deduplicate and Cap at MAX_CONTEXT_QUESTIONS
  const uniqueQuestionsMap = new Map();
  questions.forEach((q) => uniqueQuestionsMap.set(q.id, q));
  
  const finalQuestions = Array.from(uniqueQuestionsMap.values())
    .slice(0, MAX_CONTEXT_QUESTIONS);

  if (finalQuestions.length === 0) return "";

  // 3. Transform to Lean Context String (Explicitly exclude correctAnswers)
  return (
    "\n\nREFERENCED QUESTIONS (Current State):\n" +
    finalQuestions
      .map((q) =>
        JSON.stringify({
          text: q.text,
          type: q.type,
          difficulty: q.difficulty,
          options: q.options,
          groupName: q.groupName || q.groupId,
        }),
      )
      .join("\n")
  );
}
