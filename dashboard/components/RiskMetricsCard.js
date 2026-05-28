'use client'

import { formatCurrency } from '../lib/formatters'

function Row({ label, value, valueClass = 'text-slate-300' }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-xs text-slate-600">{label}</span>
      <span className={`text-xs font-mono font-medium ${valueClass}`}>{value ?? '—'}</span>
    </div>
  )
}

export default function RiskMetricsCard({ risk }) {
  const streakColor =
    (risk?.losingStreak ?? 0) >= 2 ? 'text-rose-400' : 'text-slate-300'

  return (
    <div className="card p-4">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600 mb-3">
        Risk Controls
      </h3>

      <div className="divide-y divide-slate-800/60">
        <Row
          label="Daily Stop-Loss Level"
          value={formatCurrency(risk?.dailyStopLossLevel)}
          valueClass="text-rose-400"
        />
        <Row
          label="Max Exposure / Trade"
          value={formatCurrency(risk?.maxExposurePerTrade)}
        />
        <Row
          label="Consecutive Losses"
          value={risk?.losingStreak ?? '0'}
          valueClass={streakColor}
        />

        <div className="flex items-center justify-between py-1.5">
          <span className="text-xs text-slate-600">Cooldown Status</span>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
              risk?.inCooldown
                ? 'bg-amber-950/60 text-amber-400 border-amber-900/50'
                : 'bg-slate-800/60 text-slate-500 border-slate-700/40'
            }`}
          >
            {risk?.inCooldown ? 'Active' : 'Clear'}
          </span>
        </div>

        {risk?.cooldownUntil && (
          <Row
            label="Cooldown Ends"
            value={new Date(risk.cooldownUntil).toLocaleTimeString()}
            valueClass="text-amber-400"
          />
        )}
      </div>
    </div>
  )
}
