import React, { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { staggerStyle } from '../../lib/stagger';
import SlidingIndicator from '../SlidingIndicator';
import { formatCurrency } from '../../data/sampleChartData';
import { dataLabel, type DataKind } from '../../i18n/dataLabels';
import { useTranslation } from '../../i18n/useTranslation';
import { useMoreBelow } from '../../hooks/useMoreBelow';
import { holdingValue } from '../../lib/holdingsRows';
import { formatFixed } from '../../lib/money';
import { barScale } from '../../lib/scale';
import { DONUT_CENTRE, DONUT_HIT_RADIUS, DONUT_SIZE, sliceAngles, slicePath } from '../../lib/donut';
import { type PositionItem } from '../HoldingsTable';
import { COLOR_PALETTE } from './palette';

export interface BreakdownItem {
  name: string;
  amount: number;
  percentage: number;
}

interface AllocationExplorerProps {
  breakdowns: {
    sectors: BreakdownItem[];
    regions: BreakdownItem[];
    assetClasses: BreakdownItem[];
  };
  positions: PositionItem[];
  cashBalance?: number;
  netWorth: number;
  currency?: string;
}

const TABS = ['sectors', 'regions', 'assetClasses', 'holdings'] as const;
type TabType = (typeof TABS)[number];

type Slice = BreakdownItem & { color: string };

/** The row that stands for uninvested money among the holdings. */
const CASH_NAME = 'Cash';
const DONUT_VIEW_BOX = `0 0 ${DONUT_SIZE} ${DONUT_SIZE}`;

/** Largest first, each with the colour its place gives it. */
const ranked = (items: readonly BreakdownItem[]): Slice[] =>
  [...items].sort((a, b) => b.amount - a.amount).map((item, index) => ({ ...item, color: COLOR_PALETTE[index % COLOR_PALETTE.length] }));

/** Where a view that is not shown waits: -1 before the one shown, 1 after it. It comes and goes by that side. */
const sideStyle = (side: number) => ({ '--side': side }) as CSSProperties;

/** The four views of what is owned (sectors, regions, asset classes, holdings) as a donut and a legend. */
export const AllocationExplorer: React.FC<AllocationExplorerProps> = ({
  breakdowns,
  positions,
  cashBalance = 0,
  netWorth,
  currency = 'EUR',
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<TabType>('sectors');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const id = useId();

  // All four are worked out and drawn, one over another: the box is as tall as the longest list, so nothing moves from
  // one view to the next.
  const views = useMemo((): Record<TabType, Slice[]> => {
    const held = (name: string, amount: number) => ({ name, amount, percentage: netWorth > 0 ? Math.round((amount / netWorth) * 1000) / 10 : 0 });
    const holdings = positions.map((position) => held(position.name || position.symbol, holdingValue(position)));
    if (cashBalance > 0) holdings.push(held(CASH_NAME, cashBalance));
    return {
      sectors: ranked(breakdowns.sectors || []),
      regions: ranked(breakdowns.regions || []),
      assetClasses: ranked(breakdowns.assetClasses || []),
      holdings: ranked(holdings),
    };
  }, [breakdowns, positions, cashBalance, netWorth]);

  const tabLabels: Record<TabType, string> = {
    sectors: t('allocation.sectors'),
    regions: t('allocation.regions'),
    assetClasses: t('allocation.assetClasses'),
    holdings: t('allocation.holdings'),
  };

  /** Sectors, regions and asset classes are stored words shown in the screen's language; a holding is named by its own name. */
  const KIND_OF_TAB: Partial<Record<TabType, DataKind>> = { sectors: 'sector', regions: 'region', assetClasses: 'assetClass' };
  const labelOf = (tab: TabType, item: BreakdownItem) => {
    const kind = KIND_OF_TAB[tab];
    return kind ? dataLabel(t, kind, item.name) : item.name === CASH_NAME ? t('cash.title') : item.name;
  };

  const activeIndex = TABS.indexOf(activeTab);
  const activeHoveredItem = hoveredIndex === null ? null : (views[activeTab][hoveredIndex] ?? null);

  const buttons = useRef<Partial<Record<TabType, HTMLButtonElement | null>>>({});
  const open = (tab: TabType) => {
    setActiveTab(tab);
    setHoveredIndex(null);
  };
  /** Arrow keys, Home and End move between the tabs, as in `ProfileTabs`. */
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const target =
      event.key === 'ArrowRight' ? activeIndex + 1 : event.key === 'ArrowLeft' ? activeIndex - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : null;
    if (target === null) return;
    event.preventDefault();
    const next = TABS[(target + TABS.length) % TABS.length];
    open(next);
    buttons.current[next]?.focus();
  };

  return (
    <div className="allocation-explorer">
      <div className="dashboard-allocation__header">
        <nav className="segmented-control" role="tablist" aria-label={t('allocation.views')}>
          {TABS.map((tab) => (
            <button
              key={tab}
              ref={(element) => {
                buttons.current[tab] = element;
              }}
              id={`${id}-${tab}-tab`}
              type="button"
              role="tab"
              className={`segmented-control__item ${activeTab === tab ? 'segmented-control__item--active' : ''}`}
              aria-selected={activeTab === tab}
              aria-controls={`${id}-${tab}`}
              tabIndex={activeTab === tab ? 0 : -1}
              onClick={() => open(tab)}
              onKeyDown={handleKeyDown}
            >
              {activeTab === tab && <SlidingIndicator id={id} choice={tab} className="segmented-control__indicator" radius={6} />}
              {tabLabels[tab]}
            </button>
          ))}
        </nav>
      </div>

      {/* 2-Column Grid Layout */}
      <div className="dashboard-allocation__content">
        {/* Left Column: Donut Chart with Center Text */}
        <div className="dashboard-allocation__chart-col">
          <div className="dashboard-allocation__donut-wrap">
            <div className="dashboard-allocation__donut-ring">
              {TABS.map((tab, index) => (
                <ViewRing
                  key={tab}
                  items={views[tab]}
                  shown={tab === activeTab}
                  side={Math.sign(index - activeIndex)}
                  hoveredIndex={tab === activeTab ? hoveredIndex : null}
                  onHover={setHoveredIndex}
                />
              ))}
            </div>

            {/* Center Text Overlay */}
            <div className="dashboard-allocation__center-overlay">
              <div key={activeHoveredItem?.name ?? activeTab} className="dashboard-allocation__center-text">
                <div className="dashboard-allocation__center-label">
                  {activeHoveredItem ? labelOf(activeTab, activeHoveredItem) : tabLabels[activeTab]}
                </div>
                <div className="dashboard-allocation__center-amount">
                  {activeHoveredItem
                    ? formatCurrency(activeHoveredItem.amount, currency)
                    : formatCurrency(netWorth, currency)}
                </div>
                {activeHoveredItem && (
                  <div className="dashboard-allocation__center-pct">
                    {formatFixed(activeHoveredItem.percentage, 1)}%
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Legend Matrix */}
        <div className="dashboard-allocation__legend-col">
          <div className="dashboard-allocation__legend-stack">
            {TABS.map((tab, index) => (
              <ViewList
                key={tab}
                id={`${id}-${tab}`}
                labelledBy={`${id}-${tab}-tab`}
                items={views[tab]}
                shown={tab === activeTab}
                side={Math.sign(index - activeIndex)}
                labelOf={(item) => labelOf(tab, item)}
                currency={currency}
                hoveredIndex={tab === activeTab ? hoveredIndex : null}
                onHover={setHoveredIndex}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ViewProps {
  items: readonly Slice[];
  /** The view of the chosen tab: the others stay drawn, out of sight and reach. */
  shown: boolean;
  side: number;
  hoveredIndex: number | null;
  onHover: (index: number | null) => void;
}

/** One view's ring. Only the one shown reads the pointer. */
function ViewRing({ items, shown, side, hoveredIndex, onHover }: ViewProps) {
  // The shapes never change on hover: a slice is lifted by scaling its layer, which the compositor can do smoothly.
  const arcs = useMemo(() => {
    const angles = sliceAngles(items.map((item) => item.amount));
    return angles.map((angle, idx) => ({
      name: items[idx].name,
      color: items[idx].color,
      path: slicePath(angle),
      hitPath: slicePath(angle, DONUT_HIT_RADIUS),
    }));
  }, [items]);

  return (
    <div className="dashboard-allocation__donut-layer dashboard-allocation__donut-turn" aria-hidden={shown ? undefined : true} style={sideStyle(side)}>
      {arcs.length === 0 ? (
        <svg viewBox={DONUT_VIEW_BOX} className="dashboard-allocation__donut-layer">
          <circle cx={DONUT_CENTRE} cy={DONUT_CENTRE} r="100" fill="none" stroke="var(--border-divider-color)" strokeWidth="32" />
        </svg>
      ) : (
        <>
          {arcs.map((arc, i) => (
            <svg
              key={arc.name}
              viewBox={DONUT_VIEW_BOX}
              className="dashboard-allocation__donut-layer dashboard-allocation__donut-slice"
              data-state={hoveredIndex === null ? 'rest' : hoveredIndex === i ? 'lifted' : 'dimmed'}
              aria-hidden="true"
            >
              <path d={arc.path} fill={arc.color} />
            </svg>
          ))}
          {/* The pointer is read on still shapes: were it read on the slice that grows, its edge would slip from under the pointer and flicker. */}
          {shown && (
            <svg viewBox={DONUT_VIEW_BOX} className="dashboard-allocation__donut-layer dashboard-allocation__donut-hits">
              {arcs.map((arc, i) => (
                <path
                  key={arc.name}
                  d={arc.hitPath}
                  className="dashboard-allocation__donut-hit"
                  onMouseEnter={() => onHover(i)}
                  onMouseLeave={() => onHover(null)}
                />
              ))}
            </svg>
          )}
        </>
      )}
    </div>
  );
}

interface ViewListProps extends ViewProps {
  id: string;
  labelledBy: string;
  labelOf: (item: BreakdownItem) => string;
  currency: string;
}

/** One view's list. Longer than the box, it scrolls inside it, fading at its foot while there is more. */
function ViewList({ id, labelledBy, items, shown, side, hoveredIndex, onHover, labelOf, currency }: ViewListProps) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const more = useMoreBelow(box, items);

  return (
    <div
      ref={box}
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      aria-hidden={shown ? undefined : true}
      inert={!shown}
      // Nothing in it takes focus, so the list does: the keyboard can then scroll it.
      tabIndex={shown ? 0 : -1}
      className="dashboard-allocation__legend-list"
      data-more={more || undefined}
      style={sideStyle(side)}
    >
      {items.length === 0 ? (
        <div className="dashboard-allocation__empty">
          {t('allocation.emptyBefore')}
          <strong>{t('header.logTransaction')}</strong>
          {t('allocation.emptyAfter')}
        </div>
      ) : (
        items.map((item, idx) => (
          <div
            key={item.name}
            className={`dashboard-allocation__legend-item ${hoveredIndex === idx ? 'is-active' : ''}`}
            onMouseEnter={() => onHover(idx)}
            onMouseLeave={() => onHover(null)}
          >
            <div className="dashboard-allocation__legend-top">
              <div className="dashboard-allocation__legend-title-row">
                <span
                  className="dashboard-allocation__legend-dot"
                  style={{ backgroundColor: item.color }}
                />
                <span className="dashboard-allocation__legend-name">{labelOf(item)}</span>
              </div>
              <div className="dashboard-allocation__legend-values">
                <span className="dashboard-allocation__legend-amount">
                  {formatCurrency(item.amount, currency)}
                </span>
                <span className="dashboard-allocation__legend-pct">
                  {formatFixed(item.percentage, 1)}%
                </span>
              </div>
            </div>

            {/* Mini Progress Bar */}
            <div className="dashboard-allocation__progress-bg">
              <div
                className="dashboard-allocation__progress-fill"
                style={{
                  ...staggerStyle(idx),
                  transform: barScale(item.percentage),
                  backgroundColor: item.color,
                }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default AllocationExplorer;
