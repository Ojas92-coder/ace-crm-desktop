import React, { useEffect, useState } from 'react'
import { Sun, Moon } from 'lucide-react'

export default function ThemeToggle(){
  const [mode, setMode] = useState(() => {
    try{ return localStorage.getItem('theme') || 'dark' }
    catch(e){ return 'dark' }
  })

  useEffect(()=>{
    const root = document.documentElement
    if(mode === 'dark'){
      root.classList.add('dark')
    }else{
      root.classList.remove('dark')
    }
    root.dataset.theme = mode
    root.style.colorScheme = mode
    try{ localStorage.setItem('theme', mode) }catch(e){}
  },[mode])

  return (
    <button
      aria-label="Toggle theme"
      title={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      onClick={() => setMode(m => m === 'light' ? 'dark' : 'light')}
      style={{
        background: 'var(--card-hover)',
        border: '1px solid var(--border)',
        borderRadius: '8px',
        color: 'var(--text)',
        cursor: 'pointer',
        padding: '6px 8px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {mode === 'light' ? (
        <Moon size={16} strokeWidth={2.2} />
      ) : (
        <Sun size={16} strokeWidth={2.2} color="var(--accent-amber)" />
      )}
    </button>
  )
}
