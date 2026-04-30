import { Question } from "@/lib/models/question";
import { BlueprintRule } from "@/lib/actions/interview/actions";

export interface DualSnapshot {
  publicSnapshot: any[];
  gradingData: Record<
    string,
    {
      correctAnswers?: string[];
      hiddenTestCases?: any[];
      solutions?: Record<string, string>;
    }
  >;
}

/**
 * Samples questions based on a blueprint and returns a dual snapshot:
 * 1. publicSnapshot: Safe for client-side (no hidden tests, no answers).
 * 2. gradingData: Sensitive data for server-side evaluation only.
 */
export function sampleQuestions(
  blueprint: BlueprintRule[],
  availableQuestions: Question[],
  shuffleOptions: boolean = false,
): DualSnapshot {
  const result: Question[] = [];

  if (!blueprint || blueprint.length === 0) {
    result.push(...availableQuestions);
  } else {
    // Group available questions for fast lookup
    const pools: Record<string, Question[]> = availableQuestions.reduce(
      (acc, q) => {
        const gid = q.groupId || "untagged";
        if (!acc[gid]) acc[gid] = [];
        acc[gid].push(q);
        return acc;
      },
      {} as Record<string, Question[]>,
    );

    // Process each blueprint rule
    for (const rule of blueprint) {
      const pool = pools[rule.groupId] || [];

      if (pool.length < rule.count) {
        const groupName =
          rule.groupId === "" ? "Untagged Questions" : rule.groupId;
        throw new Error(
          `Insufficient questions in group "${groupName}". Required: ${rule.count}, Available: ${pool.length}`,
        );
      }

      // Shuffle the pool and pick 'count' questions
      const shuffledPool = [...pool].sort(() => Math.random() - 0.5);
      const selected = shuffledPool.slice(0, rule.count);
      result.push(...selected);
    }
  }

  // Final preparation of dual snapshot
  const publicSnapshot: any[] = [];
  const gradingData: Record<string, any> = {};

  for (const q of result) {
    const { publicData, sensitiveData } = prepareSnapshot(q, shuffleOptions);
    publicSnapshot.push(publicData);
    gradingData[q.id] = sensitiveData;
  }

  return { publicSnapshot, gradingData };
}

/**
 * Splits a question into public and sensitive components.
 */
function prepareSnapshot(
  q: Question,
  shuffleOptions: boolean,
): { publicData: any; sensitiveData: any } {
  // 1. Common Base Data (Guaranteed for all types)
  const baseData: any = {
    id: q.id,
    type: q.type,
    text: q.text,
    points: q.points ?? 10,
    order: q.order ?? 0,
    difficulty: q.difficulty || "medium",
    groupId: q.groupId || "",
  };

  const sensitiveData: any = {
    updated_at: new Date().toISOString(),
  };

  // 2. Type-Specific Logic (Strict White-Listing)
  switch (q.type) {
    case "CODE":
      baseData.languages = q.languages || [];
      baseData.starterCodes = q.starterCodes || {};

      // Clean Signatures to remove undefined targetMutationArg
      baseData.signatures = Object.fromEntries(
        Object.entries(q.signatures || {}).map(([lang, sig]: [string, any]) => {
          const cleanSig = { ...sig };
          if (cleanSig.targetMutationArg === undefined)
            delete cleanSig.targetMutationArg;
          return [lang, cleanSig];
        }),
      );

      const cleanTC = (tc: any) => {
        // 1. Start with a full copy of all database fields (preserves 'output', etc.)
        const obj: any = { ...tc };

        // 2. Apply safe defaults for the execution engine
        if (obj.id === undefined) obj.id = null;
        if (obj.inputs === undefined) obj.inputs = {};

        // 3. Remove any 'undefined' keys to satisfy Firestore
        return Object.fromEntries(
          Object.entries(obj).filter(([_, v]) => v !== undefined),
        );
      };

      // Sanitize Public Test Cases
      baseData.publicTestCases = (q.publicTestCases || []).map(cleanTC);

      // Sensitive Coding Data (Ensuring Hidden Cases are also sanitized)
      sensitiveData.hiddenTestCases = (q.hiddenTestCases || []).map(cleanTC);
      sensitiveData.solutions = q.solutions || {};
      break;

    case "MCQ":
    case "MULTI_SELECT":
      const options = q.options || [];
      baseData.options = shuffleOptions
        ? [...options].sort(() => Math.random() - 0.5)
        : options;

      // Sensitive MCQ Data
      sensitiveData.correctAnswers = q.correctAnswers || [];
      break;

    case "TEXT":
      // Text questions only need the common base data
      break;

    default:
      // Fallback for unknown types (safe default)
      break;
  }

  // Final cleanup: Remove any undefined values
  const publicData = Object.fromEntries(
    Object.entries(baseData).filter(([_, v]) => v !== undefined),
  );

  const finalSensitiveData = Object.fromEntries(
    Object.entries(sensitiveData).filter(([_, v]) => v !== undefined),
  );

  return { publicData, sensitiveData: finalSensitiveData };
}
