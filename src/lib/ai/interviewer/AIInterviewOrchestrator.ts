import { GeminiInterviewerAdapter } from "./GeminiInterviewerAdapter";
import { VoiceController, VoiceState } from "./VoiceController";
import {
  AIInterviewState,
  AIInterviewTurn,
  AIInterviewPersona,
  KeyConceptRubric,
  PromptCard,
} from "@/lib/models/ai-interview";
import { saveTurnTranscript, submitAIInterviewSession, evaluateQuestionTopicAction } from "@/lib/actions/ai-interview/actions";

export interface QuestionData {
  questionId: string;
  order: number;
  text: string;
  rubric?: KeyConceptRubric;
  promptCard?: PromptCard;
}

export interface OrchestratorEvents {
  onStateChange?: (state: AIInterviewState) => void;
  onTurnAdded?: (turn: AIInterviewTurn) => void;
  onActiveQuestionChanged?: (question: QuestionData, index: number) => void;
  onCompleted?: () => void;
  onError?: (err: string) => void;
}

export class AIInterviewOrchestrator {
  private sessionId: string;
  private candidateName: string;
  private persona: AIInterviewPersona;
  private voice: string;
  private maxProbes: number;
  private questions: QuestionData[];
  private currentQuestionIndex: number = 0;
  private probesUsedCurrentQuestion: number = 0;

  private currentState: AIInterviewState = "GREETING";
  private transcriptHistory: AIInterviewTurn[] = [];

  private llm: GeminiInterviewerAdapter;
  private voiceController: VoiceController;
  private events: OrchestratorEvents;

  constructor(
    sessionId: string,
    candidateName: string,
    persona: AIInterviewPersona = "TECHNICAL_LEAD",
    voice: string = "en-US-AndrewMultilingualNeural",
    maxProbes: number = 3,
    questions: QuestionData[],
    initialTranscript: AIInterviewTurn[] = [],
    events: OrchestratorEvents = {}
  ) {
    this.sessionId = sessionId;
    this.candidateName = candidateName;
    this.persona = persona;
    this.voice = voice;
    this.maxProbes = maxProbes;
    this.questions = questions;
    this.transcriptHistory = [...initialTranscript];
    this.events = events;

    this.llm = new GeminiInterviewerAdapter();
    this.voiceController = new VoiceController(2000, {
      onSpeechEnded: (finalText) => this.handleCandidateSpeech(finalText),
      onInterruption: () => this.handleCandidateInterruption(),
    });
  }

  // ─── Initialize Orchestrator ────────────────────────

  public async startSession() {
    this.setState("GREETING");

    const topicTitles = this.questions.map((q, idx) => `Topic ${idx + 1}`);
    const greetingText = await this.llm.generateGreeting(
      this.persona,
      this.candidateName,
      topicTitles
    );

    await this.addTurn("AI", greetingText, "GREETING");
    await this.voiceController.speakAI(greetingText, this.voice);
  }

  // ─── Present Question ────────────────────────────────

  public async presentCurrentQuestion() {
    if (this.currentQuestionIndex >= this.questions.length) {
      await this.completeSession();
      return;
    }

    const currentQuestion = this.questions[this.currentQuestionIndex];
    this.probesUsedCurrentQuestion = 0;
    this.setState("QUESTION_PRESENT");

    if (this.events.onActiveQuestionChanged) {
      this.events.onActiveQuestionChanged(currentQuestion, this.currentQuestionIndex);
    }

    const questionSpeech = await this.llm.generateQuestionPresentation(
      currentQuestion.text,
      this.persona,
      currentQuestion.promptCard
    );

    await this.addTurn("AI", questionSpeech, "QUESTION", currentQuestion.questionId);
    this.setState("LISTEN");
    await this.voiceController.speakAI(questionSpeech, this.voice);
  }

  // ─── Handle Candidate Speech ───────────────────────

  private async handleCandidateSpeech(candidateSpeech: string) {
    if (!candidateSpeech.trim()) return;

    const currentQuestion = this.questions[this.currentQuestionIndex];
    await this.addTurn("CANDIDATE", candidateSpeech, "ANSWER", currentQuestion?.questionId);

    if (this.currentState === "GREETING") {
      // Candidate responded to greeting -> transition to first question
      await this.presentCurrentQuestion();
      return;
    }

    // Evaluate answer against rubric
    this.setState("EVALUATE_PROBE");

    const rubric = currentQuestion?.rubric || { key_concepts: [] };
    const evaluation = await this.llm.evaluateAndProbe(
      candidateSpeech,
      currentQuestion?.text || "",
      rubric,
      this.persona,
      this.probesUsedCurrentQuestion,
      this.maxProbes,
      this.transcriptHistory
    );

    if (evaluation.decision === "PROBE" && this.probesUsedCurrentQuestion < this.maxProbes) {
      this.probesUsedCurrentQuestion++;
      await this.addTurn("AI", evaluation.aiSpeech, "PROBE", currentQuestion?.questionId);
      this.setState("LISTEN");
      await this.voiceController.speakAI(evaluation.aiSpeech, this.voice);
    } else {
      // Transition to next question
      await this.addTurn("AI", evaluation.aiSpeech, "TRANSITION", currentQuestion?.questionId);
      
      // Trigger non-blocking async topic evaluation for completed question
      if (currentQuestion) {
        const questionTurns = this.transcriptHistory.filter(
          (t) => t.question_id === currentQuestion.questionId
        );
        evaluateQuestionTopicAction(
          this.sessionId,
          currentQuestion.questionId,
          currentQuestion.text,
          this.currentQuestionIndex,
          currentQuestion.rubric || { key_concepts: [] },
          questionTurns
        ).catch((err) => {
          console.error("[AIInterviewOrchestrator] Topic evaluation error:", err);
        });
      }

      await this.voiceController.speakAI(evaluation.aiSpeech, this.voice);
      
      this.currentQuestionIndex++;
      this.setState("NEXT_QUESTION");
      await this.presentCurrentQuestion();
    }
  }

  // ─── Interruption Handler ──────────────────────────

  private handleCandidateInterruption() {
    // When candidate interrupts AI speech, pause AI output & mark turn
    if (this.transcriptHistory.length > 0) {
      const lastTurn = this.transcriptHistory[this.transcriptHistory.length - 1];
      if (lastTurn.speaker === "AI") {
        lastTurn.interrupted = true;
      }
    }
  }

  // ─── Complete Session ──────────────────────────────

  public async completeSession() {
    this.setState("COMPLETED");

    const closingSpeech = "Thank you! That completes our voice interview. Your responses have been saved.";
    await this.addTurn("AI", closingSpeech, "TRANSITION");
    await this.voiceController.speakAI(closingSpeech, this.voice);

    await submitAIInterviewSession(this.sessionId, this.transcriptHistory);

    if (this.events.onCompleted) {
      this.events.onCompleted();
    }
  }

  // ─── Helper Functions ──────────────────────────────

  private async addTurn(
    speaker: "AI" | "CANDIDATE",
    text: string,
    turnType: "GREETING" | "QUESTION" | "PROBE" | "ANSWER" | "TRANSITION",
    questionId?: string
  ) {
    const turn: AIInterviewTurn = {
      id: `turn_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      speaker,
      text,
      timestamp: new Date().toISOString(),
      question_id: questionId,
      turn_type: turnType,
    };

    this.transcriptHistory.push(turn);

    if (this.events.onTurnAdded) {
      this.events.onTurnAdded(turn);
    }

    // Persist turn to Firestore asynchronously
    saveTurnTranscript(this.sessionId, turn).catch((err) =>
      console.error("[addTurn] Failed to save turn transcript:", err)
    );
  }

  private setState(state: AIInterviewState) {
    this.currentState = state;
    if (this.events.onStateChange) {
      this.events.onStateChange(state);
    }
  }

  public getState(): AIInterviewState {
    return this.currentState;
  }

  public getCurrentQuestion(): QuestionData | null {
    return this.questions[this.currentQuestionIndex] || null;
  }

  public getTranscript(): AIInterviewTurn[] {
    return [...this.transcriptHistory];
  }

  public destroy() {
    this.voiceController.destroy();
  }
}
