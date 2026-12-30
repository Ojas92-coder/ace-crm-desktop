import React, { useRef, useState } from 'react'
import { Play, Pause, Volume2, VolumeX, Maximize2 } from 'lucide-react'
import { extractDriveFileId } from './TaskAttachmentsBar'

function formatDuration(sec) {
  const s = Math.floor(Number(sec) || 0)
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const mins = Math.floor(s / 60)
  const rem = s % 60
  return `${mins}:${String(rem).padStart(2, '0')}`
}

export default function ChatVideoPlayer({ attachment, src, name }) {
  const videoRef = useRef(null)
  const [useDrivePreview, setUseDrivePreview] = useState(false)
  const [streamFailed, setStreamFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [videoDims, setVideoDims] = useState(null) // { w, h, ratio }

  const driveId = String(
    attachment?.driveFileId ||
    attachment?.driveId ||
    attachment?.fileId ||
    extractDriveFileId(attachment) ||
    ''
  ).trim()

  function togglePlay() {
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      el.play().catch(() => {})
    } else {
      el.pause()
    }
  }

  function toggleMute(e) {
    e.stopPropagation()
    const el = videoRef.current
    if (!el) return
    el.muted = !el.muted
    setMuted(el.muted)
  }

  function handleSeek(e) {
    e.stopPropagation()
    const el = videoRef.current
    if (!el || !duration) return
    const nextTime = Number(e.target.value)
    el.currentTime = nextTime
    setCurrentTime(nextTime)
  }

  function handleFullscreen(e) {
    e.stopPropagation()
    const el = videoRef.current
    if (!el) return
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {})
  }

  if (useDrivePreview && driveId) {
    return (
      <div className="chat-video-drive-preview-wrap">
        <iframe
          className="chat-video-drive-preview"
          src={`https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`}
          title={name}
          allow="fullscreen"
          allowFullScreen
        />
        <div className="chat-video-popout-mask" aria-hidden="true" />
      </div>
    )
  }

  if (streamFailed) {
    return <div className="chat-video-error">Video preview is unavailable. Use Download to save the video.</div>
  }

  const formatStyle = videoDims
    ? {
        width:
          videoDims.ratio < 0.85
            ? 'min(210px, 100%)'
            : videoDims.ratio <= 1.15
            ? 'min(250px, 100%)'
            : 'min(310px, 100%)',
        aspectRatio: `${videoDims.w} / ${videoDims.h}`,
        height: 'auto',
        maxHeight: videoDims.ratio < 0.85 ? 360 : videoDims.ratio <= 1.15 ? 260 : 220,
      }
    : undefined

  return (
    <div className="chat-video-compact-box" style={formatStyle} onClick={togglePlay}>
      <video
        ref={videoRef}
        src={src}
        preload="metadata"
        playsInline
        muted={muted}
        aria-label={name}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          setDuration(el.duration || 0)
          if (el.videoWidth > 0 && el.videoHeight > 0) {
            setVideoDims({
              w: el.videoWidth,
              h: el.videoHeight,
              ratio: el.videoWidth / el.videoHeight,
            })
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onError={() => {
          if (driveId) setUseDrivePreview(true)
          else setStreamFailed(true)
        }}
      />

      {!playing && (
        <button
          type="button"
          className="chat-video-center-play"
          onClick={(e) => {
            e.stopPropagation()
            togglePlay()
          }}
          aria-label={`Play ${name}`}
          title="Play video"
        >
          <Play size={18} fill="currentColor" />
        </button>
      )}

      <div className="chat-video-min-controls" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
        </button>

        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={handleSeek}
          aria-label="Seek video"
          className="chat-video-scrubber"
        />

        <span className="chat-video-time">
          {formatDuration(currentTime)}{duration > 0 ? ` / ${formatDuration(duration)}` : ''}
        </span>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute' : 'Mute'}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
        </button>

        <button
          type="button"
          onClick={handleFullscreen}
          aria-label="Fullscreen"
          title="Fullscreen"
        >
          <Maximize2 size={12} />
        </button>
      </div>
    </div>
  )
}
