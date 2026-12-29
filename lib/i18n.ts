export type Locale = "en" | "bn";

const bnNumberFormatter = new Intl.NumberFormat("bn-BD", {
  useGrouping: false,
});

const enNumberFormatter = new Intl.NumberFormat("en-US", {
  useGrouping: false,
});

/**
 * Formats an integer or numeric value using Bengali numerals when `locale === "bn"`.
 */
export function formatNumber(
  value: number,
  locale: Locale = "en",
  options?: { padStart?: number },
): string {
  const raw =
    options?.padStart !== undefined
      ? String(Math.trunc(value)).padStart(options.padStart, "0")
      : null;

  if (locale === "bn") {
    if (raw !== null) {
      return raw.replace(/\d/g, (d) => bnNumberFormatter.format(Number(d)));
    }
    return bnNumberFormatter.format(value);
  }

  return raw ?? enNumberFormatter.format(value);
}

/**
 * Converts a 24-hour "HH:mm" slot string into a readable 12-hour format
 * (e.g., "17:20" -> "5:20 PM" or "৫:২০ PM").
 */
export function formatTime12h(
  time24h: string | null | undefined,
  locale: Locale = "en",
): string {
  if (!time24h) return "—";
  const [hoursRaw, minutesRaw] = time24h.split(":");
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return time24h;
  }

  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  const formattedHour = formatNumber(hour12, locale);
  const formattedMinutes = formatNumber(minutes, locale, { padStart: 2 });

  return `${formattedHour}:${formattedMinutes} ${period}`;
}

export const WEEKDAY_LABELS: Record<Locale, readonly string[]> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  bn: ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"],
};

export const WEEKDAY_FULL_LABELS: Record<Locale, readonly string[]> = {
  en: [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ],
  bn: [
    "রবিবার",
    "সোমবার",
    "মঙ্গলবার",
    "বুধবার",
    "বৃহস্পতিবার",
    "শুক্রবার",
    "শনিবার",
  ],
};

export const TOKEN_STATUS_LABELS: Record<
  Locale,
  Record<"UPCOMING" | "IN_ROOM" | "CHECKED" | "ABSENT" | "FAILED", string>
> = {
  en: {
    UPCOMING: "Upcoming",
    IN_ROOM: "In Room",
    CHECKED: "Checked",
    ABSENT: "Absent",
    FAILED: "Failed",
  },
  bn: {
    UPCOMING: "অপেক্ষমাণ",
    IN_ROOM: "চেম্বারে",
    CHECKED: "সম্পন্ন",
    ABSENT: "অনুপস্থিত",
    FAILED: "বাতিল",
  },
};

export const VISIT_TYPE_LABELS: Record<Locale, Record<"NEW" | "OLD", string>> = {
  en: { NEW: "New", OLD: "Follow-up" },
  bn: { NEW: "নতুন", OLD: "পুরাতন" },
};

const dictionary = {
  en: {
    appName: "Shuvo Clinic",
    dashboard: "Dashboard",
    liveQueue: "Live Queue",
    patients: "Patients",
    branches: "Branches",
    employees: "Employees",
    editRequests: "Edit Requests",
    auditLogs: "Audit Logs",
    analytics: "Analytics",
    bookToken: "Book Token",
    prescriptions: "Prescriptions",
    reports: "Medical Reports",
    profile: "My Profile",
    queueDisplay: "Waiting Room TV",
    searchPatients: "Search patients...",
    selectBranch: "Select Branch",
    today: "Today",
    nowServing: "Now Serving",
    token: "Token",
    remaining: "Remaining",
    booked: "Booked",
    checked: "Checked",
    patientsAhead: "Patients Ahead",
    estimatedTurn: "Estimated Turn",
    logout: "Logout",
    save: "Save",
    cancel: "Cancel",
    loading: "Loading...",
  },
  bn: {
    appName: "শুভ ক্লিনিক",
    dashboard: "ড্যাশবোর্ড",
    liveQueue: "লাইভ সিরিয়াল",
    patients: "রোগী তালিকা",
    branches: "শাখাসমূহ",
    employees: "কর্মচারীবৃন্দ",
    editRequests: "তথ্য পরিবর্তনের অনুরোধ",
    auditLogs: "অডিট লগ",
    analytics: "এনালিটিক্স",
    bookToken: "টোকেন বুক করুন",
    prescriptions: "প্রেসক্রিপশন",
    reports: "মেডিকেল রিপোর্ট",
    profile: "আমার প্রোফাইল",
    queueDisplay: "ওয়েটিং রুম ডিসপ্লে",
    searchPatients: "রোগী খুঁজুন...",
    selectBranch: "শাখা নির্বাচন করুন",
    today: "আজ",
    nowServing: "বর্তমানে চেম্বারে",
    token: "টোকেন",
    remaining: "বাকি আছে",
    booked: "বুক করা হয়েছে",
    checked: "দেখা সম্পন্ন",
    patientsAhead: "সামনে রোগী",
    estimatedTurn: "আনুমানিক সময়",
    logout: "লগআউট",
    save: "সংরক্ষণ করুন",
    cancel: "বাতিল",
    loading: "লোড হচ্ছে...",
  },
} as const;

export type TranslationKey = keyof typeof dictionary.en;

export function t(locale: Locale, key: TranslationKey): string {
  return dictionary[locale][key];
}
