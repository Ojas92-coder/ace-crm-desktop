import React, { createContext, useState, useEffect } from 'react'
import auth from '../utils/auth'
import api from '../utils/api'

export const AuthContext = createContext(null)

export function AuthProvider({ children }){
  const [user, setUser] = useState(auth.getUser())

  useEffect(()=>{
    const onStorage = ()=> setUser(auth.getUser())
    window.addEventListener('storage', onStorage)
    return ()=> window.removeEventListener('storage', onStorage)
  },[])

  async function login(token, refresh, user){
    auth.setAuth({ token, refresh, user })
    setUser(auth.getUser())
  }

  async function logout(){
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
