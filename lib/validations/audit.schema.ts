import { z } from "zod";
import { dateStringSchema, idSchema } from "@/lib/validations/common";

export const userRoleSchema = z.enum(["DOCTOR_ADMIN", "EMPLOYEE", "PATIENT"]);

export const auditLogQuerySchema = z
  .object({
    actorId: idSchema.optional(),
    actorRole: userRoleSchema.optional(),
    entityType: z.string().trim().min(1).max(60).optional(),
    entityId: idSchema.optional(),
    action: z.string().trim().min(1).max(80).optional(),
    date: dateStringSchema.optional(),
    fromDate: dateStringSchema.optional(),
    toDate: dateStringSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(
    (q) => !q.fromDate || !q.toDate || q.toDate >= q.fromDate,
    {
      message: "toDate must be on or after fromDate.",
      path: ["toDate"],
    },
  );

export type AuditLogQueryInput = z.infer<typeof auditLogQuerySchema>;
