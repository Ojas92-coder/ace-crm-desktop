import React, { useEffect } from 'react'
import CommonDashboard from './CommonDashboard'

export default function Dashboard({ collapsed, onToggle }) {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [])

  return <CommonDashboard collapsed={collapsed} onToggle={onToggle} />
}
