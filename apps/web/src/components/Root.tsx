import { lazy, Suspense, type ReactNode } from 'react';
import { useHashRoute } from '../hooks/useHashRoute';
import { useTranslation } from '../i18n/useTranslation';
import { pageAt } from '../lib/privacyPath';
import DownloadBoundary from './DownloadBoundary';

/** Pages that stand alone, downloaded only when opened. */
const PAGES = {
  privacy: lazy(() => import('./PrivacyPage')),
  terms: lazy(() => import('./TermsPage')),
  notFound: lazy(() => import('./NotFoundPage')),
};

/** The app, or the page its address asks for instead. Those ask nobody to sign in. */
export default function Root({ app }: { app: ReactNode }) {
  const { t } = useTranslation();
  const { path } = useHashRoute();
  const page = pageAt(window.location.pathname, path);
  if (page === 'app') return app;

  const Page = PAGES[page];
  return (
    <DownloadBoundary
      fallback={
        <button type="button" className="btn-secondary-cancel" onClick={() => window.location.reload()}>
          {t('common.tryAgain')}
        </button>
      }
    >
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    </DownloadBoundary>
  );
}
