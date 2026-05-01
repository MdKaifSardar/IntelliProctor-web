import { AIProposedQuestionSchema } from "../../models/question";
import { z } from "zod";

type ProposedQuestion = z.infer<typeof AIProposedQuestionSchema>;

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  patchedQuestion?: ProposedQuestion;
}

export class SignatureValidator {
  /**
   * Validates that the function signatures in metadata match the provided code for each language.
   */
  static validate(q: ProposedQuestion): ValidationResult {
    if (q.type !== "CODE" || !q.signatures) {
      return { isValid: true };
    }

    const { signatures, starterCodes, solutions, publicTestCases, hiddenTestCases } = q;
    let patchedQuestion = { ...q };
    let hasPatches = false;

    for (const [lang, signature] of Object.entries(signatures)) {
      const expectedArgCount = signature.args.length;
      const argNames = signature.args.map(a => a.name);

      // 1. Verify Test Case Inputs against this language's signature
      // (Test cases are shared, so they must be compatible with ALL language signatures)
      const allTestCases = [...(publicTestCases || []), ...(hiddenTestCases || [])];
      for (const tc of allTestCases) {
        if (!tc.inputs) continue;
        for (const argName of argNames) {
          if (!(argName in tc.inputs)) {
            return {
              isValid: false,
              error: `[${lang}] Test case is missing input for argument '${argName}'.`
            };
          }
        }
      }

      // 2. Code Validation for this language
      const code = starterCodes?.[lang];
      if (!code) continue;

      const normalizedLang = lang.toLowerCase();
      
      // Extract function name and parameters from code
      const funcNameMatch = code.match(/([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
      const actualName = funcNameMatch ? funcNameMatch[1] : null;

      if (actualName && actualName !== signature.name) {
        return {
          isValid: false,
          error: `[${lang}] Function name mismatch. Metadata says '${signature.name}', but code has '${actualName}'.`
        };
      }

      const paramMatch = code.match(/\(([^)]*)\)/);
      if (!paramMatch) continue;

      const paramsStr = paramMatch[1].trim();
      const actualParams = paramsStr ? paramsStr.split(",").map(p => p.trim()) : [];
      const actualArgCount = actualParams.length;

      // Check for mismatch
      if (actualArgCount !== expectedArgCount) {
        // C-Specific Auto-Correction Logic
        if (normalizedLang === "c") {
          const patchedSig = this.attemptCPatch(signature, actualParams);
          if (patchedSig) {
            patchedQuestion.signatures = {
              ...patchedQuestion.signatures,
              [lang]: patchedSig
            };
            hasPatches = true;
            continue;
          }
        }

        return {
          isValid: false,
          error: `[${lang}] Argument count mismatch. Metadata says ${expectedArgCount} args, but code has ${actualArgCount}.`
        };
      }

      // 3. Void Return Mutation Heuristics (Self-Healing)
      if (signature.returnType === "void") {
        // A. Auto-detect targetMutationArg if missing
        if (!signature.targetMutationArg) {
          const arrayArg = signature.args.find((a: any) => a.type.endsWith("_array"));
          if (arrayArg) {
            signature.targetMutationArg = arrayArg.name;
            hasPatches = true;
          } else if (signature.args.length === 1) {
            signature.targetMutationArg = signature.args[0].name;
            hasPatches = true;
          } else {
            return {
              isValid: false,
              error: `[${lang}] Questions with 'void' return type must specify a 'targetMutationArg'. No obvious array argument found for auto-patch.`
            };
          }
        }

        // B. Migration: Move 'output' -> 'expectedMutation' in test cases if needed
        for (const tc of allTestCases) {
          if (tc.output && !tc.expectedMutation) {
            tc.expectedMutation = tc.output;
            delete tc.output;
            hasPatches = true;
          }
        }
      }

      // 4. Cross-Language Argument Sync
      // Ensure that if this language has an argument that others don't (e.g. C 'n'), 
      // the test cases have it, or at least don't crash others.
      if (signature.targetMutationArg && !argNames.includes(signature.targetMutationArg)) {
        return {
          isValid: false,
          error: `[${lang}] targetMutationArg '${signature.targetMutationArg}' is not in the argument list.`
        };
      }
    }

    return { 
      isValid: true,
      patchedQuestion: hasPatches ? patchedQuestion : undefined
    };
  }

  /**
   * Specifically handles the C "Pointer + Length" pattern mismatch for a single signature.
   */
  private static attemptCPatch(sig: any, actualParams: string[]): any | null {
    const metadataArgs = sig.args;
    const actualCount = actualParams.length;
    const metadataCount = metadataArgs.length;

    // We only patch if there is exactly ONE missing argument in metadata
    if (actualCount !== metadataCount + 1) return null;

    // Check if the metadata has an array
    const hasArray = metadataArgs.some((a: any) => a.type.endsWith("_array"));
    if (!hasArray) return null;

    // Find the extra argument in the code
    const missingArg = actualParams.find(p => {
      const name = p.split(/\s+/).pop()?.replace(/[*&]/g, "");
      return name && !metadataArgs.some((ma: any) => ma.name === name);
    });

    if (!missingArg) return null;

    const name = missingArg.split(/\s+/).pop()?.replace(/[*&]/g, "");
    if (!name) return null;

    // Final sanity check: is it an integer-like type?
    const lower = missingArg.toLowerCase();
    if (!lower.includes("int") && !lower.includes("size_t") && !lower.includes("long")) return null;

    // Create a patched signature
    const updatedArgs = [...metadataArgs, { name, type: "integer" }];
    
    return {
      ...sig,
      args: updatedArgs
    };
  }
}
