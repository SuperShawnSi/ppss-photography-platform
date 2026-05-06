import { z } from "zod";

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1).max(50),
  slug: z.string().trim().min(1).max(50).regex(slugRegex),
  sortOrder: z.number().int().default(0),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;
