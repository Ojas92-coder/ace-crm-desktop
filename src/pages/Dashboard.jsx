import React, { useEffect } from 'react'
import AdminDashboard from './AdminDashboard'
import UserDashboard from './UserDashboard'
import auth from '../utils/auth'

export default function Dashboard({collapsed, onToggle}){
  const user = auth.getUser()
  
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [])

  // Check if user is admin or superadmin
  let roles = user?.roles || (user?.role ? [user.role] : [])
  if (typeof roles === 'string') {
    try { roles = JSON.parse(roles) } catch (e) { roles = [roles] }
  }
  if (!Array.isArray(roles)) roles = roles ? [roles] : []
  const isAdmin = roles.some(r => ['admin', 'superadmin'].includes(String(r).toLowerCase()))
  
  // Render the appropriate dashboard
  if (isAdmin) {
    return <AdminDashboard collapsed={collapsed} onToggle={onToggle} />
  } else {
    return <UserDashboard collapsed={collapsed} onToggle={onToggle} />
  }
}
