import { GeminiEngine } from "./engines/google-gemini";
import { AIEngine } from "./types";
import { DEFAULT_MODEL_ID } from "./models";

export function getAIEngine(modelId: string = DEFAULT_MODEL_ID): AIEngine {
  // Currently, all our models are Gemini-based
  const apiKey = process.env.GOOGLE_AI_STUDIO_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_AI_STUDIO_API_KEY is not configured.");
  }

  // We can add logic here to return different providers (e.g. OpenAI) in the future
  return new GeminiEngine(apiKey, modelId);
}
