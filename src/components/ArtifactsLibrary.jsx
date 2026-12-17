import React from 'react'

export default function ArtifactsLibrary({ artifacts = [] }) {
  const getFileIcon = (fileName) => {
    const ext = fileName?.split('.')?.pop()?.toLowerCase()
    const iconMap = {
      pdf: '📄',
      doc: '📝',
      docx: '📝',
      xls: '📊',
      xlsx: '📊',
      ppt: '📈',
      pptx: '📈',
      zip: '🗜️',
      jpg: '🖼️',
      jpeg: '🖼️',
      png: '🖼️',
      gif: '🎬',
      mp4: '🎥',
      mov: '🎥',
      txt: '📄',
    }
    return iconMap[ext] || '📎'
  }

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
  }

  return (
    <div className="artifacts-container">
      <div className="section-header">
        <h3>Files & Artifacts</h3>
        <span className="count">{artifacts.length} files</span>
      </div>

      {artifacts && artifacts.length > 0 ? (
        <div className="artifacts-list">
          {artifacts.map(artifact => (
            <div key={artifact._id} className="artifact-item">
              <div className="artifact-icon">
                {getFileIcon(artifact.fileName)}
              </div>
              <div className="artifact-content">
                <h4>{artifact.fileName}</h4>
                <div className="artifact-meta">
                  <span className="size">
                    {formatFileSize(artifact.fileSize)}
                  </span>
                  {artifact.uploadedAt && (
                    <span className="date">
                      {new Date(artifact.uploadedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
              <div className="artifact-actions">
                {artifact.fileUrl && (
                  <a href={artifact.fileUrl} download className="btn-download">
                    ⬇️
                  </a>
                )}
                <button className="btn-preview">👁️</button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty-state">No files uploaded yet</p>
      )}
    </div>
  )
}
