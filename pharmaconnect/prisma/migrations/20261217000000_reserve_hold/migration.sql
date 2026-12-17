-- SPECS 7A: Reserve & Hold. A patient reserves N units of in-stock medicine at
-- a branch; the pharmacy confirms (stock is committed immediately), the patient
-- collects against a short pickup code, and unclaimed holds release their stock.
--
-- Additive only: no existing table or column changes, so older app builds keep
-- working against a migrated database.

-- CreateEnum
CREATE TYPE "HoldStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PICKED_UP', 'DECLINED', 'EXPIRED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Hold" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" "HoldStatus" NOT NULL DEFAULT 'PENDING',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "code" VARCHAR(8),
    "expiresAt" TIMESTAMP(3),
    "note" VARCHAR(300),
    "confirmedAt" TIMESTAMP(3),
    "pickedUpAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hold_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
-- 1:1 with Request, same satellite pattern as Conversation / PrescriptionAttachment.
CREATE UNIQUE INDEX "Hold_requestId_key" ON "Hold"("requestId");
-- Serve the expiry sweep (status + expiresAt) and the pending-TTL sweep (status + createdAt).
CREATE INDEX "Hold_status_expiresAt_idx" ON "Hold"("status", "expiresAt");
CREATE INDEX "Hold_status_createdAt_idx" ON "Hold"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Hold" ADD CONSTRAINT "Hold_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;