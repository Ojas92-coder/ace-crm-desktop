import React from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler)

export default function MetricsChart({
  labels: customLabels,
  datasets: customDatasets,
  data: simpleData,
  title = 'Activity Trend',
  height = 200
}) {
  // Generate past 7 days labels if not provided
  const labels = customLabels || (() => {
    const days = []
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const today = new Date()
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      days.push(i === 0 ? 'Today' : dayNames[d.getDay()])
    }
    return days
  })()

  // Format dataset with modern glowing gradient style
  const datasets = customDatasets || [
    {
      label: title,
      data: Array.isArray(simpleData) ? simpleData : [0, 0, 0, 0, 0, 0, 0],
      borderColor: '#0284c7',
      backgroundColor: (context) => {
        const ctx = context.chart.ctx
        const gradient = ctx.createLinearGradient(0, 0, 0, 200)
        gradient.addColorStop(0, 'rgba(2, 132, 199, 0.25)')
        gradient.addColorStop(1, 'rgba(2, 132, 199, 0.00)')
        return gradient
      },
      fill: true,
      tension: 0.35,
      borderWidth: 2.5,
      pointRadius: 3,
      pointHoverRadius: 6,
      pointBackgroundColor: '#0284c7',
      pointBorderColor: '#ffffff',
      pointBorderWidth: 1.5
    }
  ]

  const chartData = { labels, datasets }

  const opts = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      tooltip: {
        mode: 'index',
        intersect: false,
        backgroundColor: 'rgba(15, 23, 42, 0.9)',
        titleColor: '#ffffff',
        bodyColor: '#cbd5e1',
        borderColor: 'rgba(56, 189, 248, 0.2)',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        displayColors: false
      },
      legend: { display: false }
    },
    interaction: {
      mode: 'nearest',
      axis: 'x',
      intersect: false
    },
    scales: {
      x: {
        grid: {
          color: 'rgba(148, 163, 184, 0.08)',
          drawBorder: false
        },
        ticks: {
          color: 'var(--muted)',
          font: { family: "'Plus Jakarta Sans', sans-serif", size: 11, weight: '500' }
        }
      },
      y: {
        beginAtZero: true,
        grid: {
          color: 'rgba(148, 163, 184, 0.08)',
          drawBorder: false
        },
        ticks: {
          color: 'var(--muted)',
          precision: 0,
          font: { family: "'Plus Jakarta Sans', sans-serif", size: 11, weight: '500' }
        }
      }
    }
  }

  return (
    <div style={{ height: `${height}px`, width: '100%', position: 'relative' }}>
      <Line data={chartData} options={opts} />
    </div>
  )
}
