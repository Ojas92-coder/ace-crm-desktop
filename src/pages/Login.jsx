import React, { useState, useContext } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Users, Building2 } from 'lucide-react'
import auth from '../utils/auth'
import { resolveUrl } from '../utils/api'
import { AuthContext } from '../context/AuthProvider'
import aceLogo from '../assets/ace-logo.png'
import aceAppLogo from '../assets/ace-app-logo.png'
import './login-portal.css'

const INDIA_CODE = '+91'
const INDIA_DIGITS = 10

function validateEmail(e) {
  return /\S+@\S+\.\S+/.test(e)
}

export default function Login() {
  const [loginMode, setLoginMode] = useState('employee') // 'employee' | 'client'
  const [clientTab, setClientTab] = useState('signin') // 'signin' | 'signup'
  const [clientAuthMethod, setClientAuthMethod] = useState('password') // 'password' | 'otp'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')

  const countryCode = INDIA_CODE
  const maxPhoneDigits = INDIA_DIGITS

  function handlePhoneChange(val) {
    const digitsOnly = String(val || '').replace(/\D/g, '').slice(0, maxPhoneDigits)
    setPhone(digitsOnly)
  }
  const [showPassword, setShowPassword] = useState(false)
  const [otpRequired, setOtpRequired] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpInfo, setOtpInfo] = useState('')
  const [clientOtpSent, setClientOtpSent] = useState(false)
  const [clientOtpCode, setClientOtpCode] = useState('')
  const [clientOtpInfo, setClientOtpInfo] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const navigate = useNavigate()
  const { login } = useContext(AuthContext)

  async function handleClientPasswordLogin(e) {
    e.preventDefault()
    setError(null)
    if (phone.length !== maxPhoneDigits) {
      setError(`Please enter a valid ${maxPhoneDigits}-digit mobile number for ${countryCode}.`)
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    setLoading(true)
    try {
      const deviceFingerprint = window.aceDesktop?.deviceFingerprint || 'desktop-app'
      const res = await fetch(resolveUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode, phone, password, deviceFingerprint }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || 'Login failed')

      auth.setAuth({ token: data.token, refresh: data.refreshToken, user: data.user })
      try {
        await login(data.token, data.refreshToken, data.user)
      } catch { }
      navigate('/')
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleClientRequestOtp(e) {
    e.preventDefault()
    setError(null)
    setClientOtpInfo('')
    if (phone.length !== maxPhoneDigits) {
      setError(`Please enter a valid ${maxPhoneDigits}-digit WhatsApp number for ${countryCode}.`)
      return
    }
    setLoading(true)
    try {
      const res = await fetch(resolveUrl('/api/auth/client/request-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode, phone }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || 'Could not send OTP')
      setClientOtpSent(true)
      setClientOtpInfo(data.devOtp ? `${data.message} (Test OTP: ${data.devOtp})` : data.message)
    } catch (err) {
      setError(err.message || 'Could not send WhatsApp OTP')
    } finally {
      setLoading(false)
    }
  }

  async function handleClientVerifyOtp(e) {
    e.preventDefault()
    setError(null)
    if (!clientOtpCode.trim()) {
      setError('Please enter the 6-digit WhatsApp OTP.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(resolveUrl('/api/auth/client/verify-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode, phone, code: clientOtpCode.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || 'Invalid OTP')
      auth.setAuth({ token: data.token, refresh: data.refreshToken, user: data.user })
      try {
        await login(data.token, data.refreshToken, data.user)
      } catch { }
      navigate('/')
    } catch (err) {
      setError(err.message || 'OTP verification failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault()
    setError(null)
    if (!validateEmail(email.trim())) {
      setError('Please enter a valid email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    setLoading(true)
    try {
      const deviceFingerprint = window.aceDesktop?.deviceFingerprint || 'desktop-app'
      const res = await fetch(resolveUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, deviceFingerprint }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || 'Login failed')

      if (data?.requiresDeviceOtp) {
        setOtpRequired(true)
        setOtpInfo(data.devOtp ? `${data.message} (OTP: ${data.devOtp})` : data.message)
        return
      }

      auth.setAuth({ token: data.token, refresh: data.refreshToken, user: data.user })
      try {
        await login(data.token, data.refreshToken, data.user)
      } catch { }
      navigate('/')
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleClientSignup(e) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (phone.length !== maxPhoneDigits) {
      setError(`Please enter a valid ${maxPhoneDigits}-digit mobile number for ${countryCode}.`)
      return
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(resolveUrl('/api/auth/client-register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          countryCode,
          phone,
          password,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || 'Registration failed')

      auth.setAuth({ token: data.token, refresh: data.refreshToken, user: data.user })
      try {
        await login(data.token, data.refreshToken, data.user)
      } catch { }
      navigate('/')
    } catch (err) {
      setError(err.message || 'Client signup failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const deviceFingerprint = window.aceDesktop?.deviceFingerprint || 'desktop-app'
      const deviceLabel = window.aceDesktop?.deviceLabel || 'Ace OS Desktop'
      const res = await fetch(resolveUrl('/api/auth/verify-device-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: otpCode, deviceFingerprint, deviceLabel }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || 'Invalid OTP')
      auth.setAuth({ token: data.token, refresh: data.refreshToken, user: data.user })
      try {
        await login(data.token, data.refreshToken, data.user)
      } catch { }
      navigate('/')
    } catch (err) {
      setError(err.message || 'OTP verification failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="ace-login-shell">
      {/* Left Branding Panel */}
      <aside className="ace-login-left">
        <div className="ace-login-brand">
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            background: '#ffffff',
            padding: '8px 16px',
            borderRadius: 12,
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.22)'
          }}>
            <img
              src="./ace-logo.png"
              alt="Ace Marketing Solutions"
              style={{ height: 34, width: 'auto', display: 'block', objectFit: 'contain' }}
            />
          </div>
        </div>

        <div className="ace-login-hero">
          <div className="ace-login-logo-pill">
            <img src={aceLogo} alt="Ace Marketing Solutions" />
          </div>
          <h1>One workspace. Custom access and total privacy for every role.</h1>
          <p>
            Everyone signs in to a dedicated dashboard built around their workflow. Staff keep
            projects moving through production and approvals, while clients view live brand
            deliverables and message their team in a private portal.
          </p>
        </div>

        <div className="ace-login-foot">
          Every sign-in is logged · sessions expire after 12 hours
          <br />
          Client portal accounts stay private to their own brand workspace
        </div>
      </aside>

      {/* Right Auth Card */}
      <main className="ace-login-right">
        <div className="ace-login-card">
          <h2>
            {loginMode === 'employee'
              ? 'Sign in'
              : clientTab === 'signup'
                ? 'New client signup'
                : 'Client sign in'}
          </h2>
          <p className="ace-login-card-sub">
            {loginMode === 'employee'
              ? 'Choose your login portal'
              : clientTab === 'signup'
                ? 'Create your brand portal account'
                : 'Access your brand deliverables & team chat'}
          </p>

          {/* Employee Login vs Client Login Switcher */}
          <div className="ace-mode-switcher">
            <button
              type="button"
              className={`ace-mode-btn ${loginMode === 'employee' ? 'is-active' : ''}`}
              onClick={() => {
                setLoginMode('employee')
                setError(null)
                setOtpRequired(false)
              }}
            >
              <Users size={16} />
              <span>Employee Login</span>
            </button>

            <button
              type="button"
              className={`ace-mode-btn ${loginMode === 'client' ? 'is-active' : ''}`}
              onClick={() => {
                setLoginMode('client')
                setClientTab('signin')
                setError(null)
                setOtpRequired(false)
              }}
            >
              <Building2 size={16} />
              <span>Client Login</span>
            </button>
          </div>

          {error && <div className="ace-error-box">{error}</div>}

          {otpRequired ? (
            <form onSubmit={handleVerifyOtp}>
              {otpInfo && (
                <div
                  style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1d4ed8',
                    padding: '9px 12px',
                    borderRadius: 9,
                    fontSize: 12.5,
                    marginBottom: 14,
                  }}
                >
                  {otpInfo}
                </div>
              )}
              <div className="ace-field">
                <label>6-Digit Verification Code</label>
                <input
                  type="text"
                  className="ace-input"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter OTP"
                  required
                />
              </div>
              <button type="submit" className="ace-btn-submit" disabled={loading}>
                {loading ? 'Verifying...' : 'Verify & Sign in'}
              </button>
            </form>
          ) : loginMode === 'employee' ? (
            /* EMPLOYEE LOGIN */
            <form onSubmit={handleLoginSubmit}>
              <div className="ace-field">
                <label>Work email</label>
                <input
                  type="email"
                  className="ace-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@acemarketingsol.com"
                  required
                />
              </div>

              <div className="ace-field">
                <label>Password</label>
                <div className="ace-input-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="ace-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    className="ace-eye-btn"
                    onClick={() => setShowPassword((s) => !s)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="ace-btn-submit" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign in as Employee'}
              </button>
            </form>
          ) : (
            /* CLIENT LOGIN & SIGN UP (Mobile Number + Password / WhatsApp OTP) */
            <>
              {clientTab === 'signin' ? (
                <>
                  <div className="ace-sub-tabs">
                    <button
                      type="button"
                      className={`ace-sub-tab ${clientAuthMethod === 'password' ? 'is-active' : ''}`}
                      onClick={() => {
                        setClientAuthMethod('password')
                        setError(null)
                      }}
                    >
                      Mobile &amp; Password
                    </button>
                    <button
                      type="button"
                      className={`ace-sub-tab ${clientAuthMethod === 'otp' ? 'is-active' : ''}`}
                      onClick={() => {
                        setClientAuthMethod('otp')
                        setError(null)
                      }}
                    >
                      WhatsApp OTP
                    </button>
                  </div>

                  {clientAuthMethod === 'password' ? (
                    <form onSubmit={handleClientPasswordLogin}>
                      <div className="ace-field">
                        <label>Mobile Number</label>
                        <div className="ace-phone-group">
                          <span className="ace-country-badge">🇮🇳 +91</span>
                          <input
                            type="tel"
                            inputMode="numeric"
                            pattern="\d{10}"
                            minLength={maxPhoneDigits}
                            maxLength={maxPhoneDigits}
                            title="Please enter a valid 10-digit mobile number"
                            className="ace-input"
                            value={phone}
                            onChange={(e) => handlePhoneChange(e.target.value)}
                            placeholder="9876543210"
                            required
                          />
                        </div>
                      </div>

                      <div className="ace-field">
                        <label>Password</label>
                        <div className="ace-input-wrap">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            className="ace-input"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            required
                          />
                          <button
                            type="button"
                            className="ace-eye-btn"
                            onClick={() => setShowPassword((s) => !s)}
                          >
                            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                          </button>
                        </div>
                      </div>

                      <button type="submit" className="ace-btn-submit" disabled={loading}>
                        {loading ? 'Signing in...' : 'Sign in to Client Portal'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={clientOtpSent ? handleClientVerifyOtp : handleClientRequestOtp}>
                      {clientOtpInfo && (
                        <div
                          style={{
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            color: '#1d4ed8',
                            padding: '10px 13px',
                            borderRadius: 10,
                            fontSize: 13,
                            marginBottom: 15,
                          }}
                        >
                          {clientOtpInfo}
                        </div>
                      )}

                      <div className="ace-field">
                        <label>Mobile Number</label>
                        <div className="ace-phone-group">
                          <span className="ace-country-badge">🇮🇳 +91</span>
                          <input
                            type="tel"
                            inputMode="numeric"
                            pattern="\d{10}"
                            minLength={maxPhoneDigits}
                            maxLength={maxPhoneDigits}
                            title="Please enter a valid 10-digit mobile number"
                            className="ace-input"
                            value={phone}
                            onChange={(e) => handlePhoneChange(e.target.value)}
                            placeholder="9876543210"
                            disabled={clientOtpSent}
                            required
                          />
                        </div>
                      </div>

                      {clientOtpSent && (
                        <div className="ace-field">
                          <label>6-Digit WhatsApp OTP</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            className="ace-input"
                            value={clientOtpCode}
                            onChange={(e) => setClientOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="Enter 6-digit OTP"
                            required
                          />
                        </div>
                      )}

                      <button type="submit" className="ace-btn-submit" disabled={loading}>
                        {loading
                          ? 'Please wait...'
                          : clientOtpSent
                            ? 'Verify OTP & Sign in'
                            : 'Send WhatsApp OTP'}
                      </button>

                      {clientOtpSent && (
                        <div style={{ marginTop: 10, textAlign: 'center' }}>
                          <button
                            type="button"
                            className="ace-link-btn"
                            onClick={() => {
                              setClientOtpSent(false)
                              setClientOtpCode('')
                              setClientOtpInfo('')
                            }}
                          >
                            Change mobile number
                          </button>
                        </div>
                      )}
                    </form>
                  )}
                </>
              ) : (
                <form onSubmit={handleClientSignup}>
                  <div className="ace-field">
                    <label>Your Full Name</label>
                    <input
                      type="text"
                      className="ace-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      required
                    />
                  </div>

                  <div className="ace-field">
                    <label>Mobile Number</label>
                    <div className="ace-phone-group">
                      <span className="ace-country-badge">🇮🇳 +91</span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        pattern="\d{10}"
                        minLength={maxPhoneDigits}
                        maxLength={maxPhoneDigits}
                        title="Please enter a valid 10-digit mobile number"
                        className="ace-input"
                        value={phone}
                        onChange={(e) => handlePhoneChange(e.target.value)}
                        placeholder="9876543210"
                        required
                      />
                    </div>
                  </div>

                  <div className="ace-field">
                    <label>Create Password</label>
                    <div className="ace-input-wrap">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        className="ace-input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        required
                      />
                      <button
                        type="button"
                        className="ace-eye-btn"
                        onClick={() => setShowPassword((s) => !s)}
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  <button type="submit" className="ace-btn-submit" disabled={loading}>
                    {loading ? 'Creating account...' : 'Create Client Account'}
                  </button>
                </form>
              )}

              <div className="ace-auth-footer">
                {clientTab === 'signin' ? (
                  <>
                    <span>New client?</span>
                    <button
                      type="button"
                      className="ace-link-btn"
                      onClick={() => {
                        setClientTab('signup')
                        setError(null)
                      }}
                    >
                      Create an account →
                    </button>
                  </>
                ) : (
                  <>
                    <span>Already have a client account?</span>
                    <button
                      type="button"
                      className="ace-link-btn"
                      onClick={() => {
                        setClientTab('signin')
                        setError(null)
                      }}
                    >
                      Sign in →
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
