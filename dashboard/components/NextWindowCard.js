'use client'

export default function NextWindowCard({ window: win }) {
  if (!win) {
    return (
      <div className="card p-4 flex flex-col">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600 mb-3">
          Next High-Prob Window
        </h3>
        <div className="flex-1 flex flex-col items-center justify-center py-6 text-center">
          <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center mb-2">
            <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-sm text-slate-600">No window detected</p>
          <p className="text-xs text-slate-700 mt-1">Markets scanning…</p>
        </div>
      </div>
    )
  }

  const hours = win.hoursToExpiry ?? 0
  const urgencyColor =
    hours < 6 ? 'text-rose-400' : hours < 24 ? 'text-amber-400' : 'text-emerald-400'
  const urgencyLabel = hours < 6 ? 'Urgent' : hours < 24 ? 'Today' : 'Upcoming'
  const urgencyBadge =
    hours < 6
      ? 'bg-rose-950/60 text-rose-400 border-rose-900/50'
      : hours < 24
      ? 'bg-amber-950/60 text-amber-400 border-amber-900/50'
      : 'bg-emerald-950/60 text-emerald-400 border-emerald-900/50'

  return (
    <div className="card p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600">
          Next High-Prob Window
        </h3>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${urgencyBadge}`}>
          {urgencyLabel}
        </span>
      </div>

      <div className={`text-3xl font-bold tracking-tight mb-0.5 ${urgencyColor}`}>
        {hours.toFixed(1)}h
      </div>
      <p className="text-xs text-slate-600 mb-3">until market expiry</p>

      {win.question && (
        <p className="text-xs text-slate-400 leading-relaxed line-clamp-3 flex-1">
          {win.question}
        </p>
      )}

      {win.marketId && (
        <p className="text-[10px] text-slate-700 font-mono mt-3">
          {win.marketId.slice(0, 18)}…
        </p>
      )}
    </div>
  )
}
