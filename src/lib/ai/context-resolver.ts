import { adminDb } from "@/lib/db/db";

const MAX_CONTEXT_QUESTIONS = 20;

export interface ContextReference {
  type: "GROUP" | "QUESTION";
  id: string;
  label: string;
}

export async function fetchContextData(
  orgId: string,
  jobId: string,
  interviewId: string,
  groupIds?: string[],
  specificQuestionIds?: string[],
): Promise<{ contextStr: string; references: ContextReference[] }> {
  let questions: any[] = [];
  
  // 1. Resolve Group Names to stop ID hallucination
  const groupMap = new Map<string, string>();
  const explicitGroupIds = Array.from(new Set(groupIds || []));
  
  if (explicitGroupIds.length > 0) {
    const groupChunks = [];
    for (let i = 0; i < explicitGroupIds.length; i += 30) {
      groupChunks.push(explicitGroupIds.slice(i, i + 30));
    }
    const groupPromises = groupChunks.map((chunk) =>
      adminDb.collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/groups`)
        .where("__name__", "in", chunk)
        .select("name") // Only fetch name payload
        .get(),
    );
    const snps = await Promise.all(groupPromises);
    snps.forEach((s) => s.docs.forEach((d) => groupMap.set(d.id, d.data().name)));
  }


  // 2. Fetch Questions from Groups (Selective fetching)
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
        // CRITICAL: Block entire document payloads (grading etc) from hitting server memory
        .select("text", "type", "difficulty", "options", "groupId", "groupName")
        .limit(MAX_CONTEXT_QUESTIONS)
        .get(),
    );

    const snaps = await Promise.all(questionPromises);
    snaps.forEach((snap) => {
      snap.docs.forEach((doc) => questions.push({ id: doc.id, ...doc.data() }));
    });
  }

  // 3. Fetch explicit individual questions (Selective fetching)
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
        .select("text", "type", "difficulty", "options", "groupId", "groupName")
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
  const finalQuestions = Array.from(uniqueQuestionsMap.values()).slice(0, MAX_CONTEXT_QUESTIONS);

  let finalContextStr = "";

  // 4. Inject explicit Group Header context
  if (explicitGroupIds.length > 0) {
      const gNames = explicitGroupIds.map(id => groupMap.get(id) || "Unnamed Group");
      finalContextStr += `\nINTERVIEW GROUPS IN FOCUS:\n${gNames.map(n => `- ${n}`).join("\n")}\n`;
  }

  if (finalQuestions.length > 0) {
      finalContextStr += "\n\nREFERENCED QUESTIONS (Current State):\n" +
        finalQuestions
          .map((q) => {
            // Hot-swap group name if available, NEVER fallback to raw ID
            const hydratedGroupName = q.groupId 
                ? (groupMap.get(q.groupId) || q.groupName || "Could not find group name") 
                : (q.groupName || "Could not find group name");

            // CLEAN CONTEXT: Only send functional fields to AI. NO IDs.
            return JSON.stringify({
              text: q.text,
              type: q.type,
              difficulty: q.difficulty,
              groupName: hydratedGroupName,
              options: q.options || [], // Restore missing options for AI analysis
            });
          })
          .join("\n");
  }

  const references: ContextReference[] = [];

  if (explicitGroupIds.length > 0) {
      explicitGroupIds.forEach(id => {
          references.push({ type: "GROUP", id, label: groupMap.get(id) || "Unnamed Group" });
      });
  }

  if (finalQuestions.length > 0 && specificQuestionIds && specificQuestionIds.length > 0) {
      finalQuestions.forEach(q => {
          // Only add to references if it was explicitly requested as a standalone question
          if (specificQuestionIds.includes(q.id)) {
             references.push({ type: "QUESTION", id: q.id, label: q.text.substring(0, 50) + (q.text.length > 50 ? "..." : "") });
          }
      });
  }

  return { contextStr: finalContextStr, references };
}
