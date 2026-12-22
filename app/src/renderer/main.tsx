import './styles/tokens.css'
import './styles/fonts.css'
import './styles/typography.css'
import './styles/components.css'
import './styles/global.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { ToastProvider } from './components/Toast'
import { applyNewLook } from './utils/newLook'
import { getSystems } from './utils/systemStore'

applyNewLook()

const render = () => ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </React.StrictMode>
)

// Systems added before Atlas limited which folders it can open keep working. This only has an
// effect the first time, and the first page needs it done before it reads any files.
void window.api.system.adoptFolders(getSystems().map(s => s.folderPath).filter(Boolean)).finally(render)
