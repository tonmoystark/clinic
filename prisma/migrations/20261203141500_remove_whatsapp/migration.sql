/*
  Warnings:

  - You are about to drop the column `whatsappOptIn` on the `PatientProfile` table. All the data in the column will be lost.
  - You are about to drop the column `whatsappNotified` on the `Token` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "PatientProfile" DROP COLUMN "whatsappOptIn";

-- AlterTable
ALTER TABLE "Token" DROP COLUMN "whatsappNotified";
