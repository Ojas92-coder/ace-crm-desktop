import React from 'react'

export default function ProjectsOverview({ projects = [], clients = [] }) {
  const clientMap = clients.reduce((acc, c) => {
    acc[c._id] = c.name
    return acc
  }, {})

  return (
    <div className="projects-container">
      <div className="section-header">
        <h3>Projects Overview</h3>
        <span className="count">{projects.length} total</span>
      </div>

      {projects && projects.length > 0 ? (
        <div className="projects-grid">
          {projects.map(project => (
            <div key={project._id} className="project-card">
              <div className="project-header">
                <h4>{project.name}</h4>
                <span className={`status status-${project.status}`}>{project.status}</span>
              </div>
              {project.description && (
                <p className="project-desc">{project.description}</p>
              )}
              <div className="project-meta">
                {project.clientId && (
                  <span className="client-badge">
                    👥 {clientMap[project.clientId] || 'Unknown Client'}
                  </span>
                )}
                {project.startDate && (
                  <span className="date-badge">
                    📅 {new Date(project.startDate).toLocaleDateString()}
                  </span>
                )}
              </div>
              {project.progress !== undefined && (
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${project.progress}%` }}></div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="empty-state">No projects yet</p>
      )}
    </div>
  )
}
