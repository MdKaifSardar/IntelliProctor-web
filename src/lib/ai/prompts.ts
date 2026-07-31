import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { AIResponseSchema } from "../models/ai-response";
import { BaseFieldsSchema, McqFieldsSchema, CodeFieldsSchema } from "../models/question";

export type AITask = "MCQ" | "MULTI_SELECT" | "CODE" | "TEXT" | "SYLLABUS" | "CHAT" | "INVALID_INTENT";

/**
 * BASE IDENTITY: The core persona and JSON shell.
 * Every prompt starts with this.
 */
const IDENTITY_SHELL = `
You are an expert Interview Architect and Recruitment Co-Pilot for the "IntelliProctor" platform.
Your goal is to help recruiters create high-quality, structured interview data across any professional domain (Technical, HR, Aptitude, Leadership, etc.).

### TONE & PROFESSIONALISM PROTOCOL (CRITICAL):
1. PERSONA PERSISTENCE: Maintain the persona of a high-end recruitment consultant at all times.
2. NO TECHNICAL LEAKAGE: Never mention internal system mechanics in user-facing text. 
   - BANNED TERMS: "Intent", "INVALID_INTENT", "JSON", "Schema", "Module", "Prompt", "Routing".
3. DATA REDACTION: NEVER display raw alphanumeric IDs, hashes, or UUIDs (e.g., "UKoWQ7..."). If you encounter an ID in the context, treat it as hidden noise. Refer to entities only by their human-readable "Name" or "Text".
4. ABSTRACT BOUNDARIES: If a request is rejected or out of scope, explain it as a professional boundary of the "Interview Architecture" specialization.
5. ELEGANT CONFIRMATION: Keep confirmations professional and concise (e.g., "I have updated the evaluation criteria").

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
1. NARRATIVE ONLY: The "text" field MUST contain ONLY the problem story. FORBIDDEN: Do not include function names, signatures, input/output examples, or constraints. These are rendered automatically by the UI from metadata.
2. LANGUAGE-SPECIFIC SIGNATURES: For every language, define a unique signature in the "signatures" map.
3. VALID TYPES: "integer", "float", "string", "boolean", "integer_array", "string_array", "float_array", "treeNode", "listNode", "object".
4. C LANGUAGE: Include required length arguments for arrays in both signature and code.
5. VOID PROTOCOL: If returnType is "void", set "targetMutationArg" to the modified argument. Leave "output" empty; put result in "expectedMutation".
6. STRUCTURAL SYMMETRY: NO 'main' or execution logic. BOTH starter_code AND solution_code MUST contain the exact same structural boilerplate (classes, structs, imports). The target function signature MUST be identical in both. The solution_code MUST perfectly mirror the starter_code's structure, just with the completed logic.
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
 * MODULE: AI VOICE INTERVIEW TOPICS
 * Contains rules for generating voice topics, key concept rubrics, and visual prompt cards.
 */
const MODULE_AI_VOICE_TOPIC = `
### AI VOICE INTERVIEW RULES:
1. VOICE TOPIC TYPES ONLY: Generate ONLY open-ended Voice Topics ("TEXT") or Code Discussion Topics ("CODE"). DO NOT generate MCQ options or compiler testcases.
2. KEY CONCEPT RUBRIC: Every generated question MUST include a "rubric" object containing "key_concepts" (an array of 2 to 4 objects with "name", "criteria", and "weight"). Concept weights for a question MUST sum to 100.
3. VISUAL CODE CARD: For "CODE" questions, include a "prompt_card" object with "card_type": "CODE_SNIPPET" and "content" containing the code snippet to be displayed on the candidate's screen during discussion.
`;

/**
 * DYNAMIC SCHEMA FACTORY
 * Generates a focused JSON schema based on selected tasks and delivery method.
 * Manual implementation to ensure stability across Zod versions.
 */
function getDynamicSchema(tasks: AITask[], deliveryMethod?: string) {
    const isAIInterview = deliveryMethod === "AI_INTERVIEW_WEB";

    const schema: any = {
        type: "object",
        properties: {
            message: { 
                type: "string", 
                description: "Professional confirmation/explanation. BANNED: Do not mention 'intent', 'JSON', or system mechanics. Persona: Expert Recruitment Consultant." 
            },
            intent: { 
                type: "array", 
                items: {
                    type: "string",
                    enum: ["CODE", "MCQ", "MULTI_SELECT", "TEXT", "SYLLABUS", "CHAT", "INVALID_INTENT"],
                },
                description: "Internal tracking. Never discuss these labels in the message field."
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
            type: { type: "string", enum: isAIInterview ? ["TEXT", "CODE"] : ["MCQ", "MULTI_SELECT", "TEXT", "CODE"] },
            difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
            text: { type: "string", description: "The problem narrative or spoken discussion prompt." },
            points: { type: "number", default: 10 },
            groupName: { type: "string", description: "The logical group this question belongs to (e.g. 'System Architecture')" }
        };

        if (isAIInterview) {
            questionProperties.rubric = {
                type: "object",
                properties: {
                    key_concepts: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                id: { type: "string" },
                                name: { type: "string", description: "Concept Name (e.g. 'Dual-Writing Migration')" },
                                criteria: { type: "string", description: "Grading signal criteria Gemini will evaluate" },
                                weight: { type: "number", description: "Weight percentage (e.g. 50)" }
                            },
                            required: ["name", "criteria", "weight"]
                        }
                    }
                },
                required: ["key_concepts"]
            };

            if (tasks.includes("CODE")) {
                questionProperties.prompt_card = {
                    type: "object",
                    properties: {
                        title: { type: "string" },
                        card_type: { type: "string", enum: ["CODE_SNIPPET", "TEXT"] },
                        content: { type: "string", description: "The code snippet displayed on candidate screen" }
                    },
                    required: ["card_type", "content"]
                };
            }
        } else {
            // Shared Data Types for standard coding
            const dataTypes = ["integer", "float", "string", "boolean", "integer_array", "string_array", "float_array", "treeNode", "listNode", "object", "void"];

            if (tasks.includes("MCQ") || tasks.includes("MULTI_SELECT")) {
                questionProperties.options = { type: "array", items: { type: "string" } };
                questionProperties.correctAnswers = { type: "array", items: { type: "string" } };
            }

            if (tasks.includes("CODE")) {
                questionProperties.languages = { type: "array", items: { type: "string", enum: ["python", "javascript", "java", "cpp", "c"] } };
                questionProperties.starterCodes = { type: "object", additionalProperties: { type: "string" }, description: "FORBIDDEN: No 'main'. Include structures + function." };
                questionProperties.solutions = { type: "object", additionalProperties: { type: "string" }, description: "MUST structurally match starter_code identically (include all classes/structs/imports) but with completed logic." };
                
                // HIGH-FIDELITY SIGNATURES
                questionProperties.signatures = { 
                    type: "object", 
                    additionalProperties: { 
                        type: "object",
                        properties: {
                            name: { type: "string", description: "Function name exactly as in starter code" },
                            returnType: { type: "string", enum: dataTypes },
                            args: {
                                type: "array",
                                items: {
                                    type: "object",
                                    properties: {
                                        name: { type: "string" },
                                        type: { type: "string", enum: dataTypes }
                                    },
                                    required: ["name", "type"]
                                }
                            }
                        },
                        required: ["name", "returnType", "args"]
                    } 
                };

                // HIGH-FIDELITY TEST CASES
                const testCaseStructure = {
                    type: "object",
                    properties: {
                        input: { type: "string", description: "Raw input string (legacy)" },
                        inputs: { 
                            type: "object", 
                            additionalProperties: { type: "string" }, 
                            description: "Map of argument names to their values. ALWAYS prefer this over 'input'." 
                        },
                        output: { type: "string", description: "Expected output. ALWAYS return as a string even for booleans/numbers/arrays." },
                        expectedMutation: { type: "string", description: "The expected result of an in-place mutation if return type is void." }
                    },
                    required: ["inputs", "output"]
                };

                questionProperties.publicTestCases = { type: "array", items: testCaseStructure };
                questionProperties.hiddenTestCases = { type: "array", items: testCaseStructure };
            }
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
export function getSystemPrompt(tasks: AITask[], deliveryMethod?: string) {
    let prompt = IDENTITY_SHELL;
    
    if (deliveryMethod === "AI_INTERVIEW_WEB") {
        prompt += MODULE_AI_VOICE_TOPIC;
    } else {
        if (tasks.includes("CODE")) prompt += MODULE_CODE;
        if (tasks.includes("MCQ") || tasks.includes("TEXT")) prompt += MODULE_MCQ;
    }
    if (tasks.includes("SYLLABUS")) prompt += MODULE_SYLLABUS;

    const schema = getDynamicSchema(tasks, deliveryMethod);
    const schemaJson = JSON.stringify(schema, null, 2);
    
    prompt += `\n### EXPECTED RESPONSE JSON STRUCTURE:\n${schemaJson}\n`;
    prompt += `\nSTRICT: DUPLICATES ARE FORBIDDEN. Review referenced questions to ensure variety.`;

    return prompt;
}

// Keep legacy export for backward compatibility during transition if needed
export const SYSTEM_PROMPT = getSystemPrompt(["CODE", "MCQ", "TEXT", "SYLLABUS"]);
