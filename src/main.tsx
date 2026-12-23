import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Aplica o tema (claro/escuro) e acompanha as mudanças do sistema
import '@/components/tema'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
