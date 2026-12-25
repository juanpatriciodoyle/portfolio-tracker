import React, { useId, useState, useMemo } from 'react';
import { staggerStyle } from '../../lib/stagger';
import SlidingIndicator from '../SlidingIndicator';
import { formatCurrency } from '../../data/sampleChartData';
import { dataLabel, type DataKind } from '../../i18n/dataLabels';
import { useTranslation } from '../../i18n/useTranslation';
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

type TabType = 'sectors' | 'regions' | 'assetClasses' | 'holdings';

/** The row that stands for uninvested money among the holdings. */
const CASH_NAME = 'Cash';
const DONUT_VIEW_BOX = `0 0 ${DONUT_SIZE} ${DONUT_SIZE}`;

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
  const indicatorId = useId();

  // Compute active items based on activeTab
  const activeItems: (BreakdownItem & { color: string })[] = useMemo(() => {
    let items: BreakdownItem[];

    if (activeTab === 'holdings') {
      const list: BreakdownItem[] = positions.map((p) => ({
        name: p.name || p.symbol,
        amount: p.investedAmount || 0,
        percentage: netWorth > 0 ? Math.round(((p.investedAmount || 0) / netWorth) * 1000) / 10 : 0,
      }));

      if (cashBalance > 0) {
        list.push({
          name: CASH_NAME,
          amount: cashBalance,
          percentage: netWorth > 0 ? Math.round((cashBalance / netWorth) * 1000) / 10 : 0,
        });
      }

      list.sort((a, b) => b.amount - a.amount);
      items = list;
    } else {
      items = (breakdowns[activeTab] || []).slice().sort((a, b) => b.amount - a.amount);
    }

    return items.map((item, idx) => ({
      ...item,
      color: COLOR_PALETTE[idx % COLOR_PALETTE.length],
    }));
  }, [activeTab, breakdowns, positions, cashBalance, netWorth]);

  // The shapes never change on hover: a slice is lifted by scaling its layer, which the compositor can do smoothly.
  const donutArcs = useMemo(() => {
    const angles = sliceAngles(activeItems.map((item) => item.amount));
    return angles.map((angle, idx) => ({
      name: activeItems[idx].name,
      color: activeItems[idx].color,
      path: slicePath(angle),
      hitPath: slicePath(angle, DONUT_HIT_RADIUS),
    }));
  }, [activeItems]);

  const tabLabels: Record<TabType, string> = {
    sectors: t('allocation.sectors'),
    regions: t('allocation.regions'),
    assetClasses: t('allocation.assetClasses'),
    holdings: t('allocation.holdings'),
  };

  /** Sectors, regions and asset classes are stored words shown in the screen's language; a holding is named by its own name. */
  const KIND_OF_TAB: Partial<Record<TabType, DataKind>> = { sectors: 'sector', regions: 'region', assetClasses: 'assetClass' };
  const kind = KIND_OF_TAB[activeTab];
  const labelOf = (item: BreakdownItem) => (kind ? dataLabel(t, kind, item.name) : item.name === CASH_NAME ? t('cash.title') : item.name);

  const activeHoveredItem = hoveredIndex !== null && activeItems[hoveredIndex] ? activeItems[hoveredIndex] : null;

  return (
    <div className="allocation-explorer">
      <div className="dashboard-allocation__header">
        <nav className="segmented-control" role="tablist" aria-label={t('allocation.views')}>
          {(['sectors', 'regions', 'assetClasses', 'holdings'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              className={`segmented-control__item ${activeTab === tab ? 'segmented-control__item--active' : ''}`}
              aria-selected={activeTab === tab}
              onClick={() => {
                setActiveTab(tab);
                setHoveredIndex(null);
              }}
            >
              {activeTab === tab && <SlidingIndicator id={indicatorId} choice={tab} className="segmented-control__indicator" radius={6} />}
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
              {donutArcs.length === 0 ? (
                <svg viewBox={DONUT_VIEW_BOX} className="dashboard-allocation__donut-layer">
                  <circle cx={DONUT_CENTRE} cy={DONUT_CENTRE} r="100" fill="none" stroke="var(--border-divider-color)" strokeWidth="32" />
                </svg>
              ) : (
                <>
                  {donutArcs.map((arc, i) => (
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
                  <svg viewBox={DONUT_VIEW_BOX} className="dashboard-allocation__donut-layer dashboard-allocation__donut-hits">
                    {donutArcs.map((arc, i) => (
                      <path
                        key={arc.name}
                        d={arc.hitPath}
                        className="dashboard-allocation__donut-hit"
                        onMouseEnter={() => setHoveredIndex(i)}
                        onMouseLeave={() => setHoveredIndex(null)}
                      />
                    ))}
                  </svg>
                </>
              )}
            </div>

            {/* Center Text Overlay */}
            <div className="dashboard-allocation__center-overlay">
              <div key={activeHoveredItem?.name ?? activeTab} className="dashboard-allocation__center-text">
                <div className="dashboard-allocation__center-label">
                  {activeHoveredItem ? labelOf(activeHoveredItem) : tabLabels[activeTab]}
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
          {activeItems.length === 0 ? (
            <div className="dashboard-allocation__empty">
              {t('allocation.emptyBefore')}
              <strong>{t('header.logTransaction')}</strong>
              {t('allocation.emptyAfter')}
            </div>
          ) : (
            <div className="dashboard-allocation__legend-list">
              {activeItems.map((item, idx) => {
                const isHovered = hoveredIndex === idx;
                return (
                  <div
                    key={item.name}
                    className={`dashboard-allocation__legend-item ${isHovered ? 'is-active' : ''}`}
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AllocationExplorer;
