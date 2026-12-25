-- The readable columns of the portfolio go: what a row says lives only in `payload`, sealed with PROFILE_ENCRYPTION_KEY,
-- which is never in this database. Without that key there is no way back.
-- It all runs as one transaction: if it stops, nothing has been deleted or dropped.

-- Demo guests (gone within the hour) and rows that belong to nobody are not worth keeping unsealed.
DELETE FROM "Transaction" t WHERE t."payload" IS NULL AND (t."userId" IS NULL OR EXISTS (SELECT 1 FROM "User" u WHERE u."id" = t."userId" AND u."isGuest"));
DELETE FROM "Position" p WHERE p."payload" IS NULL AND (p."userId" IS NULL OR EXISTS (SELECT 1 FROM "User" u WHERE u."id" = p."userId" AND u."isGuest"));
DELETE FROM "RealizedGain" g WHERE g."payload" IS NULL AND (g."userId" IS NULL OR EXISTS (SELECT 1 FROM "User" u WHERE u."id" = g."userId" AND u."isGuest"));

-- Anyone else's unsealed rows would be lost with their columns: stop instead.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Transaction" WHERE "payload" IS NULL)
     OR EXISTS (SELECT 1 FROM "Position" WHERE "payload" IS NULL)
     OR EXISTS (SELECT 1 FROM "RealizedGain" WHERE "payload" IS NULL) THEN
    RAISE EXCEPTION 'Some accounts have portfolio rows with no sealed copy, and dropping the columns would lose them. If it is only test data, delete those rows and run: prisma migrate resolve --rolled-back 20261225000001_drop_readable_portfolio';
  END IF;
END $$;

ALTER TABLE "Transaction"
  DROP COLUMN "symbol", DROP COLUMN "name", DROP COLUMN "assetClass", DROP COLUMN "region", DROP COLUMN "sector",
  DROP COLUMN "quantity", DROP COLUMN "amount", DROP COLUMN "fee", DROP COLUMN "totalAmount", DROP COLUMN "paidWithCash",
  DROP COLUMN "currency", DROP COLUMN "notes",
  ALTER COLUMN "payload" SET NOT NULL;

ALTER TABLE "Position"
  DROP COLUMN "symbol", DROP COLUMN "name", DROP COLUMN "assetClass", DROP COLUMN "region", DROP COLUMN "sector",
  DROP COLUMN "quantity", DROP COLUMN "investedAmount",
  ALTER COLUMN "payload" SET NOT NULL;

ALTER TABLE "RealizedGain"
  DROP COLUMN "symbol", DROP COLUMN "assetClass", DROP COLUMN "region", DROP COLUMN "sector", DROP COLUMN "investedAmount",
  DROP COLUMN "returnedAmount", DROP COLUMN "realizedPnl", DROP COLUMN "realizedPnlPercent",
  ALTER COLUMN "payload" SET NOT NULL;
