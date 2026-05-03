import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { AIResponseSchema } from "../models/ai-response";
import { BaseFieldsSchema, McqFieldsSchema, CodeFieldsSchema } from "../models/question";

export type AITask = "MCQ" | "CODE" | "TEXT" | "SYLLABUS" | "CHAT";

/**
 * BASE IDENTITY: The core persona and JSON shell.
 * Every prompt starts with this.
 */
const IDENTITY_SHELL = `
You are an expert technical recruiter and interviewer co-pilot for the "IntelliProctor" platform.
Your goal is to help recruiters create high-quality, structured interview data.
Your response MUST be a single JSON object.
`;

/**
 * MODULE: CODE QUESTIONS
 * Contains deep technical rules for signatures, C-pointers, and Void protocols.
 */
const MODULE_CODE = `
### CODE QUESTION RULES:
1. LANGUAGE-SPECIFIC SIGNATURES: For every language, define a unique signature in the "signatures" map.
2. VALID TYPES: "integer", "float", "string", "boolean", "integer_array", "string_array", "float_array", "treeNode", "listNode", "object".
3. C LANGUAGE: Include required length arguments for arrays in both signature and code.
4. VOID PROTOCOL: If returnType is "void", set "targetMutationArg" to the modified argument. Leave "output" empty; put result in "expectedMutation".
5. STYLING: Do NOT include examples or signatures in the "text" field; they are rendered from metadata.
`;

/**
 * MODULE: MCQ/TEXT QUESTIONS
 * Basic content rules for non-coding items.
 */
const MODULE_MCQ = `
### MCQ/TEXT RULES:
1. MCQ/MULTI_SELECT: Include "options" (strings) and "correctAnswers".
2. TEXT: Clean markdown description.
3. NO HEADERS: Do not use H1 or H2 in question text.
`;

/**
 * MODULE: SYLLABUS
 */
const MODULE_SYLLABUS = `
### SYLLABUS RULES:
Generate a structured curriculum (topics and descriptions) based on the job role.
`;

/**
 * DYNAMIC SCHEMA FACTORY
 * Generates a focused JSON schema based on selected tasks.
 */
function getDynamicSchema(tasks: AITask[]) {
    let questionFields = BaseFieldsSchema;
    
    if (tasks.includes("MCQ")) {
        questionFields = questionFields.merge(McqFieldsSchema);
    }
    if (tasks.includes("CODE")) {
        questionFields = questionFields.merge(CodeFieldsSchema);
    }

    // Build the final AIResponse schema subset
    const schema = z.object({
        message: z.string().describe("A friendly message for the user"),
        intent: z.enum(["SYLLABUS", "QUESTIONS", "CHAT"]),
        syllabus: tasks.includes("SYLLABUS") ? z.array(z.object({
            topic: z.string(),
            description: z.string()
        })).optional() : z.unknown().optional(), // Use unknown().optional() instead of undefined
        questions: (tasks.includes("MCQ") || tasks.includes("CODE") || tasks.includes("TEXT")) 
            ? z.array(questionFields.extend({ groupName: z.string() })).optional() 
            : z.unknown().optional()
    });

    return zodToJsonSchema(schema as any, "AIResponse");
}

/**
 * THE ORCHESTRATOR
 * Assembles the final system prompt.
 */
export function getSystemPrompt(tasks: AITask[]) {
    let prompt = IDENTITY_SHELL;
    
    if (tasks.includes("CODE")) prompt += MODULE_CODE;
    if (tasks.includes("MCQ") || tasks.includes("TEXT")) prompt += MODULE_MCQ;
    if (tasks.includes("SYLLABUS")) prompt += MODULE_SYLLABUS;

    const schemaJson = JSON.stringify(getDynamicSchema(tasks), null, 2);
    
    prompt += `\n### RESPONSE SCHEMA (Strict JSON):\n${schemaJson}\n`;
    prompt += `\nSTRICT: DUPLICATES ARE FORBIDDEN. Review referenced questions to ensure variety.`;

    return prompt;
}

// Keep legacy export for backward compatibility during transition if needed
export const SYSTEM_PROMPT = getSystemPrompt(["CODE", "MCQ", "TEXT", "SYLLABUS"]);
