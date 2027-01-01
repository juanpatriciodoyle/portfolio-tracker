import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import HeroMetrics, { type HeroFigures } from '../HeroMetrics';
import { GlideContext } from '../../hooks/useGlide';

// The figures count up in the browser; here they are simply their final value.
vi.mock('../../lib/prefersReducedMotion', () => ({ prefersReducedMotion: () => true }));

const figures: HeroFigures = {
  netWorth: 559342.51,
  realNetWorth: 480000,
  cashBalance: 64500,
  moneyPutIn: 340450,
  openMarketValue: 494842.51,
  openProfit: 154392.51,
  realOpenProfit: 100000,
  soldProfit: 44900,
  realSoldProfit: 20000,
  dividends: 0,
  totalFees: 121,
  totalGain: 199171.51,
  totalGainPercent: 70.25,
  pricesAvailable: true,
};

/** The two headline figures only: the folded breakdown repeats some of their words. */
const figuresBlock = () => within(document.querySelector<HTMLElement>('.hero__figures')!);

const props = {
  figures,
  period: 'All' as const,
  periodGain: 0,
  periodPercent: 0,
  currency: 'EUR',
  isRealInflationMode: false,
  country: 'Spain',
};

describe('HeroMetrics: one answer to "how am I doing?"', () => {
  it('leads with the total value and says what it is', () => {
    render(<HeroMetrics {...props} />);
    expect(screen.getByText('Total value')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '€559,343' })).toBeInTheDocument();
  });

  it('has no more than one big figure and one gain: the three-card layout is gone', () => {
    render(<HeroMetrics {...props} />);
    expect(screen.queryByText('Open positions gain')).not.toBeInTheDocument();
    expect(screen.queryByText('Total return')).not.toBeInTheDocument();
    expect(screen.queryByText('Net worth')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });

  it('says what it has earned, with the percentage and the period in plain words', () => {
    render(<HeroMetrics {...props} />);
    expect(figuresBlock().getByText('Total profit')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '+€199,172' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '+70.25%' })).toBeInTheDocument();
    expect(figuresBlock().getByText(/since you started/)).toBeInTheDocument();
  });

  it('puts the profit beside the total value, as the second of two figures at the same level', () => {
    render(<HeroMetrics {...props} />);
    const figures = document.querySelectorAll('.hero__figures > .hero__figure');
    expect(figures).toHaveLength(2);
    expect(figures[0]).toHaveTextContent('Total value');
    expect(figures[1]).toHaveTextContent('Total profit');
  });

  it('does not repeat the split of the profit on the figure: the fold-out holds it', () => {
    render(<HeroMetrics {...props} />);
    expect(figuresBlock().queryByText('Still held')).not.toBeInTheDocument();
    expect(figuresBlock().queryByText('Already sold')).not.toBeInTheDocument();
  });

  it('keeps four rows when there is no story, so the baselines of both figures still line up', () => {
    render(<HeroMetrics {...props} />);
    expect(document.querySelector('.hero__figure--profit')!.children).toHaveLength(4);
    expect(document.querySelector('.hero__figure:not(.hero__figure--profit)')!.children).toHaveLength(4);
  });

  it('splits the total into the value of the holdings and cash, which add up to it', () => {
    render(<HeroMetrics {...props} />);
    expect(screen.getByText('Holdings value').nextSibling).toHaveTextContent('€494,843');
    expect(screen.getByText('Cash').nextSibling).toHaveTextContent('€64,500');
    expect(screen.queryByText('Invested')).not.toBeInTheDocument();
  });

  it('says what was put in under the total value, so value and contribution are never confused', () => {
    render(<HeroMetrics {...props} />);
    expect(figuresBlock().getByText('Money you put in: €340,450')).toBeInTheDocument();
    expect(screen.queryByText('What you own today')).not.toBeInTheDocument();
  });

  it('shows no percentage before any money was put in, only the words', () => {
    render(<HeroMetrics {...props} figures={{ ...figures, moneyPutIn: 0, totalGain: 120, totalGainPercent: 0 }} />);
    expect(screen.queryByText(/0\.00%/)).not.toBeInTheDocument();
    expect(figuresBlock().getByText(/since you started/)).toBeInTheDocument();
  });

  it('keeps cents under 1,000 and drops them from 1,000 up', () => {
    render(<HeroMetrics {...props} figures={{ ...figures, totalFees: 121.5, totalGain: 950.4 }} />);
    expect(screen.getByRole('img', { name: '+€950.40' })).toBeInTheDocument();
  });

  it('marks a loss as negative', () => {
    render(<HeroMetrics {...props} figures={{ ...figures, totalGain: -1200, totalGainPercent: -3.5 }} />);
    expect(screen.getByRole('img', { name: '-€1,200' }).closest('.hero__figure--profit')).toHaveClass('is-negative');
    expect(screen.getByRole('img', { name: '-3.50%' })).toBeInTheDocument();
  });
});

describe('HeroMetrics: how this adds up', () => {
  it('starts folded and hidden from the keyboard', () => {
    render(<HeroMetrics {...props} />);
    const toggle = screen.getByRole('button', { name: /how this adds up/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toHaveAttribute('inert');
  });

  it('opens to the parts of the gain, each with its meaning, adding up to the total', () => {
    render(<HeroMetrics {...props} />);
    const toggle = screen.getByRole('button', { name: /how this adds up/i });
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(panel).not.toHaveAttribute('inert');
    const rows = Array.from(panel.querySelectorAll('li')).map((row) => [
      row.querySelector('.hero__part-name')!.firstChild!.textContent,
      row.querySelector('.hero__part-amount')!.textContent,
    ]);
    expect(rows).toEqual([
      ['Still held', '+€154,393'],
      ['From sales', '+€44,900'],
      ['Fees', '-€121.00'],
      ['Total profit', '+€199,172'],
    ]);
    expect(panel).toHaveTextContent('It only becomes yours when you sell');
  });

  it('holds the story of the profit, after the total: out of sight and reach until opened', () => {
    render(<HeroMetrics {...props} story="Apple and Vanguard made €94,000. Nvidia is down €44,000." />);
    const toggle = screen.getByRole('button', { name: /how this adds up/i });
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    const story = screen.getByText('Apple and Vanguard made €94,000. Nvidia is down €44,000.');
    expect(panel).toContainElement(story);
    expect(panel.querySelector('ul')!.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(panel).toHaveAttribute('inert');

    fireEvent.click(toggle);

    expect(panel).not.toHaveAttribute('inert');
  });

  it('asks what is below to glide as it opens and as it folds', () => {
    const glide = vi.fn();
    render(
      <GlideContext.Provider value={{ glide, gliding: false, asked: 0 }}>
        <HeroMetrics {...props} />
      </GlideContext.Provider>
    );
    const toggle = screen.getByRole('button', { name: /how this adds up/i });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(glide).toHaveBeenCalledTimes(2);
  });

  it('shows only the list when there is no story', () => {
    render(<HeroMetrics {...props} />);
    expect(document.querySelector('.hero__story')).toBeNull();
    expect(document.querySelectorAll('.hero__breakdown-inner > *')).toHaveLength(1);
  });

  it('is there under a window too, and still adds up the profit since the start, saying so', () => {
    render(<HeroMetrics {...props} period="YTD" periodGain={117670.76} periodPercent={41.51} />);
    fireEvent.click(screen.getByRole('button', { name: /how this adds up/i }));
    const total = document.querySelector('.hero__part--total')!;
    expect(total).toHaveTextContent('Total profit · since you started');
    expect(total).toHaveTextContent('+€199,172');
  });

  it('says on its total that it is after inflation while that is what it adds up', () => {
    render(<HeroMetrics {...props} isRealInflationMode />);
    expect(document.querySelector('.hero__part--total')).toHaveTextContent('Total profit · since you started, after inflation');
  });
});

describe('HeroMetrics: periods', () => {
  it('shows the gain of the window and names it in words: the dates sit with the picker, above the chart', () => {
    render(<HeroMetrics {...props} period="YTD" periodGain={117670.76} periodPercent={41.51} />);
    expect(screen.getByRole('img', { name: '+€117,671' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '+41.51%' })).toBeInTheDocument();
    expect(screen.getByText(/this year/)).toBeInTheDocument();
    expect(screen.queryByText(/1 Jan/)).not.toBeInTheDocument();
  });

  it('holds no period picker: it belongs to the chart it filters', () => {
    render(<HeroMetrics {...props} />);
    expect(document.querySelector('.hero__controls')).toBeNull();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});

describe('HeroMetrics: inflation', () => {
  it('shows the total in today\'s purchasing power and the nominal one under it', () => {
    render(<HeroMetrics {...props} isRealInflationMode figures={{ ...figures, totalGain: 117670.76, totalGainPercent: 41.51 }} />);
    expect(screen.getByText('Total value, after inflation')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '€480,000' })).toBeInTheDocument();
    expect(screen.getByText('Before inflation: €559,343')).toBeInTheDocument();
    expect(figuresBlock().getByText('Total profit, after inflation')).toBeInTheDocument();
    expect(figuresBlock().getByText(/since you started/)).not.toHaveTextContent('after inflation');
  });

  it('keeps the holdings and cash split, adjusted too', () => {
    render(<HeroMetrics {...props} isRealInflationMode />);
    expect(screen.getByText('Holdings value').nextSibling).toHaveTextContent('€424,649');
    expect(screen.getByText('Cash').nextSibling).toHaveTextContent('€55,351');
  });

  it('leaves a window as it is, with nothing about inflation added', () => {
    render(<HeroMetrics {...props} period="1Y" periodGain={10} periodPercent={1} isRealInflationMode />);
    expect(screen.getByText(/in the past year/)).toBeInTheDocument();
  });
});

describe('HeroMetrics: what it could pay', () => {
  const payout = { amountMinor: 18_624, currency: 'EUR', annualYield: 0.04, help: 'Your total value at 4% a year, split over 12 months.' };

  it('explains the amount from a "?" beside its name', () => {
    render(<HeroMetrics {...props} payout={payout} />);
    const tip = screen.getByRole('img', { name: 'About Could pay each month' });
    expect(tip.closest('dt')).toHaveTextContent('Could pay each month');
    fireEvent.focus(tip);
    expect(screen.getByRole('tooltip')).toHaveTextContent(payout.help);
  });

  it('has no "?" while the amount is on its way', () => {
    render(<HeroMetrics {...props} payout="waiting" />);
    expect(screen.queryByRole('img', { name: 'About Could pay each month', hidden: true })).not.toBeInTheDocument();
  });
});

describe('HeroMetrics: states', () => {
  it('says so when live prices are missing', () => {
    render(<HeroMetrics {...props} figures={{ ...figures, pricesAvailable: false }} />);
    expect(screen.getByText(/live prices are unavailable/i)).toBeInTheDocument();
  });

  it('holds its place while the first answer is on its way', () => {
    render(<HeroMetrics {...props} loading />);
    expect(screen.getByRole('region', { name: 'Your portfolio' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('HeroMetrics: dates still being asked about', () => {
  it('holds the place of their profit without showing a stand-in figure', () => {
    render(<HeroMetrics {...props} period="Custom" periodPending />);
    expect(screen.getByText('in this period')).toBeInTheDocument();
    expect(document.querySelector('.hero__figure--profit .hero__amount')).not.toBeVisible();
  });
});
