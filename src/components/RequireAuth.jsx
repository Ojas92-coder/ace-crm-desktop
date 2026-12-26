import React from 'react'
import { Navigate } from 'react-router-dom'
import auth from '../utils/auth'

export default function RequireAuth({ children, roles, featureKey }){
  const a = auth.getAuth()
  if(!a?.token) return <Navigate to="/login" replace />
  const user = auth.getUser()
  if (featureKey) {
    const fp = user?.featurePermissions?.[featureKey]
    if (fp === 'read' || fp === 'write') return children
  }
  const allowed = (roles || []).map(r => String(r).toLowerCase())
  let userRoles = user?.roles
  if (typeof userRoles === 'string') {
    try { userRoles = JSON.parse(userRoles) } catch(e) { userRoles = [userRoles] }
  }
  if (!Array.isArray(userRoles)) userRoles = userRoles ? [userRoles] : []
  const normalizedUserRoles = userRoles.map(r => String(r).toLowerCase())
  const isHead = normalizedUserRoles.some(r => ['department_head', 'dept_manager'].includes(r))
  const deptText = `${user?.department || ''} ${user?.designation || ''} ${user?.name || ''}`.toLowerCase()
  if (isHead && /\b(tech|it|developer|website)\b/.test(deptText)) {
    normalizedUserRoles.push('tech_head')
  }
  if(allowed.length && (!user || !normalizedUserRoles.some(r=> allowed.includes(r)))){
    return <Navigate to="/" replace />
  }
  return children
}
