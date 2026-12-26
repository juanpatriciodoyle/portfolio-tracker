import { AnimatePresence } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from './i18n/useTranslation';
import TransactionForm from './components/TransactionForm';
import Modal from './components/Modal';
import LoginModal from './components/LoginModal';
import AppHeader from './components/AppHeader';
import Reveal from './components/Reveal';
import { Glides } from './components/Glide';
import InflationSettingsModal from './components/InflationSettingsModal';
import TransactionHistoryTable from './components/TransactionHistoryTable';
import ReportingPeriodBar from './components/ReportingPeriodBar';
import PortfolioChart from './components/PortfolioChart';
import FirstSteps from './components/FirstSteps';
import HomeLoadError from './components/HomeLoadError';
import GoalsStrip, { GoalsStripWaiting } from './components/GoalsStrip';
import HomeSections from './components/HomeSections';
import HeroMetrics from './components/HeroMetrics';
import HoldingsTable from './components/HoldingsTable';
import CashBalancesTable from './components/CashBalancesTable';
import AllocationBreakdown from './components/AllocationBreakdown';
import ProfilePage from './components/profile/ProfilePage';
import { PROFILE_PATH, useHashRoute } from './hooks/useHashRoute';
import { useHomeGoals } from './hooks/useHomeGoals';
import { useFirstRun } from './hooks/useFirstRun';
import { useProfile } from './hooks/useProfile';
import { useArrangement } from './hooks/useArrangement';
import { useSectionOrder } from './hooks/useSectionOrder';
import { clearPortfolioCache, usePortfolio } from './hooks/usePortfolio';
import { filterDataByPeriod, type ReportingPeriod, type DateRange } from './data/sampleChartData';
import { readAuthToken } from './lib/authorizedFetch';
import { endGuestSession } from './lib/guestSession';
import { mayAddPasskey } from './lib/passkeys';
import { clearStoredUser, readStoredUser, writeStoredUser } from './lib/storedUser';
import { forgetUser } from './lib/rememberedUser';
import AddPasskeyButton from './components/AddPasskeyButton';
import SkipLink, { MAIN_CONTENT_ID } from './components/SkipLink';
import type { HomeSection, SignedInUserDto } from './contracts';
import { clearAllDrafts } from './lib/stepDraft';
import { availablePeriods } from './lib/periodAvailability';
import { returnForPeriod } from './lib/returnForPeriod';
import { greetingFor } from './lib/greeting';
import { describePeriodWindow } from './lib/periodWindow';
import { firstSteps, homeView } from './lib/emptyAccount';
import { formatMinor } from './lib/money';
import { cashHeldIn } from './lib/transactionRows';
import { heroInsights } from './lib/heroInsights';
import { arrangementFacts } from './lib/arrangement';
import { forgetArrangement } from './lib/rememberedArrangement';
import { payoutHelp, payoutWorthSaying } from './lib/goalsStrip';
import { defaultOrder } from './lib/sectionOrder';
import { intlLocale } from './i18n/locale';

/** The person signed in. `isAdmin` is only ever true after the administrator signs in with Google: it decides what is shown, the server decides what is allowed. */
type User = SignedInUserDto;

function Session({ onSignedOut }: { onSignedOut: () => void }) {
  const { t, locale } = useTranslation();
  const [user, setUser] = useState<User | null>(readStoredUser);

  const { path, navigate } = useHashRoute();

  const [isLogOpen, setIsLogOpen] = useState(false);
  const [isInflationModalOpen, setIsInflationModalOpen] = useState(false);
  const [isRealInflationMode, setIsRealInflationMode] = useState(false);
  const [tableKey, setTableKey] = useState(0);
  const [hour] = useState(() => new Date().getHours());

  const [period, setPeriod] = useState<ReportingPeriod>('All');
  const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined);

  const { stats, history: historyData, status, fromMemory, refresh, applyCountry } = usePortfolio(user !== null);
  // A brand-new account has nothing to draw: home asks for what the person has instead.
  const view = homeView(status, stats);
  const emptyAccount = view === 'first-transaction';
  const onHome = user !== null && path !== PROFILE_PATH;
  // The home lived in today is read while Home is on screen (so again on coming back from the profile), and when one is saved.
  const [homeSaved, setHomeSaved] = useState(false);
  const homeGoals = useHomeGoals(onHome, `${stats.netWorth}:${homeSaved}`);
  // One reading of the profile: the header's initials, what comes first on this screen and the order given to it.
  const profileApi = useProfile(onHome);
  // A new account is asked for two things in one dialog, one step at a time, from answers alone.
  const firstRun = useFirstRun(emptyAccount);
  const hasHome = (homeSaved || homeGoals.phase !== null) ? true : homeGoals.home === 'ready' ? false : null;
  const steps =
    firstRun.started && (emptyAccount || view === 'portfolio') && (homeSaved || homeGoals.home !== 'loading')
      ? firstSteps({ hasPortfolio: view === 'portfolio', hasHome, monthSkipped: firstRun.monthSkipped })
      : null;
  // A first-run question covers Home.
  const covered = firstRun.started && (steps === null || steps.ask !== null);
  // What comes first for this person: settled once per visit, so nothing moves while they are looking.
  const arrangement = useArrangement({
    userId: user?.id ?? '',
    onScreen: onHome,
    covered,
    facts:
      view === 'portfolio' && homeGoals.ready && profileApi.status !== 'loading'
        ? arrangementFacts({ profile: profileApi.profile, phase: homeGoals.phase, secondSalary: homeGoals.secondSalary, netWorth: stats.netWorth, thisYear: new Date().getFullYear() })
        : null,
    answers: [profileApi.answers, ...homeGoals.answers],
  });
  const monthFirst = arrangement === 'MONTH';
  // The sections under the two figures. A new account's first session shows the month right under them.
  const sections = useSectionOrder({
    userId: user?.id ?? '',
    onScreen: onHome,
    saved: profileApi.homeOrder,
    usual: defaultOrder(monthFirst || firstRun.started),
    save: profileApi.saveOrder,
  });

  const getGreetingName = () => {
    if (!user) return 'Joe';
    if (
      user.email === 'demo@portfolio.local' ||
      user.name === 'Joe' ||
      user.name?.toLowerCase().includes('demo')
    ) {
      return 'Joe';
    }
    if (user.name && !['Passkey User', 'Passkey', 'Privacy User', 'User'].includes(user.name)) {
      return user.name.split(' ')[0];
    }
    if (user.email && !user.email.includes('privacy.local') && !user.email.includes('passkey.local')) {
      const raw = user.email.split('@')[0];
      if (raw.toLowerCase() === 'demo') {
        return 'Joe';
      }
      if (raw.toLowerCase() !== 'user' && raw.toLowerCase() !== 'passkey') {
        return raw.charAt(0).toUpperCase() + raw.slice(1);
      }
    }
    return user.name || 'Joe';
  };

  const handleLogout = () => {
    // The guest's reset needs the token: read it first, then drop it so signing out is instant.
    void endGuestSession(user, readAuthToken());
    localStorage.removeItem('auth_token');
    clearStoredUser();
    // Half-filled forms hold personal answers: they do not outlive the session.
    clearAllDrafts(sessionStorage);
    // The same goes for the last figures shown: nobody's portfolio is left in memory for the next person.
    clearPortfolioCache();
    forgetArrangement();
    onSignedOut();
  };

  const handleTransactionSuccess = () => {
    setIsLogOpen(false);
    refresh();
    setTableKey((prev) => prev + 1);
  };

  // The line is made of real readings only (see `GET /api/portfolio/history`); with fewer than two the chart says it starts today.
  const chartData = historyData.points;

  if (!user) {
    return (
      <LoginModal
        onSuccess={(u) => {
          setUser(u);
          writeStoredUser(u);
        }}
      />
    );
  }

  if (path === PROFILE_PATH) {
    return (
      <ProfilePage
        onBack={() => navigate('/')}
        onSignedOut={handleLogout}
        isAdmin={user.isAdmin === true}
        accountName={getGreetingName()}
        userId={user.id}
        isGuest={user.isGuest === true}
        onAccountDeleted={() => {
          forgetUser();
          navigate('/');
          handleLogout();
        }}
        onLogTransaction={() => {
          navigate('/');
          // With nothing recorded yet, the first run's dialog is the way in: never a second one over it.
          if (!emptyAccount) setIsLogOpen(true);
        }}
        onHomeSaved={() => setHomeSaved(true)}
      />
    );
  }

  // A window is offered only when real readings reach back to its start: one that no longer holds falls back to "All".
  const windows = availablePeriods(historyData.realFrom, new Date());
  const activePeriod: ReportingPeriod = windows.includes(period) ? period : 'All';
  const periodChange = returnForPeriod(chartData, activePeriod, customRange);
  const periodWindow = describePeriodWindow(filterDataByPeriod(chartData, activePeriod, customRange), locale);

  const story = heroInsights({
    positions: stats.positions,
    soldAssets: stats.soldAssets,
    totalProfit: stats.totalProfit,
    pricesAvailable: stats.pricesAvailable,
    history: historyData,
    isRealInflationMode,
    currency: stats.baseCurrency || 'EUR',
    locale: intlLocale(locale),
    t,
    today: new Date(),
  });

  // Active ROI and Profit Euros based on toggle state
  const activeProfitEuros = isRealInflationMode ? stats.realProfitEuros : stats.totalProfit;
  const activeRoiPercent = isRealInflationMode ? stats.realRoiPercent : stats.allTimeRoiPercent;

  const { phase } = homeGoals;
  const monthlyCosts = phase && phase.monthlyFixedCostsMinor > 0 ? formatMinor(phase.monthlyFixedCostsMinor, phase.currency, intlLocale(locale)) : null;
  // The passkey offer waits for the first answer, and until nothing is being asked.
  const passkeyWaits = view === 'loading' || covered;

  // The amount the portfolio could pay sits under the profit when it comes first.
  const salary = homeGoals.secondSalary;
  const paysFirst = arrangement === 'PAYS';
  const amountAbove = paysFirst && payoutWorthSaying(salary);
  const payout = amountAbove
    ? { amountMinor: salary.secondSalaryMinor, currency: salary.currency, annualYield: salary.annualYield, help: payoutHelp(salary, t, intlLocale(locale)) }
    : paysFirst && salary === null && homeGoals.answers[1] === 0
      ? ('waiting' as const)
      : null;
  const goals = <GoalsStrip goals={homeGoals} onOpenProfile={() => navigate(PROFILE_PATH)} first={paysFirst ? 'pays' : 'keep'} amountAbove={amountAbove} />;

  // Its place is held while it is read when it sits above the chart, so the chart does not jump when it arrives.
  const monthAboveChart = sections.order.indexOf('MONTH') < sections.order.indexOf('CHART');
  const monthShown = firstRun.started
    ? steps !== null && steps.done.month && steps.ask === null && homeGoals.ready && homeGoals.phase !== null
    : homeGoals.ready || (monthAboveChart && homeGoals.answers.includes(0));

  /** What each section holds; null when there is nothing to show in it. */
  const section: Record<HomeSection, { name: string; content: ReactNode } | null> = {
    MONTH: monthShown ? { name: t('goals.section'), content: homeGoals.ready ? goals : <GoalsStripWaiting short={monthFirst} /> } : null,
    CHART: {
      name: t('chart.title'),
      // The value over time, with the period picker in its header row
      content: (
        <PortfolioChart
          data={chartData}
          period={activePeriod}
          customRange={customRange}
          currency={stats.baseCurrency || 'EUR'}
          // Said for every period, "All" too: a line that came and went would move the chart under it.
          periodNote={chartData.length > 1 ? periodWindow : undefined}
          periodBar={
            <ReportingPeriodBar
              activePeriod={activePeriod}
              available={windows}
              realFrom={historyData.realFrom}
              onPeriodChange={(p, range) => {
                setPeriod(p);
                if (range) setCustomRange(range);
              }}
              customRange={customRange}
            />
          }
        />
      ),
    },
    HOLDINGS: {
      name: t('holdings.title'),
      content: (
        <HoldingsTable
          positions={stats.positions}
          soldAssets={stats.soldAssets}
          netWorth={stats.netWorth}
          currency={stats.baseCurrency || 'EUR'}
          isRealInflationMode={isRealInflationMode}
        />
      ),
    },
    CASH: {
      name: t('sections.cashAndAllocation'),
      content: (
        <div className="home-split">
          {/* Compact cash row */}
          <CashBalancesTable
            cashBalances={stats.cashBalances}
            cashBalance={stats.cashBalance}
            reportingCurrency={stats.baseCurrency || 'EUR'}
            netWorth={stats.netWorth}
            inflationRatePercent={stats.annualInflationRate}
            country={stats.country}
          />

          {/* Portfolio Allocation Breakdown (Donut Chart & Interactive Legend). One column wide, it is under Cash and
              travels when Cash opens its currencies. */}
          <Glides>
            <Reveal>
              <AllocationBreakdown
                breakdowns={stats.breakdowns}
                positions={stats.positions}
                cashBalance={stats.cashBalance}
                netWorth={stats.netWorth}
                currency={stats.baseCurrency || 'EUR'}
              />
            </Reveal>
          </Glides>
        </div>
      ),
    },
    HISTORY: {
      name: t('history.title'),
      content: <TransactionHistoryTable key={tableKey} userId={user?.id} cashBalances={stats.cashBalances} onChanged={refresh} />,
    },
  };

  return (
    <div className="app-shell">
      <SkipLink />
      <AppHeader
        isRealInflationMode={isRealInflationMode}
        onToggleInflation={() => setIsRealInflationMode((on) => !on)}
        country={stats.country}
        onOpenCountry={() => setIsInflationModalOpen(true)}
        onLogTransaction={() => setIsLogOpen(true)}
        onOpenProfile={() => navigate(PROFILE_PATH)}
        onSignOut={handleLogout}
        fullName={profileApi.profile?.fullName}
        isGuest={user?.isGuest === true}
        quiet={emptyAccount}
        waiting={view === 'loading'}
        passkeyAction={
          mayAddPasskey(user) && !passkeyWaits ? (
            <AddPasskeyButton
              label={user.email ?? user.name}
              hasPasskey={user.hasPasskey}
              onAdded={() => {
                const next = { ...user, hasPasskey: true };
                setUser(next);
                writeStoredUser(next);
              }}
            />
          ) : undefined
        }
      />

      <main className="home" id={MAIN_CONTENT_ID} tabIndex={-1}>
        <div className="home__inner">
          <div className="home__lead">
          <h1 className="home__greeting">
            {greetingFor(hour, t)}, {getGreetingName()}
          </h1>

          {view === 'failed' && <HomeLoadError onRetry={refresh} />}

          {/* What you have and what it has earned: one place; the period that changes it sits above the chart */}
          {(view === 'loading' || view === 'portfolio') && (
          <HeroMetrics
            figures={{
              netWorth: stats.netWorth,
              realNetWorth: stats.realNetWorth,
              cashBalance: stats.cashBalance,
              moneyPutIn: stats.moneyPutIn,
              openMarketValue: stats.openMarketValue,
              openProfit: stats.openProfit,
              realOpenProfit: stats.realOpenProfit,
              soldProfit: stats.soldProfit,
              realSoldProfit: stats.realSoldProfit,
              dividends: stats.dividends,
              totalFees: stats.totalFees ?? 0,
              totalGain: activeProfitEuros,
              totalGainPercent: activeRoiPercent,
              pricesAvailable: stats.pricesAvailable,
            }}
            period={activePeriod}
            periodGain={periodChange.gain}
            periodPercent={periodChange.percent}
            currency={stats.baseCurrency || 'EUR'}
            isRealInflationMode={isRealInflationMode}
            country={stats.country}
            loading={view === 'loading'}
            settled={fromMemory}
            story={story}
            payout={payout}
          />
          )}

          {firstRun.started && (
            <Glides>
              <FirstSteps
                view={steps}
                currency={stats.baseCurrency || 'EUR'}
                monthlyCosts={monthlyCosts}
                accountName={getGreetingName()}
                isAdmin={user.isAdmin === true}
                onFiguresChanged={handleTransactionSuccess}
                onHomeSaved={() => setHomeSaved(true)}
                onSkipMonth={firstRun.skipMonth}
                onRestoreMonth={firstRun.restoreMonth}
                onOpenProfile={() => navigate(PROFILE_PATH)}
                onSignOut={handleLogout}
              />
            </Glides>
          )}
          </div>

          {view === 'portfolio' && (
            <HomeSections
              order={sections.order.filter((key) => section[key] !== null)}
              section={(key) => section[key] as { name: string; content: ReactNode }}
              movable={profileApi.status === 'ready' && !covered}
              onReorder={sections.reorder}
              onDrop={sections.drop}
              onMove={sections.apply}
            />
          )}
          {sections.failed && (
            <p className="home__toast" role="alert">
              {t('sections.notSaved')}
            </p>
          )}
        </div>
      </main>

      {/* Centered dialog for logging a transaction */}
      <AnimatePresence>
        {isLogOpen && (
          <Modal key="log" label={t('header.logTransaction')} steady onClose={() => setIsLogOpen(false)}>
            <TransactionForm
              onSuccess={handleTransactionSuccess}
              positions={stats.positions}
              currency={stats.baseCurrency || 'EUR'}
              cashAvailable={cashHeldIn(stats.cashBalances, stats.baseCurrency || 'EUR')}
            />
          </Modal>
        )}
      </AnimatePresence>

      {/* Inflation Settings Modal */}
      <AnimatePresence>
        {isInflationModalOpen && (
          <InflationSettingsModal
            key="inflation"
            currentCountry={stats.country}
            currentRate={stats.annualInflationRate}
            rateTyped={stats.inflationRateTyped}
            published={stats.publishedInflation}
            onClose={() => setIsInflationModalOpen(false)}
            onUpdate={applyCountry}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** One signed-in session at a time: signing out starts again from nothing, so the next person meets only what is theirs. */
export default function App() {
  const [session, setSession] = useState(0);
  return <Session key={session} onSignedOut={() => setSession((previous) => previous + 1)} />;
}