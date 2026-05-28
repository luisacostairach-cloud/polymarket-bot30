'use client'

export default function WinRateCard({ trades = [] }) {
  const wins = trades.filter((t) => (t.pnl ?? 0) > 0).length
  const losses = trades.filter((t) => (t.pnl ?? 0) < 0).length
  const total = wins + losses
  const rate = total > 0 ? Math.round((wins / total) * 100) : null

  const rateColor =
    rate == null
      ? 'text-slate-500'
      : rate >= 60
      ? 'text-emerald-400'
      : rate >= 45
      ? 'text-amber-400'
      : 'text-rose-400'

  return (
    <div className="card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-1">
        Win Rate
      </p>
      <p className={`text-2xl font-bold tracking-tight ${rateColor}`}>
        {rate != null ? `${rate}%` : '—'}
      </p>
      <p className="text-xs text-slate-600 mt-1.5">
        {total > 0 ? `${wins}W / ${losses}L  (${total} closed)` : 'No closed trades'}
      </p>
    </div>
  )
}
