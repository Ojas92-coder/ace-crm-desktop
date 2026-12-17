import React from 'react'

// simple svg sparkline from numeric array
export default function Sparkline({data = [], width=120, height=32, stroke='#6b46ff'}){
  if (!data || data.length === 0) return <svg width={width} height={height}></svg>
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const step = width / (data.length - 1)
  const points = data.map((v,i)=> `${i*step},${height - ((v - min)/range) * height}` ).join(' ')
  const last = data[data.length-1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <polyline fill="none" stroke={stroke} strokeWidth="2" points={points} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={(data.length-1)*step} cy={height - ((last - min)/range) * height} r="2.6" fill={stroke} />
    </svg>
  )
}
