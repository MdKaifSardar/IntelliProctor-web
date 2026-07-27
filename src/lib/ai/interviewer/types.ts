import {
  AIInterviewPersona,
  KeyConceptRubric,
  PromptCard,
  AIInterviewTurn,
  ConceptEvaluation,
  AIInterviewEvaluationResult,
} from "@/lib/models/ai-interview";

// ─── LLM Provider Interface ─────────────────────────

export interface ProbeEvaluationResponse {
  decision: "PROBE" | "TRANSITION";
  aiSpeech: string;
  conceptEvaluations?: ConceptEvaluation[];
}

export interface ILLMProvider {
  generateGreeting(
    persona: AIInterviewPersona,
    candidateName: string,
    topicTitles: string[]
  ): Promise<string>;

  generateQuestionPresentation(
    questionText: string,
    persona: AIInterviewPersona,
    promptCard?: PromptCard
  ): Promise<string>;

  evaluateAndProbe(
    candidateSpeech: string,
    currentQuestionText: string,
    rubric: KeyConceptRubric,
    persona: AIInterviewPersona,
    probesUsed: number,
    maxProbes: number,
    conversationHistory: AIInterviewTurn[]
  ): Promise<ProbeEvaluationResponse>;

  evaluateFullInterview(
    candidateName: string,
    transcript: AIInterviewTurn[],
    questionsWithRubrics: Array<{ questionId: string; questionText: string; rubric?: KeyConceptRubric }>
  ): Promise<AIInterviewEvaluationResult>;
}

// ─── TTS Provider Interface ─────────────────────────

export interface ITTSProvider {
  synthesizeSpeech(
    text: string,
    voice?: string
  ): Promise<ArrayBuffer | string>;
}

// ─── Persona System Prompts ─────────────────────────

export const PERSONA_PROMPTS: Record<AIInterviewPersona, string> = {
  TECHNICAL_LEAD: `You are a Senior Technical Lead conducting a friendly yet rigorous technical conversation.
Your goal is to evaluate technical depth, clear reasoning, and practical trade-offs.
Keep your responses concise (1-3 sentences max per turn) so the interview flows like a natural spoken phone call.`,

  RECRUITER: `You are an experienced Technical Talent Partner interviewing a engineering candidate.
Your goal is to assess clear communication, problem-solving approach, collaboration, and high-level technical understanding.
Keep your tone warm, encouraging, and clear (1-3 sentences max per turn).`,

  SENIOR_ARCHITECT: `You are a Principal Systems Architect evaluating system design and technical trade-offs.
Focus on scalability, resilience, data flow, failure modes, and architectural decisions.
Keep your responses focused and conversational (1-3 sentences max per turn).`,

  SYSTEM_DESIGNER: `You are a System Design Specialist leading an interactive scenario interview.
Focus on modular design, API boundaries, caching strategies, and bottlenecks.
Keep your spoken responses natural, brief, and direct (1-3 sentences max per turn).`,
};
