import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthProvider'
import ErrorBoundary from './components/ErrorBoundary'
import './styles.css'
import './dark-theme-overrides.css'

let initialTheme = 'dark'
try {
  initialTheme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark'
} catch (error) {
  console.warn('Unable to read the saved color theme:', error)
}
document.documentElement.classList.toggle('dark', initialTheme === 'dark')
document.documentElement.dataset.theme = initialTheme
document.documentElement.style.colorScheme = initialTheme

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
