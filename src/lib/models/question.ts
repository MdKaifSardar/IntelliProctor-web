import { z } from "zod";

export const QuestionTypeSchema = z.enum(["MCQ", "MULTI_SELECT", "TEXT", "CODE"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const QuestionDifficultySchema = z.enum(["easy", "medium", "hard"]);
export type QuestionDifficulty = z.infer<typeof QuestionDifficultySchema>;

export const QuestionSchema = z.object({
  id: z.string().optional(),
  type: QuestionTypeSchema,
  difficulty: QuestionDifficultySchema,
  text: z.string().min(1, "Question text cannot be empty"),
  options: z.array(z.string()).optional(),
  correctAnswers: z.array(z.string()).optional(),
  codeLanguage: z.string().optional(),
  order: z.number().int().default(0),
  points: z.number().default(10),
  groupId: z.string(),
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
