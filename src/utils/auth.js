import { useState, useEffect } from 'react'

const AUTH_KEY = 'af_auth'

export function setAuth(data){
  try{ localStorage.setItem(AUTH_KEY, JSON.stringify(data)) }catch(e){}
}

export function getAuth(){
  try{ return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null') }catch(e){ return null }
}

export function clearAuth(){
  try{ localStorage.removeItem(AUTH_KEY) }catch(e){}
}

function parseJwt(token){
  if(!token) return null
  try{
    const parts = token.split('.')
    if(parts.length<2) return null
    const payload = parts[1].replace(/-/g,'+').replace(/_/g,'/')
    const json = decodeURIComponent(atob(payload).split('').map(c=>'%'+('00'+c.charCodeAt(0).toString(16)).slice(-2)).join(''))
    return JSON.parse(json)
  }catch(e){return null}
}

export function getUser(){
  const auth = getAuth()
  if(!auth?.token) return null
  const jwt = parseJwt(auth.token) || {}
  const savedUser = auth.user || {}

  const u = { ...savedUser, ...jwt }

  let roles = u.roles || savedUser.roles || jwt.roles
  if(typeof roles === 'string'){
    try{ roles = JSON.parse(roles) }catch(e){ roles = [roles] }
  }
  if(!Array.isArray(roles)){
    roles = roles ? [roles] : []
  }
  u.roles = roles
  u.id = u.id || u._id || savedUser.id || savedUser._id
  u._id = u._id || u.id
  u.username = u.username || savedUser.username || (u.email ? u.email.split('@')[0] : 'User')
  return u
}

export function useAuth(){
  const [user, setUser] = useState(getUser())
  useEffect(()=>{
    const onStorage = ()=> setUser(getUser())
    window.addEventListener('storage', onStorage)
    return ()=> window.removeEventListener('storage', onStorage)
  },[])
  return { user, setAuth, getAuth, clearAuth }
}

export default { setAuth, getAuth, clearAuth, getUser, useAuth }

