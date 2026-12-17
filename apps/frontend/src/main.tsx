import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'material-symbols/outlined.css'
import './index.css'
import App from './App.tsx'
import { STORAGE_MODE } from './data/config'
import { getVault } from './data/store'
import { initNativeShell } from './mobile/nativeShell'

if (STORAGE_MODE === 'local') {
  // Open (and migrate) the on-device database while React does its first paint,
  // so the first screen is not waiting on SQLite.
  void getVault().catch((error) => {
    console.error('[gonote] local vault failed to open:', error)
  })
}

void initNativeShell()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
