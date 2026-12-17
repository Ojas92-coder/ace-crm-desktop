import React, { useEffect, useState } from 'react'
import { authFetch } from '../utils/api'
import './clientwork.css'

export default function ClientWork({ clientId }) {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState(null)
  const [artifacts, setArtifacts] = useState({})

  useEffect(() => {
    loadProjects()
  }, [clientId])

  async function loadProjects() {
    setLoading(true)
    try {
      // Get all projects and filter by clientId
      const res = await authFetch('/api/projects')
      if (!res.ok) throw new Error('Failed to load projects')
      const projData = await res.json()
      const allProjects = Array.isArray(projData) ? projData : (projData?.projects || [])
      const clientProjects = allProjects.filter(
        p => String(p.clientId?._id || p.clientId || p.client_id || '') === String(clientId)
      )
      setProjects(clientProjects)
      
      // Load artifacts for each project
      if (clientProjects.length > 0) {
        const artRes = await authFetch('/api/artifacts')
        if (artRes.ok) {
          const artData = await artRes.json()
          const allArtifacts = Array.isArray(artData) ? artData : (artData?.artifacts || [])
          const artifactsByProject = {}
          clientProjects.forEach(p => {
            const pid = String(p._id || p.id)
            artifactsByProject[pid] = allArtifacts.filter(
              a => String(a.projectId || a.project_id || '') === pid
            )
          })
          setArtifacts(artifactsByProject)
        }
      }
    } catch (e) {
      console.error('Error loading projects:', e)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="client-work-container"><div className="muted">Loading work...</div></div>
  }

  if (projects.length === 0) {
    return (
      <div className="client-work-container">
        <div className="empty-work">
          <div className="empty-icon">📁</div>
          <div className="empty-text">No completed work yet</div>
        </div>
      </div>
    )
  }

  return (
    <div className="client-work-container">
      <div className="work-header">
        <h3>Completed Work</h3>
        <div className="work-count">{projects.length} Project{projects.length !== 1 ? 's' : ''}</div>
      </div>

      <div className="work-projects-list">
        {projects.map(project => (
          <div 
            key={project._id} 
            className={`work-project-item ${selectedProject === project._id ? 'active' : ''}`}
            onClick={() => setSelectedProject(selectedProject === project._id ? null : project._id)}
          >
            <div className="project-header-row">
              <div className="project-info">
                <div className="project-title">{project.title || 'Untitled Project'}</div>
                <div className="project-type">{project.type || 'project'}</div>
              </div>
              <div className="project-status">{project.status || 'new'}</div>
            </div>

            {project.assignees && project.assignees.length > 0 && (
              <div className="assignees-section">
                <div className="assignees-label">Assigned to:</div>
                <div className="assignees-list">
                  {project.assignees.map(user => (
                    <div key={user._id} className="assignee-badge">
                      <div className="assignee-avatar">{(user.username || 'U').charAt(0).toUpperCase()}</div>
                      <div className="assignee-name">{user.username || 'Unknown'}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedProject === project._id && artifacts[project._id] && artifacts[project._id].length > 0 && (
              <div className="project-artifacts">
                <div className="artifacts-label">Deliverables ({artifacts[project._id].length})</div>
                <div className="artifacts-grid">
                  {artifacts[project._id].map(artifact => (
                    <ArtifactCard key={artifact._id} artifact={artifact} />
                  ))}
                </div>
              </div>
            )}

            {selectedProject === project._id && (!artifacts[project._id] || artifacts[project._id].length === 0) && (
              <div className="no-artifacts">
                <div className="muted">No deliverables uploaded yet</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function ArtifactCard({ artifact }) {
  const isVideo = artifact.type === 'video' || (artifact.fileUrl && artifact.fileUrl.includes('.mp4'))
  const isImage = artifact.type === 'poster' || artifact.type === 'ui' || (artifact.fileUrl && /\.(jpg|jpeg|png|gif|webp)$/i.test(artifact.fileUrl))

  return (
    <div className="artifact-card">
      <div className="artifact-preview">
        {isVideo ? (
          <video
            src={artifact.fileUrl}
            className="artifact-media"
            controls
            preload="metadata"
          />
        ) : isImage ? (
          <img
            src={artifact.fileUrl}
            alt={artifact.title || 'Artifact'}
            className="artifact-media"
          />
        ) : (
          <div className="artifact-placeholder">
            <div className="artifact-icon">📎</div>
          </div>
        )}
      </div>
      <div className="artifact-info">
        <div className="artifact-title">{artifact.title || 'Untitled'}</div>
        <div className="artifact-type">{artifact.type}</div>
      </div>
    </div>
  )
}
