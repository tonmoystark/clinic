import { z } from "zod";
import { dateStringSchema, idSchema } from "@/lib/validations/common";

export const prescriptionVitalsSchema = z
  .object({
    bp: z.string().trim().max(30).optional(),
    pulse: z
      .union([z.coerce.number().int().min(20).max(250), z.string().trim().max(30)])
      .optional(),
    temp: z.string().trim().max(30).optional(),
    weight: z.string().trim().max(30).optional(),
    height: z.string().trim().max(30).optional(),
    spo2: z
      .union([z.coerce.number().min(50).max(100), z.string().trim().max(20)])
      .optional(),
  })
  .strict();

export const prescriptionMedicineSchema = z.object({
  medicineName: z.string().trim().min(1, "Medicine name is required.").max(200),
  dosage: z.string().trim().min(1, "Dosage is required.").max(100),
  mealRelation: z.string().trim().min(1, "Meal relation is required.").max(100),
  duration: z.string().trim().min(1, "Duration is required.").max(100),
  notes: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
});

export const createPrescriptionSchema = z.object({
  tokenId: idSchema,
  vitals: prescriptionVitalsSchema.nullable().optional(),
  symptoms: z.string().trim().max(3000).nullable().optional(),
  diagnosis: z.string().trim().min(2, "Diagnosis is required.").max(3000),
  advice: z.string().trim().max(3000).nullable().optional(),
  recommendedTests: z
    .array(z.string().trim().min(1).max(200))
    .max(50)
    .default([]),
  followUpDate: dateStringSchema.nullable().optional(),
  isLocked: z.boolean().default(false),
  medicines: z.array(prescriptionMedicineSchema).max(50).default([]),
});

export const updatePrescriptionSchema = z
  .object({
    vitals: prescriptionVitalsSchema.nullable().optional(),
    symptoms: z.string().trim().max(3000).nullable().optional(),
    diagnosis: z.string().trim().min(2).max(3000).optional(),
    advice: z.string().trim().max(3000).nullable().optional(),
    recommendedTests: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
    followUpDate: dateStringSchema.nullable().optional(),
    isLocked: z.boolean().optional(),
    medicines: z.array(prescriptionMedicineSchema).max(50).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one prescription field must be provided for update.",
  });

export const prescriptionQuerySchema = z.object({
  patientId: idSchema.optional(),
  branchId: idSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PrescriptionVitalsInput = z.infer<typeof prescriptionVitalsSchema>;
export type PrescriptionMedicineInput = z.infer<typeof prescriptionMedicineSchema>;
export type CreatePrescriptionInput = z.infer<typeof createPrescriptionSchema>;
export type UpdatePrescriptionInput = z.infer<typeof updatePrescriptionSchema>;
export type PrescriptionQueryInput = z.infer<typeof prescriptionQuerySchema>;
