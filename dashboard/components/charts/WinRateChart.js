'use client'

import { Doughnut } from 'react-chartjs-2'
import { Chart as ChartJS, ArcElement, Tooltip } from 'chart.js'

ChartJS.register(ArcElement, Tooltip)

export default function WinRateChart({ trades = [] }) {
  const wins = trades.filter((t) => (t.pnl ?? 0) > 0).length
  const losses = trades.filter((t) => (t.pnl ?? 0) <= 0 && t.pnl != null).length
  const total = wins + losses
  const rate = total > 0 ? Math.round((wins / total) * 100) : 0

  const isEmpty = total === 0
  const rateColor = rate >= 60 ? '#10b981' : rate >= 45 ? '#f59e0b' : '#f43f5e'

  const data = {
    datasets: [
      {
        data: isEmpty ? [1] : [wins, losses],
        backgroundColor: isEmpty
          ? ['#1e293b']
          : ['rgba(16,185,129,0.75)', 'rgba(244,63,94,0.75)'],
        borderColor: isEmpty ? ['#1e293b'] : ['#10b981', '#f43f5e'],
        borderWidth: 1,
        hoverBorderWidth: 2,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '74%',
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: isEmpty
        ? { enabled: false }
        : {
            backgroundColor: '#0f1729',
            borderColor: '#1a2744',
            borderWidth: 1,
            titleColor: '#94a3b8',
            bodyColor: '#e2e8f0',
            callbacks: {
              label: (ctx) => {
                const label = ctx.dataIndex === 0 ? 'Wins' : 'Losses'
                return ` ${label}: ${ctx.parsed}`
              },
            },
          },
    },
  }

  return (
    <div className="card p-4">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600 mb-3">
        Win Rate
      </h3>

      <div className="relative h-36 flex items-center justify-center">
        <Doughnut data={data} options={options} />
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span
            className="text-2xl font-bold"
            style={{ color: isEmpty ? '#334155' : rateColor }}
          >
            {isEmpty ? '—' : `${rate}%`}
          </span>
          <span className="text-[10px] text-slate-600 mt-0.5">
            {total > 0 ? `${total} trades` : 'no data'}
          </span>
        </div>
      </div>

      {!isEmpty && (
        <div className="flex justify-center gap-5 mt-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[10px] text-slate-500">{wins} wins</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span className="text-[10px] text-slate-500">{losses} losses</span>
          </div>
        </div>
      )}
    </div>
  )
}
