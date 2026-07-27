import { ITTSProvider } from "./types";

export interface SpeakOptions {
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  onBoundary?: (charIndex: number) => void;
}

export class EdgeTTSAdapter implements ITTSProvider {
  private defaultVoice: string;

  constructor(defaultVoice: string = "en-US-AndrewMultilingualNeural") {
    this.defaultVoice = defaultVoice;
  }

  // ─── Server / API Synthesis ─────────────────────────

  async synthesizeSpeech(
    text: string,
    voice?: string
  ): Promise<ArrayBuffer | string> {
    const selectedVoice = voice || this.defaultVoice;
    try {
      // Call Edge-TTS API or Web Speech synthesis fallback
      const response = await fetch("/api/ai-interview/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: selectedVoice }),
      });

      if (response.ok) {
        return await response.arrayBuffer();
      }
      return text;
    } catch (err) {
      console.warn("[EdgeTTSAdapter] Edge-TTS endpoint unavailable, falling back to Web Speech API:", err);
      return text;
    }
  }

  // ─── Browser Web Speech API Synthesis Helper ───────

  public static speakInBrowser(
    text: string,
    options: SpeakOptions = {}
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        console.warn("[EdgeTTSAdapter] Web Speech API not supported in environment");
        return resolve();
      }

      window.speechSynthesis.cancel(); // Clear any ongoing speech

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = options.rate ?? 1.0;
      utterance.pitch = options.pitch ?? 1.0;
      utterance.volume = options.volume ?? 1.0;

      // Select voice if available
      const voices = window.speechSynthesis.getVoices();
      if (options.voice && voices.length > 0) {
        const matched = voices.find(
          (v) => v.name.includes(options.voice!) || v.lang.includes(options.voice!)
        );
        if (matched) utterance.voice = matched;
      }

      utterance.onboundary = (e) => {
        if (options.onBoundary) {
          options.onBoundary(e.charIndex);
        }
      };

      utterance.onend = () => {
        resolve();
      };

      utterance.onerror = (err) => {
        console.error("[EdgeTTSAdapter] Speech error:", err);
        resolve(); // resolve to prevent blocking pipeline
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  public static stopBrowserSpeech(): void {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }
}
