import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { api, init } from './api'
import App from './ui/App'
import { StoreProvider } from './ui/store'
import { ThemeProvider } from './ui/theme'
import { Toaster } from './ui/feedback'
import '@fontsource-variable/inter'
import './ui/styles.css'

const root = createRoot(document.getElementById('root')!)

/** Shown instead of the app when the records can't be opened (a damaged or locked database). */
function StartupError({ error }: { error: unknown }) {
  return (
    <div className="startup-error" role="alert">
      <h1>Optic Hub couldn't open its records</h1>
      <p>{error instanceof Error ? error.message : String(error)}</p>
      <p className="muted">Close every Optic Hub window and open it again. If this keeps happening, restore a backup from the backups folder.</p>
      <button className="btn primary" onClick={() => location.reload()}>Try again</button>
    </div>
  )
}

async function start() {
  document.documentElement.dataset.platform = api.system.isDesktop() ? 'desktop' : 'web'
  try {
    await init()
    root.render(
      <StrictMode>
        <HashRouter>
          <StoreProvider>
            <ThemeProvider>
              <App />
              <Toaster />
            </ThemeProvider>
          </StoreProvider>
        </HashRouter>
      </StrictMode>,
    )
  } catch (error) {
    console.error(error)
    root.render(<StartupError error={error} />)
  } finally {
    // Show the desktop window once the first screen has been drawn, so it never flashes blank.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById('splash')?.remove()
      void api.system.showWindow()
    }))
  }
}

void start()
