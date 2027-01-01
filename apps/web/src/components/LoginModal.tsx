import { lazy, Suspense, useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useAppConfig } from '../hooks/useAppConfig';
import { useHumanCheck } from '../hooks/useHumanCheck';
import { useLoginBackground } from '../hooks/useLoginBackground';
import { useSignIn } from '../hooks/useSignIn';
import { isGoogleSignInConfigured } from '../lib/googleConfig';
import { browserSupportsWebAuthn } from '../lib/passkeys';
import { PRIVACY_PATH } from '../lib/privacyPath';
import LanguageSelector from '../i18n/LanguageSelector';
import { useTranslation } from '../i18n/useTranslation';
import type { SignedInUserDto } from '../contracts';
import DownloadBoundary from './DownloadBoundary';
import GoogleSignIn from './GoogleSignIn';
import HumanCheck from './HumanCheck';
import type { SeaScreen } from './login/sea/SeaGame';
import Switch from './Switch';
import { staggerStyle } from '../lib/stagger';
import './login/login.css';

/** Decoration: it arrives after the way in is on screen, and a signed-in visit never downloads it. */
const LoginBackdrop = lazy(() => import('./login/LoginBackdrop'));
/** The background on trial: nothing of it is fetched until it is switched on. */
const SeaBackdrop = lazy(() => import('./login/sea/SeaBackdrop'));

interface LoginModalProps {
  onSuccess: (user: SignedInUserDto) => void;
}

/**
 * The way in. Google is the front door: it creates the account and confirms who the person is. A passkey (Touch ID,
 * Face ID) is added afterwards, from the account, and signs in on its own, with no email to type. The demo is a private
 * copy for anyone who only wants to look.
 */
export default function LoginModal({ onSuccess }: LoginModalProps) {
  const { t } = useTranslation();
  const { pending: isLoading, error, notice, setError, withGoogleToken, withPasskey, asGuest } = useSignIn(onSuccess);
  const { background, toggle: toggleBackground } = useLoginBackground();
  const Sea = background === 'sea' ? SeaBackdrop : null;
  // The scene on trial lifts the words and the card to invite, and takes the whole window to be played.
  const [screen, setScreen] = useState<SeaScreen>('rest');
  const playing = Sea !== null && screen === 'playing';
  const { demoEnabled, captchaSiteKey } = useAppConfig();
  const googleOffered = isGoogleSignInConfigured();
  // The check guards only Google sign-in, and runs after Google's popup has answered: nothing is drawn up front.
  const { siteKey: checkSiteKey, attach: attachCheck, solve: solveCheck, reset: resetCheck } = useHumanCheck(googleOffered ? (captchaSiteKey ?? null) : null);

  /** The answer works once: whatever came of the attempt, start the check over. */
  const googleWithCheck = async (accessToken: string) => {
    try {
      await withGoogleToken(accessToken, solveCheck);
    } finally {
      resetCheck();
    }
  };

  return (
    <div className={['login', Sea && 'login--sea', Sea && screen === 'invited' && 'is-invited', playing && 'is-playing'].filter(Boolean).join(' ')}>
      {!Sea && (
        <DownloadBoundary fallback={null}>
          <Suspense fallback={null}>
            <LoginBackdrop />
          </Suspense>
        </DownloadBoundary>
      )}
      <div className="login__language" inert={playing}>
        <Switch checked={background === 'sea'} label={t('login.newBackground')} onChange={toggleBackground} />
        <LanguageSelector />
      </div>

      <main className="login__content" inert={playing}>
        <div className="hero__enter" style={staggerStyle(0)}>
          <p className="login__brand">Portfolio Tracker</p>
          <h1 className="login__headline">{t('login.tagline')}</h1>
          <p className="login__subtitle">{t('login.subtitle')}</p>
        </div>

        <div className="login__card surface-lit hero__enter" style={staggerStyle(2)}>
          {notice && !error && (
            <div role="status" className="login__message">
              {notice}
            </div>
          )}

          {error && (
            <div role="alert" className="login__message login__message--error">
              {error}
            </div>
          )}

          {checkSiteKey !== null && <HumanCheck ref={attachCheck} siteKey={checkSiteKey} />}

          <div className="login__ways">
            {/* Sign in with Google: only where the deployment has a Google client id */}
            {googleOffered && (
              <GoogleSignIn onToken={(accessToken) => void googleWithCheck(accessToken)} onError={() => setError(t('login.googleCancelled'))}>
                {(signIn) => (
                  <button
                    type="button"
                    className="login__button login__button--primary"
                    onClick={() => {
                      if (isLoading) return;
                      setError(null);
                      signIn();
                    }}
                    disabled={isLoading}
                    aria-busy={isLoading}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 10.8 0 12.5s.7 2.8 1.9 5.2l3.7-2.9z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16C3.7 19.7 7.5 23 12 23z"
                      />
                    </svg>
                    {t('login.google')}
                  </button>
                )}
              </GoogleSignIn>
            )}

            {/* Sign in with a passkey already saved on this device: it needs no email, and is added from the account once signed in */}
            {browserSupportsWebAuthn() && (
              <button type="button" className="login__button" onClick={() => void withPasskey()} disabled={isLoading} aria-busy={isLoading}>
                <KeyRound size={18} className="login__key" aria-hidden="true" />
                {t('login.passkey')}
              </button>
            )}

          </div>

          {/* The demo account, only when the server has one. Until it says, the place is held, blank, so nothing moves when it does. */}
          {demoEnabled !== false && (
            <div className={demoEnabled ? 'login__demo' : 'login__demo login__demo--held'} aria-hidden={demoEnabled ? undefined : true}>
              <p className="login__blurb" data-held={demoEnabled ? undefined : t('login.demoBlurb')}>
                {demoEnabled && t('login.demoBlurb')}
              </p>
              <button
                type="button"
                className="login__button login__button--quiet"
                onClick={() => void asGuest()}
                disabled={isLoading || !demoEnabled}
                aria-busy={isLoading}
              >
                {demoEnabled && t('login.demoButton')}
              </button>
            </div>
          )}

          <p className="login__security">
            <ShieldCheck size={14} aria-hidden="true" /> {t('login.security')}
          </p>
          <a className="login__privacy" href={PRIVACY_PATH}>
            {t('privacy.link')}
          </a>
        </div>
      </main>

      {/* After the way in, so that Tab reaches the sign-in first. */}
      {Sea && (
        <DownloadBoundary fallback={null}>
          <Suspense fallback={null}>
            <Sea onScreen={setScreen} />
          </Suspense>
        </DownloadBoundary>
      )}
    </div>
  );
}
