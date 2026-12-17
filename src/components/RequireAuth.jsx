import React from 'react'
import { Navigate } from 'react-router-dom'
import auth from '../utils/auth'

export default function RequireAuth({ children, roles }){
  const a = auth.getAuth()
  if(!a?.token) return <Navigate to="/login" replace />
  const user = auth.getUser()
  const allowed = (roles || []).map(r => String(r).toLowerCase())
  let userRoles = user?.roles
  if (typeof userRoles === 'string') {
    try { userRoles = JSON.parse(userRoles) } catch(e) { userRoles = [userRoles] }
  }
  if (!Array.isArray(userRoles)) userRoles = userRoles ? [userRoles] : []
  const normalizedUserRoles = userRoles.map(r => String(r).toLowerCase())
  if(allowed.length && (!user || !normalizedUserRoles.some(r=> allowed.includes(r)))){
    return <Navigate to="/" replace />
  }
  return children
}
