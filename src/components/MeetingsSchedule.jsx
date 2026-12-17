import React from 'react'

export default function MeetingsSchedule({ meetings = [] }) {
  const upcomingMeetings = meetings
    .filter(m => new Date(m.scheduledDate) >= new Date())
    .sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate))

  return (
    <div className="meetings-container">
      <div className="section-header">
        <h3>Scheduled Meetings</h3>
        <span className="count">{upcomingMeetings.length} upcoming</span>
      </div>

      {upcomingMeetings && upcomingMeetings.length > 0 ? (
        <div className="meetings-list">
          {upcomingMeetings.map(meeting => (
            <div key={meeting._id} className="meeting-item">
              <div className="meeting-time">
                <div className="time">
                  {new Date(meeting.scheduledDate).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <div className="date">
                  {new Date(meeting.scheduledDate).toLocaleDateString()}
                </div>
              </div>
              <div className="meeting-content">
                <h4>{meeting.title}</h4>
                {meeting.description && <p>{meeting.description}</p>}
                <div className="meeting-meta">
                  {meeting.location && (
                    <span className="location">📍 {meeting.location}</span>
                  )}
                  {meeting.attendees && (
                    <span className="attendees">👥 {meeting.attendees.length} attendees</span>
                  )}
                </div>
              </div>
              <div className="meeting-actions">
                <button className="btn-join">Join</button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty-state">No upcoming meetings</p>
      )}
    </div>
  )
}
