/**
 * Standard interfaces for the Decoupled Compiler Architecture.
 */

export type ExecutionStatus = "SUCCESS" | "COMPILATION_ERROR" | "RUNTIME_ERROR" | "TIMEOUT" | "PENDING";

export interface StandardExecutionResult {
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  compile_output?: string;
  exitCode: number;
  time?: string;
  memory?: string;
  token?: string; // Async queue ID / Request ID
  testResults?: any[];
}

export interface ExecutionRequest {
  language: string; // Internal language ID (python, cpp, c)
  code: string;
  input?: string;
  isSubmit: boolean;
  requestId: string; // Unique ID for Token Lock
  // Metadata for callbacks
  metadata: {
    orgId: string;
    jobId: string;
    interviewId: string;
    sessionId: string;
    questionId: string;
    lang: string; // Statutory language for reporting
    signature: string;
  };
}

export interface ICompilerEngine {
  readonly id: string;
  execute(req: ExecutionRequest): Promise<StandardExecutionResult>;
}

export interface ICallbackParser {
  parse(payload: any): StandardExecutionResult;
}
