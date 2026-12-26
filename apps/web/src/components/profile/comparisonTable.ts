import { FIXED_COST_CATEGORIES, MAX_COMPARED_PHASES, type FixedCostCategory, type FxRateSource, type HousingTenure, type PhaseComparisonResponse, type TimelineEntryDto } from '../../contracts';
import { flagEmoji } from '../../lib/countries';
import { displayLocale, figureAmount, formatMinor, formatPercent, formatSignedMinor, minorFigure } from '../../lib/money';
import { barWidthPercent } from '../../lib/scale';
import type { MessageKey } from '../../i18n/catalogs';
import { currentTranslator, type Translate } from '../../i18n/translate';
import { CATEGORY_LABELS, RATE_SOURCE_PHRASES } from './labels';

/** A row is shown only when the compared homes differ by more than this share of the larger figure. */
export const SIGNIFICANT_DIFFERENCE = 0.05;

/** From this many units up, a bare amount is too wide for one of four columns on a phone, so it is shortened: "12.5M". */
const SHORTENED_FROM = 10_000_000;

export interface ComparisonColumn {
  phaseId: string;
  /** Where the home is, with no street address: its country's flag and its city. */
  flag: string;
  city: string;
  /** "2021 – 2025": when it was lived in. */
  years: string;
}

export interface ComparisonCell {
  text: string;
  /** The bar under the amount, as a percentage of the largest one in its row. Null with two homes, where the difference says it, and where nothing was recorded. */
  fill: number | null;
}

export interface ComparisonRow {
  key: string;
  label: string;
  /** One figure per column, in column order. */
  cells: ComparisonCell[];
  /** With two homes, the later minus the earlier; "—" when one of them has no figure. Null with more homes. */
  difference: string | null;
  /** Which way that difference goes, for its colour; null where there is none, or it is too small to be written. */
  direction: 'up' | 'down' | null;
}

export interface ComparisonTable {
  currency: string;
  columns: ComparisonColumn[];
  rows: ComparisonRow[];
  hiddenRows: number;
  summary: string;
}

/** How far apart the figures are, as a share of the largest one in absolute terms: 0 when all are equal. */
export function relativeSpread(values: readonly number[]): number {
  const largest = Math.max(...values.map(Math.abs));
  if (values.length < 2 || largest === 0) return 0;
  return (Math.max(...values) - Math.min(...values)) / largest;
}

/** How this table writes an amount, with a plus on a gain when it is a change. */
type Money = (amountMinor: number, change?: boolean) => string;

interface Measure {
  key: string;
  label: MessageKey;
  /** null: the home has no such figure (a savings rate with no income). */
  valueOf: (entry: TimelineEntryDto) => number | null;
  format: (value: number, money: Money, locale: string) => string;
  formatDifference: (difference: number, money: Money, locale: string, t: Translate) => string;
  /** The smallest difference the row can write: anything nearer to nothing has no direction. */
  leastShown?: number;
  /** A fixed-cost category, which can be missing rather than zero. */
  category?: FixedCostCategory;
}

const amount = (value: number, money: Money) => money(value);
const amountChange = (value: number, money: Money) => money(value, true);
/** A change between two shares is in percentage points: "+7 pts", never "+7%". */
const points = (value: number, _money: Money, locale: string, t: Translate) =>
  t('compare.points', { points: new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', maximumFractionDigits: 0 }).format(value * 100) });

/**
 * What to say instead of an amount when nothing was recorded for a category, which is not the same as costing nothing.
 * Null when there is an amount, or a source for its being zero.
 */
function missingCost(
  entry: Pick<TimelineEntryDto, 'costBasisByCategory'>,
  category: FixedCostCategory,
  amountMinor: number,
  tenure: HousingTenure | undefined,
  t: Translate
): string | null {
  if (amountMinor !== 0 || entry.costBasisByCategory[category].basis !== null) return null;
  const rentFree = category === 'RENT' && (tenure === 'OWN' || tenure === 'FAMILY_OR_FREE');
  return t(rentFree ? 'compare.noRent' : 'compare.notAdded');
}

const MEASURES: readonly Measure[] = [
  { key: 'income', label: 'compare.income', valueOf: (entry) => entry.monthlyIncomeMinor, format: amount, formatDifference: amountChange },
  { key: 'fixed-costs', label: 'compare.fixedCosts', valueOf: (entry) => entry.monthlyFixedCostsMinor, format: amount, formatDifference: amountChange },
  { key: 'left-over', label: 'compare.leftOver', valueOf: (entry) => entry.savingsCapacityMinor, format: amount, formatDifference: amountChange },
  { key: 'saved', label: 'compare.saved', valueOf: (entry) => entry.savingsRate, format: (value, _money, locale) => formatPercent(value, locale), formatDifference: points, leastShown: 0.005 },
  ...FIXED_COST_CATEGORIES.map(
    (category): Measure => ({
      key: category,
      label: CATEGORY_LABELS[category],
      valueOf: (entry) => entry.fixedCostsByCategoryMinor[category],
      format: amount,
      formatDifference: amountChange,
      category,
    })
  ),
];

/** Which way a difference goes: none for nothing, or for less than its row writes. */
function directionOf(difference: number, leastShown = 0): ComparisonRow['direction'] {
  if (difference === 0 || Math.abs(difference) < leastShown) return null;
  return difference > 0 ? 'up' : 'down';
}

/** Each home's city, with the year it began added where another one shares it. */
export function homeNames(entries: readonly TimelineEntryDto[]): string[] {
  const names = entries.map((entry) => entry.city || entry.name);
  return names.map((name, index) => (names.indexOf(name) === names.lastIndexOf(name) ? name : `${name} (${entries[index].startDate.slice(0, 4)})`));
}

/** "2021 – 2025", "2024" for a stay inside one year, "2022 – now" for one still going. */
export function yearsOf(entry: Pick<TimelineEntryDto, 'startDate' | 'endDate' | 'status'>, t: Translate = currentTranslator()): string {
  const first = entry.startDate.slice(0, 4);
  const last = entry.endDate?.slice(0, 4);
  if (last === undefined) return `${first} – ${t(entry.status === 'upcoming' ? 'phase.open' : 'phase.now')}`;
  return first === last ? first : `${first} – ${last}`;
}

/**
 * The chosen homes with the server's amounts, in its one currency. A home the answer does not cover (one just added,
 * while the next answer is on its way) is left out.
 */
export function inAnswerCurrency(
  entries: readonly TimelineEntryDto[],
  answer: Extract<PhaseComparisonResponse, { comparable: true }>
): TimelineEntryDto[] {
  return entries.flatMap((entry) => {
    const home = answer.homes.find((candidate) => candidate.phaseId === entry.phaseId);
    return home ? [{ ...entry, ...home, currency: answer.currency }] : [];
  });
}

/** "Amounts shown in ARS, converted at the official rate." Names each currency's rate when they differ; null when nothing was converted. */
export function describeConversion(
  currency: string,
  sources: readonly { currency: string; source: FxRateSource }[],
  t: Translate = currentTranslator()
): string | null {
  if (sources.length === 0) return null;
  const distinct = [...new Set(sources.map((entry) => t(RATE_SOURCE_PHRASES[entry.source])))];
  const used =
    distinct.length === 1
      ? distinct[0]
      : sources.map((entry) => t('compare.conversionFor', { rate: t(RATE_SOURCE_PHRASES[entry.source]), currency: entry.currency })).join(t('compare.and'));
  return t('compare.conversion', { currency, used });
}

/** The answer in one sentence: where the most is left each month. */
function summarise(ordered: readonly TimelineEntryDto[], currency: string, locale: string, t: Translate): string {
  const names = homeNames(ordered);
  const left = ordered.map((entry) => entry.savingsCapacityMinor);
  const best = left.indexOf(Math.max(...left));
  const allShort = left[best] < 0;

  if (ordered.length === 2) {
    const other = 1 - best;
    const places = { higher: names[best], lower: names[other] };
    if (left[0] === left[1]) return t('compare.sameLeft', places);
    return t(allShort ? 'compare.lessShortThan' : 'compare.moreLeftThan', { ...places, amount: formatMinor(left[best] - left[other], currency, locale) });
  }
  if (left.every((value) => value === left[0])) return t('compare.allSame');
  return t(allShort ? 'compare.shortLeast' : 'compare.leavesMost', { home: names[best], amount: formatMinor(Math.abs(left[best]), currency, locale) });
}

/**
 * The chosen homes side by side, earliest first, keeping only rows where they differ by more than
 * {@link SIGNIFICANT_DIFFERENCE}. They must be in one currency (see {@link inAnswerCurrency}). With `currencyOnce`,
 * amounts carry no currency mark: the table says it above.
 */
export function buildComparisonTable(
  entries: readonly TimelineEntryDto[],
  locale: string = displayLocale(),
  t: Translate = currentTranslator(),
  tenureOf: (phaseId: string) => HousingTenure | undefined = () => undefined,
  currencyOnce = false
): ComparisonTable {
  const ordered = [...entries].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const currency = ordered[0]?.currency ?? 'EUR';
  const money: Money = (amountMinor, change = false) => {
    if (!currencyOnce) return (change ? formatSignedMinor : formatMinor)(amountMinor, currency, locale);
    const figure = minorFigure(amountMinor, currency, locale, change);
    if (ordered.length === MAX_COMPARED_PHASES && Math.abs(figure.value) >= SHORTENED_FROM) {
      return new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: 3 }).format(figure.value);
    }
    return figureAmount(figure);
  };
  const rows: ComparisonRow[] = [];
  let hiddenRows = 0;
  for (const measure of MEASURES) {
    const values = ordered.map(measure.valueOf);
    const present = values.filter((value): value is number => value !== null);
    if (present.every((value) => value === 0)) continue;
    if (present.length < 2 || relativeSpread(present) <= SIGNIFICANT_DIFFERENCE) {
      hiddenRows += 1;
      continue;
    }
    const missing = values.map((value, index) =>
      measure.category && value !== null ? missingCost(ordered[index], measure.category, value, tenureOf(ordered[index].phaseId), t) : null
    );
    const largest = Math.max(...present.map(Math.abs));
    const [earlier, later] = values;
    // Two homes are told apart by their difference; three or four have no such column, and are measured by the bars.
    const pair = values.length === 2;
    const gap = pair && earlier !== null && later !== null && missing.every((label) => label === null) ? later - earlier : null;
    rows.push({
      key: measure.key,
      label: t(measure.label),
      cells: values.map((value, index) => {
        if (value === null) return { text: '—', fill: null };
        const unrecorded = missing[index];
        if (unrecorded !== null) return { text: unrecorded, fill: null };
        return { text: measure.format(value, money, locale), fill: pair ? null : barWidthPercent(Math.abs(value), largest) };
      }),
      difference: !pair ? null : gap === null ? '—' : measure.formatDifference(gap, money, locale, t),
      direction: gap === null ? null : directionOf(gap, measure.leastShown),
    });
  }

  return {
    currency,
    columns: ordered.map((entry) => ({
      phaseId: entry.phaseId,
      flag: flagEmoji(entry.countryCode),
      city: entry.city,
      years: yearsOf(entry, t),
    })),
    rows,
    hiddenRows,
    summary: summarise(ordered, currency, locale, t),
  };
}
