import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Konva from 'konva'
import './styles/tokens.css'
import App from './App'
import './styles/base.css'
import './styles/editor-chrome.css'
import './styles/ui-foundation.css'
import './ui/ui-primitives.css'

// A SCADA editor favors stable interaction cost over retina-level canvas
// backing stores. This prevents every full-size layer from scaling its pixel
// workload by devicePixelRatio² on high-DPI desktops.
Konva.pixelRatio = 1
Konva.hitOnDragEnabled = false

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element was not found')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
