-- Inflation follows what is published: the monthly figures are kept here, and a person's own rate only counts if typed.
CREATE TABLE "MonthlyInflation" (
    "country" TEXT NOT NULL,
    "months" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyInflation_pkey" PRIMARY KEY ("country")
);

ALTER TABLE "User" ADD COLUMN "inflationRateTyped" BOOLEAN NOT NULL DEFAULT false;

-- Rates the app itself had filled in (the default, the dialog's presets and its Spain sync) are not the person's own.
UPDATE "User" SET "inflationRateTyped" = true WHERE "annualInflationRate" NOT IN (2.3, 2.6, 2.7, 2.8, 3.1, 4.2, 250);
