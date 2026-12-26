-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "learningDueAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Card_deckId_learningDueAt_idx" ON "Card"("deckId", "learningDueAt");
