-- AlterTable: a sealed copy of what each portfolio row says. The readable columns stay until a later migration.
ALTER TABLE "Position" ADD COLUMN     "payload" TEXT;
ALTER TABLE "RealizedGain" ADD COLUMN     "payload" TEXT;
ALTER TABLE "Transaction" ADD COLUMN     "payload" TEXT;
