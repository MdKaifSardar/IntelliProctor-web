import { EdgeTTSAdapter } from "./EdgeTTSAdapter";

export type VoiceState =
  | "IDLE"
  | "AI_SPEAKING"
  | "CANDIDATE_LISTENING"
  | "CANDIDATE_SPEAKING"
  | "PROCESSING";

export interface VoiceControllerEvents {
  onStateChange?: (state: VoiceState) => void;
  onTranscriptUpdate?: (interimText: string, finalText: string) => void;
  onSpeechEnded?: (finalTranscript: string) => void;
  onInterruption?: () => void;
  onError?: (error: string) => void;
}

export class VoiceController {
  private state: VoiceState = "IDLE";
  private recognition: any = null;
  private silenceTimer: NodeJS.Timeout | null = null;
  private silenceThresholdMs: number;
  private events: VoiceControllerEvents;
  private isAISpeaking: boolean = false;
  private currentInterimTranscript: string = "";
  private currentFinalTranscript: string = "";
  private candidateSpeechStartTime: number | null = null;

  constructor(silenceThresholdMs: number = 2000, events: VoiceControllerEvents = {}) {
    this.silenceThresholdMs = silenceThresholdMs;
    this.events = events;
    this.initRecognition();
  }

  // ─── Web Speech Recognition Setup ──────────────────

  private initRecognition() {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn("[VoiceController] Web Speech Recognition API is not supported in this browser.");
      if (this.events.onError) {
        this.events.onError("Speech recognition not supported in browser");
      }
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = "en-US";

    this.recognition.onresult = (event: any) => {
      let interim = "";
      let finalStr = "";

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcriptPart = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalStr += transcriptPart + " ";
        } else {
          interim += transcriptPart;
        }
      }

      if (finalStr) {
        this.currentFinalTranscript += finalStr;
      }
      this.currentInterimTranscript = interim;

      const combinedText = (this.currentFinalTranscript + " " + interim).trim();

      if (this.events.onTranscriptUpdate) {
        this.events.onTranscriptUpdate(interim, this.currentFinalTranscript.trim());
      }

      // ── Detect Candidate Interruption (Barge-In) ────
      if (this.isAISpeaking && combinedText.length > 3) {
        if (!this.candidateSpeechStartTime) {
          this.candidateSpeechStartTime = Date.now();
        } else if (Date.now() - this.candidateSpeechStartTime > 250) { // Speech energy > 250ms
          this.handleInterruption();
        }
      }

      // Reset VAD Silence Timer on candidate speech update
      if (!this.isAISpeaking && combinedText.length > 0) {
        this.setState("CANDIDATE_SPEAKING");
        this.resetSilenceTimer();
      }
    };

    this.recognition.onerror = (err: any) => {
      if (err.error === "no-speech") return;
      console.warn("[VoiceController] Recognition error:", err.error);
    };

    this.recognition.onend = () => {
      // Auto restart recognition if candidate is supposed to be listening/speaking
      if (this.state === "CANDIDATE_LISTENING" || this.state === "CANDIDATE_SPEAKING") {
        try {
          this.recognition?.start();
        } catch {
          // Already running
        }
      }
    };
  }

  // ─── Start / Stop Listening ─────────────────────────

  public startListening() {
    this.currentInterimTranscript = "";
    this.currentFinalTranscript = "";
    this.candidateSpeechStartTime = null;
    this.setState("CANDIDATE_LISTENING");

    if (this.recognition) {
      try {
        this.recognition.start();
      } catch (e) {
        // Recognition might already be running
      }
    }
  }

  public stopListening() {
    this.clearSilenceTimer();
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
    }
    this.setState("IDLE");
  }

  // ─── VAD Silence Classifier ─────────────────────────

  private resetSilenceTimer() {
    this.clearSilenceTimer();
    this.silenceTimer = setTimeout(() => {
      this.handleSpeechEnded();
    }, this.silenceThresholdMs);
  }

  private clearSilenceTimer() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  private handleSpeechEnded() {
    const finalUtterance = (this.currentFinalTranscript + " " + this.currentInterimTranscript).trim();
    if (!finalUtterance) return;

    this.stopListening();
    this.setState("PROCESSING");

    if (this.events.onSpeechEnded) {
      this.events.onSpeechEnded(finalUtterance);
    }
  }

  // ─── Interruption (Barge-In) Handling ────────────────

  private handleInterruption() {
    console.log("[VoiceController] Interruption (Barge-In) detected!");
    this.cancelAISpeech();
    this.candidateSpeechStartTime = null;

    if (this.events.onInterruption) {
      this.events.onInterruption();
    }
    this.setState("CANDIDATE_SPEAKING");
    this.resetSilenceTimer();
  }

  // ─── AI Speech Playback & Cancellation ──────────────

  public async speakAI(text: string, voice?: string): Promise<void> {
    this.cancelAISpeech();
    this.isAISpeaking = true;
    this.setState("AI_SPEAKING");

    try {
      await EdgeTTSAdapter.speakInBrowser(text, { voice });
    } finally {
      this.isAISpeaking = false;
      if (this.state === "AI_SPEAKING") {
        this.startListening();
      }
    }
  }

  public cancelAISpeech() {
    this.isAISpeaking = false;
    EdgeTTSAdapter.stopBrowserSpeech();
  }

  // ─── Destroy & Teardown ────────────────────────────

  public destroy() {
    this.clearSilenceTimer();
    this.cancelAISpeech();

    if (this.recognition) {
      try {
        this.recognition.onresult = null;
        this.recognition.onerror = null;
        this.recognition.onend = null;
        this.recognition.abort();
      } catch (e) {
        console.warn("[VoiceController] Error aborting speech recognition:", e);
      }
      this.recognition = null;
    }

    this.setState("IDLE");
  }

  // ─── Helper State Setter ───────────────────────────

  private setState(newState: VoiceState) {
    if (this.state !== newState) {
      this.state = newState;
      if (this.events.onStateChange) {
        this.events.onStateChange(newState);
      }
    }
  }

  public getState(): VoiceState {
    return this.state;
  }
}
