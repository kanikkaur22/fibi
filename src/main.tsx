import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import './styles.css'
import { App } from './App'
import { ONLINE } from './online/config'
import { keepUpToDate } from './update'

// Real accounts load only when they're set up, so the demo stays small and works offline.
const Online = lazy(() => import('./online/OnlineApp'))

createRoot(document.getElementById('root')!).render(<StrictMode>{ONLINE ? <Suspense><Online /></Suspense> : <App />}</StrictMode>)

// Only the website. The iPhone app carries its own copy.
if (import.meta.env.PROD && location.protocol === 'https:') keepUpToDate()
