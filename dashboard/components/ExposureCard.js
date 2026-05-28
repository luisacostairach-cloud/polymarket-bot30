'use client'

import { formatCurrency, clampPct } from '../lib/formatters'

export default function ExposureCard({ openExposure, bankroll }) {
  const pct = bankroll > 0 && openExposure != null ? (openExposure / bankroll) * 100 : 0
  const barPct = clampPct((pct / 40) * 100) // 40% is the hard cap

  const barColor = pct > 30 ? 'bg-rose-500' : pct > 15 ? 'bg-amber-500' : 'bg-blue-500'
  const pctColor = pct > 30 ? 'text-rose-400' : pct > 15 ? 'text-amber-400' : 'text-slate-400'

  return (
    <div className="card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-1">
        Open Exposure
      </p>
      <p className="text-2xl font-bold text-white tracking-tight">
        {formatCurrency(openExposure ?? 0)}
      </p>

      <div className="mt-2.5">
        <div className="flex justify-between text-xs mb-1">
          <span className={pctColor}>{pct.toFixed(1)}% of bankroll</span>
          <span className="text-slate-700">40% cap</span>
        </div>
        <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${barPct}%` }}
          />
        </div>
      </div>
    </div>
  )
}
