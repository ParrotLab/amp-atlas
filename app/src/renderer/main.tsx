import './styles/tokens.css'
import './styles/fonts.css'
import './styles/typography.css'
import './styles/components.css'
import './styles/global.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import CouldNotOpen from './components/CouldNotOpen'
import { ToastProvider } from './components/Toast'
import { getSystems } from './utils/systemStore'

const render = () => ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CouldNotOpen>
      <ToastProvider>
        <App />
      </ToastProvider>
    </CouldNotOpen>
  </React.StrictMode>
)

// Systems added before Atlas limited which folders it can open keep working. This only has an
// effect the first time, and the first page needs it done before it reads any files.
const adoptFolders = async () => { await window.api.system.adoptFolders(getSystems().map(s => s.folderPath).filter(Boolean)) }
void adoptFolders().catch((error: unknown) => console.error(error)).then(render)
