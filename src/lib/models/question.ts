import { z } from "zod";
import { KeyConceptRubricSchema, PromptCardSchema } from "./ai-interview";

export const QuestionTypeSchema = z.enum(["MCQ", "MULTI_SELECT", "TEXT", "CODE", "AI_CONVERSATIONAL", "RUBRIC"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const QuestionDifficultySchema = z.enum(["easy", "medium", "hard"]);
export type QuestionDifficulty = z.infer<typeof QuestionDifficultySchema>;

export const DataTypeSchema = z.enum([
  "integer", "float", "string", "boolean", 
  "integer_array", "string_array", "float_array",
  "treeNode", "listNode", "object"
]);

export const ArgumentSchema = z.object({
  name: z.string(),
  type: DataTypeSchema,
});

export const FunctionSignatureSchema = z.object({
  name: z.string().min(1, "Function name is required"),
  returnType: z.union([DataTypeSchema, z.literal("void")]),
  args: z.array(ArgumentSchema),
  targetMutationArg: z.string().optional(),
});

// Universal transformer to safely convert ANY JSON type into a string representation
const OmniString = z.any().transform(val => {
  if (val === null || val === undefined) return String(val);
  return typeof val === 'object' ? JSON.stringify(val) : String(val);
});

export const TestCaseSchema = z.object({
  id: z.string().optional(),
  input: OmniString.optional(), // Legacy raw input
  output: OmniString.optional().describe("Expected result as a string"), // Legacy output or Return Type output
  inputs: z.record(z.string(), OmniString).optional(), // New typed inputs mapping
  expectedMutation: OmniString.optional(), // New Void Mutation Output
});

// --- Fragments for Modular Prompting ---
export const BaseFieldsSchema = z.object({
  id: z.string().optional(),
  type: QuestionTypeSchema,
  difficulty: QuestionDifficultySchema,
  text: z.string().min(1, "Question text cannot be empty"),
  order: z.number().int().default(0),
  points: z.number().default(10),
  groupId: z.string().optional(), // Made optional for AI proposing phase
});

export const McqFieldsSchema = z.object({
  options: z.array(z.string()).optional(),
  correctAnswers: z.array(z.string()).optional(),
});

export const CodeFieldsSchema = z.object({
  languages: z.array(z.string()).optional(),
  starterCodes: z.record(z.string(), z.string()).optional(),
  publicTestCases: z.array(TestCaseSchema).optional(),
  hiddenTestCases: z.array(TestCaseSchema).optional(),
  constraints: z.object({
    timeLimit: z.number().optional(),
    memoryLimit: z.number().optional(),
  }).optional(),
  solutions: z.record(z.string(), z.string()).optional(),
  signatures: z.record(z.string(), FunctionSignatureSchema).optional(),
});

export const AIRubricFieldsSchema = z.object({
  rubric: KeyConceptRubricSchema.optional(),
  prompt_card: PromptCardSchema.optional(),
});

// --- Main Question Schema (Composed) ---
export const BaseQuestionSchema = BaseFieldsSchema
  .merge(McqFieldsSchema)
  .merge(CodeFieldsSchema)
  .merge(AIRubricFieldsSchema);

export const QuestionSchema = BaseQuestionSchema.superRefine((data, ctx) => {
  // Standard Web Coding Questions require languages and signatures, but AI Voice Code Topics carrying a rubric do not require compilers
  if (data.type === "CODE" && !data.rubric) {
    if (!data.languages || data.languages.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one language must be selected for coding questions",
        path: ["languages"],
      });
    }

    if (!data.signatures || Object.keys(data.signatures).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Signatures are required for coding questions",
        path: ["signatures"],
      });
    }
  }
});

export type Question = Omit<z.infer<typeof QuestionSchema>, "id"> & { id: string };

export const AIProposedQuestionSchema = BaseQuestionSchema.omit({ 
  id: true, 
  groupId: true, 
  order: true 
}).extend({
  groupName: z.string()
});

export type AIProposedQuestion = z.infer<typeof AIProposedQuestionSchema>;
