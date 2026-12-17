import React from 'react'

export default function DashboardMetrics({ summary }) {
  const metrics = [
    {
      icon: '👥',
      label: 'Active Clients',
      value: summary?.totalActiveClients || 0,
      color: '#3b82f6',
    },
    {
      icon: '⚡',
      label: 'Pending Approvals',
      value: summary?.pendingApprovals || 0,
      color: '#f59e0b',
    },
    {
      icon: '📁',
      label: 'Active Projects',
      value: summary?.activeProjects || 0,
      color: '#10b981',
    },
    {
      icon: '✅',
      label: 'Approved (7d)',
      value: summary?.approvedThisWeek || 0,
      color: '#8b5cf6',
    },
  ]

  return (
    <div className="metrics-grid">
      {metrics.map((metric, idx) => (
        <div key={idx} className="metric-card">
          <div className="metric-icon">{metric.icon}</div>
          <div className="metric-content">
            <div className="metric-label">{metric.label}</div>
            <div className="metric-value">{metric.value}</div>
          </div>
        </div>
      ))}
    </div>
  )
}
