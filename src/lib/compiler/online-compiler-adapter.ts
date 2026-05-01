import {
  ExecutionRequest,
  ICompilerEngine,
  StandardExecutionResult,
} from "./compiler.interface";

/**
 * Adapter for OnlineCompiler.io
 */
export class OnlineCompilerAdapter implements ICompilerEngine {
  readonly id = "onlinecompiler";
  private readonly apiKey: string;
  private readonly baseUrl: string = "https://api.onlinecompiler.io";

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Maps internal language IDs to OnlineCompiler.io identifiers
   */
  private mapLanguage(lang: string): string {
    const normalized = lang.toLowerCase();
    const map: Record<string, string> = {
      python: "python-3.14",
      cpp: "g++-15",
      c: "gcc-15",
      java: "openjdk-25",
      csharp: "dotnet-csharp-9",
      go: "go-1.26",
      rust: "rust-1.93",
      typescript: "typescript-deno",
      javascript: "typescript-deno",
    };
    return map[normalized] || "python-3.14";
  }

  async execute(req: ExecutionRequest): Promise<StandardExecutionResult> {
    const { orgId, jobId, interviewId, sessionId, questionId, signature } =
      req.metadata;

    // Construct Callback URL with security signature
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://intelli-proctor-web.vercel.app";
    const callbackUrl = `${appUrl}/api/interviews/callback?orgId=${orgId}&jobId=${jobId}&interviewId=${interviewId}&sessionId=${sessionId}&questionId=${questionId}&sig=${signature}&submit=${req.isSubmit}`;

    try {
      const response = await fetch(`${this.baseUrl}/api/run-code`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: this.apiKey,
        },
        body: JSON.stringify({
          compiler: this.mapLanguage(req.language),
          code: req.code,
          input: req.input || "",
          extra_params: {
            orgId,
            jobId,
            interviewId,
            sessionId,
            questionId,
            signature,
            requestId: req.requestId,
            isSubmit: req.isSubmit,
          },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.error("OnlineCompiler API Error:", errBody);
        throw new Error(`Compiler service returned ${response.status}`);
      }

      // We return the requestId as our tracking token
      return {
        status: "PENDING",
        token: req.requestId,
        stdout: "",
        stderr: "",
        exitCode: 0,
      };
    } catch (error: any) {
      console.error("Execution Trigger Failed:", error);
      throw error;
    }
  }
}
