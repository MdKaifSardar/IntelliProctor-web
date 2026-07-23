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

  public static parseArray(val: any): any[] {
    if (Array.isArray(val)) return val;
    if (val === null || val === undefined || val === "" || val === "null") return [];
    try {
      const parsed = typeof val === "string" ? JSON.parse(val) : val;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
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

    if (type.endsWith("_2d_array")) {
      try {
        const grid = TestHarness.parseArray(rawVal);
        const innerType = type.replace("_2d_array", "_array");
        const rows = grid.map((row: any) => {
          return this.getLanguageLiteral(lang, innerType, row);
        });

        if (isJava) {
          const elements = rows.join(", ");
          if (type === "integer_2d_array") return `new int[][]{${elements}}`;
          if (type === "string_2d_array") return `new String[][]{${elements}}`;
          if (type === "float_2d_array") return `new double[][]{${elements}}`;
          return `new Object[][]{${elements}}`;
        }
        if (isCpp) {
          const elements = rows.join(", ");
          return `{${elements}}`;
        }
        if (isPython || lang === "javascript") {
          const elements = rows.join(", ");
          return `[${elements}]`;
        }
        return `{${rows.join(", ")}}`;
      } catch {
        return isJava ? "new int[][]{}" : "{}";
      }
    }

    if (type.endsWith("_array")) {
      try {
        const arr = TestHarness.parseArray(rawVal);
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
      integer_2d_array: "std::vector<std::vector<int>>",
      string_2d_array: "std::vector<std::vector<std::string>>",
      float_2d_array: "std::vector<std::vector<double>>",
      listNode: "ListNode*",
      treeNode: "TreeNode*",
      graphNode: "Node*",
    };

    let mainBody = `    std::cout << "${this.MARKER_START}\\n[\\n";\n`;

    testCases.forEach((tc, i) => {
      mainBody += `    {\n        try {\n`;
      const argsStr: string[] = [];

      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        if (arg.type === "graphNode") {
          const grid = TestHarness.parseArray(rawVal);
          const cppLiteral = TestHarness.getLanguageLiteral("cpp", "integer_2d_array", grid);
          mainBody += `            Node* arg_${arg.name} = _intelli_build_graph(${cppLiteral});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "treeNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const strArray = nodes.map((v: any) => (v === null || v === undefined || v === "null") ? "null" : String(v));
          const cppLiteral = "{" + strArray.map((s: string) => `"${s}"`).join(", ") + "}";
          mainBody += `            TreeNode* arg_${arg.name} = _intelli_build_tree(${cppLiteral});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "listNode") {
          const nodes = TestHarness.parseArray(rawVal);
          nodes.forEach((val: any, idx: number) => {
            mainBody += `            ListNode* ll_${arg.name}_${idx} = new ListNode(${val === null ? 0 : val});\n`;
          });
          for (let idx = 0; idx < nodes.length - 1; idx++) {
            mainBody += `            ll_${arg.name}_${idx}->next = ll_${arg.name}_${idx + 1};\n`;
          }
          if (nodes.length > 0) {
            mainBody += `            ll_${arg.name}_${nodes.length - 1}->next = nullptr;\n`;
            mainBody += `            ListNode* arg_${arg.name} = ll_${arg.name}_0;\n`;
          } else {
            mainBody += `            ListNode* arg_${arg.name} = nullptr;\n`;
          }
          argsStr.push(`arg_${arg.name}`);
        } else {
          const val = TestHarness.getLanguageLiteral("cpp", arg.type, rawVal);
          mainBody += `            ${typeMap[arg.type] || "std::string"} arg_${arg.name} = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        }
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
        } else if (signature.returnType === "listNode") {
          mainBody += `            std::string actualStr = _intelli_list_to_str(actual);\n`;
          mainBody += `            std::string expectedStr = "${(tc.output || "").toString().replace(/"/g, '\\"')}";\n`;
          mainBody += `            std::string actualClean = actualStr; std::string expectedClean = expectedStr;\n`;
          mainBody += `            strip_whitespace(actualClean); strip_whitespace(expectedClean);\n`;
          mainBody += `            bool passed = (actualClean == expectedClean);\n`;
          mainBody += `            std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " << (passed ? "true" : "false") << ", \\"actual\\": \\"" << actualStr << "\\", \\"expected\\": \\"" << expectedStr << "\\"}";\n`;
        } else if (signature.returnType === "treeNode") {
          mainBody += `            std::string actualStr = _intelli_tree_to_str(actual);\n`;
          mainBody += `            std::string expectedStr = "${(tc.output || "").toString().replace(/"/g, '\\"')}";\n`;
          mainBody += `            std::string actualClean = actualStr; std::string expectedClean = expectedStr;\n`;
          mainBody += `            strip_whitespace(actualClean); strip_whitespace(expectedClean);\n`;
          mainBody += `            bool passed = (actualClean == expectedClean);\n`;
          mainBody += `            std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " << (passed ? "true" : "false") << ", \\"actual\\": \\"" << actualStr << "\\", \\"expected\\": \\"" << expectedStr << "\\"}";\n`;
        } else if (signature.returnType === "graphNode") {
          mainBody += `            std::string actualStr = _intelli_graph_to_str(actual);\n`;
          mainBody += `            std::string expectedStr = "${(tc.output || "").toString().replace(/"/g, '\\"')}";\n`;
          mainBody += `            std::string actualClean = actualStr; std::string expectedClean = expectedStr;\n`;
          mainBody += `            strip_whitespace(actualClean); strip_whitespace(expectedClean);\n`;
          mainBody += `            bool passed = (actualClean == expectedClean);\n`;
          mainBody += `            std::cout << "  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " << (passed ? "true" : "false") << ", \\"actual\\": \\"" << actualStr << "\\", \\"expected\\": \\"" << expectedStr << "\\"}";\n`;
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

    const needsTree = signature.args.some((a: any) => a.type === "treeNode") || signature.returnType === "treeNode";
    const needsList = signature.args.some((a: any) => a.type === "listNode") || signature.returnType === "listNode";
    const needsGraph = signature.args.some((a: any) => a.type === "graphNode") || signature.returnType === "graphNode";

    const hasTreeNode = /struct\s+TreeNode|class\s+TreeNode/.test(userCode);
    const hasListNode = /struct\s+ListNode|class\s+ListNode/.test(userCode);
    const hasNode = /(struct|class)\s+Node\b/.test(userCode);

    let helpersCode = "";

    if (needsList && !hasListNode) {
      helpersCode += `
struct ListNode {
    int val;
    ListNode* next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode* next) : val(x), next(next) {}
};
`;
    }

    if (needsTree && !hasTreeNode) {
      helpersCode += `
struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
};
`;
    }

    if (needsGraph && !hasNode) {
      helpersCode += `
class Node {
public:
    int val;
    std::vector<Node*> neighbors;
    Node() { val = 0; neighbors = std::vector<Node*>(); }
    Node(int _val) { val = _val; neighbors = std::vector<Node*>(); }
    Node(int _val, std::vector<Node*> _neighbors) { val = _val; neighbors = _neighbors; }
};
`;
    }

    helpersCode += `\n${userCode}\n`;

    helpersCode += `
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
`;

    if (needsList) {
      helpersCode += `
std::string _intelli_list_to_str(ListNode* head) {
    std::string s = "[";
    while(head) { s += std::to_string(head->val); if(head->next) s += ","; head = head->next; }
    s += "]"; return s;
}
`;
    }

    if (needsTree) {
      helpersCode += `
TreeNode* _intelli_build_tree(const std::vector<std::string>& arr) {
    if (arr.empty() || arr[0] == "null") return nullptr;
    std::vector<TreeNode*> nodes;
    for (const auto& s : arr) {
        if (s == "null") nodes.push_back(nullptr);
        else nodes.push_back(new TreeNode(std::stoi(s)));
    }
    TreeNode* root = nodes[0];
    size_t childIdx = 1;
    for (size_t i = 0; i < nodes.size() && childIdx < nodes.size(); ++i) {
        if (nodes[i]) {
            if (childIdx < nodes.size()) nodes[i]->left = nodes[childIdx++];
            if (childIdx < nodes.size()) nodes[i]->right = nodes[childIdx++];
        }
    }
    return root;
}

std::string _intelli_tree_to_str(TreeNode* root) {
    if (!root) return "[]";
    std::vector<std::string> res;
    std::vector<TreeNode*> q = {root};
    size_t head = 0;
    while(head < q.size()) {
        TreeNode* node = q[head++];
        if (node) {
            res.push_back(std::to_string(node->val));
            q.push_back(node->left);
            q.push_back(node->right);
        } else {
            res.push_back("null");
        }
    }
    while(!res.empty() && res.back() == "null") res.pop_back();
    std::string s = "[";
    for(size_t i=0; i<res.size(); ++i) {
        s += res[i];
        if(i + 1 < res.size()) s += ",";
    }
    s += "]";
    return s;
}
`;
    }

    if (needsGraph) {
      helpersCode += `
Node* _intelli_build_graph(const std::vector<std::vector<int>>& adj) {
    if (adj.empty()) return nullptr;
    std::unordered_map<int, Node*> nodes;
    for (size_t i = 0; i < adj.size(); ++i) nodes[i + 1] = new Node(i + 1);
    for (size_t i = 0; i < adj.size(); ++i) {
        for (int neighbor : adj[i]) {
            if (nodes.count(neighbor)) nodes[i + 1]->neighbors.push_back(nodes[neighbor]);
        }
    }
    return nodes[1];
}

std::string _intelli_graph_to_str(Node* node) {
    if (!node) return "[]";
    std::map<int, Node*> visited;
    std::vector<Node*> q = {node};
    visited[node->val] = node;
    size_t head = 0;
    while (head < q.size()) {
        Node* curr = q[head++];
        for (Node* neighbor : curr->neighbors) {
            if (neighbor && !visited.count(neighbor->val)) {
                visited[neighbor->val] = neighbor;
                q.push_back(neighbor);
            }
        }
    }
    std::string s = "[";
    size_t count = 0;
    for (auto const& [val, n] : visited) {
        s += "[";
        for (size_t j = 0; j < n->neighbors.size(); ++j) {
            s += std::to_string(n->neighbors[j]->val);
            if (j + 1 < n->neighbors.size()) s += ",";
        }
        s += "]";
        if (++count < visited.size()) s += ",";
    }
    s += "]";
    return s;
}
`;
    }

    return `
#include <iostream>
#include <string>
#include <vector>
#include <algorithm>
#include <cctype>
#include <stdexcept>
#include <unordered_map>
#include <map>

${helpersCode}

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
      integer_2d_array: "int**",
      string_2d_array: "char***",
      float_2d_array: "double**",
      listNode: "struct ListNode*",
      treeNode: "struct TreeNode*",
      graphNode: "struct Node*",
    };

    let mainBody = `    printf("${this.MARKER_START}\\n[\\n");\n`;

    testCases.forEach((tc, i) => {
      mainBody += `    {\n`;
      const argsStr: string[] = [];

      signature.args.forEach((arg: any) => {
        const rawVal = tc.inputs?.hasOwnProperty(arg.name) ? tc.inputs[arg.name] : undefined;
        if (arg.type === "graphNode") {
          const grid = TestHarness.parseArray(rawVal);
          grid.forEach((row: any, rIdx: number) => {
            const rowLiteral = TestHarness.getLanguageLiteral("c", "integer_array", row);
            mainBody += `        int arg_${arg.name}_row${rIdx}[] = ${rowLiteral};\n`;
          });
          const rowPointers = grid.map((_: any, rIdx: number) => `arg_${arg.name}_row${rIdx}`).join(", ");
          mainBody += `        int* arg_${arg.name}_grid[] = {${rowPointers}};\n`;
          const colSizes = grid.map((row: any) => row.length);
          mainBody += `        int arg_${arg.name}_colSizes[] = {${colSizes.join(", ")}};\n`;
          mainBody += `        struct Node* arg_${arg.name} = _intelli_build_graph(arg_${arg.name}_grid, ${grid.length}, arg_${arg.name}_colSizes);\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "treeNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const strArray = nodes.map((v: any) => (v === null || v === undefined || v === "null") ? "null" : String(v));
          const cArray = "{" + strArray.map((s: string) => `"${s}"`).join(", ") + "}";
          mainBody += `        const char* _arr_${arg.name}[] = ${cArray};\n`;
          mainBody += `        struct TreeNode* arg_${arg.name} = _intelli_build_tree(_arr_${arg.name}, ${strArray.length});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "listNode") {
          const nodes = TestHarness.parseArray(rawVal);
          nodes.forEach((val: any, idx: number) => {
            mainBody += `        struct ListNode* ll_${arg.name}_${idx} = (struct ListNode*)malloc(sizeof(struct ListNode)); ll_${arg.name}_${idx}->val = ${val === null ? 0 : val}; ll_${arg.name}_${idx}->next = NULL;\n`;
          });
          for (let idx = 0; idx < nodes.length - 1; idx++) {
            mainBody += `        ll_${arg.name}_${idx}->next = ll_${arg.name}_${idx + 1};\n`;
          }
          if (nodes.length > 0) {
            mainBody += `        struct ListNode* arg_${arg.name} = ll_${arg.name}_0;\n`;
          } else {
            mainBody += `        struct ListNode* arg_${arg.name} = NULL;\n`;
          }
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type.endsWith("_2d_array")) {
          const grid = Array.isArray(rawVal) ? rawVal : JSON.parse(rawVal || "[]");
          grid.forEach((row: any, rIdx: number) => {
            const innerType = arg.type.replace("_2d_array", "_array");
            const rowLiteral = TestHarness.getLanguageLiteral("c", innerType, row);
            mainBody += `        ${typeMap[innerType].replace("*", "")} arg_${arg.name}_row${rIdx}[] = ${rowLiteral};\n`;
          });
          const rowPointers = grid.map((_: any, rIdx: number) => `arg_${arg.name}_row${rIdx}`).join(", ");
          mainBody += `        ${typeMap[arg.type.replace("_2d", "")]} arg_${arg.name}[] = {${rowPointers}};\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type.endsWith("_array")) {
          const val = TestHarness.getLanguageLiteral("c", arg.type, rawVal);
          mainBody += `        ${typeMap[arg.type].replace("*", "")} arg_${arg.name}[] = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        } else {
          const val = TestHarness.getLanguageLiteral("c", arg.type, rawVal);
          mainBody += `        ${typeMap[arg.type] || "int"} arg_${arg.name} = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        }
      });

      if (signature.returnType === "void") {
        mainBody += `        ${entryPoint}(${argsStr.join(", ")});\n`;
        const target = signature.targetMutationArg;
        const targetArg = signature.args.find((a: any) => a.name === target);
        mainBody += `        char actualStr[4096] = {0};\n`;
        if (targetArg && targetArg.type.endsWith("_2d_array")) {
          const arrVal = tc.inputs?.[target];
          const grid = Array.isArray(arrVal) ? arrVal : JSON.parse(arrVal || "[]");
          const rows = grid.length;
          const colSizes = grid.map((row: any) => row.length);
          mainBody += `        int expectedColSizes_${i}[] = {${colSizes.join(", ")}};\n`;
          mainBody += `        serialize_2d_array(arg_${target}, ${rows}, expectedColSizes_${i}, actualStr, "${targetArg.type}");\n`;
        } else if (targetArg && targetArg.type.endsWith("_array")) {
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
          if (signature.returnType.endsWith("_2d_array")) {
            const expectedGrid = Array.isArray(tc.output) ? tc.output : JSON.parse(tc.output || "[]");
            const rows = expectedGrid.length;
            const colSizes = expectedGrid.map((row: any) => row.length);
            mainBody += `        int expectedColSizes_${i}[] = {${colSizes.join(", ")}};\n`;
            mainBody += `        serialize_2d_array(actual, ${rows}, expectedColSizes_${i}, actualStr, "${signature.returnType}");\n`;
          } else if (signature.returnType === "listNode") {
            mainBody += `        serialize_listNode(actual, actualStr);\n`;
          } else if (signature.returnType === "treeNode") {
            mainBody += `        serialize_treeNode(actual, actualStr);\n`;
          } else if (signature.returnType === "graphNode") {
            mainBody += `        serialize_graphNode(actual, actualStr);\n`;
          } else if (signature.returnType === "string" || signature.returnType === "char*") {
            mainBody += `        sprintf(actualStr, "%s", actual);\n`;
          } else if (signature.returnType.endsWith("_array")) {
            const expectedArray = Array.isArray(tc.output) ? tc.output : JSON.parse(tc.output || "[]");
            const len = expectedArray.length;
            mainBody += `        serialize_array(actual, ${len}, actualStr, "${signature.returnType}");\n`;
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

    const needsTree = signature.args.some((a: any) => a.type === "treeNode") || signature.returnType === "treeNode";
    const needsList = signature.args.some((a: any) => a.type === "listNode") || signature.returnType === "listNode";
    const needsGraph = signature.args.some((a: any) => a.type === "graphNode") || signature.returnType === "graphNode";

    const hasTreeNode = /struct\s+TreeNode/.test(userCode);
    const hasListNode = /struct\s+ListNode/.test(userCode);
    const hasNode = /struct\s+Node\b/.test(userCode);

    let helpersCode = "";

    if (needsList && !hasListNode) {
      helpersCode += `
struct ListNode {
    int val;
    struct ListNode* next;
};
`;
    }

    if (needsTree && !hasTreeNode) {
      helpersCode += `
struct TreeNode {
    int val;
    struct TreeNode *left;
    struct TreeNode *right;
};
`;
    }

    if (needsGraph && !hasNode) {
      helpersCode += `
struct Node {
    int val;
    int numNeighbors;
    struct Node** neighbors;
};
`;
    }

    helpersCode += `\n${userCode}\n`;

    helpersCode += `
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

void serialize_2d_array(void* arr, int rows, int* cols, char* buffer, const char* type) {
    if (!arr || rows < 0) {
        strcat(buffer, "[]");
        return;
    }
    strcat(buffer, "[");
    char innerType[128];
    strcpy(innerType, type);
    char* sub = strstr(innerType, "_2d_array");
    if (sub) {
        strcpy(sub, "_array");
    }
    for(int i = 0; i < rows; i++) {
        void* row = ((void**)arr)[i];
        if (row && cols) {
            serialize_array(row, cols[i], buffer, innerType);
        } else {
            strcat(buffer, "[]");
        }
        if(i < rows - 1) strcat(buffer, ",");
    }
    strcat(buffer, "]");
}
`;

    if (needsList) {
      helpersCode += `
void serialize_listNode(struct ListNode* head, char* buffer) {
    strcat(buffer, "[");
    int first = 1;
    while(head) {
        char temp[32];
        if (!first) strcat(buffer, ",");
        sprintf(temp, "%d", head->val);
        strcat(buffer, temp);
        first = 0;
        head = head->next;
    }
    strcat(buffer, "]");
}
`;
    }

    if (needsTree) {
      helpersCode += `
struct TreeNode* _intelli_build_tree(const char** arr, int len) {
    if (len <= 0 || !arr || strcmp(arr[0], "null") == 0) return NULL;
    struct TreeNode** nodes = (struct TreeNode**)malloc(sizeof(struct TreeNode*) * len);
    for (int i = 0; i < len; i++) {
        if (strcmp(arr[i], "null") == 0) {
            nodes[i] = NULL;
        } else {
            nodes[i] = (struct TreeNode*)malloc(sizeof(struct TreeNode));
            nodes[i]->val = atoi(arr[i]);
            nodes[i]->left = NULL;
            nodes[i]->right = NULL;
        }
    }
    int childIdx = 1;
    for (int i = 0; i < len && childIdx < len; i++) {
        if (nodes[i]) {
            if (childIdx < len) nodes[i]->left = nodes[childIdx++];
            if (childIdx < len) nodes[i]->right = nodes[childIdx++];
        }
    }
    struct TreeNode* root = nodes[0];
    free(nodes);
    return root;
}

void serialize_treeNode(struct TreeNode* root, char* buffer) {
    if (!root) {
        strcat(buffer, "[]");
        return;
    }
    int capacity = 1024;
    struct TreeNode** q = (struct TreeNode**)malloc(sizeof(struct TreeNode*) * capacity);
    int head = 0, tail = 0;
    q[tail++] = root;
    
    char** res = (char**)malloc(sizeof(char*) * capacity);
    int resLen = 0;
    
    while (head < tail) {
        struct TreeNode* node = q[head++];
        if (node) {
            char* valStr = (char*)malloc(32);
            sprintf(valStr, "%d", node->val);
            res[resLen++] = valStr;
            if (tail + 2 >= capacity) {
                capacity *= 2;
                q = (struct TreeNode**)realloc(q, sizeof(struct TreeNode*) * capacity);
                res = (char**)realloc(res, sizeof(char*) * capacity);
            }
            q[tail++] = node->left;
            q[tail++] = node->right;
        } else {
            char* valStr = (char*)malloc(8);
            strcpy(valStr, "null");
            res[resLen++] = valStr;
        }
    }
    free(q);
    
    while (resLen > 0 && strcmp(res[resLen - 1], "null") == 0) {
        free(res[--resLen]);
    }
    
    strcat(buffer, "[");
    for (int i = 0; i < resLen; i++) {
        strcat(buffer, res[i]);
        if (i < resLen - 1) strcat(buffer, ",");
        free(res[i]);
    }
    strcat(buffer, "]");
    free(res);
}
`;
    }

    if (needsGraph) {
      helpersCode += `
struct Node* _intelli_build_graph(int** adj, int adjSize, int* colSizes) {
    if (adjSize <= 0 || !adj) return NULL;
    struct Node** nodes = (struct Node**)malloc(sizeof(struct Node*) * (adjSize + 1));
    for (int i = 1; i <= adjSize; i++) {
        nodes[i] = (struct Node*)malloc(sizeof(struct Node));
        nodes[i]->val = i;
        nodes[i]->numNeighbors = colSizes[i - 1];
        nodes[i]->neighbors = (struct Node**)malloc(sizeof(struct Node*) * colSizes[i - 1]);
    }
    for (int i = 1; i <= adjSize; i++) {
        for (int j = 0; j < colSizes[i - 1]; j++) {
            int nbrVal = adj[i - 1][j];
            nodes[i]->neighbors[j] = (nbrVal >= 1 && nbrVal <= adjSize) ? nodes[nbrVal] : NULL;
        }
    }
    struct Node* root = nodes[1];
    free(nodes);
    return root;
}

void serialize_graphNode(struct Node* node, char* buffer) {
    if (!node) {
        strcat(buffer, "[]");
        return;
    }
    int visited[1000] = {0};
    struct Node* q[1000];
    struct Node* allNodes[1000];
    int head = 0, tail = 0, totalNodes = 0;
    
    q[tail++] = node;
    visited[node->val] = 1;
    allNodes[totalNodes++] = node;
    
    while (head < tail) {
        struct Node* curr = q[head++];
        for (int i = 0; i < curr->numNeighbors; i++) {
            struct Node* nbr = curr->neighbors[i];
            if (nbr && nbr->val < 1000 && !visited[nbr->val]) {
                visited[nbr->val] = 1;
                q[tail++] = nbr;
                allNodes[totalNodes++] = nbr;
            }
        }
    }
    for (int i = 0; i < totalNodes - 1; i++) {
        for (int j = i + 1; j < totalNodes; j++) {
            if (allNodes[i]->val > allNodes[j]->val) {
                struct Node* temp = allNodes[i];
                allNodes[i] = allNodes[j];
                allNodes[j] = temp;
            }
        }
    }
    strcat(buffer, "[");
    for (int i = 0; i < totalNodes; i++) {
        strcat(buffer, "[");
        for (int j = 0; j < allNodes[i]->numNeighbors; j++) {
            char temp[16];
            sprintf(temp, "%d", allNodes[i]->neighbors[j]->val);
            strcat(buffer, temp);
            if (j < allNodes[i]->numNeighbors - 1) strcat(buffer, ",");
        }
        strcat(buffer, "]");
        if (i < totalNodes - 1) strcat(buffer, ",");
    }
    strcat(buffer, "]");
}
`;
    }

    return `
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <stdbool.h>
#include <ctype.h>

${helpersCode}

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
        if (arg.type === "treeNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const pyLiteral = "[" + nodes.map((v: any) => (v === null || v === undefined || v === "null" || v === "None") ? "None" : Number(v)).join(", ") + "]";
          mainBody += `    arg_${arg.name} = _intelli_build_tree(${pyLiteral})\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "listNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const nodesLiteral = JSON.stringify(nodes.map((v: any) => v === null ? null : Number(v)));
          mainBody += `    arg_${arg.name} = _intelli_build_list(${nodesLiteral})\n`;
          argsStr.push(`arg_${arg.name}`);
        } else {
          const val = TestHarness.getLanguageLiteral("python", arg.type, rawVal);
          mainBody += `    arg_${arg.name} = ${val}\n`;
          argsStr.push(`arg_${arg.name}`);
        }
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
      } else if (signature.returnType === "listNode") {
        mainBody += `    _actual_json = _intelli_json.dumps(_intelli_list_to_arr(actual))\n`;
        mainBody += `    passed = _actual_json.replace(" ", "") == str(expected).replace(" ", "")\n`;
      } else if (signature.returnType === "treeNode") {
        mainBody += `    _actual_json = _intelli_json.dumps(_intelli_tree_to_arr(actual))\n`;
        mainBody += `    passed = _actual_json.replace(" ", "") == str(expected).replace(" ", "")\n`;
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

    const needsTree = signature.args.some((a: any) => a.type === "treeNode") || signature.returnType === "treeNode";
    const needsList = signature.args.some((a: any) => a.type === "listNode") || signature.returnType === "listNode";
    const needsGraph = signature.args.some((a: any) => a.type === "graphNode") || signature.returnType === "graphNode";

    let helpersCode = "";

    if (needsList) {
      helpersCode += `
class _ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
try: ListNode = ListNode
except NameError: ListNode = _ListNode

def _intelli_build_list(arr):
    dummy = _ListNode(0)
    cur = dummy
    for v in (arr or []):
        cur.next = ListNode(v)
        cur = cur.next
    return dummy.next

def _intelli_list_to_arr(head):
    result = []
    while head:
        result.append(head.val)
        head = head.next
    return result
`;
    }

    if (needsTree) {
      helpersCode += `
class _TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
try: TreeNode = TreeNode
except NameError: TreeNode = _TreeNode

def _intelli_build_tree(arr):
    if not arr: return None
    nodes = [TreeNode(v) if v is not None else None for v in arr]
    kids = nodes[::-1]
    root = kids.pop()
    for node in nodes:
        if node:
            if kids: node.left = kids.pop()
            if kids: node.right = kids.pop()
    return root

def _intelli_tree_to_arr(root):
    if not root: return []
    res, queue = [], [root]
    while queue:
        node = queue.pop(0)
        if node:
            res.append(node.val)
            queue.append(node.left)
            queue.append(node.right)
        else:
            res.append(None)
    while res and res[-1] is None:
        res.pop()
    return res
`;
    }

    if (needsGraph) {
      helpersCode += `
class _Node:
    def __init__(self, val = 0, neighbors = None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []
try: Node = Node
except NameError: Node = _Node

def _intelli_build_graph(adj):
    if not adj: return None
    nodes = {i + 1: Node(i + 1) for i in range(len(adj))}
    for i, neighbors in enumerate(adj):
        nodes[i + 1].neighbors = [nodes[n] for n in neighbors if n in nodes]
    return nodes[1]

def _intelli_graph_to_arr(node):
    if not node: return []
    visited, q = {}, [node]
    visited[node.val] = node
    while q:
        curr = q.pop(0)
        for nbr in (curr.neighbors or []):
            if nbr and nbr.val not in visited:
                visited[nbr.val] = nbr
                q.append(nbr)
    return [[nbr.val for nbr in visited[val].neighbors if nbr] for val in sorted(visited.keys())]
`;
    }

    return `${userCode}

# --- AUTOMATED TEST HARNESS ---
${helpersCode}
if __name__ == "__main__":
${mainBody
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
      integer_2d_array: "int[][]",
      string_2d_array: "String[][]",
      float_2d_array: "double[][]",
      listNode: "ListNode",
      treeNode: "TreeNode",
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
        if (arg.type === "listNode") {
          const nodes = TestHarness.parseArray(rawVal);
          nodes.forEach((val: any, idx: number) => {
            mainBody += `            ListNode ll_${arg.name}_${idx} = new ListNode(${val === null ? 0 : val});\n`;
          });
          for (let idx = 0; idx < nodes.length - 1; idx++) {
            mainBody += `            ll_${arg.name}_${idx}.next = ll_${arg.name}_${idx + 1};\n`;
          }
          if (nodes.length > 0) {
            mainBody += `            ListNode arg_${arg.name} = ll_${arg.name}_0;\n`;
          } else {
            mainBody += `            ListNode arg_${arg.name} = null;\n`;
          }
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "treeNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const strArray = nodes.map((v: any) => (v === null || v === undefined || v === "null") ? "null" : String(v));
          const javaLiteral = "new String[]{" + strArray.map((s: string) => `"${s}"`).join(", ") + "}";
          mainBody += `            TreeNode arg_${arg.name} = _intelli_build_tree(${javaLiteral});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "graphNode") {
          const grid = TestHarness.parseArray(rawVal);
          const javaLiteral = TestHarness.getLanguageLiteral("java", "integer_2d_array", grid);
          mainBody += `            Node arg_${arg.name} = _intelli_build_graph(${javaLiteral});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else {
          const val = TestHarness.getLanguageLiteral("java", arg.type, rawVal);
          mainBody += `            ${typeMap[arg.type] || "String"} arg_${arg.name} = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        }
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
        } else if (signature.returnType === "listNode") {
          mainBody += `            ListNode actual = (ListNode)${callPrefix}${entryPoint}(${argsStr.join(", ")});\n`;
          mainBody += `            StringBuilder _sb = new StringBuilder("[");\n`;
          mainBody += `            ListNode _cur = actual; boolean _first = true;\n`;
          mainBody += `            while(_cur != null) { if(!_first) _sb.append(","); _sb.append(_cur.val); _first = false; _cur = _cur.next; }\n`;
          mainBody += `            _sb.append("]");\n`;
          mainBody += `            String actualStr = _sb.toString();\n`;
          mainBody += `            String expectedStr = "${(tc.output || "").toString().replace(/"/g, '\\"')}";\n`;
          mainBody += `            boolean passed = actualStr.replaceAll("\\\\s+","").equals(expectedStr.replaceAll("\\\\s+",""));\n`;
          mainBody += `            System.out.print("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " + passed + ", \\"actual\\": \\"" + actualStr + "\\", \\"expected\\": \\"" + expectedStr + "\\"}");\n`;
        } else if (signature.returnType === "treeNode") {
          mainBody += `            TreeNode actual = (TreeNode)${callPrefix}${entryPoint}(${argsStr.join(", ")});\n`;
          mainBody += `            String actualStr = _intelli_tree_to_str(actual);\n`;
          mainBody += `            String expectedStr = "${(tc.output || "").toString().replace(/"/g, '\\"')}";\n`;
          mainBody += `            boolean passed = actualStr.replaceAll("\\\\s+","").equals(expectedStr.replaceAll("\\\\s+",""));\n`;
          mainBody += `            System.out.print("  {\\"id\\": \\"${tc.id}\\", \\"passed\\": " + passed + ", \\"actual\\": \\"" + actualStr + "\\", \\"expected\\": \\"" + expectedStr + "\\"}");\n`;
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

    const needsTree = signature.args.some((a: any) => a.type === "treeNode") || signature.returnType === "treeNode";
    const needsList = signature.args.some((a: any) => a.type === "listNode") || signature.returnType === "listNode";
    const needsGraph = signature.args.some((a: any) => a.type === "graphNode") || signature.returnType === "graphNode";

    const hasTreeNode = /class\s+TreeNode/.test(userCodeWithoutImports);
    const hasListNode = /class\s+ListNode/.test(userCodeWithoutImports);
    const hasNode = /class\s+Node\b/.test(userCodeWithoutImports);

    const allImports = Array.from(new Set(["import java.util.*;", ...imports])).join("\n");

    let helpersCode = "";

    if (needsList && !hasListNode) {
      helpersCode += `
    static class ListNode {
        int val;
        ListNode next;
        ListNode() {}
        ListNode(int val) { this.val = val; }
        ListNode(int val, ListNode next) { this.val = val; this.next = next; }
    }
`;
    }

    if (needsTree && !hasTreeNode) {
      helpersCode += `
    static class TreeNode {
        int val;
        TreeNode left;
        TreeNode right;
        TreeNode() {}
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }
`;
    }

    if (needsGraph && !hasNode) {
      helpersCode += `
    static class Node {
        public int val;
        public List<Node> neighbors;
        public Node() { val = 0; neighbors = new ArrayList<Node>(); }
        public Node(int _val) { val = _val; neighbors = new ArrayList<Node>(); }
        public Node(int _val, ArrayList<Node> _neighbors) { val = _val; neighbors = _neighbors; }
    }
`;
    }

    helpersCode += `
    // --- USER CODE ---
    ${userCodeWithoutImports}
    // -----------------
`;

    if (needsTree) {
      helpersCode += `
    static TreeNode _intelli_build_tree(String[] arr) {
        if (arr == null || arr.length == 0 || arr[0].equals("null")) return null;
        TreeNode[] nodes = new TreeNode[arr.length];
        for (int i = 0; i < arr.length; i++) {
            if (arr[i].equals("null")) nodes[i] = null;
            else nodes[i] = new TreeNode(Integer.parseInt(arr[i]));
        }
        int childIdx = 1;
        for (int i = 0; i < arr.length && childIdx < arr.length; i++) {
            if (nodes[i] != null) {
                if (childIdx < arr.length) nodes[i].left = nodes[childIdx++];
                if (childIdx < arr.length) nodes[i].right = nodes[childIdx++];
            }
        }
        return nodes[0];
    }

    static String _intelli_tree_to_str(TreeNode root) {
        if (root == null) return "[]";
        List<String> res = new ArrayList<>();
        Queue<TreeNode> q = new LinkedList<>();
        q.add(root);
        while(!q.isEmpty()) {
            TreeNode node = q.poll();
            if (node != null) {
                res.add(String.valueOf(node.val));
                q.add(node.left);
                q.add(node.right);
            } else {
                res.add("null");
            }
        }
        while(!res.isEmpty() && res.get(res.size() - 1).equals("null")) {
            res.remove(res.size() - 1);
        }
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < res.size(); i++) {
            sb.append(res.get(i));
            if (i < res.size() - 1) sb.append(",");
        }
        sb.append("]");
        return sb.toString();
    }
`;
    }

    if (needsGraph) {
      helpersCode += `
    static Node _intelli_build_graph(int[][] adj) {
        if (adj == null || adj.length == 0) return null;
        Map<Integer, Node> nodes = new HashMap<>();
        for (int i = 0; i < adj.length; i++) nodes.put(i + 1, new Node(i + 1));
        for (int i = 0; i < adj.length; i++) {
            for (int neighbor : adj[i]) {
                if (nodes.containsKey(neighbor)) nodes.get(i + 1).neighbors.add(nodes.get(neighbor));
            }
        }
        return nodes.get(1);
    }

    static String _intelli_graph_to_str(Node node) {
        if (node == null) return "[]";
        Map<Integer, Node> visited = new TreeMap<>();
        Queue<Node> q = new LinkedList<>();
        q.add(node);
        visited.put(node.val, node);
        while(!q.isEmpty()) {
            Node curr = q.poll();
            if (curr.neighbors != null) {
                for (Node neighbor : curr.neighbors) {
                    if (neighbor != null && !visited.containsKey(neighbor.val)) {
                        visited.put(neighbor.val, neighbor);
                        q.add(neighbor);
                    }
                }
            }
        }
        StringBuilder sb = new StringBuilder("[");
        int count = 0;
        for (Map.Entry<Integer, Node> entry : visited.entrySet()) {
            sb.append("[");
            List<Node> nbrs = entry.getValue().neighbors;
            if (nbrs != null) {
                for (int i = 0; i < nbrs.size(); i++) {
                    sb.append(nbrs.get(i).val);
                    if (i < nbrs.size() - 1) sb.append(",");
                }
            }
            sb.append("]");
            if (++count < visited.size()) sb.append(",");
        }
        sb.append("]");
        return sb.toString();
    }
`;
    }

    return `
${allImports}

public class Main {

${helpersCode}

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
        if (arg.type === "treeNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const jsLiteral = "[" + nodes.map((v: any) => (v === null || v === undefined || v === "null") ? "null" : Number(v)).join(", ") + "]";
          mainBody += `    let arg_${arg.name} = _intelli_build_tree(${jsLiteral});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else if (arg.type === "listNode") {
          const nodes = TestHarness.parseArray(rawVal);
          const nodesLiteral = JSON.stringify(nodes.map((v: any) => v === null ? null : Number(v)));
          mainBody += `    let arg_${arg.name} = _intelli_build_list(${nodesLiteral});\n`;
          argsStr.push(`arg_${arg.name}`);
        } else {
          const val = TestHarness.getLanguageLiteral("javascript", arg.type, rawVal);
          mainBody += `    let arg_${arg.name} = ${val};\n`;
          argsStr.push(`arg_${arg.name}`);
        }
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
        } else if (signature.returnType === "listNode") {
            mainBody += `    let actualStr = JSON.stringify(_intelli_list_to_arr(actual));\n`;
            mainBody += `    let expectedStr = ${JSON.stringify((tc.output || "").toString())};\n`;
            mainBody += `    let passed = actualStr.replace(/\\s/g, "") === expectedStr.replace(/\\s/g, "");\n`;
        } else if (signature.returnType === "treeNode") {
            mainBody += `    let actualStr = JSON.stringify(_intelli_tree_to_arr(actual));\n`;
            mainBody += `    let expectedStr = ${JSON.stringify((tc.output || "").toString())};\n`;
            mainBody += `    let passed = actualStr.replace(/\\s/g, "") === expectedStr.replace(/\\s/g, "");\n`;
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

    const needsTree = signature.args.some((a: any) => a.type === "treeNode") || signature.returnType === "treeNode";
    const needsList = signature.args.some((a: any) => a.type === "listNode") || signature.returnType === "listNode";
    const needsGraph = signature.args.some((a: any) => a.type === "graphNode") || signature.returnType === "graphNode";

    let helpersCode = "";

    if (needsList) {
      helpersCode += `if (typeof ListNode === 'undefined') { var ListNode = function(val, next) { this.val = (val===undefined ? 0 : val); this.next = (next===undefined ? null : next); }; }\n`;
      helpersCode += `function _intelli_build_list(arr) { if(!arr||!arr.length) return null; let dummy={next:null},cur=dummy; for(let v of arr){cur.next=new ListNode(v);cur=cur.next;} return dummy.next; }\n`;
      helpersCode += `function _intelli_list_to_arr(head) { let r=[]; while(head){r.push(head.val);head=head.next;} return r; }\n`;
    }

    if (needsTree) {
      helpersCode += `if (typeof TreeNode === 'undefined') { var TreeNode = function(val, left, right) { this.val = (val===undefined ? 0 : val); this.left = (left===undefined ? null : left); this.right = (right===undefined ? null : right); }; }\n`;
      helpersCode += `function _intelli_build_tree(arr) { if(!arr||!arr.length) return null; let nodes=arr.map(v=>(v===null||v===undefined||v==="null")?null:new TreeNode(Number(v))),kids=[...nodes].reverse(),root=kids.pop(); for(let node of nodes){if(node){if(kids.length)node.left=kids.pop();if(kids.length)node.right=kids.pop();}} return root; }\n`;
      helpersCode += `function _intelli_tree_to_arr(root) { if(!root) return []; let res=[],q=[root]; while(q.length){let node=q.shift(); if(node){res.push(node.val);q.push(node.left);q.push(node.right);}else{res.push(null);}} while(res.length&&res[res.length-1]===null)res.pop(); return res; }\n`;
    }

    if (needsGraph) {
      helpersCode += `if (typeof Node === 'undefined') { var Node = function(val, neighbors) { this.val = (val===undefined ? 0 : val); this.neighbors = (neighbors===undefined ? [] : neighbors); }; }\n`;
      helpersCode += `function _intelli_build_graph(adj) { if(!adj||!adj.length) return null; let nodes={}; for(let i=0;i<adj.length;i++) nodes[i+1]=new Node(i+1); for(let i=0;i<adj.length;i++) nodes[i+1].neighbors=(adj[i]||[]).map(n=>nodes[n]).filter(Boolean); return nodes[1]; }\n`;
      helpersCode += `function _intelli_graph_to_arr(node) { if(!node) return []; let visited={},q=[node]; visited[node.val]=node; while(q.length){let curr=q.shift(); for(let nbr of (curr.neighbors||[])){if(nbr&&!visited[nbr.val]){visited[nbr.val]=nbr;q.push(nbr);}}} let keys=Object.keys(visited).map(Number).sort((a,b)=>a-b); return keys.map(k=>(visited[k].neighbors||[]).map(n=>n.val)); }\n`;
    }

    return `${userCode}

// --- AUTOMATED TEST HARNESS ---
${helpersCode}${mainBody}`;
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
