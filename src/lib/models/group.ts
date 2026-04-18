import { z } from "zod";

export const QuestionGroupSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Group name cannot be empty"),
  order: z.number().int().default(0),
});

export type QuestionGroup = Omit<z.infer<typeof QuestionGroupSchema>, "id"> & { id: string };
