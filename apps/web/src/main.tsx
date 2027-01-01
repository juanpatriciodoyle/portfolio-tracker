import './zodSetup.ts'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
// The one typeface (`--font-sans`), served by the app itself
import '@fontsource-variable/jost'
import './index.css'
import App from './App.tsx'
import { LocaleProvider } from './i18n/LocaleProvider.tsx'
import MotionRoot from './components/MotionRoot.tsx'

import { GOOGLE_CLIENT_ID, isGoogleSignInConfigured } from './lib/googleConfig.ts'
import Root from './components/Root.tsx'

// Only the app loads Google's sign-in: the privacy, terms and 404 pages are shown without it.
const app = isGoogleSignInConfigured() ? (
  <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
    <App />
  </GoogleOAuthProvider>
) : (
  <App />
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider>
      <MotionRoot>
        <Root app={app} />
      </MotionRoot>
    </LocaleProvider>
  </StrictMode>,
)
