import {
  capitalMilestoneSchema,
  createBillingRecordRequest,
  createLivingPhaseRequest,
  firstDayOf,
  lastDayOf,
  monthOf,
  monthsEndingAt,
  previousMonth,
  profileDataSchema,
  type CalendarDate,
  type CapitalMilestone,
  type CreateBillingRecordRequest,
  type CreateLivingPhaseRequest,
  type ProfileData,
} from '../contracts';

/** A home of the demo guest, and the bills received there. The bills' phase id is filled in when the home is saved. */
export interface DemoPhase {
  readonly phase: CreateLivingPhaseRequest;
  readonly bills: ReadonlyArray<Omit<CreateBillingRecordRequest, 'phaseId'>>;
}

export interface DemoProfile {
  readonly profile: ProfileData;
  readonly phases: readonly DemoPhase[];
  readonly capitalMilestones: readonly CapitalMilestone[];
  readonly secondSalaryTargetMinor: number;
}

/** How many of the latest full months the demo has electricity, gas and internet bills for. */
const BILLED_MONTHS = 4;

/** Euros and cents to the minor unit the app stores. */
const euros = (amount: number): number => Math.round(amount * 100);

/**
 * The profile every demo guest starts with: a made-up family doctor who did the four years of residency (MIR) in Zaragoza and
 * now works at a health centre in Valladolid, with pay near what that job takes home in Spain, rent and bills, two goals and a
 * second-salary target. Pure: the day it is built for is given, so the bills always sit on the months just gone. Everything is
 * parsed against the contracts, so a mistake here fails at once and never reaches a guest.
 */
export function demoProfile(today: CalendarDate): DemoProfile {
  const lastBilledMonth = previousMonth(monthOf(today));
  const billedMonths = monthsEndingAt(lastBilledMonth, BILLED_MONTHS);

  const zaragoza = createLivingPhaseRequest.parse({
    name: 'Zaragoza',
    city: 'Zaragoza',
    countryCode: 'ES',
    tenure: 'RENT',
    startDate: '2021-05-18',
    endDate: '2025-05-31',
    currency: 'EUR',
    incomeStreams: [
      { label: 'Resident doctor, year 1', amountMinor: euros(1650), startDate: '2021-05-18', endDate: '2022-05-17', endReason: 'OTHER' },
      { label: 'Resident doctor, year 2', amountMinor: euros(1780), startDate: '2022-05-18', endDate: '2023-05-17', endReason: 'OTHER' },
      { label: 'Resident doctor, year 3', amountMinor: euros(1900), startDate: '2023-05-18', endDate: '2024-05-17', endReason: 'OTHER' },
      { label: 'Resident doctor, year 4', amountMinor: euros(2050), startDate: '2024-05-18', endDate: '2025-05-31', endReason: 'CONTRACT_FINISHED' },
    ],
    fixedCosts: [
      { category: 'RENT', cadence: 'MONTHLY', amountMinor: euros(560), label: 'Rent' },
      { category: 'ELECTRICITY', cadence: 'MONTHLY', amountMinor: euros(42), label: 'Electricity' },
      { category: 'WATER', cadence: 'MONTHLY', amountMinor: euros(17), label: 'Water' },
      { category: 'INTERNET', cadence: 'MONTHLY', amountMinor: euros(32), label: 'Fibre' },
      { category: 'PHONE', cadence: 'MONTHLY', amountMinor: euros(15), label: 'Mobile' },
      { category: 'OTHER', cadence: 'ANNUAL', amountMinor: euros(300), label: 'Medical college fee' },
    ],
  });

  const valladolid = createLivingPhaseRequest.parse({
    name: 'Valladolid',
    city: 'Valladolid',
    countryCode: 'ES',
    tenure: 'RENT',
    startDate: '2025-06-01',
    endDate: null,
    currency: 'EUR',
    incomeStreams: [
      { label: 'Family doctor, health centre', amountMinor: euros(2700), startDate: '2025-06-01', endDate: '2026-03-31', endReason: 'OTHER' },
      { label: 'Family doctor with on-call shifts', amountMinor: euros(3250), startDate: '2026-04-01', endDate: null },
    ],
    fixedCosts: [
      { category: 'RENT', cadence: 'MONTHLY', amountMinor: euros(720), label: 'Rent' },
      { category: 'WATER', cadence: 'MONTHLY', amountMinor: euros(21), label: 'Water' },
      { category: 'INTERNET', cadence: 'MONTHLY', amountMinor: euros(38), label: 'Fibre' },
      { category: 'PHONE', cadence: 'MONTHLY', amountMinor: euros(18), label: 'Mobile' },
      { category: 'SUBSCRIPTIONS', cadence: 'MONTHLY', amountMinor: euros(24), label: 'Streaming and music' },
      { category: 'OTHER', cadence: 'ANNUAL', amountMinor: euros(420), label: 'Medical college and liability insurance' },
    ],
  });

  const electricity = [52.3, 48.9, 55.1, 61.4];
  const gas = [22.4, 29.8, 46.2, 61.3];
  // The fibre plan went up halfway through: the bills now say more than the rate declared when moving in.
  const internet = [38, 38, 44, 44];
  const bills = billedMonths.flatMap((month, index) => [
    monthlyBill(month, 'ELECTRICITY', 'Iberdrola', euros(electricity[index])),
    monthlyBill(month, 'GAS', 'Naturgy', euros(gas[index])),
    monthlyBill(month, 'INTERNET', 'Movistar', euros(internet[index])),
  ]);

  return {
    profile: profileDataSchema.parse({
      fullName: 'Joe Demo',
      birthYear: 1993,
      nationalities: ['ES'],
      taxResidence: 'ES',
      householdAdults: 1,
      dependentChildren: 0,
      employmentStatus: 'EMPLOYEE',
    }),
    phases: [
      { phase: zaragoza, bills: [] },
      { phase: valladolid, bills },
    ],
    capitalMilestones: [
      capitalMilestoneSchema.parse({ id: 'demo-flat', title: 'Flat deposit', targetAmountMinor: euros(220000), capitalRequiredPercentage: 30, category: 'PROPERTY', enabled: true }),
      capitalMilestoneSchema.parse({ id: 'demo-sabbatical', title: 'Sabbatical year', targetAmountMinor: euros(18000), capitalRequiredPercentage: 100, category: 'SABBATICAL', enabled: true }),
    ],
    secondSalaryTargetMinor: euros(700),
  };
}

function monthlyBill(month: string, category: 'ELECTRICITY' | 'GAS' | 'INTERNET', vendor: string, amountMinor: number): Omit<CreateBillingRecordRequest, 'phaseId'> {
  const { phaseId: _phaseId, ...bill } = createBillingRecordRequest.parse({
    phaseId: 'pending',
    category,
    cadence: 'MONTHLY',
    periodStart: firstDayOf(month),
    periodEnd: lastDayOf(month),
    amountMinor,
    vendor,
  });
  return bill;
}
