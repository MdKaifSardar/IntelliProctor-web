export interface AIModel {
  id: string;
  name: string;
  description: string;
  tier: "Flash" | "Pro" | "Lite";
  provider: "Google";
}

export const SUPPORTED_MODELS: AIModel[] = [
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
  }
];

export const DEFAULT_MODEL_ID = "gemini-2.5-flash";
