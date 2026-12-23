import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthProvider'
import ErrorBoundary from './components/ErrorBoundary'
import './styles.css'
import './components/dashboard.css'
import './components/clients.css'
import './components/users.css'
import './pages/approvals.css'
import './pages/worklogs.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <HashRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </HashRouter>
    </ErrorBoundary>
  </React.StrictMode>
)
