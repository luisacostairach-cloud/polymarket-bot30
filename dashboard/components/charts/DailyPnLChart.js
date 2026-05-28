'use client'

import { useState, useEffect, useRef } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip)

const MAX_POINTS = 60

export default function DailyPnLChart({ dailyPnL }) {
  const [history, setHistory] = useState([{ t: '—', v: 0 }])
  const lastValue = useRef(undefined)

  useEffect(() => {
    if (dailyPnL === undefined || dailyPnL === lastValue.current) return
    lastValue.current = dailyPnL
    const t = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setHistory((h) => [...h, { t, v: dailyPnL }].slice(-MAX_POINTS))
  }, [dailyPnL])

  const last = history[history.length - 1]?.v ?? 0
  const isUp = last >= 0
  const lineColor = isUp ? '#10b981' : '#f43f5e'
  const fillColor = isUp ? 'rgba(16,185,129,0.07)' : 'rgba(244,63,94,0.07)'

  const data = {
    labels: history.map((p) => p.t),
    datasets: [
      {
        data: history.map((p) => p.v),
        fill: true,
        borderColor: lineColor,
        backgroundColor: fillColor,
        tension: 0.4,
        pointRadius: 0,
        borderWidth: 2,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f1729',
        borderColor: '#1a2744',
        borderWidth: 1,
        titleColor: '#94a3b8',
        bodyColor: '#e2e8f0',
        callbacks: {
          label: (ctx) => ` $${ctx.parsed.y.toFixed(2)}`,
        },
      },
    },
    scales: {
      x: {
        ticks: {
          color: '#334155',
          maxTicksLimit: 5,
          maxRotation: 0,
          font: { size: 10 },
        },
        grid: { color: '#0f1729' },
        border: { display: false },
      },
      y: {
        ticks: {
          color: '#334155',
          font: { size: 10 },
          callback: (v) => `$${v.toFixed(1)}`,
        },
        grid: { color: '#111827' },
        border: { display: false },
      },
    },
  }

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600">Daily P&L</h3>
        <span className={`text-xs font-mono font-semibold ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
          {isUp ? '+' : ''}${last.toFixed(2)}
        </span>
      </div>
      <div className="h-36">
        <Line data={data} options={options} />
      </div>
    </div>
  )
}
