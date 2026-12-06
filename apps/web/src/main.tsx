import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import App from './app/App.tsx'

// Pick once per page load so chat updates and CV transitions keep their palette.
const palettes = ['green', 'purple', 'cyan', 'amber']
try {
  const previous = sessionStorage.getItem('portfolio-palette')
  const alternatives = palettes.filter(palette => palette !== previous)
  const palette = previous ? alternatives[Math.floor(Math.random() * alternatives.length)] : 'green'
  document.documentElement.dataset.palette = palette
  sessionStorage.setItem('portfolio-palette', palette)
} catch {
  // The default CSS palette also works when browser storage is disabled.
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
