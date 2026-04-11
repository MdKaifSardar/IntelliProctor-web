import { Question } from "@/lib/actions/question/actions";
import { BlueprintRule } from "@/lib/actions/interview/actions";

/**
 * Samples questions based on a blueprint.
 * Throws an error if any blueprint rule cannot be satisfied.
 */
export function sampleQuestions(
  blueprint: BlueprintRule[],
  availableQuestions: Question[],
  shuffleOptions: boolean = false
): any[] {
  // If no blueprint, return all questions in their original order (fallback)
  if (!blueprint || blueprint.length === 0) {
    return availableQuestions.map((q) => prepareSnapshot(q, shuffleOptions));
  }

  const result: any[] = [];
  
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

  // Final preparation of snapshot (including option shuffling if enabled)
  return result.map((q) => prepareSnapshot(q, shuffleOptions));
}

/**
 * Prepares a question for snapshotting, optionally shuffling options.
 */
function prepareSnapshot(q: Question, shuffleOptions: boolean): any {
  // Strictly destructure and exclude correctAnswers to prevent security leakage,
  // and exclude metadata like groupId, difficulty, order to optimize bandwidth payload.
  const { correctAnswers, groupId, difficulty, order, ...safeQuestionData } = q as any;
  
  const snapshot = { ...safeQuestionData };

  if (shuffleOptions && snapshot.options && snapshot.options.length > 0) {
    // Shuffle options
    const shuffled = [...snapshot.options].sort(() => Math.random() - 0.5);
    snapshot.options = shuffled;
  }

  // Firestore natively crashes on `undefined` values. Forcefully strip them from memory.
  const cleanSnapshot = Object.fromEntries(
    Object.entries(snapshot).filter(([_, v]) => v !== undefined)
  );

  return cleanSnapshot;
}
