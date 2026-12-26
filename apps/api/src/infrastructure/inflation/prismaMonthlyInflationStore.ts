import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { MonthlyInflationStore, StoredMonthlyInflation } from '../../application/ports';
import { inflationReadingSchema } from '../../contracts/inflation';
import { inflationCountryOf } from '../../domain/inflation';

const monthsSchema = z.array(inflationReadingSchema);

/** The monthly price figures in the database. Public data, shared by everyone. A row that no longer reads is left out. */
export class PrismaMonthlyInflationStore implements MonthlyInflationStore {
  constructor(private readonly prisma: PrismaClient) {}

  async load(): Promise<StoredMonthlyInflation[]> {
    const rows = await this.prisma.monthlyInflation.findMany();
    return rows.flatMap((row) => {
      const country = inflationCountryOf(row.country);
      const months = monthsSchema.safeParse(row.months);
      return country && months.success ? [{ country, months: months.data, fetchedAt: row.fetchedAt }] : [];
    });
  }

  async save(readings: readonly StoredMonthlyInflation[]): Promise<void> {
    await this.prisma.$transaction(
      readings.map(({ country, months, fetchedAt }) => {
        const data = { months: months.map(({ month, percent }) => ({ month, percent })), fetchedAt };
        return this.prisma.monthlyInflation.upsert({ where: { country }, update: data, create: { country, ...data } });
      })
    );
  }
}
