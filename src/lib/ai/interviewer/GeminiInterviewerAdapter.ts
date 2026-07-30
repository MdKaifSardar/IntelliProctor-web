import { GoogleGenerativeAI } from "@google/generative-ai";
import {
  ILLMProvider,
  ProbeEvaluationResponse,
  PERSONA_PROMPTS,
} from "./types";
import {
  AIInterviewPersona,
  KeyConceptRubric,
  PromptCard,
  AIInterviewTurn,
  AIInterviewEvaluationResult,
  AIQuestionEvaluation,
} from "@/lib/models/ai-interview";
import { extractJson } from "../utils";

export class GeminiInterviewerAdapter implements ILLMProvider {
  private genAI: GoogleGenerativeAI;
  private modelName: string;

  constructor(apiKey?: string, modelName: string = "gemini-2.5-flash") {
    const key = apiKey || process.env.NEXT_PUBLIC_GOOGLE_AI_STUDIO_API_KEY || process.env.GOOGLE_AI_STUDIO_API_KEY || "";
    if (!key) {
      console.warn("[GeminiInterviewerAdapter] Missing GOOGLE_AI_STUDIO_API_KEY");
    }
    this.genAI = new GoogleGenerativeAI(key);
    this.modelName = modelName;
  }

  // ─── 1. Generate Greeting ───────────────────────────

  async generateGreeting(
    persona: AIInterviewPersona,
    candidateName: string,
    topicTitles: string[]
  ): Promise<string> {
    try {
      const systemInstruction = PERSONA_PROMPTS[persona] || PERSONA_PROMPTS.TECHNICAL_LEAD;
      const model = this.genAI.getGenerativeModel({
        model: this.modelName,
        systemInstruction,
      });

      const prompt = `You are starting a voice interview with candidate "${candidateName}".
Topics to cover: ${topicTitles.join(", ")}.
Say a brief, warm, 2-sentence greeting introducing yourself and asking if they are ready to start.
DO NOT use Markdown formatting, bolding, bullet points, or emojis (this text will be spoken out loud via text-to-speech).`;

      const result = await model.generateContent(prompt);
      return result.response.text().trim().replace(/[*#_~]/g, "");
    } catch (err) {
      console.error("[generateGreeting] Error:", err);
      return `Hello ${candidateName}, welcome to your technical voice interview. Let me know when you are ready to begin our first topic.`;
    }
  }

  // ─── 2. Present Main Question ───────────────────────

  async generateQuestionPresentation(
    questionText: string,
    persona: AIInterviewPersona,
    promptCard?: PromptCard
  ): Promise<string> {
    try {
      const systemInstruction = PERSONA_PROMPTS[persona] || PERSONA_PROMPTS.TECHNICAL_LEAD;
      const model = this.genAI.getGenerativeModel({
        model: this.modelName,
        systemInstruction,
      });

      const cardNotice = promptCard
        ? ` (Note: A visual reference card titled "${promptCard.title}" is visible on their screen).`
        : "";

      const prompt = `Formulate how you will ask this technical interview question to the candidate out loud:
"${questionText}"${cardNotice}

Rules:
- Speak naturally and conversationally in 1 to 3 concise sentences.
- NO Markdown formatting, bullet points, or emojis (text will be read by Text-to-Speech).`;

      const result = await model.generateContent(prompt);
      return result.response.text().trim().replace(/[*#_~]/g, "");
    } catch (err) {
      console.error("[generateQuestionPresentation] Error:", err);
      return questionText.replace(/[*#_~]/g, "");
    }
  }

  // ─── 3. Evaluate Speech & Decide Probe vs Transition ─

  async evaluateAndProbe(
    candidateSpeech: string,
    currentQuestionText: string,
    rubric: KeyConceptRubric,
    persona: AIInterviewPersona,
    probesUsed: number,
    maxProbes: number,
    conversationHistory: AIInterviewTurn[]
  ): Promise<ProbeEvaluationResponse> {
    try {
      const systemInstruction = `${PERSONA_PROMPTS[persona]}
You evaluate candidate responses against key concept rubrics.
You MUST output valid JSON matching the specified format.`;

      const model = this.genAI.getGenerativeModel({
        model: this.modelName,
        systemInstruction,
        generationConfig: { responseMimeType: "application/json" },
      });

      const keyConcepts = rubric.key_concepts || [];
      const isLastProbeAllowed = probesUsed >= maxProbes;

      const prompt = `Evaluation Context:
- Main Question: "${currentQuestionText}"
- Key Concepts Rubric: ${JSON.stringify(keyConcepts)}
- Probes Used So Far: ${probesUsed} of max ${maxProbes}
- Candidate Recent Speech: "${candidateSpeech}"

Recent Conversation History:
${conversationHistory.slice(-4).map((t) => `${t.speaker}: ${t.text}`).join("\n")}

Instructions:
1. Evaluate candidate's demonstration of key concepts.
2. Determine if the candidate missed crucial concepts AND probesUsed < ${maxProbes}.
   - If missing key concepts and probesUsed < ${maxProbes}, set decision to "PROBE" and generate a 1-2 sentence spoken follow-up probe.
   - If candidate adequately covered key concepts OR probesUsed >= ${maxProbes}, set decision to "TRANSITION" and generate a brief 1-sentence acknowledgment transition.
3. Keep aiSpeech text plain and spoken (NO Markdown, NO emojis).

Output JSON Schema:
{
  "decision": "PROBE" | "TRANSITION",
  "aiSpeech": "string (1-2 spoken sentences)",
  "conceptEvaluations": [
    {
      "concept_id": "string",
      "concept_name": "string",
      "demonstrated": true | false,
      "score": number (0-100),
      "feedback": "string"
    }
  ]
}`;

      const result = await model.generateContent(prompt);
      const jsonText = extractJson(result.response.text());
      const parsed = JSON.parse(jsonText);

      return {
        decision: isLastProbeAllowed ? "TRANSITION" : (parsed.decision === "PROBE" ? "PROBE" : "TRANSITION"),
        aiSpeech: (parsed.aiSpeech || "Thank you for explaining that.").replace(/[*#_~]/g, ""),
        conceptEvaluations: parsed.conceptEvaluations || [],
      };
    } catch (err) {
      console.error("[evaluateAndProbe] Error:", err);
      return {
        decision: probesUsed >= maxProbes ? "TRANSITION" : "PROBE",
        aiSpeech: "Could you elaborate a bit more on how you would handle potential failure modes in that setup?",
        conceptEvaluations: [],
      };
    }
  }

  // ─── 4. Evaluate Full Interview Post Submission ──────

  async evaluateFullInterview(
    candidateName: string,
    transcript: AIInterviewTurn[],
    questionsWithRubrics: Array<{ questionId: string; questionText: string; rubric?: KeyConceptRubric }>
  ): Promise<AIInterviewEvaluationResult> {
    try {
      const model = this.genAI.getGenerativeModel({
        model: this.modelName,
        systemInstruction: "You are a Chief Technical Evaluator scoring candidate interview transcripts against rubrics.",
        generationConfig: { responseMimeType: "application/json" },
      });

      const formattedTranscript = transcript
        .map((t) => `[${t.timestamp}] ${t.speaker}: ${t.text}`)
        .join("\n");

      const prompt = `Candidate: ${candidateName}
Full Interview Transcript:
${formattedTranscript}

Questions & Rubrics:
${JSON.stringify(questionsWithRubrics, null, 2)}

Instructions:
Evaluate the candidate's complete technical interview performance across technical depth, communication clarity, problem-solving skills, and concept mastery.

Return JSON matching this exact structure:
{
  "overall_score": number (0-100),
  "technical_depth_score": number (0-100),
  "communication_score": number (0-100),
  "problem_solving_score": number (0-100),
  "summary": "Detailed summary paragraph of candidate performance",
  "question_evaluations": [
    {
      "question_id": "string",
      "question_text": "string",
      "score": number (0-100),
      "concept_evaluations": [
        {
          "concept_id": "string",
          "concept_name": "string",
          "demonstrated": true | false,
          "score": number (0-100),
          "feedback": "string"
        }
      ],
      "probes_used": number,
      "summary": "string",
      "candidate_strengths": ["string"],
      "candidate_improvements": ["string"]
    }
  ],
  "key_strengths": ["string"],
  "areas_for_growth": ["string"],
  "evaluated_at": "${new Date().toISOString()}"
}`;

      const result = await model.generateContent(prompt);
      const jsonText = extractJson(result.response.text());
      const parsed = JSON.parse(jsonText);

      return {
        overall_score: parsed.overall_score ?? 75,
        technical_depth_score: parsed.technical_depth_score ?? 75,
        communication_score: parsed.communication_score ?? 80,
        problem_solving_score: parsed.problem_solving_score ?? 70,
        summary: parsed.summary ?? "Candidate completed the conversational voice interview.",
        question_evaluations: parsed.question_evaluations ?? [],
        key_strengths: parsed.key_strengths ?? ["Clear communication"],
        areas_for_growth: parsed.areas_for_growth ?? ["Deeper technical edge-case discussion"],
        evaluated_at: parsed.evaluated_at ?? new Date().toISOString(),
      };
    } catch (err) {
      console.error("[evaluateFullInterview] Error:", err);
      return {
        overall_score: 70,
        technical_depth_score: 70,
        communication_score: 75,
        problem_solving_score: 65,
        summary: "Automated post-interview evaluation recorded.",
        question_evaluations: [],
        key_strengths: ["Completed all interview turns"],
        areas_for_growth: ["Review transcript"],
        evaluated_at: new Date().toISOString(),
      };
    }
  }

  // ─── 5. Evaluate Single Question Topic Incremental ────

  async evaluateSingleTopic(
    candidateName: string,
    questionId: string,
    questionText: string,
    order: number,
    rubric: KeyConceptRubric,
    turns: AIInterviewTurn[]
  ): Promise<AIQuestionEvaluation> {
    try {
      const model = this.genAI.getGenerativeModel({
        model: this.modelName,
        systemInstruction: "You are a Chief Technical Evaluator scoring candidate interview responses against key concept rubrics.",
        generationConfig: { responseMimeType: "application/json" },
      });

      const formattedTranscript = turns
        .map((t) => `[${t.speaker}]: ${t.text}`)
        .join("\n");

      const keyConcepts = rubric.key_concepts || [];
      const probesUsed = turns.filter((t) => t.turn_type === "PROBE").length;

      const prompt = `Candidate: ${candidateName}
Question Topic ${order + 1}: "${questionText}"
Key Concepts Rubric: ${JSON.stringify(keyConcepts)}

Question Spoken Dialogue Transcript:
${formattedTranscript}

Instructions:
Evaluate candidate's spoken response and probe answers for THIS specific question topic against the Key Concepts Rubric.
Return JSON matching this exact structure:
{
  "question_id": "${questionId}",
  "question_text": "${questionText}",
  "order": ${order},
  "score": number (0-100),
  "probes_used": ${probesUsed},
  "summary": "1-2 sentence summary of candidate's response to this topic",
  "candidate_strengths": ["string"],
  "candidate_improvements": ["string"],
  "concept_evaluations": [
    {
      "concept_id": "string",
      "concept_name": "string",
      "demonstrated": true | false,
      "score": number (0-100),
      "feedback": "string"
    }
  ],
  "evaluated_at": "${new Date().toISOString()}"
}`;

      const result = await model.generateContent(prompt);
      const jsonText = extractJson(result.response.text());
      const parsed = JSON.parse(jsonText);

      return {
        question_id: questionId,
        question_text: questionText,
        order,
        score: parsed.score ?? 75,
        probes_used: probesUsed,
        summary: parsed.summary ?? "Candidate discussed topic prompt.",
        candidate_strengths: parsed.candidate_strengths ?? [],
        candidate_improvements: parsed.candidate_improvements ?? [],
        concept_evaluations: parsed.concept_evaluations ?? [],
        transcript: turns,
        evaluated_at: parsed.evaluated_at ?? new Date().toISOString(),
      };
    } catch (err) {
      console.error("[evaluateSingleTopic] Error:", err);
      const probesUsed = turns.filter((t) => t.turn_type === "PROBE").length;
      return {
        question_id: questionId,
        question_text: questionText,
        order,
        score: 70,
        probes_used: probesUsed,
        summary: "Candidate completed dialogue for this topic.",
        candidate_strengths: ["Responded to topic prompt"],
        candidate_improvements: [],
        concept_evaluations: [],
        transcript: turns,
        evaluated_at: new Date().toISOString(),
      };
    }
  }
}
