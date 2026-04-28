export interface AIModel {
  id: string;
  name: string;
  description: string;
  tier: "Flash" | "Pro" | "Lite";
  provider: "Google" | "OpenRouter" | "Groq";
}

export const SUPPORTED_MODELS: AIModel[] = [
  // --- Google Gemini Models ---
  {
    id: "gemini-3.0-flash",
    name: "Gemini 3 Flash",
    description: "Newest frontier model, balanced for speed and intelligence.",
    tier: "Flash",
    provider: "Google"
  },
  {
    id: "gemini-3.1-flash-lite-preview",
    name: "Gemini 3.1 Flash Lite",
    description: "Ultra-fast and cost-efficient lightweight model.",
    tier: "Lite",
    provider: "Google"
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    description: "Stable and reliable performance for heavy lifting.",
    tier: "Flash",
    provider: "Google"
  },
  {
    id: "gemini-2.5-flash-lite",
    name: "Gemini 2.5 Flash Lite",
    description: "Proven efficiency for fast responses.",
    tier: "Lite",
    provider: "Google"
  },
  
  // --- OpenRouter Models ---
  {
    id: "google/gemma-4-26b-a4b-it:free", 
    name: "Gemma",
    description: "Google's free open-weights model via OpenRouter.",
    tier: "Flash",
    provider: "OpenRouter"
  },


  // --- Groq Models ---
  {
    id: "openai/gpt-oss-120b",
    name: "GPT OSS 120B",
    description: "Ultra-fast large open-source model via Groq.",
    tier: "Pro",
    provider: "Groq"
  },
  {
    id: "openai/gpt-oss-20b",
    name: "GPT OSS 20B",
    description: "Lightning fast smaller open-source model via Groq.",
    tier: "Flash",
    provider: "Groq"
  }
];

export const DEFAULT_MODEL_ID = "gemini-2.5-flash";
