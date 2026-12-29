export type UserRole = "DOCTOR_ADMIN" | "EMPLOYEE" | "PATIENT";
export type EmployeeStatus = "PENDING" | "ACTIVE" | "SUSPENDED";
export type TokenStatus =
  | "UPCOMING"
  | "IN_ROOM"
  | "CHECKED"
  | "ABSENT"
  | "FAILED";
export type VisitType = "NEW" | "OLD";
export type BookingSource = "ONLINE" | "WALK_IN";
export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type Gender = "MALE" | "FEMALE" | "OTHER";
export type ReportType = "LAB" | "IMAGING" | "PREVIOUS_RX";
export type ReportFileFormat = "pdf" | "jpg" | "jpeg" | "png" | "webp";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ==========================================
// Branches & Schedules
// ==========================================

export interface BranchScheduleItem {
  id: string;
  branchId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  lunchStartTime: string | null;
  lunchEndTime: string | null;
  isActive: boolean;
}

export interface BranchDailyStats {
  date: string;
  dailyTokenLimit: number;
  bookedCount: number;
  remainingTokens: number;
  upcomingCount: number;
  inRoomCount: number;
  checkedCount: number;
  absentCount: number;
  failedCount: number;
  lastIssuedTokenNumber?: number;
  totalIssuedForDate?: number;
}

export interface BranchEmployeeStats {
  active: number;
  pending: number;
  suspended: number;
  total: number;
}

export interface BranchItem {
  id: string;
  name: string;
  address: string;
  city: string;
  contactPhone: string;
  dailyTokenLimit: number;
  avgConsultMins: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  schedules: BranchScheduleItem[];
  scheduleForDate?: BranchScheduleItem | null;
  isOpenOnDate?: boolean;
  dailyStats?: BranchDailyStats;
  employeeStats?: BranchEmployeeStats;
  lifetimeStats?: {
    totalTokens: number;
    totalPrescriptions: number;
  };
}

export interface BranchesListMeta {
  total: number;
  activeCount: number;
  inactiveCount: number;
  date: string;
  dayOfWeek: number;
  totalDailyCapacity: number;
  totalBookedForDate: number;
  totalRemainingForDate: number;
}

export interface BranchScheduleMeta {
  branchId: string;
  branchName: string;
  avgConsultMins?: number;
  dailyTokenLimit?: number;
  totalDaysConfigured: number;
  activeDaysCount: number;
  inactiveDaysCount: number;
  totalWeeklyMinutes: number;
  estimatedWeeklyCapacity: number;
}

// ==========================================
// Employees
// ==========================================

export interface EmployeeItem {
  id: string;
  userId: string;
  branchId: string | null;
  designation: string;
  status: EmployeeStatus;
  approvedAt: string | null;
  suspendedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    phone: string | null;
    image: string | null;
    role: UserRole;
    banned: boolean;
    banReason: string | null;
    createdAt: string;
    _count?: {
      createdTokens: number;
      requestedEdits: number;
    };
  };
  branch: {
    id: string;
    name: string;
    city: string;
    isActive: boolean;
  } | null;
}

export interface EmployeesListMeta extends PaginationMeta {
  counts: {
    pending: number;
    active: number;
    suspended: number;
    all: number;
  };
}

// ==========================================
// Patients & Supervised Edit Requests
// ==========================================

export interface PatientProfileSummary {
  id: string;
  userId: string | null;
  patientCode: string;
  fullName: string;
  phone: string;
  age: number;
  gender: Gender;
  bloodGroup: string | null;
  address: string | null;
  chronicNotes: string | null;
  createdAt: string;
  updatedAt: string;
  isWalkIn?: boolean;
  checkedVisitsCount?: number;
  visitType?: VisitType;
  user?: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    emailVerified?: boolean;
    banned?: boolean;
  } | null;
  _count?: {
    tokens: number;
    prescriptions: number;
    medicalReports: number;
  };
}

export interface PatientsListMeta extends PaginationMeta {
  summary: {
    walkInCount: number;
    registeredCount: number;
    byGender: Record<Gender, number>;
  };
}

export interface EditRequestItem {
  id: string;
  patientId: string;
  requestedById: string;
  reviewedById: string | null;
  proposedData: Record<string, unknown>;
  reason: string;
  status: RequestStatus;
  reviewedAt: string | null;
  createdAt: string;
  patient?: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string;
    age: number;
    gender: Gender;
    bloodGroup: string | null;
    address: string | null;
    chronicNotes: string | null;
  };
  requestedBy: {
    id: string;
    name: string;
    email: string;
  };
  reviewedBy: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface EditRequestsListMeta extends PaginationMeta {
  counts: {
    pending: number;
    approved: number;
    rejected: number;
    all: number;
  };
}

export interface PatientDossier extends PatientProfileSummary {
  isWalkIn: boolean;
  visitType: VisitType;
  tokens: Array<{
    id: string;
    tokenNumber: number;
    appointmentDate: string;
    scheduledTime: string | null;
    status: TokenStatus;
    visitType: VisitType;
    source: BookingSource;
    chiefComplaint: string | null;
    checkedInAt: string | null;
    completedAt: string | null;
    createdAt: string;
    branch: {
      id: string;
      name: string;
      city: string;
      address?: string;
      contactPhone?: string;
    };
    createdBy?: {
      id: string;
      name: string;
      role: UserRole;
    } | null;
    prescription: {
      id: string;
      prescriptionCode: string;
      isLocked: boolean;
      createdAt: string;
    } | null;
  }>;
  prescriptions: Array<{
    id: string;
    prescriptionCode: string;
    tokenId: string;
    vitals: Record<string, unknown> | null;
    symptoms: string | null;
    diagnosis: string;
    advice: string | null;
    recommendedTests: string[];
    followUpDate: string | null;
    isLocked: boolean;
    createdAt: string;
    updatedAt: string;
    branch: { id: string; name: string; city: string };
    token?: { id: string; tokenNumber: number; appointmentDate: string };
    medicines: PrescriptionMedicineItem[];
  }>;
  medicalReports: MedicalReportItem[];
  editRequests: EditRequestItem[];
}

export interface PatientDossierMeta {
  lastVisitDate: string | null;
  tokenStats: {
    total: number;
    upcoming: number;
    inRoom: number;
    checked: number;
    absent: number;
    failed: number;
  };
  editRequestStats: {
    pending: number;
    approved: number;
    rejected: number;
  };
  totalPrescriptions: number;
  totalReports: number;
}

export interface PatientMePayload {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  profile: PatientProfileSummary | null;
  tokens: PatientDossier["tokens"];
  prescriptions: PatientDossier["prescriptions"];
  medicalReports: MedicalReportItem[];
}

export interface PatientMeMeta {
  profileCompleted: boolean;
  visitType: VisitType;
  counts: {
    totalTokens: number;
    upcomingTokens: number;
    checkedVisits: number;
    totalPrescriptions: number;
    totalReports: number;
  };
}

// ==========================================
// Tokens & Live Queue
// ==========================================

export interface StaffTokenItem {
  id: string;
  tokenNumber: number;
  appointmentDate: string;
  scheduledTime: string | null;
  status: TokenStatus;
  visitType: VisitType;
  source: BookingSource;
  chiefComplaint: string | null;
  branchId: string;
  patientId: string;
  createdById: string | null;
  checkedInAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  branch: {
    id: string;
    name: string;
    city: string;
    address: string;
    contactPhone: string;
    dailyTokenLimit: number;
    avgConsultMins: number;
  };
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string;
    age: number;
    gender: Gender;
    bloodGroup: string | null;
  };
  createdBy: {
    id: string;
    name: string;
    role: UserRole;
  } | null;
  prescription?: {
    id: string;
    prescriptionCode: string;
    isLocked: boolean;
  } | null;
}

export interface StaffTokensListMeta {
  branchId: string;
  branchName: string;
  date: string;
  dayOfWeek: number;
  scheduleForDate: BranchScheduleItem | null;
  dailyTokenLimit: number;
  bookedCount: number;
  remainingTokens: number;
  currentlyServingTokenNumber: number | null;
  counts: {
    upcoming: number;
    inRoom: number;
    checked: number;
    absent: number;
    failed: number;
    newCount: number;
    oldCount: number;
  };
}

export interface MaskedQueueToken {
  id: string;
  tokenNumber: number;
  status: TokenStatus;
  scheduledTime: string | null;
  isMine?: boolean;
}

export interface PublicQueueMeta {
  date: string;
  dayOfWeek: number;
  branch: {
    id: string;
    name: string;
    city: string;
    address: string;
    dailyTokenLimit: number;
    avgConsultMins: number;
  };
  scheduleForDate: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    lunchStartTime: string | null;
    lunchEndTime: string | null;
    isActive: boolean;
  } | null;
  isOpenOnDate: boolean;
  currentlyServingTokenNumber: number | null;
  bookedCount: number;
  remainingTokensCount: number;
  upcomingCount: number;
  checkedCount: number;
  myToken: {
    id: string;
    tokenNumber: number;
    status: TokenStatus;
    scheduledTime: string | null;
    tokensAheadOfMe: number;
  } | null;
}

export interface TokenStatsPayload {
  date: string;
  dayOfWeek: number;
  branch: { id: string; name: string; city: string } | null;
  dailyTokenLimit: number;
  total: number;
  booked: number;
  remaining: number;
  utilizationPercent: number;
  lastIssuedTokenNumber: number;
  currentlyServingTokenNumber: number | null;
  upcoming: number;
  inRoom: number;
  checked: number;
  absent: number;
  failed: number;
  newCount: number;
  oldCount: number;
  onlineCount: number;
  walkInCount: number;
  prescriptionsIssued: number;
}

export interface AnalyticsOverviewFilters {
  [key: string]: string | undefined;
  from?: string;
  to?: string;
  branchId?: string;
}

export interface AnalyticsDailyPoint {
  date: string;
  booked: number;
  checked: number;
  absent: number;
  failed: number;
  newCount: number;
  oldCount: number;
  prescriptionsCreated: number;
}

export interface AnalyticsBranchUtilization {
  branchId: string;
  branchName: string;
  city: string;
  bookedCount: number;
  dailyTokenLimit: number;
  utilizationPercent: number;
  capacityReachedCount: number;
}

export interface AnalyticsOverviewPayload {
  range: {
    from: string;
    to: string;
    branchId: string;
  };
  kpis: {
    totalBooked: number;
    checked: number;
    absent: number;
    failed: number;
    upcoming: number;
    inRoom: number;
    newCount: number;
    oldCount: number;
    onlineCount: number;
    walkInCount: number;
    prescriptionsCreated: number;
  };
  dailyTimeSeries: AnalyticsDailyPoint[];
  branchUtilization: AnalyticsBranchUtilization[];
  lunchBreakImpact: {
    lunchBreakTokenCount: number;
    preLunchCount: number;
    postLunchCount: number;
  };
  crossBranchMobility: {
    incomingCount: number;
    outgoingCount: number;
    pairs: Array<{
      fromBranchId: string;
      toBranchId: string;
      count: number;
    }>;
  };
  clinicalCompleteness: {
    checkedCount: number;
    checkedWithPrescriptionCount: number;
    checkedWithoutPrescriptionCount: number;
    checkedToPrescriptionConversionRate: number;
    reportUploads: {
      LAB: number;
      IMAGING: number;
      PREVIOUS_RX: number;
    };
  };
  governance: {
    pendingEditRequestCount: number;
    oldestPendingAgeDays: number;
    pendingEmployeeCount: number;
    auditLogCounts: {
      byActorRole: Record<string, number>;
      byEntityType: Record<string, number>;
      byAction: Record<string, number>;
    };
  };
}

// ==========================================
// Prescriptions
// ==========================================

export interface PrescriptionMedicineItem {
  id: string;
  medicineName: string;
  dosage: string;
  mealRelation: string;
  duration: string;
  notes: string | null;
  sortOrder: number;
}

export interface PrescriptionVitals {
  bp?: string;
  pulse?: number | string;
  temp?: string;
  weight?: string;
  height?: string;
  spo2?: number | string;
}

export interface PrescriptionDetail {
  id: string;
  prescriptionCode: string;
  tokenId: string;
  patientId: string;
  branchId: string;
  vitals: PrescriptionVitals | null;
  symptoms: string | null;
  diagnosis: string;
  advice: string | null;
  recommendedTests: string[];
  followUpDate: string | null;
  isLocked: boolean;
  effectiveIsLocked: boolean;
  lockReason: "MANUAL" | "AUTO_24H" | null;
  autoLockAt: string;
  createdAt: string;
  updatedAt: string;
  medicines: PrescriptionMedicineItem[];
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string;
    age: number;
    gender: Gender;
    bloodGroup: string | null;
    address: string | null;
    chronicNotes: string | null;
  };
  branch: {
    id: string;
    name: string;
    address: string;
    city: string;
    contactPhone: string;
  };
  token: {
    id: string;
    tokenNumber: number;
    appointmentDate: string;
    scheduledTime: string | null;
    status: TokenStatus;
    visitType: VisitType;
    chiefComplaint: string | null;
  };
}

export interface PrescriptionsListMeta extends PaginationMeta {
  summary: {
    lockedCount: number;
    editableCount: number;
  };
}

// ==========================================
// Medical Reports
// ==========================================

export interface MedicalReportItem {
  id: string;
  patientId?: string;
  title: string;
  reportType: ReportType;
  cloudinaryUrl: string;
  cloudinaryPubId: string;
  fileFormat: ReportFileFormat;
  testDate: string | null;
  doctorNotes: string | null;
  uploadedAt: string;
  patient?: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string;
  };
}

export interface ReportsListMeta extends PaginationMeta {
  countsByType: {
    LAB: number;
    IMAGING: number;
    PREVIOUS_RX: number;
    all: number;
    [key: string]: number;
  };
}

export interface SignedUploadResponse {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
  uploadUrl: string;
  publicId?: string;
  tags?: string;
  patientId: string;
  fileFormat: ReportFileFormat;
  reportType: ReportType | null;
}

// ==========================================
// Audit Logs
// ==========================================

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  beforeState: unknown;
  afterState: unknown;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
  };
}

export interface AuditLogsListMeta extends PaginationMeta {
  summary: {
    byEntityType: Record<string, number>;
    byActorRole: Record<UserRole, number>;
    topActions: Array<{ action: string; count: number }>;
  };
}

// ==========================================
// In-App Notifications
// ==========================================

export type NotificationType =
  | "TOKEN_BOOKED"
  | "TOKEN_IN_ROOM"
  | "TOKEN_THREE_AHEAD"
  | "TOKEN_CHECKED"
  | "TOKEN_ABSENT"
  | "TOKEN_FAILED"
  | "TOKEN_SHIFTED"
  | "PRESCRIPTION_CREATED"
  | "REPORT_UPLOADED"
  | "EMPLOYEE_APPROVED"
  | "EMPLOYEE_SUSPENDED"
  | "BRANCH_SCHEDULE_CHANGED"
  | "TOKEN_SHIFTED_INTO_BRANCH"
  | "EDIT_REQUEST_SUBMITTED"
  | "DAILY_CAPACITY_REACHED";

export interface NotificationItem {
  id: string;
  recipientUserId: string;
  recipientRole: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  payload: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  deduplicationKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationsListMeta extends PaginationMeta {
  unreadCount: number;
}

export interface NotificationUnreadCount {
  unreadCount: number;
}

export interface MarkNotificationReadMeta {
  unreadCount: number;
}

export interface MarkAllNotificationsReadData {
  markedReadCount: number;
}

export interface MarkAllNotificationsReadMeta {
  unreadCount: number;
}

export interface NotificationRealtimePayload {
  notificationId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}
