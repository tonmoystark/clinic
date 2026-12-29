import { z } from "zod";
import { dateStringSchema, idSchema } from "@/lib/validations/common";

export const analyticsOverviewQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  branchId: z.union([idSchema, z.literal("all")]).optional(),
});

export type AnalyticsOverviewQueryInput = z.infer<
  typeof analyticsOverviewQuerySchema
>;
