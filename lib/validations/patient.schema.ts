import { z } from "zod";
import { idSchema, phoneSchema } from "@/lib/validations/common";

export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export const genderSchema = z.enum(["MALE", "FEMALE", "OTHER"]);
export const bloodGroupSchema = z.enum(BLOOD_GROUPS);
export const editRequestStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

export const createWalkInPatientSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  phone: phoneSchema,
  age: z.coerce.number().int().min(0, "Age cannot be negative.").max(130),
  gender: genderSchema,
  bloodGroup: bloodGroupSchema.nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  chronicNotes: z.string().trim().max(2000).nullable().optional(),
});

export const updatePatientSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: phoneSchema.optional(),
    age: z.coerce.number().int().min(0).max(130).optional(),
    gender: genderSchema.optional(),
    bloodGroup: bloodGroupSchema.nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    chronicNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one patient field must be provided for update.",
  });

export const createSelfPatientSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  phone: phoneSchema,
  age: z.coerce.number().int().min(0, "Age cannot be negative.").max(130),
  gender: genderSchema,
  bloodGroup: bloodGroupSchema.nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
});

export const updateSelfPatientSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    age: z.coerce.number().int().min(0).max(130).optional(),
    gender: genderSchema.optional(),
    bloodGroup: bloodGroupSchema.nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field must be provided for update.",
  });

export const createEditRequestSchema = z.object({
  patientId: idSchema,
  proposedData: updatePatientSchema,
  reason: z
    .string()
    .trim()
    .min(5, "Please provide a clear reason (at least 5 characters).")
    .max(500),
});

export const reviewEditRequestSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(500).optional(),
});

export const patientSearchQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const editRequestQuerySchema = z.object({
  status: editRequestStatusSchema.optional(),
  patientId: idSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateWalkInPatientInput = z.infer<typeof createWalkInPatientSchema>;
export type CreateSelfPatientInput = z.infer<typeof createSelfPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type UpdateSelfPatientInput = z.infer<typeof updateSelfPatientSchema>;
export type CreateEditRequestInput = z.infer<typeof createEditRequestSchema>;
export type ReviewEditRequestInput = z.infer<typeof reviewEditRequestSchema>;
