import { FIXED_COST_CATEGORIES, type FixedCostCategory, type HousingTenure, type TimelineEntryDto } from '../../contracts';
import { flagEmoji } from '../../lib/countries';
import { displayLocale, formatMinor, formatPercent, formatSignedMinor } from '../../lib/money';
import type { MessageKey } from '../../i18n/catalogs';
import { currentTranslator, type Translate } from '../../i18n/translate';
import { CATEGORY_LABELS } from './labels';

/** A row is shown only when the compared homes differ by more than this share of the larger figure. */
export const SIGNIFICANT_DIFFERENCE = 0.05;

export const MIN_COMPARED_PHASES = 2;
export const MAX_COMPARED_PHASES = 4;

export interface ComparisonColumn {
  phaseId: string;
  /** "🇪🇸 Madrid": where the home is, with no street address. */
  title: string;
}

export interface ComparisonRow {
  key: string;
  label: string;
  /** One formatted figure per column, in column order. */
  cells: string[];
  /** With two homes, the later minus the earlier; "—" when one of them has no figure. Null with more homes. */
  difference: string | null;
}

export type ComparisonTable =
  | { kind: 'table'; currency: string; columns: ComparisonColumn[]; rows: ComparisonRow[]; hiddenRows: number; summary: string }
  | { kind: 'mixed-currencies'; currencies: string[] };

/** How far apart the figures are, as a share of the largest one in absolute terms: 0 when all are equal. */
export function relativeSpread(values: readonly number[]): number {
  const largest = Math.max(...values.map(Math.abs));
  if (values.length < 2 || largest === 0) return 0;
  return (Math.max(...values) - Math.min(...values)) / largest;
}

interface Measure {
  key: string;
  label: MessageKey;
  /** null: the home has no such figure (a savings rate with no income). */
  valueOf: (entry: TimelineEntryDto) => number | null;
  format: (value: number, currency: string, locale: string) => string;
  formatDifference: (difference: number, currency: string, locale: string, t: Translate) => string;
  /** A fixed-cost category, which can be missing rather than zero. */
  category?: FixedCostCategory;
}

const money = (value: number, currency: string, locale: string) => formatMinor(value, currency, locale);
const signedMoney = (value: number, currency: string, locale: string) => formatSignedMinor(value, currency, locale);
/** A change between two shares is in percentage points: "+7 pts", never "+7%". */
const points = (value: number, _currency: string, locale: string, t: Translate) =>
  t('compare.points', { points: new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', maximumFractionDigits: 0 }).format(value * 100) });

/**
 * What to say instead of an amount when nothing was recorded for a category, which is not the same as costing nothing.
 * Null when there is an amount, or a source for its being zero.
 */
export function missingCost(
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
  { key: 'income', label: 'compare.income', valueOf: (entry) => entry.monthlyIncomeMinor, format: money, formatDifference: signedMoney },
  { key: 'fixed-costs', label: 'compare.fixedCosts', valueOf: (entry) => entry.monthlyFixedCostsMinor, format: money, formatDifference: signedMoney },
  { key: 'left-over', label: 'compare.leftOver', valueOf: (entry) => entry.savingsCapacityMinor, format: money, formatDifference: signedMoney },
  { key: 'saved', label: 'compare.saved', valueOf: (entry) => entry.savingsRate, format: (value, _currency, locale) => formatPercent(value, locale), formatDifference: points },
  ...FIXED_COST_CATEGORIES.map(
    (category): Measure => ({
      key: category,
      label: CATEGORY_LABELS[category],
      valueOf: (entry) => entry.fixedCostsByCategoryMinor[category],
      format: money,
      formatDifference: signedMoney,
      category,
    })
  ),
];

/** Two homes named apart even when they are in the same city. */
function homeNames(ordered: readonly TimelineEntryDto[]): string[] {
  const names = ordered.map((entry) => entry.city || entry.name);
  return names.map((name, index) => (names.indexOf(name) === names.lastIndexOf(name) ? name : `${name} (${ordered[index].startDate.slice(0, 4)})`));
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
 * {@link SIGNIFICANT_DIFFERENCE}. Homes in different currencies are not mixed here: amounts need a rate.
 */
export function buildComparisonTable(
  entries: readonly TimelineEntryDto[],
  locale: string = displayLocale(),
  t: Translate = currentTranslator(),
  tenureOf: (phaseId: string) => HousingTenure | undefined = () => undefined
): ComparisonTable {
  const ordered = [...entries].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const currencies = [...new Set(ordered.map((entry) => entry.currency))];
  if (currencies.length > 1) return { kind: 'mixed-currencies', currencies };

  const currency = currencies[0] ?? 'EUR';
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
    const [earlier, later] = values;
    rows.push({
      key: measure.key,
      label: t(measure.label),
      cells: values.map((value, index) => missing[index] ?? (value === null ? '—' : measure.format(value, currency, locale))),
      difference:
        values.length !== 2
          ? null
          : earlier === null || later === null || missing.some((label) => label !== null)
            ? '—'
            : measure.formatDifference(later - earlier, currency, locale, t),
    });
  }

  return {
    kind: 'table',
    currency,
    columns: ordered.map((entry) => ({ phaseId: entry.phaseId, title: [flagEmoji(entry.countryCode), entry.city].filter(Boolean).join(' ') })),
    rows,
    hiddenRows,
    summary: summarise(ordered, currency, locale, t),
  };
}
