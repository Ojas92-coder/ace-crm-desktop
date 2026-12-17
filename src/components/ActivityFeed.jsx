import React, { useEffect, useState } from 'react'
import './dashboard.css'
import { authFetch } from '../utils/api'

export default function ActivityFeed({activities}){
  const [users, setUsers] = useState({})

  useEffect(()=>{
    // fetch users list and map by id when activities present
    if(!activities || activities.length===0) return
    ;(async ()=>{
      try{
        const res = await authFetch('/api/users')
        if(!res.ok) return
        const list = await res.json()
        const map = {}
        list.forEach(u=> map[u._id] = u)
        setUsers(map)
      }catch(e){}
    })()
  },[activities])

  function renderAvatar(a){
    const u = users[a.actorId]
    if(u){
      const name = u.fullName || u.username || u.email
      if(u.avatar) return <img src={u.avatar} alt={name} style={{width:48,height:48,borderRadius:'50%'}} />
      return <div className="act-avatar">{(name||'U').charAt(0).toUpperCase()}</div>
    }
    return <div className="act-avatar">{(a.actorId && String(a.actorId).charAt(0).toUpperCase()) || 'U'}</div>
  }

  return (
    <div className="activity-card">
      <div className="activity-header">Recent Activity <small style={{color:'var(--muted)',marginLeft:8,fontWeight:500}}>Last 24h</small></div>
      <div className="activity-list">
        {activities && activities.length ? activities.map(a=> (
          <div className="activity-item" key={a._id}>
            {renderAvatar(a)}
            <div style={{flex:1}}>
              <div className="act-text"><strong>{(users[a.actorId]?.username) || a.actorId || 'User'}</strong> <span style={{color:'var(--muted)'}}> {a.actionType}</span> <span className="muted">{a.details?.title || ''}</span></div>
              <div className="act-meta">{new Date(a.createdAt).toLocaleString()}</div>
            </div>
            <div className="act-actions">
              <button className="btn-link">View</button>
            </div>
          </div>
        )) : (
          <div className="empty">No recent activity</div>
        )}
      </div>
    </div>
  )
}