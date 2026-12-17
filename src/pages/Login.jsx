import React, { useState, useContext } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import auth from '../utils/auth'
import { resolveUrl } from '../utils/api'
import { AuthContext } from '../context/AuthProvider'
import './auth.css'

function validateEmail(e){
  return /\S+@\S+\.\S+/.test(e)
}

export default function Login(){
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otpRequired, setOtpRequired] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpInfo, setOtpInfo] = useState('')
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [ssoLoading, setSsoLoading] = useState('')
  const navigate = useNavigate()
  const { login } = useContext(AuthContext)

  function validate(){
    const fe = {}
    if(!validateEmail(email)) fe.email = 'Invalid email address'
    if(!password) fe.password = 'Enter your password'
    setFieldErrors(fe)
    return Object.keys(fe).length === 0
  }

  async function handleSSOLogin(provider) {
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
        body: JSON.stringify({ provider, email: email || undefined })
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

      if (!mockRes.ok) throw new Error(mockData?.error || mockData?.message || 'SSO authentication failed')

      auth.setAuth({ token: mockData.token, refresh: mockData.refreshToken })
      await login(mockData.token, mockData.refreshToken)
      navigate('/')
    } catch (err) {
      setError(err.message || 'SSO sign in failed')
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
      const deviceFingerprint = window.aceDesktop?.deviceFingerprint || 'desktop-app'
      const deviceLabel = window.aceDesktop?.deviceLabel || 'Ace OS Desktop'
      const res = await fetch(resolveUrl('/api/auth/login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,deviceFingerprint})})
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
      if(!res.ok) throw new Error(data?.error || data?.message || 'Login failed')
      if(data?.requiresDeviceOtp){
        setOtpRequired(true)
        setOtpInfo(data.devOtp ? `${data.message} (Dev OTP: ${data.devOtp})` : data.message)
        return
      }
      // persist tokens and notify AuthProvider
      auth.setAuth({ token: data.token, refresh: data.refreshToken, user: data.user })
      try{ await login(data.token, data.refreshToken, data.user) }catch(e){}
      navigate('/')
    }catch(err){ setError(err.message) } finally { setLoading(false) }
  }

  async function submitOtp(e){
    e.preventDefault()
    setError(null)
    if(!otpCode.trim()) return setError('Enter the 6-digit verification code')
    setLoading(true)
    try{
      const deviceFingerprint = window.aceDesktop?.deviceFingerprint || 'desktop-app'
      const deviceLabel = window.aceDesktop?.deviceLabel || 'Ace OS Desktop'
      const verifyRes = await fetch(resolveUrl('/api/auth/verify-device-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email, code: otpCode.trim(), deviceFingerprint, deviceLabel })
      })
      const verifyData = await verifyRes.json()
      if(!verifyRes.ok) throw new Error(verifyData?.error || verifyData?.message || 'OTP verification failed')
      auth.setAuth({ token: verifyData.token, refresh: verifyData.refreshToken, user: verifyData.user })
      try{ await login(verifyData.token, verifyData.refreshToken, verifyData.user) }catch(e){}
      navigate('/')
    }catch(err){ setError(err.message) } finally { setLoading(false) }
  }

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div style={{ marginBottom: 18 }}>
          <span className="tech-badge">
            <span className="status-beacon pulsing"></span> SYS_ACTIVE // AUTH_v2.4
          </span>
        </div>
        <h2>Welcome Back</h2>
        <p className="auth-subtitle">Authenticate clearance to manage client workflows, telemetry, and operations.</p>
        
        {error && <div className="auth-error-alert">{error}</div>}
        {otpInfo && (
          <div style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '10px 12px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
            {otpInfo}
          </div>
        )}

        <div className="sso-section">
          <button
            type="button"
            className="sso-btn google-sso"
            onClick={() => handleSSOLogin('google')}
            disabled={loading || Boolean(ssoLoading)}
          >
            <span>🌐</span>
            <span>{ssoLoading === 'google' ? 'Connecting to Google...' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            className="sso-btn github-sso"
            onClick={() => handleSSOLogin('github')}
            disabled={loading || Boolean(ssoLoading)}
          >
            <span>🐙</span>
            <span>{ssoLoading === 'github' ? 'Connecting to GitHub...' : 'Continue with GitHub'}</span>
          </button>
        </div>

        <div className="sso-divider">
          <span>or sign in with email</span>
        </div>

        {otpRequired ? (
          <form onSubmit={submitOtp} className="auth-form" noValidate>
            <div className="auth-field-group">
              <label htmlFor="otp">6-Digit Device Verification Code</label>
              <input
                id="otp"
                type="text"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={e=>setOtpCode(e.target.value)}
                disabled={loading}
              />
            </div>
            <button className="auth-btn-primary" type="submit" disabled={loading}>
              {loading ? 'Verifying...' : 'Verify Device & Sign In'}
            </button>
            <button
              type="button"
              onClick={() => { setOtpRequired(false); setOtpCode(''); setOtpInfo(''); setError(null) }}
              style={{ marginTop: 10, background: 'transparent', border: 'none', color: '#6b7280', cursor: 'pointer', fontSize: 13 }}
            >
              Back to Sign In
            </button>
          </form>
        ) : (
        <form onSubmit={submit} className="auth-form" noValidate>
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
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={e=>setPassword(e.target.value)}
                disabled={loading || Boolean(ssoLoading)}
                style={{ width: '100%', paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: 10,
                  background: 'transparent',
                  border: 'none',
                  padding: 4,
                  display: 'flex',
                  alignItems: 'center',
                  color: '#6b7280',
                  cursor: 'pointer'
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {fieldErrors.password && <div className="auth-error-message">⚠️ {fieldErrors.password}</div>}
          </div>

          <button className="auth-btn-primary" type="submit" disabled={loading || Boolean(ssoLoading)}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        )}

        <div className="auth-footer-text">
          Don't have an account? <Link to="/register">Create one here</Link>
        </div>
      </div>
    </div>
  )
}
