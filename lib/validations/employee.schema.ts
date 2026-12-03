import { z } from "zod";
import { idSchema, phoneSchema } from "@/lib/validations/common";

export const employeeStatusSchema = z.enum(["PENDING", "ACTIVE", "SUSPENDED"]);

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(2, "Full name is required.").max(100),
  email: z.string().trim().toLowerCase().pipe(z.email("Valid email is required.")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  phone: phoneSchema.optional(),
  branchId: idSchema.nullable().optional(),
  designation: z.string().trim().min(2).max(80).default("Assistant"),
  status: z.enum(["PENDING", "ACTIVE"]).default("ACTIVE"),
});

export const updateEmployeeStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  branchId: idSchema.nullable().optional(),
  designation: z.string().trim().min(2).max(80).optional(),
  banReason: z.string().trim().min(3).max(300).nullable().optional(),
});

export const employeeQuerySchema = z.object({
  status: employeeStatusSchema.optional(),
  branchId: idSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeStatusInput = z.infer<typeof updateEmployeeStatusSchema>;
export type EmployeeQueryInput = z.infer<typeof employeeQuerySchema>;
