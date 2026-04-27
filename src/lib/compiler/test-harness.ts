/**
 * TestHarness Utility
 * Responsible for wrapping candidate code with test case execution logic.
 * Support for: Python, C++, C, Java, JavaScript, Go.
 */

export interface TestCase {
  input: string;
  output: string;
  id?: string;
}

export class TestHarness {
  private static readonly MARKER_START = "<<<INTELLI_RESULT_START>>>";
  private static readonly MARKER_END = "<<<INTELLI_RESULT_END>>>";

  static wrapCode(
    userCode: string, 
    language: string, 
    testCases: TestCase[], 
    entryPoint?: string, 
    returnType?: string
  ): string {
    const casesJson = JSON.stringify(testCases);
    const lang = language.toLowerCase();

    switch (lang) {
      case "python":
      case "python3":
        return this.pythonHarness(userCode, casesJson, entryPoint || "solution");
      case "javascript":
      case "nodejs":
        return this.javascriptHarness(userCode, casesJson, entryPoint || "solution");
      case "cpp":
      case "c++":
        return this.cppHarness(userCode, testCases, entryPoint || "solution");
      case "c":
        return this.cHarness(userCode, testCases, entryPoint || "solution", returnType || "int");
      case "java":
        return this.javaHarness(userCode, testCases, entryPoint || "solution");
      case "go":
        return this.goHarness(userCode, testCases, entryPoint || "solution");
      default:
        return userCode; // Fallback to raw code
    }
  }

  private static pythonHarness(userCode: string, casesJson: string, entryPoint: string): string {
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
            try:
                inp = json.loads(tc['input'])
            except:
                inp = tc['input']
                
            # Use dynamic entry point
            actual = ${entryPoint}(inp)
            expected = tc['output'].strip()
            passed = str(actual).strip() == expected
            
            results.append({
                "id": tc.get('id', str(i)),
                "passed": passed,
                "actual": str(actual),
                "expected": expected
            })
        except Exception as e:
            results.append({
                "id": tc.get('id', str(i)),
                "passed": False,
                "error": str(e)
            })
            
    print("${this.MARKER_START}")
    print(json.dumps(results))
    print("${this.MARKER_END}")

if __name__ == "__main__":
    _run_tests()
`;
  }

  private static javascriptHarness(userCode: string, casesJson: string, entryPoint: string): string {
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
            
            // Use dynamic entry point
            const actual = ${entryPoint}(inp);
            const expected = tc.output.trim();
            const passed = String(actual).trim() === expected;
            
            results.push({
                id: tc.id || String(i),
                passed: passed,
                actual: String(actual),
                expected: expected
            });
        } catch (e) {
            results.push({
                id: tc.id || String(i),
                passed: false,
                error: e.message
            });
        }
    });
    
    console.log("${this.MARKER_START}");
    console.log(JSON.stringify(results));
    console.log("${this.MARKER_END}");
})();
`;
  }

  private static cppHarness(userCode: string, testCases: TestCase[], entryPoint: string): string {
    const casesInit = testCases.map(tc => 
      `{"${tc.id || ''}", "${tc.input.replace(/"/g, '\\"')}", "${tc.output.replace(/"/g, '\\"').trim()}"}`
    ).join(", ");

    return `
#include <iostream>
#include <string>
#include <vector>
#include <algorithm>
#include <cstring>
#include <cstdlib>
#include <cctype>

${userCode}

// --- AUTOMATED TEST HARNESS ---
struct TestCase { std::string id; std::string input; std::string expected; };

template<typename T>
std::string to_string_compat(T val) { return std::to_string(val); }
inline std::string to_string_compat(std::string val) { return val; }
inline std::string to_string_compat(const char* val) { return std::string(val); }
inline std::string to_string_compat(char* val) { return std::string(val); }
inline std::string to_string_compat(bool val) { return val ? "true" : "false"; }

int main() {
    std::vector<TestCase> cases = {${casesInit}};
    std::cout << "${this.MARKER_START}" << std::endl;
    std::cout << "[" << std::endl;
    
    for(size_t i=0; i < cases.size(); ++i) {
        try {
            // Use dynamic entry point with c_str() compatibility for char* signatures
            auto actual = ${entryPoint}(cases[i].input);
            std::string actualStr = to_string_compat(actual);
            
            // Normalize expected and actual for robust matching
            bool passed = (actualStr == cases[i].expected);
            
            std::cout << "  {\\"id\\": \\"" << cases[i].id << "\\", \\"passed\\": " << (passed ? "true" : "false") 
                      << ", \\"actual\\": \\"" << actualStr << "\\", \\"expected\\": \\"" << cases[i].expected << "\\"}";
            if(i < cases.size() - 1) std::cout << ",";
            std::cout << std::endl;
        } catch (...) {
            std::cout << "  {\\"id\\": \\"" << cases[i].id << "\\", \\"passed\\": false, \\"error\\": \\"Runtime Error\\"}" << std::endl;
        }
    }
    
    std::cout << "]" << std::endl;
    std::cout << "${this.MARKER_END}" << std::endl;
    return 0;
}
`;
  }

  private static cHarness(userCode: string, testCases: TestCase[], entryPoint: string, returnType: string): string {
    const casesInit = testCases.map(tc => 
      `{"${tc.id || ''}", "${tc.input.replace(/"/g, '\\"')}", "${tc.output.replace(/"/g, '\\"').trim()}"}`
    ).join(", ");

    // Determine printf specifier based on return type
    let specifier = "%d";
    if (returnType === "string" || returnType === "char*") specifier = "%s";
    if (returnType === "float" || returnType === "double") specifier = "%f";

    return `
#include <stdio.h>
#include <string.h>
#include <stdbool.h>
#include <stdlib.h>
#include <ctype.h>

${userCode}

// --- AUTOMATED TEST HARNESS ---
typedef struct { char* id; char* input; char* expected; } TestCase;

int main() {
    TestCase cases[] = {${casesInit}};
    int numCases = ${testCases.length};
    
    printf("${this.MARKER_START}\\n[\\n");
    
    for(int i=0; i < numCases; i++) {
        ${returnType} actual = ${entryPoint}(cases[i].input);
        
        bool passed = false;
        ${(returnType === 'string' || returnType === 'char*') 
          ? `passed = (actual != NULL && strcmp((char*)actual, cases[i].expected) == 0);`
          : `passed = (actual == atoi(cases[i].expected));`
        }

        printf("  {\\"id\\": \\"%s\\", \\"passed\\": %s, \\"actual\\": \\"${specifier}\\", \\"expected\\": \\"%s\\"}", 
               cases[i].id, passed ? "true" : "false", actual, cases[i].expected);
               
        if(i < numCases - 1) printf(",\\n");
        else printf("\\n");
    }
    
    printf("]\\n${this.MARKER_END}\\n");
    return 0;
}
`;
  }

  private static javaHarness(userCode: string, testCases: TestCase[], entryPoint: string): string {
    const casesInit = testCases.map(tc => 
      `new String[]{"${tc.id || ''}", "${tc.input.replace(/"/g, '\\"')}", "${tc.output.replace(/"/g, '\\"').trim()}"}`
    ).join(", ");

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
                // Use dynamic entry point
                Object actual = sol.${entryPoint}(cases[i][1]);
                String actualStr = String.valueOf(actual);
                boolean passed = actualStr.equals(cases[i][2]);
                
                System.out.print("{\\"id\\": \\"" + cases[i][0] + "\\", \\"passed\\": " + passed + 
                                 ", \\"actual\\": \\"" + actualStr + "\\", \\"expected\\": \\"" + cases[i][2] + "\\"}");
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

  private static goHarness(userCode: string, testCases: TestCase[], entryPoint: string): string {
    const casesInit = testCases.map(tc => 
      `{"${tc.id || ''}", "${tc.input.replace(/"/g, '\\"')}", "${tc.output.replace(/"/g, '\\"').trim()}"}`
    ).join(", ");

    return `
package main
import (
	"fmt"
	"strings"
)

${userCode}

func main() {
	type TestCase struct { id, input, expected string }
	cases := []TestCase{${casesInit}}
	
	fmt.Println("${this.MARKER_START}")
	fmt.Print("[")
	for i, tc := range cases {
		// Use dynamic entry point
		actual := ${entryPoint}(tc.input) 
		actualStr := fmt.Sprintf("%v", actual)
		passed := actualStr == tc.expected
		fmt.Printf("{\\"id\\": \\"%s\\", \\"passed\\": %v, \\"actual\\": \\"%s\\", \\"expected\\": \\"%s\\"}", 
			tc.id, passed, actualStr, tc.expected)
		if i < len(cases)-1 {
			fmt.Print(",")
		}
	}
	fmt.Println("]")
	fmt.Println("${this.MARKER_END}")
}
`;
  }
}
