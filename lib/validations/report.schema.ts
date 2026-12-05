import { z } from "zod";
import { dateStringSchema, idSchema } from "@/lib/validations/common";

export const reportTypeSchema = z.enum(["LAB", "IMAGING", "PREVIOUS_RX"]);
export const reportFileFormatSchema = z.enum(["pdf", "jpg", "jpeg", "png", "webp"]);

export const signReportSchema = z.object({
  patientId: idSchema.optional(),
  fileFormat: reportFileFormatSchema,
  reportType: reportTypeSchema.optional(),
});

export const saveReportSchema = z.object({
  patientId: idSchema.optional(),
  title: z.string().trim().min(2, "Report title is required.").max(200),
  reportType: reportTypeSchema,
  cloudinaryUrl: z
    .string()
    .trim()
    .pipe(z.url("Valid Cloudinary URL is required."))
    .refine((url) => url.startsWith("https://res.cloudinary.com/"), {
      message: "cloudinaryUrl must be a valid HTTPS Cloudinary asset URL.",
    }),
  cloudinaryPubId: z
    .string()
    .trim()
    .min(1, "Cloudinary public ID is required.")
    .max(300),
  fileFormat: reportFileFormatSchema,
  testDate: dateStringSchema.nullable().optional(),
  doctorNotes: z.string().trim().max(2000).nullable().optional(),
});

export const reportQuerySchema = z.object({
  patientId: idSchema.optional(),
  reportType: reportTypeSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type SignReportInput = z.infer<typeof signReportSchema>;
export type SaveReportInput = z.infer<typeof saveReportSchema>;
export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
