-- AlterTable
ALTER TABLE "ScheduledEvent" ADD COLUMN     "deckId" TEXT,
ADD COLUMN     "doneAt" TIMESTAMP(3),
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'event';

-- CreateIndex
CREATE INDEX "ScheduledEvent_userId_kind_idx" ON "ScheduledEvent"("userId", "kind");

-- AddForeignKey
ALTER TABLE "ScheduledEvent" ADD CONSTRAINT "ScheduledEvent_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck"("id") ON DELETE SET NULL ON UPDATE CASCADE;
