import { ICallbackParser, StandardExecutionResult } from "./compiler.interface";

/**
 * Parser for OnlineCompiler.io callback payloads
 */
export class OnlineCompilerParser implements ICallbackParser {
  parse(payload: any): StandardExecutionResult {
    const { status, output, error, exit_code, time, memory, extra_params } =
      payload;

    let internalStatus: any = "SUCCESS";
    if (status === "error") {
      internalStatus = "RUNTIME_ERROR";
    }
    // Note: You can add more granular mapping here based on exit_code or signal if needed

    return {
      status: internalStatus,
      stdout: output || "",
      stderr: error || "",
      exitCode: exit_code ?? (status === "success" ? 0 : 1),
      time: time,
      memory: memory,
      token: extra_params?.requestId, // This is our Token Lock key
    };
  }
}
