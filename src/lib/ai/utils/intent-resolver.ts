import { z } from "zod";
import { AITask } from "../prompts";
import { ROUTER_SYSTEM_PROMPT } from "../prompts/router-prompt";
import { OpenAICompatibleEngine } from "../engines/openai-compatible";
import { extractJson } from "../utils";

/**
 * SCHEMA: THE ROUTER DECISION
 */
export const RouterResponseSchema = z.object({
  tasks: z.array(z.enum(["CODE", "MCQ", "MULTI_SELECT", "SYLLABUS", "TEXT", "CHAT", "INVALID_INTENT"])),
  hasReference: z.boolean(),
  reference: z.object({
    index: z.number(),
    keyword: z.string(),
  }).nullable(),
  confidence: z.number().optional(),
});

export type RouterResponse = z.infer<typeof RouterResponseSchema>;

export interface ContextHints {
  hasExplicitContext: boolean;
  itemTypes?: string[];
  lastIntent?: string[];
}

export interface ResolvedRouting {
  tasks: AITask[];
  hasReference: boolean;
  reference: {
    index: number;
    keyword: string;
  } | null;
  source: "AI" | "KEYWORD" | "DEFAULT";
}

async function resolveWithAI(
  prompt: string,
  hints: ContextHints,
): Promise<ResolvedRouting | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;

  const engine = new OpenAICompatibleEngine(
    apiKey,
    "https://api.groq.com/openai/v1",
    "openai/gpt-oss-120b",
  );

  try {
    const hintsStr = `
### CONTEXT HINTS:
- Explicit Context Present: ${hints.hasExplicitContext}
- Attached Item Types: ${hints.itemTypes?.join(", ") || "None"}
- Last Message Intent: ${hints.lastIntent?.join(", ") || "None"}
`;

    const systemPrompt = hints.hasExplicitContext
      ? ROUTER_SYSTEM_PROMPT +
        `\n\nCRITICAL: User is in REVIEW mode. FOCUS on Action Intent using these hints:\n${hintsStr}`
      : ROUTER_SYSTEM_PROMPT;

    // Pass the RouterResponseSchema for targeted validation
    const parsed = await engine.chat<RouterResponse>(
      [],
      `USER PROMPT: ${prompt}`,
      undefined,
      systemPrompt,
      RouterResponseSchema,
    );

    return {
      tasks: (parsed.tasks as AITask[]) || ["CHAT"],
      hasReference: hints.hasExplicitContext ? false : !!parsed.hasReference,
      reference: hints.hasExplicitContext ? null : parsed.reference || null,
      source: "AI",
    };
  } catch (err) {
    console.error("AI Router Failure:", err);
    return null;
  }
}

export function resolveWithKeywords(prompt: string): ResolvedRouting {
  const p = prompt.toLowerCase();
  const tasks: AITask[] = [];

  // 1. ACTION CHECK (Is the user trying to Generate or Modify a DB entity?)
  const isGenerating = ["generate", "create", "new", "make", "build", "give me"].some(k => p.includes(k));
  const isModifying = ["update", "fix", "change", "rewrite", "modify", "refactor"].some(k => p.includes(k));
  const isGeneratorAction = isGenerating || isModifying;

  // 2. TOPIC MAPPING (Only map to generator intents if an action is present)
  if (isGeneratorAction) {
    if (["code", "python", "java", "js", "function", "signature", "program"].some((k) => p.includes(k)))
      tasks.push("CODE");
    
    if (["multi select", "multiple correct", "checkbox"].some((k) => p.includes(k)))
      tasks.push("MULTI_SELECT");
    else if (["mcq", "option", "choice", "select", "quiz"].some((k) => p.includes(k)))
      tasks.push("MCQ");
    
    if (["essay", "text", "subjective"].some((k) => p.includes(k)))
      tasks.push("TEXT");
    
    if (["syllabus", "topics", "curriculum"].some((k) => p.includes(k)))
      tasks.push("SYLLABUS");
  }

  // 3. FALLBACK TO CHAT
  if (tasks.length === 0) tasks.push("CHAT");

  let reference = null;
  let hasReference = false;

  if (
    ["last one", "previous", "that", "it", "fix", "change"].some((k) =>
      p.includes(k),
    )
  ) {
    hasReference = true;
    reference = { index: 0, keyword: "" };
  }

  return { tasks, hasReference, reference, source: "KEYWORD" };
}

export async function resolveRouting(
  prompt: string,
  hints: ContextHints = { hasExplicitContext: false },
): Promise<ResolvedRouting> {
  const aiResult = await resolveWithAI(prompt, hints);
  if (aiResult) return aiResult;
  return resolveWithKeywords(prompt);
}
