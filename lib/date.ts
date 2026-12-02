export const CLINIC_TIMEZONE = "Asia/Dhaka";

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const dhakaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Formats a Date into a YYYY-MM-DD calendar date string in Asia/Dhaka (UTC+6).
 */
export function formatDhakaDateString(date: Date = new Date()): string {
  return dhakaDateFormatter.format(date);
}

/**
 * Parses a YYYY-MM-DD string into a UTC-midnight Date while validating that
 * it represents a real calendar date (e.g., rejects 2026-02-30).
 */
function parseDateOnlyToUtcMidnight(dateStr: string): Date {
  const match = DATE_ONLY_REGEX.exec(dateStr);
  if (!match) {
    throw new Error(
      `Invalid date format "${dateStr}". Expected YYYY-MM-DD.`,
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }

  return utcDate;
}

/**
 * Normalizes any date input (YYYY-MM-DD, ISO timestamp, Date, or undefined for
 * today) to UTC midnight (YYYY-MM-DDT00:00:00.000Z) anchored to Asia/Dhaka.
 */
export function normalizeAppointmentDate(input?: string | Date): Date {
  if (input === undefined) {
    return parseDateOnlyToUtcMidnight(formatDhakaDateString(new Date()));
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (DATE_ONLY_REGEX.test(trimmed)) {
      return parseDateOnlyToUtcMidnight(trimmed);
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid appointmentDate "${input}".`);
    }

    return parseDateOnlyToUtcMidnight(formatDhakaDateString(parsed));
  }

  if (Number.isNaN(input.getTime())) {
    throw new Error("Invalid Date instance for appointmentDate.");
  }

  return parseDateOnlyToUtcMidnight(formatDhakaDateString(input));
}

/**
 * Converts a normalized UTC-midnight Date (such as Prisma `@db.Date`) back to
 * a YYYY-MM-DD string (used for Pusher channel keys & API responses).
 */
export function toAppointmentDateString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns day of week (0 = Sunday ... 6 = Saturday) matching BranchSchedule.dayOfWeek.
 * Always normalizes through Asia/Dhaka so both raw `new Date()` timestamps and
 * UTC-midnight `@db.Date` values resolve to the correct Dhaka calendar day.
 */
export function getDhakaDayOfWeek(appointmentDate: Date | string): number {
  return normalizeAppointmentDate(appointmentDate).getUTCDay();
}

/**
 * Checks whether an appointment date is strictly before today in Asia/Dhaka.
 */
export function isPastDhakaDate(appointmentDate: Date | string): boolean {
  const target = normalizeAppointmentDate(appointmentDate);
  const today = normalizeAppointmentDate();
  return target.getTime() < today.getTime();
}

/**
 * Computes estimated slot time as:
 *   startTime + (tokenNumber - 1) * avgConsultMins
 *
 * Returns a 24-hour "HH:mm" string (wraps cleanly modulo 24h).
 */
export function computeScheduledTime(
  startTime: string,
  tokenNumber: number,
  avgConsultMins: number,
): string {
  const match = TIME_24H_REGEX.exec(startTime.trim());
  if (!match) {
    throw new Error(
      `Invalid startTime "${startTime}". Expected 24h HH:mm format.`,
    );
  }

  if (!Number.isInteger(tokenNumber) || tokenNumber < 1) {
    throw new Error(`tokenNumber must be an integer >= 1, got ${tokenNumber}.`);
  }

  if (!Number.isFinite(avgConsultMins) || avgConsultMins < 0) {
    throw new Error(
      `avgConsultMins must be a non-negative number, got ${avgConsultMins}.`,
    );
  }

  const baseHours = Number(match[1]);
  const baseMinutes = Number(match[2]);
  const totalMinutes =
    baseHours * 60 + baseMinutes + (tokenNumber - 1) * Math.round(avgConsultMins);

  const normalizedMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = String(Math.floor(normalizedMinutes / 60)).padStart(2, "0");
  const minutes = String(normalizedMinutes % 60).padStart(2, "0");

  return `${hours}:${minutes}`;
}
