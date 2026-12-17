import React, { useState, useContext } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import auth from '../utils/auth'
import { resolveUrl } from '../utils/api'
import { AuthContext } from '../context/AuthProvider'
import './auth.css'

function validateEmail(e){
  return /\S+@\S+\.\S+/.test(e)
}

export default function Register(){
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [ssoLoading, setSsoLoading] = useState('')
  const navigate = useNavigate()
  const { login } = useContext(AuthContext)

  function validate(){
    const fe = {}
    if(!name || name.length < 2) fe.name = 'Name must be at least 2 characters'
    if(!validateEmail(email)) fe.email = 'Invalid email address'
    if(!password || password.length < 8) fe.password = 'Password must be at least 8 characters'
    setFieldErrors(fe)
    return Object.keys(fe).length === 0
  }

  async function handleSSORegister(provider) {
    setError(null)
    setSsoLoading(provider)
    try {
      const res = await fetch(resolveUrl(`/api/auth/sso/${provider}/url`))
      const ct = res.headers.get('content-type') || ''
      let data = null
      if (ct.includes('application/json')) {
        data = await res.json()
      } else {
        const text = await res.text()
        if (text) throw new Error(text)
      }

      if (res.ok && data?.configured && data?.url) {
        window.location.href = data.url
        return
      }

      // If live OAuth keys are not configured in server/.env yet, use Sandbox SSO for testing
      const mockRes = await fetch(resolveUrl('/api/auth/sso/mock'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, email: email || undefined, name: name || undefined })
      })
      const mockCt = mockRes.headers.get('content-type') || ''
      let mockData = null
      if (mockCt.includes('application/json')) {
        mockData = await mockRes.json()
      } else {
        const mockText = await mockRes.text()
        if (mockText) {
          const clean = mockText.includes('Not allowed by CORS')
            ? 'Request blocked by CORS policy. Please check server CORS settings.'
            : (mockText.trim().startsWith('<') ? `Server error (${mockRes.status})` : mockText)
          throw new Error(clean)
        }
      }

      if (!mockRes.ok) throw new Error(mockData?.error || mockData?.message || 'SSO registration failed')

      auth.setAuth({ token: mockData.token, refresh: mockData.refreshToken })
      await login(mockData.token, mockData.refreshToken)
      navigate('/')
    } catch (err) {
      setError(err.message || 'SSO sign up failed')
    } finally {
      setSsoLoading('')
    }
  }

  async function submit(e){
    e.preventDefault()
    setError(null)
    if(!validate()) return
    setLoading(true)
    try{
      const res = await fetch(resolveUrl('/api/auth/register'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name,email,password})})
      const ct = res.headers.get('content-type') || ''
      let data = null
      if(ct.includes('application/json')){
        data = await res.json()
      } else {
        const text = await res.text()
        if(text) {
          const clean = text.includes('Not allowed by CORS')
            ? 'Request blocked by CORS policy. Please check server CORS settings.'
            : (text.trim().startsWith('<') ? `Server error (${res.status})` : text)
          throw new Error(clean)
        }
      }
      if(!res.ok) throw new Error(data?.error || data?.message || 'Registration failed')
      navigate('/login')
    }catch(err){ setError(err.message) } finally { setLoading(false) }
  }

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div style={{ marginBottom: 18 }}>
          <span className="tech-badge">
            <span className="status-beacon pulsing"></span> NEW_OPERATOR // ENROLLMENT
          </span>
        </div>
        <h2>Create Account</h2>
        <p className="auth-subtitle">Initialize your agency operator workspace, client nodes & permissions.</p>

        {error && <div className="auth-error-alert">{error}</div>}

        <div className="sso-section">
          <button
            type="button"
            className="sso-btn google-sso"
            onClick={() => handleSSORegister('google')}
            disabled={loading || Boolean(ssoLoading)}
          >
            <span>🌐</span>
            <span>{ssoLoading === 'google' ? 'Connecting to Google...' : 'Sign up with Google'}</span>
          </button>

          <button
            type="button"
            className="sso-btn github-sso"
            onClick={() => handleSSORegister('github')}
            disabled={loading || Boolean(ssoLoading)}
          >
            <span>🐙</span>
            <span>{ssoLoading === 'github' ? 'Connecting to GitHub...' : 'Sign up with GitHub'}</span>
          </button>
        </div>

        <div className="sso-divider">
          <span>or sign up with email</span>
        </div>

        <form onSubmit={submit} className="auth-form" noValidate>
          <div className="auth-field-group">
            <label htmlFor="name">Full Name</label>
            <input
              id="name"
              type="text"
              placeholder="John Doe"
              value={name}
              onChange={e=>setName(e.target.value)}
              disabled={loading || Boolean(ssoLoading)}
            />
            {fieldErrors.name && <div className="auth-error-message">⚠️ {fieldErrors.name}</div>}
          </div>

          <div className="auth-field-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={e=>setEmail(e.target.value)}
              disabled={loading || Boolean(ssoLoading)}
            />
            {fieldErrors.email && <div className="auth-error-message">⚠️ {fieldErrors.email}</div>}
          </div>

          <div className="auth-field-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Min. 8 characters"
              value={password}
              onChange={e=>setPassword(e.target.value)}
              disabled={loading || Boolean(ssoLoading)}
            />
            {fieldErrors.password && <div className="auth-error-message">⚠️ {fieldErrors.password}</div>}
          </div>

          <button className="auth-btn-primary" type="submit" disabled={loading || Boolean(ssoLoading)}>
            {loading ? 'Registering...' : 'Register'}
          </button>
        </form>

        <div className="auth-footer-text">
          Already have an account? <Link to="/login">Sign in here</Link>
        </div>
      </div>
    </div>
  )
}
