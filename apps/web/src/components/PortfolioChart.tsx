import { intlLocale } from '../i18n/locale';
import React, { useState, useRef, useEffect, useMemo, useCallback, useLayoutEffect, type ReactNode } from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { axisLabels, datesThatFit, SCALE_GAP, scaleGutter } from '../lib/chartAxis';
import type { LineSpan } from '../lib/tooltipPlacement';
import { chartSummary } from '../lib/chartSummary';
import { chartFontFromDocument, chartThemeFromDocument } from '../lib/chartTheme';
import { scaleX, scaleY, valueDomain } from '../lib/chartScale';
import ChartTooltip from './ChartTooltip';
import HelpTip from './HelpTip';
import Switch from './Switch';
import { formatCurrency, displayLocale } from '../lib/money';
import { prefersReducedMotion } from '../lib/prefersReducedMotion';
import { type ChartDataPoint, type ReportingPeriod, type DateRange, filterDataByPeriod } from '../lib/period';

export type ChartMode = 'value' | 'profit';

interface PortfolioChartProps {
  /** Real readings of the portfolio, oldest first. */
  data: ChartDataPoint[];
  period: ReportingPeriod;
  customRange?: DateRange;
  currency?: string;
  /** The period picker: it sits in the chart's header row, because it decides what the chart shows. */
  periodBar?: ReactNode;
  /** The dates the selected period covers, in words. */
  periodNote?: string;
}

/** What each line is at one reading. `null` means the line has no value there (no index price that day). */
const portfolioAt = (mode: ChartMode) => (point: ChartDataPoint) =>
  mode === 'value' ? point.portfolio_value_in_reporting_currency : point.portfolio_value_in_reporting_currency - point.cumulative_cost_in_reporting_currency;

const worldIndexAt = (mode: ChartMode) => (point: ChartDataPoint) => {
  const value = point.benchmark_value_in_reporting_currency;
  if (value === null) return null;
  return mode === 'value' ? value : value - point.cumulative_cost_in_reporting_currency;
};

/** `left` is the least there is: the money scale takes more when its amounts are wider (`gutter`). */
const PADDING = { top: 20, right: 16, bottom: 34, left: 72 };
/** The money scale has this many steps between its lowest and highest line. */
const GRID_STEPS = 4;
const CHART_HEIGHT = 300;
/** A resize is redrawn once, this long after the last change; until then the stylesheet stretches what is drawn. */
const RESIZE_SETTLE_MS = 120;
/** How long the lines take to be uncovered: unhurried on arrival, quick when the person is flicking between views. */
const REVEAL_ARRIVAL_MS = 900;
const REVEAL_CHANGE_MS = 500;
/** The curve is `--ease-out`: script animations cannot read CSS variables. */
const REVEAL_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** How wide each text is in this font. Zeros where there is no canvas to measure with. */
function textWidths(font: string, texts: readonly string[]): number[] {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return texts.map(() => 0);
  ctx.font = font;
  return texts.map((text) => ctx.measureText(text).width);
}

/** A cleared canvas of this width, sharp on dense screens, and the room inside the padding. Null when there is none. */
function prepareCanvas(canvas: HTMLCanvasElement | null, width: number, gutter: number) {
  if (!canvas) return null;
  const dpr = window.devicePixelRatio || 1;
  // Resizing a canvas reallocates its bitmap, so it is resized only when its size really changed.
  const pixelWidth = Math.floor(width * dpr);
  const pixelHeight = Math.floor(CHART_HEIGHT * dpr);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, CHART_HEIGHT);

  const chartW = width - gutter - PADDING.right;
  const chartH = CHART_HEIGHT - PADDING.top - PADDING.bottom;
  return chartW > 0 ? { ctx, chartW, chartH } : null;
}

/**
 * Draws as soon as the container's width is known, and again when it or the screen's density has changed and stopped changing;
 * returns how to stop. The observer hands the width over once the browser has laid the page out: asking the element for it after
 * any change would make the browser lay everything out again on the spot.
 */
function redrawOnResize(container: HTMLElement | null, draw: (width: number) => void) {
  if (!container) return undefined;
  let width: number | null = null;
  /** The width in screen pixels on show: it changes with the container and with the screen's density. */
  let drawnPixels: number | null = null;
  let timer: number | undefined;
  const drawIfResized = () => {
    if (width === null) return;
    const pixels = Math.floor(width * (window.devicePixelRatio || 1));
    if (pixels === drawnPixels) return;
    drawnPixels = pixels;
    draw(width);
  };
  const settle = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(drawIfResized, RESIZE_SETTLE_MS);
  };
  const observer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    // The first report is drawn at once, later ones when the size has stopped changing.
    if (drawnPixels === null) drawIfResized();
    else settle();
  });
  observer.observe(container);
  // A change of screen density alone does not resize the container: only the window tells.
  window.addEventListener('resize', settle);
  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
    window.removeEventListener('resize', settle);
  };
}

/**
 * The value over time: your portfolio and, beside it, what the same money would be worth in a world index fund.
 * Made of real daily readings only. Until there are two of them there is no line to draw, and the chart says so.
 */
export const PortfolioChart: React.FC<PortfolioChartProps> = ({ data, period, customRange, currency = 'EUR', periodBar, periodNote }) => {
  const { t, locale } = useTranslation();
  const dateLocale = intlLocale(locale);
  const [chartMode, setChartMode] = useState<ChartMode>('value');
  // The canvas cannot read CSS variables itself: the colours come from the same tokens as everything else.
  const [theme] = useState(chartThemeFromDocument);
  const [font] = useState(chartFontFromDocument);

  const { filteredData } = useMemo(() => filterDataByPeriod(data, period, customRange), [data, period, customRange]);
  const hasWorldIndex = useMemo(() => filteredData.some((point) => point.benchmark_value_in_reporting_currency !== null), [filteredData]);

  const axesRef = useRef<HTMLCanvasElement | null>(null);
  const seriesRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  /** The period and the lines on screen: a reading picked in another view is not this one's. */
  const view = `${period} ${customRange?.fromDate} ${customRange?.toDate} ${chartMode}`;
  const [hovered, setHoverPoint] = useState<{ point: ChartDataPoint; index: number; containerRect: DOMRect; view: string } | null>(null);
  const hoverPoint = hovered && hovered.view === view && filteredData[hovered.index] === hovered.point ? hovered : null;

  // The tooltip is fixed to the screen: once the page scrolls or changes size it would point at the wrong place.
  const hasHover = hovered !== null;
  useEffect(() => {
    if (!hasHover) return;
    const hide = () => setHoverPoint(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [hasHover]);

  /** The vertical axis for what is on screen: shared by the drawing and by the tooltip, which clears the lines. */
  const domain = useMemo(() => {
    const values: number[] = [];
    for (const point of filteredData) {
      values.push(portfolioAt(chartMode)(point));
      const index = worldIndexAt(chartMode)(point);
      if (index !== null) values.push(index);
    }
    return valueDomain(values);
  }, [filteredData, chartMode]);

  /** Counts the times a web font arrived after the axes were written: text has another width in it, and a canvas does not repaint by itself. */
  const [fontArrivals, setFontArrivals] = useState(0);
  /** The amounts of the money scale, lowest first, and the room they need. */
  const { scale, gutter } = useMemo(() => {
    void fontArrivals;
    const steps = Array.from({ length: GRID_STEPS + 1 }, (_, step) => domain.min + ((domain.max - domain.min) / GRID_STEPS) * step);
    const labelled = steps.map((value) => ({ value, label: formatCurrency(value, currency, 0) }));
    return { scale: labelled, gutter: scaleGutter(textWidths(font, labelled.map(({ label }) => label)), PADDING.left) };
  }, [domain, currency, font, fontArrivals]);

  /** The grid, the money scale and the dates. */
  const drawAxes = useCallback((width: number) => {
    const surface = prepareCanvas(axesRef.current, width, gutter);
    if (!surface) return;
    const { ctx, chartW, chartH } = surface;

    const { min: minY, max: maxY } = domain;
    const getY = (val: number) => scaleY(val, domain, PADDING.top, chartH);
    const getX = (idx: number) => scaleX(idx, filteredData.length, gutter, chartW);

    // Grid lines and the money scale
    ctx.lineWidth = 1;
    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.axisText;
    ctx.font = font;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const { value, label } of scale) {
      const y = getY(value);
      ctx.beginPath();
      ctx.moveTo(gutter, y);
      ctx.lineTo(gutter + chartW, y);
      ctx.stroke();
      ctx.fillText(label, gutter - SCALE_GAP, y);
    }

    if (minY < 0 && maxY > 0) {
      const zeroY = getY(0);
      ctx.beginPath();
      ctx.strokeStyle = theme.zeroLine;
      ctx.setLineDash([4, 4]);
      ctx.moveTo(gutter, zeroY);
      ctx.lineTo(gutter + chartW, zeroY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // The time axis: none when everything happened on one day
    ctx.fillStyle = theme.axisText;
    ctx.font = font;
    ctx.textBaseline = 'top';
    const widestDate = Math.max(0, ...textWidths(font, axisLabels(filteredData, dateLocale).map(({ label }) => label)));
    const labels = axisLabels(filteredData, dateLocale, datesThatFit(chartW, widestDate));
    labels.forEach(({ index, label }, position) => {
      ctx.textAlign = position === 0 ? 'left' : position === labels.length - 1 ? 'right' : 'center';
      ctx.fillText(label, getX(index), PADDING.top + chartH + 10);
    });
  }, [filteredData, theme, font, dateLocale, domain, scale, gutter]);

  /** The lines. */
  const drawSeries = useCallback((width: number) => {
    const surface = prepareCanvas(seriesRef.current, width, gutter);
    if (!surface) return;
    const { ctx, chartW, chartH } = surface;

    const portfolio = portfolioAt(chartMode);
    const worldIndex = worldIndexAt(chartMode);
    const getY = (val: number) => scaleY(val, domain, PADDING.top, chartH);
    const getX = (idx: number) => scaleX(idx, filteredData.length, gutter, chartW);

    /** One line over the readings; a reading without a value breaks it rather than being guessed. */
    const drawLineSeries = (getVal: (d: ChartDataPoint) => number | null, color: string, gradientColor?: string, isDashed = false) => {
      if (!filteredData.length) return;

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash(isDashed ? [5, 4] : []);
      ctx.lineWidth = isDashed ? 1.5 : 2.5;
      ctx.strokeStyle = color;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (filteredData.length === 1) {
        const value = getVal(filteredData[0]);
        if (value !== null) {
          ctx.moveTo(gutter, getY(value));
          ctx.lineTo(gutter + chartW, getY(value));
        }
      } else {
        let drawing = false;
        filteredData.forEach((d, idx) => {
          const value = getVal(d);
          if (value === null) {
            drawing = false;
            return;
          }
          if (drawing) ctx.lineTo(getX(idx), getY(value));
          else ctx.moveTo(getX(idx), getY(value));
          drawing = true;
        });
      }
      ctx.stroke();

      // The soft area under the main line
      if (gradientColor && filteredData.length > 1) {
        ctx.beginPath();
        filteredData.forEach((d, idx) => {
          const value = getVal(d);
          if (value === null) return;
          if (idx === 0) ctx.moveTo(getX(idx), getY(value));
          else ctx.lineTo(getX(idx), getY(value));
        });
        ctx.lineTo(getX(filteredData.length - 1), PADDING.top + chartH);
        ctx.lineTo(getX(0), PADDING.top + chartH);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, PADDING.top, 0, PADDING.top + chartH);
        grad.addColorStop(0, gradientColor);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.restore();
    };

    if (hasWorldIndex) drawLineSeries(worldIndex, theme.benchmarkLine, undefined, true);
    if (chartMode === 'value') drawLineSeries(portfolio, theme.portfolioLine, theme.portfolioArea, false);
    else drawLineSeries(portfolio, theme.profitLine, theme.profitArea, false);
  }, [filteredData, chartMode, hasWorldIndex, theme, domain, gutter]);

  // Both canvases in one go, from one width.
  useEffect(
    () =>
      redrawOnResize(containerRef.current, (width) => {
        drawAxes(width);
        drawSeries(width);
      }),
    [drawAxes, drawSeries]
  );
  // If the axes were measured and written while a web font was still loading, do both again once it is here.
  useEffect(() => {
    if (document.fonts?.status !== 'loading') return;
    let current = true;
    void document.fonts.ready.then(() => {
      if (current) setFontArrivals((count) => count + 1);
    });
    return () => {
      current = false;
    };
  }, [drawAxes]);

  // The lines are uncovered from the left when their data arrives and when the period or the view changes.
  const hasSeries = filteredData.length > 1;
  /** The view the chart opened on, until another one is chosen: only that first uncovering is the slow one. */
  const arrivalView = useRef<string | null>(view);
  useLayoutEffect(() => {
    const series = seriesRef.current;
    if (arrivalView.current !== view) arrivalView.current = null;
    if (!hasSeries || !series || typeof series.animate !== 'function' || prefersReducedMotion()) return;
    const reveal = series.animate([{ clipPath: `inset(0 calc(100% - ${PADDING.left}px) 0 0)` }, { clipPath: 'inset(0 0 0 0)' }], {
      duration: arrivalView.current === view ? REVEAL_ARRIVAL_MS : REVEAL_CHANGE_MS,
      easing: REVEAL_EASING,
    });
    return () => reveal.cancel();
  }, [hasSeries, view]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container || !filteredData.length) return;

    const rect = container.getBoundingClientRect();
    const chartW = rect.width - gutter - PADDING.right;
    if (chartW <= 0) return;
    const ratio = Math.max(0, Math.min(e.clientX - rect.left - gutter, chartW)) / chartW;
    const index = Math.min(Math.round(ratio * (filteredData.length - 1)), filteredData.length - 1);

    const point = filteredData[index];
    // Most moves stay on the same reading: handing back the same state draws nothing again.
    setHoverPoint((current) =>
      current && current.point === point && current.view === view && current.containerRect.left === rect.left && current.containerRect.top === rect.top && current.containerRect.width === rect.width
        ? current
        : { point, index, containerRect: rect, view }
    );
  };

  /** Where the lines run between two screen x positions: the tooltip stays clear of all of them. */
  const lineSpanBetween = (fromX: number, toX: number): LineSpan | null => {
    if (!hoverPoint) return null;
    const { containerRect: rect } = hoverPoint;
    const chartW = rect.width - gutter - PADDING.right;
    const chartH = CHART_HEIGHT - PADDING.top - PADDING.bottom;
    const portfolio = portfolioAt(chartMode);
    const worldIndex = worldIndexAt(chartMode);
    let top = Infinity;
    let bottom = -Infinity;
    filteredData.forEach((point, index) => {
      const x = rect.left + scaleX(index, filteredData.length, gutter, chartW);
      if (x < fromX || x > toX) return;
      for (const value of [portfolio(point), worldIndex(point)]) {
        if (value === null) continue;
        const y = rect.top + scaleY(value, domain, PADDING.top, chartH);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    });
    return top === Infinity ? null : { top, bottom };
  };

  // Fewer than two real readings: there is nothing to draw yet, and inventing a line would be worse than saying so.
  if (data.length < 2) {
    return (
      <section className="portfolio-dashboard-chart-section" id="value" data-dashboard-section="">
        <div className="dashboard-panel-spacious surface-lit value-overview">
          <h2 className="dashboard-panel-title">{t('chart.title')}</h2>
          <div className="portfolio-chart-pending" role="status">
            <p className="portfolio-chart-pending__title">{t('chart.startsToday.title')}</p>
            <p className="portfolio-chart-pending__note">{t('chart.startsToday.note')}</p>
          </div>
        </div>
      </section>
    );
  }

  // The crosshair and its dot are elements moved over the lines, so following the pointer repaints nothing.
  const hoverIndex = hoverPoint ? filteredData.findIndex((point) => point.date_time === hoverPoint.point.date_time) : -1;
  const marker =
    hoverPoint && hoverIndex >= 0
      ? {
          x: scaleX(hoverIndex, filteredData.length, gutter, hoverPoint.containerRect.width - gutter - PADDING.right),
          y: scaleY(portfolioAt(chartMode)(hoverPoint.point), domain, PADDING.top, CHART_HEIGHT - PADDING.top - PADDING.bottom),
        }
      : null;

  // The picture in one sentence, for whoever cannot see it.
  const summary = chartSummary({
    points: filteredData,
    mode: chartMode,
    formatMoney: (amount) => formatCurrency(amount, currency),
    formatDay: (iso) => new Date(iso).toLocaleDateString(displayLocale(), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
    t,
  });
  const portfolioLabel = chartMode === 'value' ? t('chart.portfolioValue') : t('chart.yourProfit');
  const worldIndexLabel = chartMode === 'value' ? t('chart.worldIndex') : t('chart.worldIndexProfit');

  return (
    <section className="portfolio-dashboard-chart-section" id="value" data-dashboard-section="">
      <div className="dashboard-panel-spacious surface-lit value-overview">
        <div className="value-overview__top">
          <h2 className="dashboard-panel-title">{chartMode === 'value' ? t('chart.title') : t('chart.title.profit')}</h2>
          {periodBar && <div className="value-overview__periods">{periodBar}</div>}
          <div className="value-overview__controls">
            <Switch checked={chartMode === 'profit'} onChange={() => setChartMode((mode) => (mode === 'value' ? 'profit' : 'value'))} label={t('chart.showProfit')} />
          </div>
        </div>
        {periodNote && <p className="value-overview__window">{periodNote}</p>}

        <div ref={containerRef} className="portfolio-chart-canvas-wrap" onPointerMove={handlePointerMove} onPointerLeave={() => setHoverPoint(null)}>
          <canvas ref={axesRef} role={summary ? 'img' : undefined} aria-label={summary ?? undefined} />
          <canvas ref={seriesRef} className="portfolio-chart-series" aria-hidden="true" />
          {marker && (
            <>
              <span
                className="portfolio-chart-crosshair"
                aria-hidden="true"
                style={{ top: PADDING.top, bottom: PADDING.bottom, color: theme.crosshair, transform: `translateX(${marker.x}px)` }}
              />
              <span
                className="portfolio-chart-dot"
                aria-hidden="true"
                style={{
                  backgroundColor: chartMode === 'value' ? theme.portfolioLine : theme.profitLine,
                  borderColor: theme.markerRing,
                  transform: `translate(${marker.x}px, ${marker.y}px)`,
                }}
              />
            </>
          )}
        </div>

        {hoverPoint && (
          <ChartTooltip
            anchorX={hoverPoint.containerRect.left + scaleX(hoverPoint.index, filteredData.length, gutter, hoverPoint.containerRect.width - gutter - PADDING.right)}
            plot={{ top: hoverPoint.containerRect.top + PADDING.top, bottom: hoverPoint.containerRect.top + CHART_HEIGHT - PADDING.bottom }}
            lineSpan={lineSpanBetween}
          >
            <div className="portfolio-chart-tooltip__title">
              {new Date(hoverPoint.point.date_time).toLocaleDateString(displayLocale(), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
            </div>

            <dl className="portfolio-chart-tooltip__list">
              <div className="portfolio-chart-tooltip__row">
                <dt className="portfolio-chart-tooltip__label">
                  <span className={`portfolio-chart-legend-swatch ${chartMode === 'value' ? 'portfolio-chart-legend-swatch-value' : 'portfolio-chart-legend-swatch-profit-loss'}`} />
                  {portfolioLabel}
                </dt>
                <dd className="portfolio-chart-tooltip__value">{formatCurrency(portfolioAt(chartMode)(hoverPoint.point), currency)}</dd>
              </div>

              {worldIndexAt(chartMode)(hoverPoint.point) !== null && (
                <div className="portfolio-chart-tooltip__row">
                  <dt className="portfolio-chart-tooltip__label">
                    <span className="portfolio-chart-legend-swatch portfolio-chart-legend-swatch-benchmark" />
                    {worldIndexLabel}
                  </dt>
                  <dd className="portfolio-chart-tooltip__value">{formatCurrency(worldIndexAt(chartMode)(hoverPoint.point) as number, currency)}</dd>
                </div>
              )}
            </dl>
          </ChartTooltip>
        )}

        {/* What the lines are, in words: nothing to switch on or off */}
        <ul className="portfolio-chart-legend" aria-label={t('chart.lines')}>
          <li className="portfolio-chart-legend-item">
            <span className={`portfolio-chart-legend-swatch ${chartMode === 'value' ? 'portfolio-chart-legend-swatch-value' : 'portfolio-chart-legend-swatch-profit-loss'}`} />
            {portfolioLabel}
          </li>
          {hasWorldIndex && (
            <li className="portfolio-chart-legend-item">
              <span className="portfolio-chart-legend-swatch portfolio-chart-legend-swatch-benchmark" />
              {worldIndexLabel}
              <HelpTip term={worldIndexLabel} text={t('help.benchmark')} />
            </li>
          )}
        </ul>
      </div>
    </section>
  );
};

export default PortfolioChart;
