import './zodSetup.ts'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import './index.css'
import App from './App.tsx'
import { LocaleProvider } from './i18n/LocaleProvider.tsx'
import MotionRoot from './components/MotionRoot.tsx'

import { GOOGLE_CLIENT_ID, isGoogleSignInConfigured } from './lib/googleConfig.ts'
import PrivacyPage from './components/PrivacyPage.tsx'
import { isPrivacyPath } from './lib/privacyPath.ts'

// The privacy page stands alone: it asks nobody to sign in and loads nothing of Google's sign-in.
const privacy = isPrivacyPath(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider>
      <MotionRoot>
        {privacy ? (
          <PrivacyPage />
        ) : isGoogleSignInConfigured() ? (
          <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <App />
          </GoogleOAuthProvider>
        ) : (
          <App />
        )}
      </MotionRoot>
    </LocaleProvider>
  </StrictMode>,
)
