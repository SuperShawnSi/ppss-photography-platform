import { z } from "zod";

export const photoUploadInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  categoryId: z.string().uuid(),
  description: z.string().trim().max(5000).optional(),
  location: z.string().trim().max(120).optional(),
  isPublished: z.boolean().default(false),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  aspectRatio: z.number().positive(),
  blurDataURL: z.string().trim().min(1),
  make: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
  lens: z.string().trim().max(100).optional(),
  focalLength: z.string().trim().max(20).optional(),
  aperture: z.string().trim().max(10).optional(),
  shutterSpeed: z.string().trim().max(20).optional(),
  iso: z.number().int().nonnegative().optional(),
  takenAt: z.string().datetime().optional(),
});

export type PhotoUploadInput = z.infer<typeof photoUploadInputSchema>;
