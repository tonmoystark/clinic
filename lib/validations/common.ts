import { z } from "zod";

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isValidCalendarDate(dateStr: string): boolean {
  const match = DATE_ONLY_REGEX.exec(dateStr);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export const idSchema = z
  .string()
  .trim()
  .min(1, "ID is required.")
  .max(128, "ID is too long.");

export const dateStringSchema = z
  .string()
  .trim()
  .regex(DATE_ONLY_REGEX, "Date must be in YYYY-MM-DD format.")
  .refine(isValidCalendarDate, {
    message: "Date is not a valid calendar date.",
  });

export const time24hSchema = z
  .string()
  .trim()
  .regex(TIME_24H_REGEX, "Time must be in 24-hour HH:mm format.");

export const phoneSchema = z
  .string()
  .trim()
  .min(7, "Phone number is too short.")
  .max(20, "Phone number is too long.")
  .refine(
    (val) => {
      const digits = val.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 15;
    },
    { message: "Phone number must contain between 7 and 15 digits." },
  );

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
