import React from 'react'
import { Link } from 'react-router-dom'

export default function ClientsQuickAccess({ clients = [] }) {
  const activeClients = clients.filter(c => c.status === 'active')
  
  const getInitials = (name) => {
    return name?.split(' ').map(n => n[0]).join('').toUpperCase() || 'C'
  }

  return (
    <div className="clients-container">
      <div className="section-header">
        <h3>Clients Portfolio</h3>
        <span className="count">{activeClients.length} active</span>
      </div>

      {activeClients && activeClients.length > 0 ? (
        <div className="clients-grid-pro">
          {activeClients.slice(0, 12).map(client => (
            <Link key={client._id} to={`/clients/${client._id}`} className="client-card-pro">
              <div className="client-card-header">
                <div className="client-avatar-pro">
                  {getInitials(client.name)}
                </div>
                <div className="client-status">
                  <span className="status-dot active"></span>
                </div>
              </div>
              
              <div className="client-details">
                <h4 className="client-name">{client.name}</h4>
                
                {client.contactInfo?.email && (
                  <div className="contact-item">
                    <span className="icon">📧</span>
                    <span className="text">{client.contactInfo.email.split('@')[0]}</span>
                  </div>
                )}
                
                {client.contactInfo?.phone && (
                  <div className="contact-item">
                    <span className="icon">📱</span>
                    <span className="text">{client.contactInfo.phone}</span>
                  </div>
                )}
                
                {client.website && (
                  <div className="contact-item">
                    <span className="icon">🌐</span>
                    <span className="text website-text">{client.website.replace('https://', '').replace('http://', '')}</span>
                  </div>
                )}
              </div>
              
              <div className="client-social">
                {client.socialLinks?.facebook && <span className="social fb" title="Facebook">f</span>}
                {client.socialLinks?.twitter && <span className="social tw" title="Twitter">𝕏</span>}
                {client.socialLinks?.instagram && <span className="social ig" title="Instagram">📷</span>}
                {client.socialLinks?.linkedin && <span className="social in" title="LinkedIn">in</span>}
              </div>
              
              <div className="client-action">
                <span className="view-btn">View Details →</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="empty-state">No active clients yet</p>
      )}

      {clients.length > 12 && (
        <Link to="/clients" className="btn-view-all-pro">
          View All Clients ({activeClients.length}) →
        </Link>
      )}
    </div>
  )
}
