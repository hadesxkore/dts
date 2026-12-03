import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { endSessionIfBrowserWasClosed, startSessionHeartbeat } from './lib/sessionGuard'

// Log out automatically if the browser was closed without logging out,
// before the app reads the stored login.
endSessionIfBrowserWasClosed().finally(() => {
  startSessionHeartbeat()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
