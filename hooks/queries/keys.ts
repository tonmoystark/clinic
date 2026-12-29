export type QueryFilterMap = Record<string, string | number | boolean | undefined>;

export const queryKeys = {
  branchesAll: ["branches"] as const,
  branches: (date?: string, includeInactive?: boolean) =>
    ["branches", date ?? "today", Boolean(includeInactive)] as const,
  branchDetail: (id: string, date?: string) =>
    ["branches", "detail", id, date ?? "today"] as const,
  branchSchedule: (id: string) => ["branches", "schedule", id] as const,

  employeesAll: ["employees"] as const,
  employees: (filters?: QueryFilterMap) => ["employees", filters ?? {}] as const,

  patientsAll: ["patients"] as const,
  patients: (filters?: QueryFilterMap) => ["patients", filters ?? {}] as const,
  patientDetail: (id: string) => ["patients", "detail", id] as const,
  patientMe: ["patients", "me"] as const,

  editRequestsAll: ["edit-requests"] as const,
  editRequests: (filters?: QueryFilterMap) =>
    ["edit-requests", filters ?? {}] as const,

  tokensAll: ["tokens"] as const,
  tokens: (branchId: string, date: string, status?: string) =>
    ["tokens", branchId, date, status ?? "ALL"] as const,

  publicQueueAll: ["queue"] as const,
  publicQueue: (branchId: string, date: string, status?: string) =>
    ["queue", branchId, date, status ?? "ALL"] as const,

  tokenStatsAll: ["token-stats"] as const,
  tokenStats: (branchId?: string, date?: string) =>
    ["token-stats", branchId ?? "all", date ?? "today"] as const,

  analyticsAll: ["analytics"] as const,
  analyticsOverview: (filters?: QueryFilterMap) =>
    ["analytics", "overview", filters ?? {}] as const,

  prescriptionsAll: ["prescriptions"] as const,
  prescriptions: (filters?: QueryFilterMap) =>
    ["prescriptions", filters ?? {}] as const,
  prescriptionDetail: (id: string) => ["prescriptions", "detail", id] as const,

  reportsAll: ["reports"] as const,
  reports: (filters?: QueryFilterMap) => ["reports", filters ?? {}] as const,

  auditLogsAll: ["audit-logs"] as const,
  auditLogs: (filters?: QueryFilterMap) => ["audit-logs", filters ?? {}] as const,

  notificationsAll: ["notifications"] as const,
  notifications: (filters?: QueryFilterMap) =>
    ["notifications", filters ?? {}] as const,
  notificationUnreadCount: ["notifications", "unread-count"] as const,
};
