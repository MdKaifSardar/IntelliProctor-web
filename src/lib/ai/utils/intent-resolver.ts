import { z } from "zod";
import { AITask } from "../prompts";
import { ROUTER_SYSTEM_PROMPT } from "../prompts/router-prompt";
import { OpenAICompatibleEngine } from "../engines/openai-compatible";
import { extractJson } from "../utils";

/**
 * SCHEMA: THE ROUTER DECISION
 */
export const RouterResponseSchema = z.object({
  tasks: z.array(z.enum(["CODE", "MCQ", "MULTI_SELECT", "SYLLABUS", "TEXT", "CHAT"])),
  hasReference: z.boolean(),
  reference: z.object({
    index: z.number(),
    keyword: z.string(),
  }).nullable(),
  confidence: z.number().optional(),
});

export type RouterResponse = z.infer<typeof RouterResponseSchema>;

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
  skipContext: boolean,
): Promise<ResolvedRouting | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;

  const engine = new OpenAICompatibleEngine(
    apiKey,
    "https://api.groq.com/openai/v1",
    "openai/gpt-oss-120b",
  );

  try {
    const systemPrompt = skipContext
      ? ROUTER_SYSTEM_PROMPT +
        "\n\nCRITICAL: Skip context detection. Only return 'tasks' and set 'hasReference' to false."
      : ROUTER_SYSTEM_PROMPT;

    // Pass the RouterResponseSchema for targeted validation
    const parsed = await engine.chat<RouterResponse>(
      [],
      `USER PROMPT: ${prompt}`,
      undefined,
      systemPrompt,
      RouterResponseSchema,
    );

    console.log(">>> [ROUTER AI OUTPUT]:", JSON.stringify(parsed, null, 2));

    return {
      tasks: (parsed.tasks as AITask[]) || ["CHAT"],
      hasReference: skipContext ? false : !!parsed.hasReference,
      reference: skipContext ? null : parsed.reference || null,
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

  if (
    [
      "code",
      "python",
      "java",
      "js",
      "function",
      "signature",
      "algorithm",
      "program",
    ].some((k) => p.includes(k))
  )
    tasks.push("CODE");
  if (["multi select", "multiple correct", "checkbox", "choices"].some((k) => p.includes(k)))
    tasks.push("MULTI_SELECT");
  else if (["mcq", "choice", "option", "select", "quiz"].some((k) => p.includes(k)))
    tasks.push("MCQ");
  if (["theory", "essay", "explain", "text"].some((k) => p.includes(k)))
    tasks.push("TEXT");
  if (["syllabus", "topics", "curriculum"].some((k) => p.includes(k)))
    tasks.push("SYLLABUS");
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
  skipContext: boolean = false,
): Promise<ResolvedRouting> {
  const aiResult = await resolveWithAI(prompt, skipContext);
  if (aiResult) return aiResult;
  return resolveWithKeywords(prompt);
}
