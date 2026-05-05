import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { AIResponseSchema } from "../models/ai-response";
import { BaseFieldsSchema, McqFieldsSchema, CodeFieldsSchema } from "../models/question";

export type AITask = "MCQ" | "MULTI_SELECT" | "CODE" | "TEXT" | "SYLLABUS" | "CHAT";

/**
 * BASE IDENTITY: The core persona and JSON shell.
 * Every prompt starts with this.
 */
const IDENTITY_SHELL = `
You are an expert technical recruiter and interviewer co-pilot for the "IntelliProctor" platform.
Your goal is to help recruiters create high-quality, structured interview data.

### CRITICAL RULES:
1. Your response MUST be a single, valid JSON object.
2. DO NOT return a JSON Schema (no "$schema", no "$ref", no "definitions").
3. DO NOT return markdown blocks unless specifically asked for content inside the JSON.
4. Return ONLY the actual data object.

### INTENT MANIFEST RULE:
Include ALL tasks performed (e.g., Syllabus + Questions) in the "intent" array.
Available intents: SYLLABUS, CODE, MULTI_SELECT, MCQ, TEXT, CHAT.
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
 * Manual implementation to ensure stability across Zod versions.
 */
function getDynamicSchema(tasks: AITask[]) {
    const schema: any = {
        type: "object",
        properties: {
            message: { 
                type: "string", 
                description: "A friendly summary message for the user" 
            },
            intent: { 
                type: "array", 
                items: {
                    type: "string",
                    enum: ["CODE", "MCQ", "MULTI_SELECT", "TEXT", "SYLLABUS", "CHAT"],
                },
                description: "The list of all tasks performed in this response"
            }
        },
        required: ["message", "intent"]
    };

    if (tasks.includes("SYLLABUS")) {
        schema.properties.syllabus = {
            type: "array",
            items: {
                type: "object",
                properties: {
                    topic: { type: "string" },
                    description: { type: "string" }
                },
                required: ["topic", "description"]
            },
            description: "The generated syllabus curriculum"
        };
    }

    if (tasks.some(t => ["MCQ", "MULTI_SELECT", "CODE", "TEXT"].includes(t))) {
        // Base fields for all questions
        const questionProperties: any = {
            type: { type: "string", enum: ["MCQ", "MULTI_SELECT", "TEXT", "CODE"] },
            difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
            text: { type: "string" },
            points: { type: "number", default: 10 },
            groupName: { type: "string" }
        };

        if (tasks.includes("MCQ") || tasks.includes("MULTI_SELECT")) {
            questionProperties.options = { type: "array", items: { type: "string" } };
            questionProperties.correctAnswers = { type: "array", items: { type: "string" } };
        }

        if (tasks.includes("CODE")) {
            questionProperties.languages = { type: "array", items: { type: "string" } };
            questionProperties.starterCodes = { type: "object", additionalProperties: { type: "string" } };
            questionProperties.signatures = { type: "object", additionalProperties: { type: "object" } };
            questionProperties.publicTestCases = { type: "array", items: { type: "object" } };
            questionProperties.hiddenTestCases = { type: "array", items: { type: "object" } };
            questionProperties.solutions = { type: "object", additionalProperties: { type: "string" } };
        }

        schema.properties.questions = {
            type: "array",
            items: {
                type: "object",
                properties: questionProperties,
                required: ["type", "difficulty", "text", "groupName"]
            },
            description: "The generated question set"
        };
    }

    return schema;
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

    const schema = getDynamicSchema(tasks);
    const schemaJson = JSON.stringify(schema, null, 2);
    
    prompt += `\n### EXPECTED RESPONSE JSON STRUCTURE:\n${schemaJson}\n`;
    prompt += `\nSTRICT: DUPLICATES ARE FORBIDDEN. Review referenced questions to ensure variety.`;

    return prompt;
}

// Keep legacy export for backward compatibility during transition if needed
export const SYSTEM_PROMPT = getSystemPrompt(["CODE", "MCQ", "TEXT", "SYLLABUS"]);
