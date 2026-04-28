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
    id: "google/gemini-2.0-flash-lite-preview-02-05:free", // Example OpenRouter Free model
    name: "Gemini 2.0 Flash Lite",
    description: "Free fast model routed via OpenRouter.",
    tier: "Lite",
    provider: "OpenRouter"
  },
  {
    id: "meta-llama/llama-3-8b-instruct:free", // Example OpenRouter Free model
    name: "Llama 3 8B Instruct",
    description: "Free fast open-source model via OpenRouter.",
    tier: "Flash",
    provider: "OpenRouter"
  },

  // --- Groq Models ---
  {
    id: "llama3-8b-8192", // Example Groq model
    name: "Llama 3 8B",
    description: "Ultra-fast LPU inference via Groq.",
    tier: "Flash",
    provider: "Groq"
  },
  {
    id: "mixtral-8x7b-32768", // Example Groq model
    name: "Mixtral 8x7B",
    description: "Powerful MOE model running at lightning speed.",
    tier: "Pro",
    provider: "Groq"
  }
];

export const DEFAULT_MODEL_ID = "gemini-2.5-flash";
