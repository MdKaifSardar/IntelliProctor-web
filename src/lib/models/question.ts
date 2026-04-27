import { z } from "zod";

export const QuestionTypeSchema = z.enum(["MCQ", "MULTI_SELECT", "TEXT", "CODE"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const QuestionDifficultySchema = z.enum(["easy", "medium", "hard"]);
export type QuestionDifficulty = z.infer<typeof QuestionDifficultySchema>;

export const TestCaseSchema = z.object({
  input: z.string(),
  output: z.string(),
});

export const QuestionSchema = z.object({
  id: z.string().optional(),
  type: QuestionTypeSchema,
  difficulty: QuestionDifficultySchema,
  text: z.string().min(1, "Question text cannot be empty"),
  options: z.array(z.string()).optional(),
  correctAnswers: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  starterCodes: z.record(z.string(), z.string()).optional(),
  publicTestCases: z.array(TestCaseSchema).optional(),
  hiddenTestCases: z.array(TestCaseSchema).optional(),
  constraints: z.object({
    timeLimit: z.number().optional(),
    memoryLimit: z.number().optional(),
  }).optional(),
  solutions: z.record(z.string(), z.string()).optional(),
  order: z.number().int().default(0),
  points: z.number().default(10),
  groupId: z.string(),
  entryPoints: z.record(z.string(), z.string()).optional(),
  returnTypes: z.record(z.string(), z.string()).optional(),
})
  .superRefine((data, ctx) => {
    if (data.type === "CODE") {
      if (!data.languages || data.languages.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "At least one language must be selected for coding questions",
          path: ["languages"],
        });
      }
    }
  });

export type Question = Omit<z.infer<typeof QuestionSchema>, "id"> & { id: string };

export const AIProposedQuestionSchema = QuestionSchema.omit({ 
  id: true, 
  groupId: true, 
  order: true 
}).extend({
  groupName: z.string()
});

export type AIProposedQuestion = z.infer<typeof AIProposedQuestionSchema>;
