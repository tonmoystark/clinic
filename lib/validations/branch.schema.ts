import { z } from "zod";
import { phoneSchema, time24hSchema } from "@/lib/validations/common";

export const createBranchSchema = z.object({
  name: z.string().trim().min(2, "Branch name is required.").max(120),
  address: z.string().trim().min(3, "Branch address is required.").max(300),
  city: z.string().trim().min(2, "City is required.").max(80),
  contactPhone: phoneSchema,
  dailyTokenLimit: z.coerce.number().int().min(1).max(500).default(40),
  avgConsultMins: z.coerce.number().int().min(1).max(120).default(10),
  isActive: z.boolean().default(true),
});

export const updateBranchSchema = createBranchSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one branch field must be provided.",
  });

export const branchScheduleItemSchema = z
  .object({
    dayOfWeek: z.coerce
      .number()
      .int()
      .min(0, "dayOfWeek must be between 0 (Sunday) and 6 (Saturday).")
      .max(6, "dayOfWeek must be between 0 (Sunday) and 6 (Saturday)."),
    startTime: time24hSchema,
    endTime: time24hSchema,
    isActive: z.boolean().default(true),
  })
  .refine((item) => !item.isActive || item.endTime > item.startTime, {
    message: "endTime must be later than startTime for active schedules.",
    path: ["endTime"],
  });

export const upsertScheduleSchema = z.object({
  schedules: z
    .array(branchScheduleItemSchema)
    .min(1, "At least one schedule entry is required.")
    .max(7, "At most 7 weekly schedule entries are allowed.")
    .refine(
      (items) => {
        const days = items.map((i) => i.dayOfWeek);
        return new Set(days).size === days.length;
      },
      { message: "Duplicate dayOfWeek entries are not allowed." },
    ),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type BranchScheduleItemInput = z.infer<typeof branchScheduleItemSchema>;
export type UpsertScheduleInput = z.infer<typeof upsertScheduleSchema>;
