import { z } from "zod";
import { dateStringSchema, idSchema } from "@/lib/validations/common";

export const tokenStatusSchema = z.enum([
  "UPCOMING",
  "IN_ROOM",
  "CHECKED",
  "ABSENT",
  "FAILED",
]);

export const bookingSourceSchema = z.enum(["ONLINE", "WALK_IN"]);

export const createTokenSchema = z.object({
  branchId: idSchema,
  appointmentDate: dateStringSchema.optional(),
  patientId: idSchema.optional(),
  source: bookingSourceSchema.optional(),
  chiefComplaint: z.string().trim().max(500).nullable().optional(),
});

export const updateTokenStatusSchema = z.object({
  status: tokenStatusSchema,
  reason: z.string().trim().max(300).optional(),
});

export const shiftBranchSchema = z.object({
  targetBranchId: idSchema,
  appointmentDate: dateStringSchema.optional(),
  reason: z.string().trim().min(3).max(300).optional(),
});

export const tokenQuerySchema = z.object({
  branchId: idSchema,
  date: dateStringSchema.optional(),
  status: tokenStatusSchema.optional(),
});

export const tokenStatsQuerySchema = z.object({
  branchId: idSchema.optional(),
  date: dateStringSchema.optional(),
});

export type CreateTokenInput = z.infer<typeof createTokenSchema>;
export type UpdateTokenStatusInput = z.infer<typeof updateTokenStatusSchema>;
export type ShiftBranchInput = z.infer<typeof shiftBranchSchema>;
export type TokenQueryInput = z.infer<typeof tokenQuerySchema>;
export type TokenStatsQueryInput = z.infer<typeof tokenStatsQuerySchema>;
