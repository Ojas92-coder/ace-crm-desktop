import React, { createContext, useState, useEffect } from 'react'
import auth from '../utils/auth'
import api from '../utils/api'

export const AuthContext = createContext(null)

export function AuthProvider({ children }){
  const [user, setUser] = useState(auth.getUser())

  useEffect(()=>{
    const onStorage = ()=> setUser(auth.getUser())
    window.addEventListener('storage', onStorage)

    let lastSync = 0
    async function syncMe(force = false) {
      const currentAuth = auth.getAuth()
      if (!currentAuth?.token) return
      const now = Date.now()
      if (!force && now - lastSync < 15000) return
      lastSync = now
      try {
        const res = await api.authFetch('/api/auth/me')
        if (!res.ok) return
        const data = await res.json().catch(() => null)
        if (data?.user) {
          auth.setAuth({ ...currentAuth, user: data.user })
          setUser(auth.getUser())
        }
      } catch {}
    }

    syncMe(true)
    const onFocus = () => syncMe(false)
    window.addEventListener('focus', onFocus)

    return ()=> {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', onFocus)
    }
  },[])

  useEffect(()=>{
    if (!user) return
    const roleLower = String(user.role || '').toLowerCase()
    const roles = Array.isArray(user.roles) ? user.roles.map((r) => String(r).toLowerCase()) : [roleLower]
    if (roles.includes('client')) return

    const now = new Date()
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const uid = user?.id || user?._id || 'me'
    const cacheKey = `ace_auto_checkin_${uid}_${todayKey}`
    if (localStorage.getItem(cacheKey)) return

    api.authFetch('/api/hr/auto-check-in', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.marked || d?.reason === 'already_marked_today') {
          localStorage.setItem(cacheKey, '1')
        }
      })
      .catch(() => {})
  }, [user])

  async function login(token, refresh, user){
    auth.setAuth({ token, refresh, user })
    setUser(auth.getUser())
  }

  async function logout(){
    try{
      const current = auth.getUser()
      const roleLower = String(current?.role || '').toLowerCase()
      const roles = Array.isArray(current?.roles) ? current.roles.map((r) => String(r).toLowerCase()) : [roleLower]
      if (current && !roles.includes('client')) {
        const now = new Date()
        let payload = {}
        if (now.getHours() >= 19) {
          const workedOt = window.confirm(
            "It's past 7:00 PM. Did you work Overtime (OT) today?\n\nOK = Mark Overtime (OT)\nCancel = Forgot to logout (set Out time to 7:00 PM)"
          )
          payload = { isOvertime: workedOt, forgotLogout: !workedOt }
        }
        await api.authFetch('/api/hr/check-out', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }).catch(() => {})
      }
    }catch(e){}
    const r = auth.getAuth()?.refresh
    try{ await api.logout(r) }catch(e){}
    auth.clearAuth()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export default AuthProvider
