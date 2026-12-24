import React, { useContext, useEffect } from 'react'
import auth from '../utils/auth'
import { AuthContext } from '../context/AuthProvider'
import CommonDashboard from './CommonDashboard'
import ClientPortal from './ClientPortal'

export default function Dashboard({ collapsed, onToggle }) {
  const authCtx = useContext(AuthContext)
  const user = authCtx?.user || auth.getUser()
  const isClient = String(user?.role || '').toLowerCase() === 'client'

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [])

  if (isClient) {
    return <ClientPortal collapsed={collapsed} />
  }

  return <CommonDashboard collapsed={collapsed} onToggle={onToggle} />
}
