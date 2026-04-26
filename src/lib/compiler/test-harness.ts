/**
 * TestHarness Utility
 * Responsible for wrapping candidate code with test case execution logic.
 * Support for: Python, C++, Java, JavaScript, Go.
 */

export interface TestCase {
  input: string;
  output: string;
  id?: string;
}

export class TestHarness {
  private static readonly MARKER_START = "<<<INTELLI_RESULT_START>>>";
  private static readonly MARKER_END = "<<<INTELLI_RESULT_END>>>";

  static wrapCode(userCode: string, language: string, testCases: TestCase[]): string {
    const casesJson = JSON.stringify(testCases);

    switch (language.toLowerCase()) {
      case "python":
      case "python3":
        return this.pythonHarness(userCode, casesJson);
      case "javascript":
      case "nodejs":
        return this.javascriptHarness(userCode, casesJson);
      case "cpp":
      case "c++":
        return this.cppHarness(userCode, testCases);
      case "java":
        return this.javaHarness(userCode, testCases);
      case "go":
        return this.goHarness(userCode, testCases);
      default:
        return userCode; // Fallback to raw code
    }
  }

  private static pythonHarness(userCode: string, casesJson: string): string {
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
            # We assume a function named 'solution' exists. 
            # If the user code doesn't use 'solution', this will catch the NameError.
            # Convert input string to actual type if it looks like JSON
            try:
                inp = json.loads(tc['input'])
            except:
                inp = tc['input']
                
            actual = solution(inp)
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
                "passed": false,
                "error": str(e)
            })
            
    print("${this.MARKER_START}")
    print(json.dumps(results))
    print("${this.MARKER_END}")

if __name__ == "__main__":
    _run_tests()
`;
  }

  private static javascriptHarness(userCode: string, casesJson: string): string {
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
            
            const actual = solution(inp);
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

  private static cppHarness(userCode: string, testCases: TestCase[]): string {
    // C++ is harder to genericize without knowing function signature.
    // We assume a 'solution' function that takes a string and returns a string for maximum flexibility.
    const casesInit = testCases.map(tc => 
      `{"${tc.id || ''}", "${tc.input.replace(/"/g, '\\"')}", "${tc.output.replace(/"/g, '\\"').trim()}"}`
    ).join(", ");

    return `
#include <iostream>
#include <string>
#include <vector>
#include <algorithm>

${userCode}

// --- AUTOMATED TEST HARNESS ---
struct TestCase { std::string id; std::string input; std::string expected; };

int main() {
    std::vector<TestCase> cases = {${casesInit}};
    std::cout << "${this.MARKER_START}" << std::endl;
    std::cout << "[" << std::endl;
    
    for(size_t i=0; i < cases.size(); ++i) {
        try {
            // We assume: std::string solution(std::string)
            std::string actual = solution(cases[i].input);
            bool passed = (actual == cases[i].expected);
            
            std::cout << "  {\\"id\\": \\"" << cases[i].id << "\\", \\"passed\\": " << (passed ? "true" : "false") 
                      << ", \\"actual\\": \\"" << actual << "\\", \\"expected\\": \\"" << cases[i].expected << "\\"}";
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

  private static javaHarness(userCode: string, testCases: TestCase[]): string {
    const casesInit = testCases.map(tc => 
      `new String[]{"${tc.id || ''}", "${tc.input.replace(/"/g, '\\"')}", "${tc.output.replace(/"/g, '\\"').trim()}"}`
    ).join(", ");

    return `
import java.util.*;

// User solution might be a class or just methods
${userCode}

public class Main {
    public static void main(String[] args) {
        String[][] cases = {${casesInit}};
        System.out.println("${this.MARKER_START}");
        System.out.print("[");
        
        Solution sol = new Solution(); // Expecting a Solution class from candidate
        
        for(int i=0; i < cases.length; i++) {
            try {
                String actual = sol.solution(cases[i][1]);
                boolean passed = actual.equals(cases[i][2]);
                
                System.out.print("{\\"id\\": \\"" + cases[i][0] + "\\", \\"passed\\": " + passed + 
                                 ", \\"actual\\": \\"" + actual + "\\", \\"expected\\": \\"" + cases[i][2] + "\\"}");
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

  private static goHarness(userCode: string, testCases: TestCase[]): string {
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
		actual := solution(tc.input) // Expecting a solution(string) string
		passed := actual == tc.expected
		fmt.Printf("{\\"id\\": \\"%s\\", \\"passed\\": %v, \\"actual\\": \\"%s\\", \\"expected\\": \\"%s\\"}", 
			tc.id, passed, actual, tc.expected)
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
