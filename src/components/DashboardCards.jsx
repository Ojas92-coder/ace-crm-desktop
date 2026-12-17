import React from 'react'
import './dashboard.css'

export default function DashboardCards({summary}){
  return (
    <div className="cards">
      <div className="card gradient">
        <div className="card-title">Active Clients</div>
        <div className="card-value">{summary?.totalActiveClients ?? 0}</div>
      </div>
      <div className="card gradient alt">
        <div className="card-title">Pending Approvals</div>
        <div className="card-value">{summary?.pendingApprovals ?? 0}</div>
      </div>
      <div className="card">
        <div className="card-title">Active Projects</div>
        <div className="card-value">{summary?.activeProjects ?? 0}</div>
      </div>
      <div className="card">
        <div className="card-title">Approved This Week</div>
        <div className="card-value">{summary?.approvedThisWeek ?? 0}</div>
      </div>
    </div>
  )
}
