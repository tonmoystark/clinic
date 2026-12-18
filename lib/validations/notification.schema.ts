import { z } from "zod";
import { idSchema } from "@/lib/validations/common";
import { userRoleSchema } from "@/lib/validations/audit.schema";

export const notificationTypeSchema = z.enum([
  "TOKEN_BOOKED",
  "TOKEN_IN_ROOM",
  "TOKEN_THREE_AHEAD",
  "TOKEN_CHECKED",
  "TOKEN_ABSENT",
  "TOKEN_FAILED",
  "TOKEN_SHIFTED",
  "PRESCRIPTION_CREATED",
  "REPORT_UPLOADED",
  "EMPLOYEE_APPROVED",
  "EMPLOYEE_SUSPENDED",
  "BRANCH_SCHEDULE_CHANGED",
  "TOKEN_SHIFTED_INTO_BRANCH",
  "EDIT_REQUEST_SUBMITTED",
  "DAILY_CAPACITY_REACHED",
]);

export const notificationQuerySchema = z.object({
  isRead: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  type: notificationTypeSchema.optional(),
  entityType: z.string().trim().min(1).max(60).optional(),
  entityId: idSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const notificationCreateSchema = z.object({
  recipientUserId: idSchema,
  recipientRole: userRoleSchema,
  type: notificationTypeSchema,
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(2000),
  entityType: z.string().trim().min(1).max(60).optional(),
  entityId: idSchema.optional(),
  payload: z.record(z.string(), z.unknown()).nullable().optional(),
  deduplicationKey: z.string().trim().min(1).max(300).nullable().optional(),
});

export const notificationParamsSchema = z.object({
  id: idSchema,
});

export type NotificationTypeInput = z.infer<typeof notificationTypeSchema>;
export type NotificationQueryInput = z.infer<typeof notificationQuerySchema>;
export type NotificationCreateInput = z.infer<
  typeof notificationCreateSchema
>;
