import { Question } from "@/lib/models/question";
import { BlueprintRule } from "@/lib/actions/interview/actions";

export interface DualSnapshot {
  publicSnapshot: any[];
  gradingData: Record<string, {
    correctAnswers?: string[];
    hiddenTestCases?: any[];
    solutions?: Record<string, string>;
  }>;
}

/**
 * Samples questions based on a blueprint and returns a dual snapshot:
 * 1. publicSnapshot: Safe for client-side (no hidden tests, no answers).
 * 2. gradingData: Sensitive data for server-side evaluation only.
 */
export function sampleQuestions(
  blueprint: BlueprintRule[],
  availableQuestions: Question[],
  shuffleOptions: boolean = false
): DualSnapshot {
  const result: Question[] = [];
  
  if (!blueprint || blueprint.length === 0) {
    result.push(...availableQuestions);
  } else {
    // Group available questions for fast lookup
    const pools: Record<string, Question[]> = availableQuestions.reduce((acc, q) => {
      const gid = q.groupId || "untagged";
      if (!acc[gid]) acc[gid] = [];
      acc[gid].push(q);
      return acc;
    }, {} as Record<string, Question[]>);

    // Process each blueprint rule
    for (const rule of blueprint) {
      const pool = pools[rule.groupId] || [];
      
      if (pool.length < rule.count) {
        const groupName = rule.groupId === "" ? "Untagged Questions" : rule.groupId;
        throw new Error(
          `Insufficient questions in group "${groupName}". Required: ${rule.count}, Available: ${pool.length}`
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
function prepareSnapshot(q: Question, shuffleOptions: boolean): { publicData: any, sensitiveData: any } {
  const { 
    id,
    correctAnswers, 
    hiddenTestCases, 
    solution,
    groupId, 
    difficulty, 
    order, 
    // Metadata below is preserved in ...safeQuestionData unless explicitly destructured
    ...safeQuestionData 
  } = q as any;
  
  const publicSnapshot = { 
    id, 
    ...safeQuestionData,
    // Explicitly ensure coding metadata is present
    entryPoints: q.entryPoints || {},
    returnTypes: q.returnTypes || {}
  };

  if (shuffleOptions && publicSnapshot.options && publicSnapshot.options.length > 0) {
    publicSnapshot.options = [...publicSnapshot.options].sort(() => Math.random() - 0.5);
  }

  // Public data: Visible to the proctor/student
  const publicData = Object.fromEntries(
    Object.entries(publicSnapshot).filter(([_, v]) => v !== undefined)
  );

  // Sensitive data: For grading engine only
  const sensitiveData = Object.fromEntries(
    Object.entries({
      correctAnswers,
      hiddenTestCases,
      solutions: q.solutions // Map of solutions
    }).filter(([_, v]) => v !== undefined)
  );

  return { publicData, sensitiveData };
}
