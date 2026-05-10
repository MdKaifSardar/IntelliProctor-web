/**
 * TestHarness Utility
 * Responsible for wrapping candidate code with test case execution logic.
 * Support for: Python, C++, C, Java, JavaScript, Go.
 */

export interface TestCase {
  id?: string;
  input?: string; // Legacy
  output?: string; // Legacy
  inputs?: Record<string, string>; // Typed
  expectedMutation?: string; // Void Return Target
}

export class TestHarness {
  private static readonly MARKER_START = "<<<INTELLI_RESULT_START>>>";
  private static readonly MARKER_END = "<<<INTELLI_RESULT_END>>>";

  private static getDefaultValue(type: string, lang: string): string {
    if (type === "string") return "";
    if (type === "boolean") return "false";
    if (type.endsWith("_array")) return "[]";
    if (type === "integer" || type === "float") return "0";
    if (type === "treeNode" || type === "listNode" || type === "object") {
      const nulls: Record<string, string> = {
        java: "null",
        cpp: "nullptr",
        c: "NULL",
        python: "None",
        javascript: "null"
      };
      return nulls[lang] || "null";
    }
    return "0";
  }

  private static getLanguageLiteral(lang: string, type: string, rawVal: any): string {
    const val = (rawVal === undefined) ? this.getDefaultValue(type, lang) : (rawVal === null ? null : String(rawVal));
    
    const isCpp = lang === "cpp" || lang === "c++";
    const isJava = lang === "java";
    const isPython = lang === "python" || lang === "python3";

    if (val === null) {
      const nulls: Record<string, string> = {
        java: "null",
        cpp: "nullptr",
        c: "NULL",
        python: "None",
        javascript: "null"
      };
      return nulls[lang] || "null";
    }

    if (type === "string") return `"${val.replace(/"/g, '\\"')}"`;
    if (type === "boolean") {
       if (isPython) return val.toLowerCase() === "true" ? "True" : "False";
       return val.toLowerCase() === "true" ? "true" : "false";
    }

    if (type.endsWith("_array")) {
      try {
        const arr = Array.isArray(rawVal) ? rawVal : JSON.parse(val);
        const elements = arr.map((x: any) => type === "string_array" ? `"${String(x).replace(/"/g, '\\"')}"` : x).join(", ");
        
        if (isJava) {
          if (type === "string_array") return `new String[]{${elements}}`;
          if (type === "integer_array") return `new int[]{${elements}}`;
          if (type === "float_array") return `new double[]{${elements}}`;
          return `new Object[]{${elements}}`;
        }
        if (isCpp) {
           if (type === "float_array") return `std::vector<double>{${elements}}`;
           return `{${elements}}`;
        }
        if (isPython) return `[${elements}]`;
        if (lang === "javascript") return `[${elements}]`;
        return `{${elements}}`; // Default C
      } catch {
        return isJava ? "new int[]{}" : "{}";
      }
    }

    return val;
  }

  static wrapCode(
    userCode: string,
    language: string,
    testCases: TestCase[],
    question: any, // Now takes the whole question object for signature resolution
  ): string {
    // Pre-processing: Clean user code based on language
    if (language.toLowerCase() === "java") {
      userCode = this.cleanJavaCode(userCode);
    }

    const lang = language.toLowerCase();

    // 1. Resolve Signature & Entry Point (New Explicit Logic)
    // We prioritize signatures[lang], then fall back to legacy fields for backward compatibility
    const sig = question.signatures?.[lang] || question.signature;
    const entryPoint = sig?.name || question.entryPoints?.[lang] || "solution";
    const returnType = question.returnTypes?.[lang] || sig?.returnType || "int";

    // 2. If using the new typed signature, use the unrolled AST generators
    if (sig && sig.args && sig.args.length > 0) {
      switch (lang) {
        case "cpp":
        case "c++":
          return this.cppASTHarness(userCode, testCases, entryPoint, sig);
        case "c":
          return this.cASTHarness(
            userCode,
            testCases,
            entryPoint,
            returnType,
            sig,
          );
        case "python":
        case "python3":
          return this.pythonASTHarness(userCode, testCases, entryPoint, sig);
        case "java":
          return this.javaASTHarness(userCode, testCases, entryPoint, sig);
        case "javascript":
        case "nodejs":
          return this.jsASTHarness(userCode, testCases, entryPoint, sig);
      }
    }

    // 3. Legacy String-based Harness Fallbacks
    const casesJson = JSON.stringify(testCases);
    switch (lang) {
      case "python":
      case "python3":
        return this.pythonHarness(userCode, casesJson, entryPoint);
      case "javascript":
      case "nodejs":
        return this.javascriptHarness(userCode, casesJson, entryPoint);
      case "cpp":
      case "c++":
        return this.cppHarness(userCode, testCases, entryPoint);
      case "c":
        return this.cHarness(userCode, testCases, entryPoint, returnType);
      case "java":
        return this.javaHarness(userCode, testCases, entryPoint);
      case "go":
        return this.goHarness(userCode, testCases, entryPoint);
      default:
        return userCode;
    }
  }

  // --- NEW AST GENERATORS (Unrolled Loops) ---

  private static cppASTHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
    signature: any,
  ): string {
    const typeMap: any = {
      integer: "int",
      float: "double",
      string: "std::string",
      boolean: "bool",
      integer_array: "std::vector<int>",
      string_array: "std::vector<std::string>",
      float_array: "std::vector<double>",
    };

    let mainBody = `    std::cout << "${this.MARKER_START}\\n[\\n";\n`;

    testCases.forEach((tc, i) => {
      mainBody += `    {\n        try {\n`;
      const argsStr: string[] = [];

      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        const val = TestHarness.getLanguageLiteral("cpp", arg.type, rawVal);
        mainBody += `            ${typeMap[arg.type] || "std::string"} arg_${arg.name} = ${val};\n`;
        argsStr.push(`arg_${arg.name}`);
      });

      if (signature.returnType === "void") {
        mainBody += `            ${entryPoint}(${argsStr.join(", ")});\n`;
        const target = signature.targetMutationArg;
        mainBody += `            std::string actualStr = to_string_compat(arg_${target});\n`;
        mainBody += `            std::string expectedStr = "${tc.expectedMutation?.replace(/"/g, '\\"')}";\n`;
        mainBody += `            std::string actualClean = actualStr; std::string expectedClean = expectedStr;\n`;
        
        if (signature.targetMutationArg && (signature.args.find((a: any) => a.name === signature.targetMutationArg)?.type.endsWith("_array") || signature.args.find((a: any) => a.name === signature.targetMutationArg)?.type === "object")) {
          mainBody += `            strip_whitespace(actualClean); strip_whitespace(expectedClean);\n`;
        }
        
        mainBody += `            bool passed = (actualClean == expectedClean);\n`;
        mainBody += `            std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " << (passed ? "true" : "false") << ", \\"actual\\": \\"" << actualStr << "\\", \\"expected\\": \\"" << expectedStr << "\\"}";\n`;
      } else {
        mainBody += `            auto actual = ${entryPoint}(${argsStr.join(", ")});\n`;
        if (signature.returnType === "float" || signature.returnType === "double") {
          const expectedVal = TestHarness.getLanguageLiteral("cpp", signature.returnType, tc.output);
          mainBody += `            auto expected = ${expectedVal};\n`;
          mainBody += `            bool passed = std::abs(actual - expected) < 1e-7;\n`;
          mainBody += `            std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " << (passed ? "true" : "false") << ", \\"actual\\": " << actual << ", \\"expected\\": " << expected << "}";\n`;
        } else {
          mainBody += `            std::string actualStr = to_string_compat(actual);\n`;
          mainBody += `            std::string expectedStr = "${tc.output?.replace(/"/g, '\\"')}";\n`;
          mainBody += `            std::string actualClean = actualStr; std::string expectedClean = expectedStr;\n`;

          if (signature.returnType.endsWith("_array") || signature.returnType === "object") {
             mainBody += `            strip_whitespace(actualClean); strip_whitespace(expectedClean);\n`;
          }

          mainBody += `            bool passed = (actualClean == expectedClean);\n`;
          mainBody += `            std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " << (passed ? "true" : "false") << ", \\"actual\\": \\"" << actualStr << "\\", \\"expected\\": \\"" << expectedStr << "\\"}";\n`;
        }
      }

      mainBody += `        } catch (...) { std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": false, \\"error\\": \\"Runtime Error\\"}"; }\n`;
      if (i < testCases.length - 1)
        mainBody += `        std::cout << ",\\n";\n    }\n`;
      else mainBody += `        std::cout << "\\n";\n    }\n`;
    });

    mainBody += `    std::cout << "]\\n${this.MARKER_END}\\n";\n`;

    return `
#include <iostream>
#include <string>
#include <vector>
#include <algorithm>
#include <cctype>

${userCode}

template<typename T> std::string to_string_compat(T val) { return std::to_string(val); }
inline std::string to_string_compat(std::string val) { return val; }
inline std::string to_string_compat(const char* val) { return std::string(val); }
inline std::string to_string_compat(bool val) { return val ? "true" : "false"; }

template<typename T> std::string to_json_compat(T val) { return to_string_compat(val); }
inline std::string to_json_compat(std::string val) { return "\\\"" + val + "\\\""; }

template<typename T> std::string to_string_compat(const std::vector<T>& vec) {
    std::string s = "[";
    for(size_t i=0; i<vec.size(); ++i) { s += to_json_compat(vec[i]); if(i < vec.size()-1) s += ","; }
    s += "]"; return s;
}

void strip_whitespace(std::string &s) {
    s.erase(std::remove_if(s.begin(), s.end(), [](unsigned char ch) { return std::isspace(ch); }), s.end());
}

int main() {
${mainBody}
    return 0;
}
`;
  }

  private static cASTHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
    returnType: string,
    signature: any,
  ): string {
    const typeMap: any = {
      integer: "int",
      float: "double",
      string: "char*",
      boolean: "bool",
      integer_array: "int*",
      string_array: "char**",
      float_array: "double*",
    };

    let mainBody = `    printf("${this.MARKER_START}\\n[\\n");\n`;

    testCases.forEach((tc, i) => {
      mainBody += `    {\n`;
      const argsStr: string[] = [];

      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        const val = TestHarness.getLanguageLiteral("c", arg.type, rawVal);
        if (arg.type.endsWith("_array")) {
          mainBody += `        ${typeMap[arg.type].replace("*", "")} arg_${arg.name}[] = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        } else {
          mainBody += `        ${typeMap[arg.type] || "int"} arg_${arg.name} = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        }
      });

      if (signature.returnType === "void") {
        mainBody += `        ${entryPoint}(${argsStr.join(", ")});\n`;
        const target = signature.targetMutationArg;
        const targetArg = signature.args.find((a: any) => a.name === target);
        mainBody += `        char actualStr[4096] = {0};\n`;
        if (targetArg && targetArg.type.endsWith("_array")) {
          const arrVal = tc.inputs?.[target];
          let len = 0;
          try { len = Array.isArray(arrVal) ? arrVal.length : JSON.parse(arrVal || "[]").length; } catch {}
          mainBody += `        serialize_array(arg_${target}, ${len}, actualStr, "${targetArg.type}");\n`;
        } else {
          mainBody += `        sprintf(actualStr, "%d", (int)arg_${target});\n`;
        }
        mainBody += `        const char* expectedStr = "${tc.expectedMutation?.replace(/"/g, '\\"') || ""}";\n`;
        mainBody += `        char expectedClean[4096]; strcpy(expectedClean, expectedStr);\n`;
        if (targetArg && (targetArg.type.includes("_array") || targetArg.type === "object")) {
          mainBody += `        strip_whitespace(actualStr); strip_whitespace(expectedClean);\n`;
        }
        mainBody += `        int passed = (strcmp(actualStr, expectedClean) == 0);\n`;
        mainBody += `        printf("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": %s, \\"actual\\": \\"%s\\", \\"expected\\": \\"%s\\"}", passed ? "true" : "false", actualStr, expectedStr);\n`;
      } else {
        mainBody += `        ${typeMap[signature.returnType] || "int"} actual = ${entryPoint}(${argsStr.join(", ")});\n`;
        if (signature.returnType === "float" || signature.returnType === "double") {
           const expectedVal = TestHarness.getLanguageLiteral("c", signature.returnType, tc.output);
           mainBody += `        ${typeMap[signature.returnType]} expected = ${expectedVal};\n`;
           mainBody += `        int passed = (fabs(actual - expected) < 1e-7);\n`;
           mainBody += `        printf("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": %s, \\"actual\\": \\"%f\\", \\"expected\\": \\"%f\\"}", passed ? "true" : "false", actual, expected);\n`;
        } else {
          mainBody += `        char actualStr[4096] = {0};\n`;
          if (signature.returnType === "string" || signature.returnType === "char*") {
            mainBody += `        sprintf(actualStr, "%s", actual);\n`;
          } else {
            mainBody += `        sprintf(actualStr, "%d", (int)actual);\n`;
          }
          mainBody += `        const char* expectedStr = "${tc.output?.replace(/"/g, '\\"') || ""}";\n`;
          mainBody += `        char expectedClean[4096]; strcpy(expectedClean, expectedStr);\n`;
          if (signature.returnType.includes("_array") || signature.returnType === "object") {
            mainBody += `        strip_whitespace(actualStr); strip_whitespace(expectedClean);\n`;
          }
          mainBody += `        int passed = (strcmp(actualStr, expectedClean) == 0);\n`;
          mainBody += `        printf("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": %s, \\"actual\\": \\"%s\\", \\"expected\\": \\"%s\\"}", passed ? "true" : "false", actualStr, expectedStr);\n`;
        }
      }

      if (i < testCases.length - 1)
        mainBody += `        printf(",\\n");\n    }\n`;
      else mainBody += `        printf("\\n");\n    }\n`;
    });

    mainBody += `    printf("]\\n${this.MARKER_END}\\n");\n`;

    return `
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <stdbool.h>
#include <ctype.h>

void strip_whitespace(char* str) {
    char* i = str;
    char* j = str;
    while(*j != 0) {
        if(!isspace((unsigned char)*j)) {
            *i = *j;
            i++;
        }
        j++;
    }
    *i = 0;
}

void serialize_array(void* arr, int len, char* buffer, const char* type) {
    if (len < 0) return;
    strcat(buffer, "[");
    for(int i=0; i<len; i++) {
        char temp[128];
        if (strcmp(type, "integer_array") == 0) sprintf(temp, "%d", ((int*)arr)[i]);
        else if (strcmp(type, "float_array") == 0) sprintf(temp, "%f", ((double*)arr)[i]);
        else if (strcmp(type, "string_array") == 0) sprintf(temp, "\\"%s\\"", ((char**)arr)[i]);
        else sprintf(temp, "0");
        
        if (strlen(buffer) + strlen(temp) + 4 < 4096) {
            strcat(buffer, temp);
            if(i < len-1) strcat(buffer, ",");
        }
    }
    strcat(buffer, "]");
}

${userCode}

int main() {
${mainBody}
    return 0;
}
`;
  }

  private static pythonASTHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
    signature: any,
  ): string {
    let mainBody = `print("${this.MARKER_START}")\nprint("[")\n`;
    mainBody += `import json as _intelli_json\n`;
    mainBody += `def _intelli_json_cleaner(obj):\n`;
    mainBody += `    if isinstance(obj, (set, range, complex)): return str(obj)\n`;
    mainBody += `    try: _intelli_json.dumps(obj); return obj\n`;
    mainBody += `    except: return str(obj)\n`;

    testCases.forEach((tc, i) => {
      mainBody += `try:\n`;
      const argsStr: string[] = [];
      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        const val = TestHarness.getLanguageLiteral("python", arg.type, rawVal);
        mainBody += `    arg_${arg.name} = ${val}\n`;
        argsStr.push(`arg_${arg.name}`);
      });

      if (signature.returnType === "void") {
        mainBody += `    ${entryPoint}(${argsStr.join(", ")})\n`;
        const target = signature.targetMutationArg;
        mainBody += `    actual = arg_${target}\n`;
      } else {
        mainBody += `    actual = ${entryPoint}(${argsStr.join(", ")})\n`;
      }

      const expectedVal = signature.returnType === "float" 
        ? TestHarness.getLanguageLiteral("python", signature.returnType, tc.output)
        : `"""${(tc.output || tc.expectedMutation || "").replace(/"""/g, '\\"\\"\\"') }"""`;

      mainBody += `    expected = ${expectedVal}\n`;
      
      if (signature.returnType === "float") {
        mainBody += `    passed = abs(actual - expected) < 1e-7\n`;
      } else {
        mainBody += `    _actual_json = _intelli_json.dumps(_intelli_json_cleaner(actual), separators=(",", ":"))\n`;
        mainBody += `    passed = _actual_json.replace(" ", "") == str(expected).replace(" ", "")\n`;
      }

      mainBody += `    _intelli_res = {"id": "${tc.id}", "passed": passed, "actual": _intelli_json_cleaner(actual), "expected": str(expected)}\n`;
      mainBody += `    print("  " + _intelli_json.dumps(_intelli_res), end='')\n`;
      mainBody += `except Exception as e:\n`;
      mainBody += `    print(f'  {{"id": "${tc.id}", "passed": false, "error": "{str(e)}"}}', end='')\n`;

      if (i < testCases.length - 1) mainBody += `print(",")\n`;
      else mainBody += `print("")\n`;
    });
    mainBody += `print("]")\nprint("${this.MARKER_END}")\n`;

    return `${userCode}\n\n# --- AUTOMATED TEST HARNESS ---\nif __name__ == "__main__":\n${mainBody
      .split("\n")
      .filter(line => line.trim().length > 0 || line.length > 0)
      .map((l) => "    " + l)
      .join("\n")}`;
  }

  private static javaASTHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
    signature: any,
  ): string {
    const typeMap: any = {
      integer: "int",
      float: "double",
      string: "String",
      boolean: "boolean",
      integer_array: "int[]",
      string_array: "String[]",
      float_array: "double[]",
    };

    // Extract imports from user code for hoisting
    const importRegex = /import\s+[\w\.\*]+;/g;
    const imports = userCode.match(importRegex) || [];
    const userCodeWithoutImports = userCode.replace(importRegex, "").trim();

    let mainBody = `        System.out.println("${this.MARKER_START}");\n        System.out.println("[");\n`;

    // Detect if we should use a Solution instance or call directly (Super-Main)
    const hasSolutionClass = userCodeWithoutImports.includes("class Solution");
    if (hasSolutionClass) {
      mainBody += `        Solution sol = new Solution();\n`;
    }

    testCases.forEach((tc, i) => {
      mainBody += `        try {\n`;
      const argsStr: string[] = [];
      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        const val = TestHarness.getLanguageLiteral("java", arg.type, rawVal);
        mainBody += `            ${typeMap[arg.type] || "String"} arg_${arg.name} = ${val};\n`;
        argsStr.push(`arg_${arg.name}`);
      });

      const callPrefix = hasSolutionClass ? "sol." : "";

      if (signature.returnType === "void") {
        mainBody += `            ${callPrefix}${entryPoint}(${argsStr.join(", ")});\n`;
        const target = signature.targetMutationArg;
        mainBody += `            Object actual = arg_${target};\n`;
        mainBody += `            String actualStr = (actual == null) ? "null" : \n`;
        mainBody += `                               (actual.getClass().isArray()) ? \n`;
        mainBody += `                               java.util.Arrays.deepToString(new Object[]{actual}).substring(1, java.util.Arrays.deepToString(new Object[]{actual}).length() - 1) : \n`;
        mainBody += `                               String.valueOf(actual);\n`;
        mainBody += `            String expectedStr = "${tc.expectedMutation?.replace(/"/g, '\\"')}";\n`;
        mainBody += `            boolean passed = actualStr.replaceAll("\\\\s+","").equals(expectedStr.replaceAll("\\\\s+",""));\n`;
        mainBody += `            System.out.print("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " + passed + ", \\"actual\\": \\"" + actualStr + "\\", \\"expected\\": \\"" + expectedStr + "\\"}");\n`;
      } else {
        if (signature.returnType === "float" || signature.returnType === "double") {
           mainBody += `            ${typeMap[signature.returnType]} actual = ${callPrefix}${entryPoint}(${argsStr.join(", ")});\n`;
           const expectedVal = TestHarness.getLanguageLiteral("java", signature.returnType, tc.output);
           mainBody += `            ${typeMap[signature.returnType]} expected = ${expectedVal};\n`;
           mainBody += `            boolean passed = Math.abs(actual - expected) < 1e-7;\n`;
           mainBody += `            System.out.print("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " + passed + ", \\"actual\\": " + actual + ", \\"expected\\": " + expected + "}");\n`;
        } else {
          mainBody += `            Object actual = ${callPrefix}${entryPoint}(${argsStr.join(", ")});\n`;
          mainBody += `            String actualStr = (actual == null) ? "null" : \n`;
          mainBody += `                               (actual.getClass().isArray()) ? \n`;
          mainBody += `                               java.util.Arrays.deepToString(new Object[]{actual}).substring(1, java.util.Arrays.deepToString(new Object[]{actual}).length() - 1) : \n`;
          mainBody += `                               String.valueOf(actual);\n`;
          mainBody += `            String expectedStr = "${tc.output?.replace(/"/g, '\\"')}";\n`;
          mainBody += `            boolean passed = actualStr.replaceAll("\\\\s+","").equals(expectedStr.replaceAll("\\\\s+",""));\n`;
          mainBody += `            System.out.print("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " + passed + ", \\"actual\\": \\"" + actualStr + "\\", \\"expected\\": \\"" + expectedStr + "\\"}");\n`;
        }
      }

      mainBody += `        } catch (Throwable t) { System.out.print("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": false, \\"error\\": \\"" + t.getClass().getSimpleName() + ": " + t.getMessage() + "\\" }"); }\n`;
      if (i < testCases.length - 1)
        mainBody += `        System.out.println(",");\n`;
      else mainBody += `        System.out.println("");\n`;
    });

    mainBody += `        System.out.println("]");\n        System.out.println("${this.MARKER_END}");\n`;

    const allImports = Array.from(new Set(["import java.util.*;", ...imports])).join("\n");

    return `
${allImports}

public class Main {
    
    // --- USER CODE ---
    ${userCodeWithoutImports}
    // -----------------

    public static void main(String[] args) {
${mainBody}
    }
}
`;
  }

  private static jsASTHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
    signature: any,
  ): string {
    let mainBody = `console.log("${this.MARKER_START}");\nconsole.log("[");\n`;

    testCases.forEach((tc, i) => {
      mainBody += `try {\n`;
      const argsStr: string[] = [];
      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        const val = TestHarness.getLanguageLiteral("javascript", arg.type, rawVal);
        mainBody += `    let arg_${arg.name} = ${val};\n`;
        argsStr.push(`arg_${arg.name}`);
      });

      if (signature.returnType === "void") {
        mainBody += `    ${entryPoint}(${argsStr.join(", ")});\n`;
        const target = signature.targetMutationArg;
        mainBody += `    let actualStr = JSON.stringify(arg_${target});\n`;
        mainBody += `    let expectedStr = ${JSON.stringify(tc.expectedMutation || "")};\n`;
        mainBody += `    let passed = actualStr.replace(/\\s/g, "") === expectedStr.replace(/\\s/g, "");\n`;
      } else {
        mainBody += `    let actual = ${entryPoint}(${argsStr.join(", ")});\n`;
        if (signature.returnType === "float") {
            const expectedVal = TestHarness.getLanguageLiteral("javascript", signature.returnType, tc.output);
            mainBody += `    let expected = ${expectedVal};\n`;
            mainBody += `    let passed = Math.abs(actual - expected) < 1e-7;\n`;
            mainBody += `    let actualStr = String(actual);\n`;
            mainBody += `    let expectedStr = String(expected);\n`;
        } else {
            mainBody += `    let actualStr = JSON.stringify(actual);\n`;
            mainBody += `    let expectedStr = ${JSON.stringify(tc.output || "")};\n`;
            mainBody += `    let passed = actualStr.replace(/\\s/g, "") === expectedStr.replace(/\\s/g, "");\n`;
        }
      }

      mainBody += `    console.log(\`  {"id": "${tc.id}", "passed": \${passed}, "actual": \${JSON.stringify(actualStr)}, "expected": \${JSON.stringify(expectedStr)}}\`${i < testCases.length - 1 ? " + ','" : ""});\n`;
      mainBody += `} catch (e) { console.log(\`  {"id": "${tc.id}", "passed": false, "error": "\${e.message}"}\`${i < testCases.length - 1 ? " + ','" : ""}); }\n`;
    });
    mainBody += `console.log("]");\nconsole.log("${this.MARKER_END}");\n`;

    return `${userCode}\n\n// --- AUTOMATED TEST HARNESS ---\n${mainBody}`;
  }

  // --- LEGACY HARNESSES ---

  private static pythonHarness(
    userCode: string,
    casesJson: string,
    entryPoint: string,
  ): string {
    return `
${userCode}

# --- AUTOMATED TEST HARNESS ---
import json
import sys

def _run_tests():
    test_cases = json.loads('''${casesJson}''')
    results = []
    for i, tc in enumerate(test_cases):
        try:
            try: inp = json.loads(tc['input'])
            except: inp = tc['input']
            actual = ${entryPoint}(inp)
            expected = tc['output'].strip()
            passed = str(actual).strip() == expected
            results.append({"id": tc.get('id', str(i)), "passed": passed, "actual": str(actual), "expected": expected})
        except Exception as e:
            results.append({"id": tc.get('id', str(i)), "passed": False, "error": str(e)})
    print("${this.MARKER_START}")
    print(json.dumps(results))
    print("${this.MARKER_END}")

if __name__ == "__main__":
    _run_tests()
`;
  }

  private static javascriptHarness(
    userCode: string,
    casesJson: string,
    entryPoint: string,
  ): string {
    return `
${userCode}

// --- AUTOMATED TEST HARNESS ---
(function() {
    const testCases = JSON.parse(\`${casesJson}\`);
    const results = [];
    testCases.forEach((tc, i) => {
        try {
            let inp;
            try { inp = JSON.parse(tc.input); } catch(e) { inp = tc.input; }
            const actual = ${entryPoint}(inp);
            const expected = tc.output.trim();
            const passed = String(actual).trim() === expected;
            results.push({id: tc.id || String(i), passed: passed, actual: String(actual), expected: expected});
        } catch (e) {
            results.push({id: tc.id || String(i), passed: false, error: e.message});
        }
    });
    console.log("${this.MARKER_START}");
    console.log(JSON.stringify(results));
    console.log("${this.MARKER_END}");
})();
`;
  }

  private static cppHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
  ): string {
    const casesInit = testCases
      .map(
        (tc) =>
          `{"${tc.id || ""}", "${(tc.input || "").replace(/"/g, '\\"')}", "${(tc.output || "").replace(/"/g, '\\"').trim()}"}`,
      )
      .join(", ");
    return `
#include <iostream>
#include <string>
#include <vector>

${userCode}

// --- AUTOMATED TEST HARNESS ---
struct TestCase { std::string id; std::string input; std::string expected; };
template<typename T> std::string to_string_compat(T val) { return std::to_string(val); }
inline std::string to_string_compat(std::string val) { return val; }
inline std::string to_string_compat(const char* val) { return std::string(val); }
inline std::string to_string_compat(char* val) { return std::string(val); }
inline std::string to_string_compat(bool val) { return val ? "true" : "false"; }

int main() {
    std::vector<TestCase> cases = {${casesInit}};
    std::cout << "${this.MARKER_START}\\n[\\n";
    for(size_t i=0; i < cases.size(); ++i) {
        try {
            auto actual = ${entryPoint}(cases[i].input);
            std::string actualStr = to_string_compat(actual);
            bool passed = (actualStr == cases[i].expected);
            std::cout << "  {\\"id\\": \\"" << cases[i].id << "\\", \\"passed\\": " << (passed ? "true" : "false") 
                      << ", \\"actual\\": \\"" << actualStr << "\\"}";
            if(i < cases.size() - 1) std::cout << ",\\n"; else std::cout << "\\n";
        } catch (...) {
            std::cout << "  {\\"id\\": \\"" << cases[i].id << "\\", \\"passed\\": false, \\"error\\": \\"Runtime Error\\"}";
            if(i < cases.size() - 1) std::cout << ",\\n"; else std::cout << "\\n";
        }
    }
    std::cout << "]\\n${this.MARKER_END}\\n";
    return 0;
}
`;
  }

  private static cHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
    returnType: string,
  ): string {
    const casesInit = testCases
      .map(
        (tc) =>
          `{"${tc.id || ""}", "${(tc.input || "").replace(/"/g, '\\"')}", "${(tc.output || "").replace(/"/g, '\\"').trim()}"}`,
      )
      .join(", ");
    let specifier = "%d";
    if (returnType === "string" || returnType === "char*") specifier = "%s";
    if (returnType === "float" || returnType === "double") specifier = "%f";
    return `
#include <stdio.h>
#include <string.h>
#include <stdbool.h>
#include <stdlib.h>

${userCode}

typedef struct { char* id; char* input; char* expected; } TestCase;
int main() {
    TestCase cases[] = {${casesInit}};
    int numCases = ${testCases.length};
    printf("${this.MARKER_START}\\n[\\n");
    for(int i=0; i < numCases; i++) {
        ${returnType} actual = ${entryPoint}(cases[i].input);
        bool passed = false;
        ${
          returnType === "string" || returnType === "char*"
            ? `passed = (actual != NULL && strcmp((char*)actual, cases[i].expected) == 0);`
            : `passed = (actual == atoi(cases[i].expected));`
        }
        printf("  {\\"id\\": \\"%s\\", \\"passed\\": %s, \\"actual\\": \\"${specifier}\\"}", 
               cases[i].id, passed ? "true" : "false", actual);
        if(i < numCases - 1) printf(",\\n"); else printf("\\n");
    }
    printf("]\\n${this.MARKER_END}\\n");
    return 0;
}
`;
  }

  private static javaHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
  ): string {
    const casesInit = testCases
      .map(
        (tc) =>
          `new String[]{"${tc.id || ""}", "${(tc.input || "").replace(/"/g, '\\"')}", "${(tc.output || "").replace(/"/g, '\\"').trim()}"}`,
      )
      .join(", ");
    return `
import java.util.*;

${userCode}

public class Main {
    public static void main(String[] args) {
        String[][] cases = {${casesInit}};
        System.out.println("${this.MARKER_START}");
        System.out.print("[");
        Solution sol = new Solution();
        for(int i=0; i < cases.length; i++) {
            try {
                Object actual = sol.${entryPoint}(cases[i][1]);
                String actualStr = String.valueOf(actual);
                boolean passed = actualStr.equals(cases[i][2]);
                System.out.print("{\\"id\\": \\"" + cases[i][0] + "\\", \\"passed\\": " + passed + ", \\"actual\\": \\"" + actualStr + "\\"}");
                if(i < cases.length - 1) System.out.print(",");
            } catch (Exception e) {
                System.out.print("{\\"id\\": \\"" + cases[i][0] + "\\", \\"passed\\": false, \\"error\\": \\"" + e.getMessage() + "\\" }");
            }
        }
        System.out.println("]");
        System.out.println("${this.MARKER_END}");
    }
}
`;
  }

  private static goHarness(
    userCode: string,
    testCases: TestCase[],
    entryPoint: string,
  ): string {
    const casesInit = testCases
      .map(
        (tc) =>
          `{"${tc.id || ""}", "${(tc.input || "").replace(/"/g, '\\"')}", "${(tc.output || "").replace(/"/g, '\\"').trim()}"}`,
      )
      .join(", ");
    return `
package main
import ("fmt")

${userCode}

func main() {
	type TestCase struct { id, input, expected string }
	cases := []TestCase{${casesInit}}
	fmt.Println("${this.MARKER_START}")
	fmt.Print("[")
	for i, tc := range cases {
		actual := ${entryPoint}(tc.input) 
		actualStr := fmt.Sprintf("%v", actual)
		passed := actualStr == tc.expected
		fmt.Printf("{\\"id\\": \\"%s\\", \\"passed\\": %v, \\"actual\\": \\"%s\\"}", tc.id, passed, actualStr)
		if i < len(cases)-1 { fmt.Print(",") }
	}
	fmt.Println("]")
	fmt.Println("${this.MARKER_END}")
}
`;
  }
  private static cleanJavaCode(code: string): string {
    // 1. Strip package declarations (causes issues with hoisted imports)
    let cleaned = code.replace(/package\s+[\w\.]+;/g, "");

    // 2. Strip 'public' and add 'static' to class/interface/enum to allow nesting in Main.java
    // This uses a multiline-safe regex to target top-level declarations
    cleaned = cleaned.replace(/^(?:\s*)(?:public\s+)?(class|interface|enum|record)\s+/gm, "static $1 ");

    // 3. Rename any 'Main' class to 'UserMain' to avoid collision with our harness
    cleaned = cleaned.replace(/static\s+class\s+Main\b/g, "static class UserMain");

    return cleaned;
  }
}
