import React, { useEffect, useState, useContext } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import auth from '../utils/auth'
import { AuthContext } from '../context/AuthProvider'
import './auth.css'

export default function SSOCallback() {
  const [searchParams] = useSearchParams()
  const [error, setError] = useState(null)
  const navigate = useNavigate()
  const { login } = useContext(AuthContext)

  useEffect(() => {
    async function processSSO() {
      const token = searchParams.get('token')
      const refreshToken = searchParams.get('refreshToken')
      const err = searchParams.get('error')

      if (err) {
        setError(err)
        return
      }

      if (token && refreshToken) {
        try {
          auth.setAuth({ token, refresh: refreshToken })
          await login(token, refreshToken)
          navigate('/')
        } catch (e) {
          console.error('SSO login error:', e)
          setError('Failed to initialize session from SSO tokens')
        }
      } else {
        setError('Invalid SSO callback response: missing tokens')
      }
    }

    processSSO()
  }, [searchParams, login, navigate])

  return (
    <div className="auth-page-container">
      <div className="auth-card" style={{ textAlign: 'center', padding: '40px 20px' }}>
        {error ? (
          <div>
            <div className="auth-error-alert" style={{ marginBottom: '20px' }}>
              ⚠️ {error}
            </div>
            <button className="auth-btn-primary" onClick={() => navigate('/login')}>
              Return to Sign In
            </button>
          </div>
        ) : (
          <div>
            <h3 style={{ margin: '0 0 10px', fontSize: '20px' }}>Authenticating with SSO...</h3>
            <p className="auth-subtitle">Finalizing your secure Single Sign-On session...</p>
          </div>
        )}
      </div>
    </div>
  )
}
