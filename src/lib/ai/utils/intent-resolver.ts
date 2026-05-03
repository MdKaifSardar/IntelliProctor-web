import { AITask } from "../prompts";
import { ROUTER_SYSTEM_PROMPT } from "../prompts/router-prompt";
import { OpenAICompatibleEngine } from "../engines/openai-compatible";
import { extractJson } from "../utils";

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

    const response = await engine.chat(
      [],
      `USER PROMPT: ${prompt}`,
      undefined,
      systemPrompt,
    );
    const rawJson = extractJson(response.message);
    const parsed = JSON.parse(rawJson);

    return {
      tasks: parsed.tasks || ["CHAT"],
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
  if (["mcq", "choice", "option", "select", "quiz"].some((k) => p.includes(k)))
    tasks.push("MCQ");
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
