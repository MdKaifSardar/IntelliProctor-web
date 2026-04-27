/**
 * Use this utility to canonicalize and validate AI-proposed questions.
 */

import { QuestionType, QuestionDifficulty } from "@/lib/models/question";

/**
 * Normalizes question text to a unique signature for duplicate detection.
 * Strips casing, punctuation, and extra whitespace.
 */
export function getQuestionSignature(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, "") // Strip punctuation
    .trim()
    .replace(/\s+/g, " ");   // Compress multiple spaces
}

/**
 * Maps common AI hallucinations for QuestionType to the internal enum.
 */
export function mapQuestionType(type: string): QuestionType {
  const t = type.toLowerCase().trim();
  
  if (t.includes("multiple") && t.includes("select")) return "MULTI_SELECT";
  if (t.includes("checkbox")) return "MULTI_SELECT";
  if (t.includes("mcq")) return "MCQ";
  if (t.includes("single") && t.includes("select")) return "MCQ";
  if (t.includes("choice") || t.includes("choose")) return "MCQ";
  if (t.includes("short") || t.includes("text") || t.includes("open")) return "TEXT";
  if (t.includes("code") || t.includes("programming") || t.includes("script")) return "CODE";

  // Final fallback or throw
  const upper = t.toUpperCase() as any;
  const validTypes = ["MCQ", "MULTI_SELECT", "TEXT", "CODE"];
  if (validTypes.includes(upper)) return upper;

  throw new Error(`Unsupported question type: "${type}"`);
}

/**
 * Normalizes Difficulty
 */
export function mapQuestionDifficulty(diff: string): QuestionDifficulty {
  const d = diff.toLowerCase().trim();
  if (d.includes("easy")) return "easy";
  if (d.includes("hard") || d.includes("difficult")) return "hard";
  return "medium";
}

/**
 * Robustly validates a proposed question from the AI.
 */
export function validateAIQuestion(q: any): any {
  if (!q.text || typeof q.text !== "string") {
    throw new Error("Question text is missing or invalid.");
  }

  const mappedType = mapQuestionType(q.type || "");
  const mappedDiff = mapQuestionDifficulty(q.difficulty || "medium");

  // Basic structure check
  const validated: any = {
    ...q,
    type: mappedType,
    difficulty: mappedDiff,
    points: typeof q.points === "number" ? q.points : 10,
    groupName: q.groupName?.trim() || "General",
  };

  // Choice-based validation
  if (mappedType === "MCQ" || mappedType === "MULTI_SELECT") {
    if (!q.options || !Array.isArray(q.options) || q.options.length < 2) {
      throw new Error(`Question "${q.text.substring(0, 20)}..." requires at least 2 options.`);
    }
    if (!q.correctAnswers || !Array.isArray(q.correctAnswers) || q.correctAnswers.length === 0) {
      throw new Error(`Question "${q.text.substring(0, 20)}..." is missing correct answers.`);
    }

    // Normalize correct answers: AI sometimes returns indices or case mismatches
    validated.correctAnswers = q.correctAnswers.map((ca: any) => {
      if (typeof ca === "number") return q.options[ca] || ""; // Handle numeric index hallucination
      return ca;
    }).filter((ca: string) => q.options.includes(ca));

    if (validated.correctAnswers.length === 0) {
      throw new Error(`None of the correct answers for "${q.text.substring(0, 20)}..." match the provided options.`);
    }
  }

  // Coding specific validation
  if (mappedType === "CODE") {
    if (!q.languages || !Array.isArray(q.languages) || q.languages.length === 0) {
      throw new Error(`Coding question "${q.text.substring(0, 20)}..." must have at least one language selected.`);
    }
    validated.entryPoints = q.entryPoints || {};
    validated.returnTypes = q.returnTypes || {};
  }

  return validated;
}
