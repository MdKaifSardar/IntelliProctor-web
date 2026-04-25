import { ICompilerEngine, ICallbackParser } from "./compiler.interface";
import { OnlineCompilerAdapter } from "./online-compiler-adapter";
import { OnlineCompilerParser } from "./online-compiler-parser";

/**
 * Factory for creating compiler engines and parsers.
 * Central point for switching execution providers.
 */
export class CompilerFactory {
  /**
   * Returns the compiler engine configured in the environment
   */
  static getEngine(): ICompilerEngine {
    const engineType = process.env.COMPILER_ENGINE || "onlinecompiler";

    switch (engineType) {
      case "onlinecompiler":
        return new OnlineCompilerAdapter(process.env.ONLINECOMPILER_API_KEY || "");
      // Add other engines here (e.g., Judge0Adapter, PistonAdapter)
      default:
        return new OnlineCompilerAdapter(process.env.ONLINECOMPILER_API_KEY || "");
    }
  }

  /**
   * Returns the appropriate parser for an incoming callback payload.
   * Can be extended to detect service type from headers or payload structure.
   */
  static getParser(payload: any): ICallbackParser {
    // If we use multiple services, we can check for specific keys 
    // e.g., if (payload.stdout) return new Judge0Parser();
    // For now, defaulting to OnlineCompiler.io
    return new OnlineCompilerParser();
  }
}
