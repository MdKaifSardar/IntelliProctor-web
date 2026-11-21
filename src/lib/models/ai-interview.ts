import { z } from "zod";

// ─── AI Interview States & Personas ─────────────────

export const AIInterviewStateSchema = z.enum([
  "GREETING",
  "QUESTION_PRESENT",
  "LISTEN",
  "EVALUATE_PROBE",
  "NEXT_QUESTION",
  "COMPLETED",
]);
export type AIInterviewState = z.infer<typeof AIInterviewStateSchema>;

export const AIInterviewPersonaSchema = z.enum([
  "TECHNICAL_LEAD",
  "RECRUITER",
  "SENIOR_ARCHITECT",
  "SYSTEM_DESIGNER",
]);
export type AIInterviewPersona = z.infer<typeof AIInterviewPersonaSchema>;

export const LLMProviderTypeSchema = z.enum([
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "openai-gpt4o",
]);
export type LLMProviderType = z.infer<typeof LLMProviderTypeSchema>;

export const TTSProviderTypeSchema = z.enum([
  "edge-tts",
  "web-speech",
]);
export type TTSProviderType = z.infer<typeof TTSProviderTypeSchema>;

// ─── AI Interview Configuration ─────────────────────

export const AIInterviewConfigSchema = z.object({
  persona: AIInterviewPersonaSchema.default("TECHNICAL_LEAD"),
  voice: z.string().default("en-US-AndrewMultilingualNeural"),
  llm_provider: LLMProviderTypeSchema.default("gemini-2.5-flash"),
  tts_provider: TTSProviderTypeSchema.default("edge-tts"),
  vad_silence_ms: z.number().int().default(2000),
  allow_interrupt: z.boolean().default(true),
  max_probes_per_question: z.number().int().min(1).max(5).default(3),
  enable_prompt_cards: z.boolean().default(true),
});

export type AIInterviewConfig = z.infer<typeof AIInterviewConfigSchema>;

// ─── Key Concept Rubric & Visual Prompt Cards ───────

export const KeyConceptSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  description: z.string().optional(),
  weight: z.number().default(20),
  criteria: z.string().optional().default("Demonstrates technical understanding"),
});
export type KeyConcept = z.infer<typeof KeyConceptSchema>;

export const PromptCardSchema = z.object({
  title: z.string().optional().default("Visual Reference"),
  card_type: z.union([
    z.enum(["TEXT", "DIAGRAM", "CODE_SNIPPET", "ARCHITECTURE", "CODE"]),
    z.string()
  ]).default("TEXT"),
  content: z.string().default(""),
  image_url: z.string().optional(),
});
export type PromptCard = z.infer<typeof PromptCardSchema>;

export const KeyConceptRubricSchema = z.object({
  key_concepts: z.array(KeyConceptSchema).default([]),
  prompt_card: PromptCardSchema.optional(),
  system_prompt_override: z.string().optional(),
  scoring_guide: z.string().optional(),
});
export type KeyConceptRubric = z.infer<typeof KeyConceptRubricSchema>;

// ─── Transcript Turn Records ────────────────────────

export const TurnSpeakerSchema = z.enum(["AI", "CANDIDATE"]);
export type TurnSpeaker = z.infer<typeof TurnSpeakerSchema>;

export const TurnTypeSchema = z.enum([
  "GREETING",
  "QUESTION",
  "PROBE",
  "ANSWER",
  "TRANSITION",
]);
export type TurnType = z.infer<typeof TurnTypeSchema>;

export const AIInterviewTurnSchema = z.object({
  id: z.string(),
  speaker: TurnSpeakerSchema,
  text: z.string(),
  timestamp: z.string(),
  question_id: z.string().optional(),
  turn_type: TurnTypeSchema.optional(),
  interrupted: z.boolean().optional(),
  confidence: z.number().optional(),
});
export type AIInterviewTurn = z.infer<typeof AIInterviewTurnSchema>;

// ─── Evaluation & Rubric Scoring ────────────────────

export const ConceptEvaluationSchema = z.object({
  concept_id: z.string(),
  concept_name: z.string(),
  demonstrated: z.boolean(),
  score: z.number().min(0).max(100),
  feedback: z.string(),
});
export type ConceptEvaluation = z.infer<typeof ConceptEvaluationSchema>;

export const AIQuestionEvaluationSchema = z.object({
  question_id: z.string(),
  question_text: z.string(),
  order: z.number().default(0),
  score: z.number().min(0).max(100),
  concept_evaluations: z.array(ConceptEvaluationSchema),
  probes_used: z.number().int().default(0),
  summary: z.string(),
  candidate_strengths: z.array(z.string()).default([]),
  candidate_improvements: z.array(z.string()).default([]),
  transcript: z.array(AIInterviewTurnSchema).default([]),
  evaluated_at: z.string().optional(),
});
export type AIQuestionEvaluation = z.infer<typeof AIQuestionEvaluationSchema>;

export const AIInterviewEvaluationResultSchema = z.object({
  overall_score: z.number().min(0).max(100),
  technical_depth_score: z.number().min(0).max(100),
  communication_score: z.number().min(0).max(100),
  problem_solving_score: z.number().min(0).max(100),
  summary: z.string(),
  question_evaluations: z.array(AIQuestionEvaluationSchema),
  key_strengths: z.array(z.string()).default([]),
  areas_for_growth: z.array(z.string()).default([]),
  evaluated_at: z.string(),
});
export type AIInterviewEvaluationResult = z.infer<typeof AIInterviewEvaluationResultSchema>;
