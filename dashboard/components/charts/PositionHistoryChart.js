'use client'

import { Bar } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip)

export default function PositionHistoryChart({ trades = [] }) {
  const recent = trades.slice(-20)

  const data = {
    labels: recent.map((_, i) => `#${trades.length - recent.length + i + 1}`),
    datasets: [
      {
        data: recent.map((t) => t.pnl ?? 0),
        backgroundColor: recent.map((t) =>
          (t.pnl ?? 0) >= 0 ? 'rgba(16,185,129,0.65)' : 'rgba(244,63,94,0.65)'
        ),
        borderColor: recent.map((t) =>
          (t.pnl ?? 0) >= 0 ? '#10b981' : '#f43f5e'
        ),
        borderWidth: 1,
        borderRadius: 3,
        borderSkipped: false,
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
          title: (items) => `Trade ${items[0].label}`,
          label: (ctx) => {
            const val = ctx.parsed.y
            const sign = val >= 0 ? '+' : ''
            return ` P&L: ${sign}$${val.toFixed(4)}`
          },
        },
      },
    },
    scales: {
      x: {
        ticks: {
          color: '#334155',
          font: { size: 10 },
          maxRotation: 0,
        },
        grid: { display: false },
        border: { display: false },
      },
      y: {
        ticks: {
          color: '#334155',
          font: { size: 10 },
          callback: (v) => `$${v.toFixed(2)}`,
        },
        grid: { color: '#111827' },
        border: { display: false },
      },
    },
  }

  if (recent.length === 0) {
    return (
      <div className="card p-4 flex flex-col">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600 mb-3">
          Position History
        </h3>
        <div className="flex-1 h-36 flex items-center justify-center text-slate-700 text-sm">
          No closed trades yet
        </div>
      </div>
    )
  }

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600">
          Position History
        </h3>
        <span className="text-[10px] text-slate-700">last {recent.length} trades</span>
      </div>
      <div className="h-36">
        <Bar data={data} options={options} />
      </div>
    </div>
  )
}
