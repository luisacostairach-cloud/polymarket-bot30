'use client'

export default function DailyPnLCard({ dailyPnL, dailyPnLPct }) {
  const isPositive = (dailyPnL ?? 0) >= 0
  const sign = isPositive ? '+' : ''

  return (
    <div className={`card p-4 transition-all duration-300 ${
      dailyPnL != null && dailyPnL !== 0
        ? isPositive
          ? 'border-emerald-900/50 glow-green'
          : 'border-rose-900/50 glow-red'
        : ''
    }`}>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-1">
        Daily P&L
      </p>
      <p className={`text-2xl font-bold tracking-tight ${
        dailyPnL == null ? 'text-slate-500' : isPositive ? 'text-emerald-400' : 'text-rose-400'
      }`}>
        {dailyPnL != null ? `${sign}$${Math.abs(dailyPnL).toFixed(2)}` : '—'}
      </p>
      <p className={`text-xs mt-1.5 flex items-center gap-1 ${isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
        {dailyPnL != null && dailyPnL !== 0 && (
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            {isPositive
              ? <path fillRule="evenodd" d="M5.293 9.707a1 1 0 010-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 01-1.414 1.414L11 7.414V15a1 1 0 11-2 0V7.414L6.707 9.707a1 1 0 01-1.414 0z" />
              : <path fillRule="evenodd" d="M14.707 10.293a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 111.414-1.414L9 12.586V5a1 1 0 012 0v7.586l2.293-2.293a1 1 0 011.414 0z" />
            }
          </svg>
        )}
        {dailyPnLPct ?? '0.00%'} today
      </p>
    </div>
  )
}
