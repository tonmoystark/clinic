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
 * Parses a strict 24-hour "HH:mm" string into minutes since midnight (0..1439).
 */
export function parseTime24hToMinutes(time: string, label = "time"): number {
  const match = TIME_24H_REGEX.exec(time.trim());
  if (!match) {
    throw new Error(
      `Invalid ${label} "${time}". Expected 24h HH:mm format.`,
    );
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Formats an integer minute count into a 24-hour "HH:mm" string (wrapping modulo 24h).
 */
export function formatMinutesToTime24h(totalMinutes: number): string {
  const normalizedMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = String(Math.floor(normalizedMinutes / 60)).padStart(2, "0");
  const minutes = String(normalizedMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export interface LunchWindow {
  lunchStartTime?: string | null;
  lunchEndTime?: string | null;
}

export class ScheduledTimeOverflowError extends Error {
  constructor() {
    super("Computed scheduled time exceeds the current calendar day.");
    this.name = "ScheduledTimeOverflowError";
  }
}

function formatScheduledTime(totalMinutes: number): string {
  if (totalMinutes < 0 || totalMinutes >= 1440) {
    throw new ScheduledTimeOverflowError();
  }
  return formatMinutesToTime24h(totalMinutes);
}

/**
 * Returns true if `[slotStart, slotStart + consultDurationMins)` overlaps
 * the configured lunch window `[lunchStartTime, lunchEndTime)`.
 */
export function isWithinLunchWindow(
  time24h: string,
  lunchWindow?: LunchWindow | null,
  consultDurationMins = 0,
): boolean {
  const lunchStart = lunchWindow?.lunchStartTime?.trim();
  const lunchEnd = lunchWindow?.lunchEndTime?.trim();
  if (!lunchStart || !lunchEnd) return false;

  const lunchStartMins = parseTime24hToMinutes(lunchStart, "lunchStartTime");
  const lunchEndMins = parseTime24hToMinutes(lunchEnd, "lunchEndTime");
  if (lunchEndMins <= lunchStartMins) return false;

  const slotStartMins = parseTime24hToMinutes(time24h, "scheduledTime");
  const duration = Math.max(0, Math.round(consultDurationMins));

  if (duration === 0) {
    return slotStartMins >= lunchStartMins && slotStartMins < lunchEndMins;
  }

  const slotEndMins = slotStartMins + duration;
  return slotStartMins < lunchEndMins && slotEndMins > lunchStartMins;
}

/**
 * Computes active chamber minutes for a daily schedule after subtracting any
 * configured lunch break inside `[startTime, endTime)`.
 */
export function getActiveChamberMinutes(schedule: {
  startTime: string;
  endTime: string;
  lunchStartTime?: string | null;
  lunchEndTime?: string | null;
}): number {
  const startMins = parseTime24hToMinutes(schedule.startTime, "startTime");
  const endMins = parseTime24hToMinutes(schedule.endTime, "endTime");
  if (endMins <= startMins) return 0;

  let total = endMins - startMins;
  const lunchStart = schedule.lunchStartTime?.trim();
  const lunchEnd = schedule.lunchEndTime?.trim();

  if (lunchStart && lunchEnd) {
    const lunchStartMins = parseTime24hToMinutes(lunchStart, "lunchStartTime");
    const lunchEndMins = parseTime24hToMinutes(lunchEnd, "lunchEndTime");
    const overlapStart = Math.max(startMins, lunchStartMins);
    const overlapEnd = Math.min(endMins, lunchEndMins);
    if (overlapEnd > overlapStart) {
      total -= overlapEnd - overlapStart;
    }
  }

  return Math.max(total, 0);
}

/**
 * Computes estimated slot time starting from `startTime` in `avgConsultMins`
 * increments while skipping any configured lunch break `[lunchStartTime, lunchEndTime)`
 * so no patient consultation is ever scheduled during lunch hours.
 *
 * Returns a 24-hour "HH:mm" string.
 */
export function computeScheduledTime(
  startTime: string,
  tokenNumber: number,
  avgConsultMins: number,
  lunchWindow?: LunchWindow | null,
): string {
  const startMinutes = parseTime24hToMinutes(startTime, "startTime");

  if (!Number.isInteger(tokenNumber) || tokenNumber < 1) {
    throw new Error(`tokenNumber must be an integer >= 1, got ${tokenNumber}.`);
  }

  if (!Number.isFinite(avgConsultMins) || avgConsultMins < 0) {
    throw new Error(
      `avgConsultMins must be a non-negative number, got ${avgConsultMins}.`,
    );
  }

  const stepMins = Math.round(avgConsultMins);
  const lunchStart = lunchWindow?.lunchStartTime?.trim();
  const lunchEnd = lunchWindow?.lunchEndTime?.trim();

  if (lunchStart && lunchEnd) {
    const lunchStartMins = parseTime24hToMinutes(lunchStart, "lunchStartTime");
    const lunchEndMins = parseTime24hToMinutes(lunchEnd, "lunchEndTime");

    if (lunchEndMins > lunchStartMins) {
      if (stepMins === 0) {
        const effectiveStart =
          startMinutes >= lunchStartMins && startMinutes < lunchEndMins
            ? lunchEndMins
            : startMinutes;
        return formatScheduledTime(effectiveStart);
      }

      if (startMinutes < lunchStartMins) {
        const preLunchSlots = Math.floor(
          (lunchStartMins - startMinutes) / stepMins,
        );
        if (tokenNumber <= preLunchSlots) {
          return formatScheduledTime(
            startMinutes + (tokenNumber - 1) * stepMins,
          );
        }
        const postLunchOffset = tokenNumber - preLunchSlots - 1;
        return formatScheduledTime(
          lunchEndMins + postLunchOffset * stepMins,
        );
      }

      if (startMinutes < lunchEndMins) {
        return formatScheduledTime(
          lunchEndMins + (tokenNumber - 1) * stepMins,
        );
      }
    }
  }

  return formatScheduledTime(startMinutes + (tokenNumber - 1) * stepMins);
}

/**
 * Verifies that a computed consultation slot `[scheduledTime, scheduledTime + avgConsultMins)`
 * falls completely within chamber operating hours (`endTime`) and outside lunch break.
 */
export function isScheduledSlotWithinChamberHours(params: {
  scheduledTime: string;
  endTime: string;
  avgConsultMins: number;
  lunchStartTime?: string | null;
  lunchEndTime?: string | null;
}): boolean {
  const slotStartMins = parseTime24hToMinutes(
    params.scheduledTime,
    "scheduledTime",
  );
  const endMins = parseTime24hToMinutes(params.endTime, "endTime");
  const duration = Math.max(0, Math.round(params.avgConsultMins));

  if (
    isWithinLunchWindow(
      params.scheduledTime,
      {
        lunchStartTime: params.lunchStartTime,
        lunchEndTime: params.lunchEndTime,
      },
      duration,
    )
  ) {
    return false;
  }

  return slotStartMins < endMins && slotStartMins + duration <= endMins;
}
