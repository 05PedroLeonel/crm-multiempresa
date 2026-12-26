import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { EDICAO } from './data/edicao'

document.documentElement.dataset.edicao = EDICAO // cada CRM com as cores da empresa dele (index.css)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
