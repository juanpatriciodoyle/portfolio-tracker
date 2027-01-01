import {
  FIXED_COST_CATEGORIES,
  type BillingRecordDto,
  type FixedCostDto,
  type LivingPhaseDto,
  type OpenHolding,
  type PortfolioHistoryResponse,
  type PortfolioOverviewResponse,
  type SoldHolding,
  type TransactionDto,
  type TransactionPageResponse,
  type CapitalHorizonResponse,
  type CapitalMilestonePacingDto,
  type ProfileData,
  type SecondSalaryResponse,
  type TimelineEntryDto,
  type UsageAnalyticsResponse,
} from '../contracts';

export function makeCost(overrides: Partial<FixedCostDto> = {}): FixedCostDto {
  return { id: 'c1', category: 'RENT', cadence: 'MONTHLY', amountMinor: 120000, label: null, notes: null, endDate: null, ...overrides };
}

export function makePhase(overrides: Partial<LivingPhaseDto> = {}): LivingPhaseDto {
  return {
    id: 'p1',
    name: 'Madrid',
    city: 'Madrid',
    address: null,
    countryCode: 'ES',
    tenure: 'RENT',
    startDate: '2022-09-01',
    endDate: null,
    currency: 'EUR',
    incomeStreams: [{ label: 'Salary', amountMinor: 320000, startDate: '2022-09-01', endDate: null }],
    notes: null,
    fixedCosts: [makeCost()],
    ...overrides,
  };
}

/** Every category with nothing declared or billed: tests overwrite the ones they care about. */
export function noBasis(overrides: Partial<TimelineEntryDto['costBasisByCategory']> = {}): TimelineEntryDto['costBasisByCategory'] {
  return {
    ...(Object.fromEntries(FIXED_COST_CATEGORIES.map((category) => [category, { basis: null, billCount: 0 }])) as TimelineEntryDto['costBasisByCategory']),
    ...overrides,
  };
}

export function makeEntry(overrides: Partial<TimelineEntryDto> = {}): TimelineEntryDto {
  const entry: TimelineEntryDto = {
    phaseId: 'p1',
    name: 'Madrid',
    city: 'Madrid',
    countryCode: 'ES',
    startDate: '2022-09-01',
    endDate: null,
    status: 'current',
    currency: 'EUR',
    monthlyIncomeMinor: 320000,
    monthlyFixedCostsMinor: 150000,
    savingsCapacityMinor: 170000,
    savingsRate: 0.53125,
    averageMonthlyIncomeMinor: 320000,
    averageSavingsCapacityMinor: 170000,
    averageSavingsRate: 0.53125,
    fixedCostsByCategoryMinor: {
      RENT: 120000,
      ELECTRICITY: 15000,
      GAS: 0,
      WATER: 5000,
      HEATING_COOLING: 0,
      INTERNET: 5000,
      PHONE: 0,
      SUBSCRIPTIONS: 5000,
      TAXES: 0,
      OTHER: 0,
    },
    costBasisByCategory: noBasis(),
    declaredCostsByCategoryMinor: {
      RENT: 120000,
      ELECTRICITY: 15000,
      GAS: 0,
      WATER: 5000,
      HEATING_COOLING: 0,
      INTERNET: 5000,
      PHONE: 0,
      SUBSCRIPTIONS: 5000,
      TAXES: 0,
      OTHER: 0,
    },
    months: 14,
    totalIncomeMinor: 4480000,
    totalFixedCostsMinor: 2100000,
    housingBurden: 0.4375,
    averageHousingBurden: 0.4375,
    costTrend: null,
    savingsTrend: null,
    averageSavingsTrend: null,
  };
  return { ...entry, ...overrides };
}

export function makeProfile(overrides: Partial<ProfileData> = {}): ProfileData {
  return {
    fullName: 'Juan Doyle',
    birthYear: 1990,
    nationalities: ['AR', 'ES'],
    taxResidence: 'ES',
    householdAdults: 1,
    dependentChildren: 0,
    employmentStatus: 'EMPLOYEE',
    ...overrides,
  };
}

export function makeBill(overrides: Partial<BillingRecordDto> = {}): BillingRecordDto {
  return {
    id: 'b1',
    phaseId: 'p1',
    category: 'ELECTRICITY',
    cadence: 'BIMONTHLY',
    periodStart: '2026-07-15',
    periodEnd: '2026-09-14',
    amountMinor: 9600,
    vendor: 'Iberdrola',
    notes: null,
    currency: 'EUR',
    ...overrides,
  };
}

/** €1,000 a month from €200,000, aiming at €2,500: covers utilities & subscriptions (€300) and rent (€900), not the €1,500 of living costs. */
export function makeSecondSalary(overrides: Partial<SecondSalaryResponse> = {}): SecondSalaryResponse {
  return {
    asOf: '2026-10-31',
    currency: 'EUR',
    capitalMinor: 20_000_000,
    annualYield: 0.04,
    secondSalaryMinor: 100_000,
    milestones: [
      { id: 1, kind: 'UTILITIES_AND_SUBSCRIPTIONS', monthlyCostMinor: 30_000, capitalNeededMinor: 6_000_000, reached: true, progress: 1 },
      { id: 2, kind: 'RENT', monthlyCostMinor: 90_000, capitalNeededMinor: 18_000_000, reached: true, progress: 1 },
      { id: 3, kind: 'LIVING_COST', monthlyCostMinor: 150_000, capitalNeededMinor: 30_000_000, reached: false, progress: 100_000 / 150_000 },
    ],
    reachedMilestone: 2,
    gap: null,
    target: { monthlyMinor: 250_000, progress: 0.4, reached: false, capitalNeededMinor: 50_000_000 },
    ...overrides,
  };
}

/** A €350,000 property needing 30% (€105,000), with €80,000 held and €2,000 left over each month: 13 months away. */
export function makePacedMilestone(overrides: Partial<CapitalMilestonePacingDto> = {}): CapitalMilestonePacingDto {
  return {
    id: 'm1',
    title: 'Property Down Payment',
    targetAmountMinor: 35_000_000,
    capitalRequiredPercentage: 30,
    category: 'PROPERTY',
    enabled: true,
    capitalNeededMinor: 10_500_000,
    capitalGapMinor: 2_500_000,
    monthsRemaining: 13,
    achieved: false,
    progress: 8_000_000 / 10_500_000,
    ...overrides,
  };
}

export function makeCapitalHorizon(overrides: Partial<CapitalHorizonResponse> = {}): CapitalHorizonResponse {
  return {
    asOf: '2026-10-31',
    currency: 'EUR',
    liquidPortfolioMinor: 8_000_000,
    monthlySurplusMinor: 200_000,
    gap: null,
    milestones: [makePacedMilestone()],
    ...overrides,
  };
}

/** 48 customers, 30 of whom signed in during the last three months. */
export function makeUsageAnalytics(overrides: Partial<UsageAnalyticsResponse> = {}): UsageAnalyticsResponse {
  return { registered: 48, active: 30, activePercent: 62.5, activeSince: '2026-08-22', asOf: '2026-11-22', ...overrides };
}

export function makePosition(overrides: Partial<OpenHolding> = {}): OpenHolding {
  const held = { id: 'pos-1', symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', region: 'North America', sector: 'Technology', quantity: 10, investedAmount: 1800 };
  const merged = { ...held, currentValue: 2200, ...overrides };
  return {
    costPerShare: merged.investedAmount / merged.quantity,
    currentPrice: merged.currentValue / merged.quantity,
    openProfit: merged.currentValue - merged.investedAmount,
    priced: true,
    holdingDays: 120,
    createdAt: '2026-01-01T00:00:00.000Z',
    annualisedReturnPercent: null,
    ...merged,
  };
}

export function makeSoldHolding(overrides: Partial<SoldHolding> = {}): SoldHolding {
  return {
    id: 's1',
    symbol: 'TSLA',
    assetClass: 'Stock',
    region: 'North America',
    sector: 'Consumer',
    investedAmount: 1000,
    returnedAmount: 1250,
    soldProfit: 250,
    soldProfitPercent: 25,
    holdingInflationPercent: 2.5,
    realProfitEuros: 225,
    date: '2024-05-01T00:00:00.000Z',
    ...overrides,
  };
}

/** What `GET /api/portfolio/stats` answers for an account with nothing in it. */
export function makeOverview(overrides: Partial<PortfolioOverviewResponse> = {}): PortfolioOverviewResponse {
  return {
    netWorth: 0,
    realNetWorth: 0,
    cashBalance: 0,
    cashBalances: [],
    moneyPutIn: 0,
    openInvestedValue: 0,
    openMarketValue: 0,
    soldProfit: 0,
    openProfit: 0,
    realSoldProfit: 0,
    realOpenProfit: 0,
    dividends: 0,
    pricesAvailable: true,
    totalProfit: 0,
    totalFees: 0,
    allTimeRoiPercent: 0,
    realProfitEuros: 0,
    realRoiPercent: 0,
    country: 'Spain',
    baseCurrency: 'EUR',
    breakdowns: { regions: [], sectors: [], assetClasses: [] },
    positions: [],
    soldAssets: [],
    insights: { concentration: [], sectorShares: [], idleCash: null, profitStory: null },
    ...overrides,
  };
}

/** What `GET /api/portfolio/history` answers; no readings unless given. */
export function makeHistory(overrides: Partial<PortfolioHistoryResponse> = {}): PortfolioHistoryResponse {
  const none = { gain: 0, percent: 0 };
  return { realFrom: null, points: [], returns: { All: none, YTD: none, '1Y': none, '3M': none, '1M': none }, ...overrides };
}

export function makeTransaction(overrides: Partial<TransactionDto> = {}): TransactionDto {
  return {
    id: 't1',
    type: 'BOUGHT',
    symbol: 'AAPL',
    name: null,
    assetClass: 'Stock',
    region: 'Europe',
    sector: 'Technology',
    quantity: 10,
    amount: 1800,
    fee: 0,
    totalAmount: 1800,
    currency: 'EUR',
    notes: null,
    date: '2026-03-12T10:00:00.000Z',
    paidWithCash: false,
    ...overrides,
  };
}

/** One page of these rows as `GET /api/transactions` would answer it for `url`: newest first, narrowed by `type` and `q`; past the end is the last page. */
export function transactionPage(rows: readonly TransactionDto[], url: string): TransactionPageResponse {
  const params = new URL(url, 'http://localhost').searchParams;
  const pageSize = Number(params.get('pageSize') ?? 20);
  const type = params.get('type');
  const q = (params.get('q') ?? '').toLowerCase();
  const matching = rows
    .filter((row) => (!type || row.type === type) && [row.symbol, row.region, row.sector].some((field) => field.toLowerCase().includes(q)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const page = Math.min(Number(params.get('page') ?? 1), Math.max(1, Math.ceil(matching.length / pageSize)));
  return { items: matching.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: matching.length };
}
