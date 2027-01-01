import { createBillingRecord, type BillingRecord } from '../domain/billing';
import { InvalidBillingRecordError } from '../domain/errors';

const bill = (periodStart: string, periodEnd: string, amountMinor: number, overrides: Partial<BillingRecord> = {}): BillingRecord => ({
  id: 'r1',
  phaseId: 'p1',
  category: 'ELECTRICITY',
  cadence: 'BIMONTHLY',
  periodStart,
  periodEnd,
  amountMinor,
  ...overrides,
});

describe('createBillingRecord', () => {
  const valid = bill('2026-07-15', '2026-09-14', 9600);

  it('accepts a normal bill, a one-day bill and a zero amount', () => {
    expect(createBillingRecord(valid)).toEqual(valid);
    expect(() => createBillingRecord(bill('2026-07-15', '2026-07-15', 0))).not.toThrow();
  });

  it.each([
    ['a negative amount', bill('2026-07-01', '2026-07-31', -1)],
    ['a fractional amount', bill('2026-07-01', '2026-07-31', 10.5)],
    ['a period that ends before it starts', bill('2026-07-31', '2026-07-01', 100)],
    ['a period longer than two years', bill('2024-01-01', '2026-06-01', 100)],
  ])('rejects %s', (_label, record) => {
    expect(() => createBillingRecord(record)).toThrow(InvalidBillingRecordError);
  });
});
