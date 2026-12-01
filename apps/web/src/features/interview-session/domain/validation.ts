import { z } from "zod";
import { experienceLevels, interviewDurations, interviewLanguages, interviewTypes } from "./models";

export const interviewConfigSchema = z.object({
  role: z.string().trim().min(2, "Enter a target role.").max(100),
  jobDescription: z.string().max(20_000),
  level: z.enum(experienceLevels),
  type: z.enum(interviewTypes),
  language: z.enum(interviewLanguages),
  duration: z.union([z.literal(interviewDurations[0]), z.literal(interviewDurations[1]), z.literal(interviewDurations[2])]),
  cv: z.object({
    id: z.string(),
    name: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().nonnegative(),
    status: z.literal("ready"),
  }).nullable(),
}).refine((value) => value.cv !== null, { message: "Upload a CV to continue.", path: ["cv"] });

export type InterviewConfigInput = z.infer<typeof interviewConfigSchema>;
