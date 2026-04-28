import { GeminiEngine } from "./engines/google-gemini";
import { OpenAICompatibleEngine } from "./engines/openai-compatible";
import { AIEngine } from "./types";
import { DEFAULT_MODEL_ID, SUPPORTED_MODELS } from "./models";

export function getAIEngine(modelId: string = DEFAULT_MODEL_ID): AIEngine {
  const model = SUPPORTED_MODELS.find(m => m.id === modelId) || SUPPORTED_MODELS.find(m => m.id === DEFAULT_MODEL_ID)!;

  if (model.provider === "OpenRouter") {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY is not configured.");
    }
    return new OpenAICompatibleEngine(apiKey, "https://openrouter.ai/api/v1", model.id);
  }

  if (model.provider === "Groq") {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("GROQ_API_KEY is not configured.");
    }
    return new OpenAICompatibleEngine(apiKey, "https://api.groq.com/openai/v1", model.id);
  }

  // Default to Google Gemini
  const apiKey = process.env.GOOGLE_AI_STUDIO_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_AI_STUDIO_API_KEY is not configured.");
  }
  return new GeminiEngine(apiKey, model.id);
}
