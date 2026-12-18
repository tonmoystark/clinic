-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('TOKEN_BOOKED', 'TOKEN_IN_ROOM', 'TOKEN_THREE_AHEAD', 'TOKEN_CHECKED', 'TOKEN_ABSENT', 'TOKEN_FAILED', 'TOKEN_SHIFTED', 'PRESCRIPTION_CREATED', 'REPORT_UPLOADED', 'EMPLOYEE_APPROVED', 'EMPLOYEE_SUSPENDED', 'BRANCH_SCHEDULE_CHANGED', 'TOKEN_SHIFTED_INTO_BRANCH', 'EDIT_REQUEST_SUBMITTED', 'DAILY_CAPACITY_REACHED');

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "recipientRole" "UserRole" NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "payload" JSONB,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "deduplicationKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_recipientUserId_isRead_createdAt_idx" ON "Notification"("recipientUserId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_recipientRole_createdAt_idx" ON "Notification"("recipientRole", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_type_createdAt_idx" ON "Notification"("type", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_entityType_entityId_idx" ON "Notification"("entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_recipientUserId_deduplicationKey_key" ON "Notification"("recipientUserId", "deduplicationKey");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
