-- CreateTable
CREATE TABLE "Note" (
    "id" TEXT NOT NULL,
    "deckId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'basic',
    "fields" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- AddColumns (nullable na primeira passada, para permitir o backfill)
ALTER TABLE "Card" ADD COLUMN "noteId" TEXT;
ALTER TABLE "Card" ADD COLUMN "ordinal" INTEGER NOT NULL DEFAULT 0;

-- Backfill: cada Card existente vira uma Note 'basic' {front, back}.
-- O id é derivado do id do Card (determinístico e único).
INSERT INTO "Note" ("id", "deckId", "type", "fields", "createdAt", "updatedAt")
SELECT
    'note_' || "id",
    "deckId",
    'basic',
    jsonb_build_object('front', "front", 'back', "back"),
    "createdAt",
    CURRENT_TIMESTAMP
FROM "Card";

UPDATE "Card" SET "noteId" = 'note_' || "id";

-- Torna noteId obrigatório após o backfill
ALTER TABLE "Card" ALTER COLUMN "noteId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Note_deckId_idx" ON "Note"("deckId");

-- CreateIndex
CREATE INDEX "Card_noteId_ordinal_idx" ON "Card"("noteId", "ordinal");

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE CASCADE ON UPDATE CASCADE;
