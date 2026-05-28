'use client'

const STRATEGIES = {
  convergence: {
    label: 'Convergence',
    desc: 'Spread narrowing near expiry',
    dot: 'bg-blue-400',
    bg: 'bg-blue-950/30 border-blue-900/40',
    badge: 'bg-blue-900/50 text-blue-300',
  },
  momentum: {
    label: 'Momentum',
    desc: 'Orderbook imbalance direction',
    dot: 'bg-violet-400',
    bg: 'bg-violet-950/30 border-violet-900/40',
    badge: 'bg-violet-900/50 text-violet-300',
  },
  meanReversion: {
    label: 'Mean Reversion',
    desc: 'Z-score overextension reversal',
    dot: 'bg-amber-400',
    bg: 'bg-amber-950/30 border-amber-900/40',
    badge: 'bg-amber-900/50 text-amber-300',
  },
}

export default function StrategyIndicators({ activeStrategies = [], positions = [] }) {
  return (
    <div className="card p-4">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600 mb-3">
        Active Strategies
      </h3>
      <div className="space-y-2">
        {Object.entries(STRATEGIES).map(([key, cfg]) => {
          const active = activeStrategies.includes(key)
          const openCount = positions.filter((p) => p.strategy === key).length
          return (
            <div
              key={key}
              className={`flex items-center justify-between p-3 rounded-lg border transition-all duration-200 ${
                active ? cfg.bg : 'bg-slate-800/20 border-slate-800/40 opacity-40'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    active ? `${cfg.dot} animate-pulse` : 'bg-slate-700'
                  }`}
                />
                <div>
                  <p className="text-xs font-medium text-slate-200">{cfg.label}</p>
                  <p className="text-[10px] text-slate-600 mt-0.5">{cfg.desc}</p>
                </div>
              </div>
              {active && openCount > 0 && (
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cfg.badge}`}>
                  {openCount} open
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
