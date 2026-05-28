'use client'

import { formatAge, truncate } from '../lib/formatters'

const STRATEGY_COLORS = {
  convergence: 'bg-blue-950/60 text-blue-300 border border-blue-900/40',
  momentum: 'bg-violet-950/60 text-violet-300 border border-violet-900/40',
  meanReversion: 'bg-amber-950/60 text-amber-300 border border-amber-900/40',
}

export default function OpenPositionsTable({ positions = [] }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600">
          Open Positions
        </h3>
        <span className="text-xs font-medium bg-slate-800 text-slate-400 px-2.5 py-1 rounded-full">
          {positions.length} active
        </span>
      </div>

      {positions.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-28 gap-2 text-slate-700">
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
          </svg>
          <p className="text-sm">No open positions</p>
        </div>
      ) : (
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-800/60">
                {['Market', 'Strategy', 'Side', 'Entry Price', 'Target', 'Stop', 'Size', 'Cost', 'Age'].map((h) => (
                  <th
                    key={h}
                    className="pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-600 text-left first:pl-0 last:pr-0 px-2"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.map((pos, i) => (
                <tr
                  key={pos.id ?? i}
                  className="border-b border-slate-800/30 hover:bg-slate-800/20 transition-colors group"
                >
                  <td className="py-2.5 px-2 first:pl-0">
                    <span className="text-xs font-mono text-slate-400 group-hover:text-slate-300 transition-colors">
                      {truncate(pos.marketId, 6)}
                    </span>
                  </td>
                  <td className="py-2.5 px-2">
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${STRATEGY_COLORS[pos.strategy] ?? 'bg-slate-800 text-slate-400'}`}>
                      {pos.strategy}
                    </span>
                  </td>
                  <td className="py-2.5 px-2">
                    <span className={`text-xs font-semibold ${pos.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {pos.side}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-slate-300">
                    ${pos.price?.toFixed(4) ?? '—'}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-emerald-600">
                    {pos.targetPrice != null ? `$${pos.targetPrice.toFixed(4)}` : '—'}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-rose-600">
                    {pos.stopPrice != null ? `$${pos.stopPrice.toFixed(4)}` : '—'}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-slate-400">
                    {pos.size?.toFixed(2) ?? '—'}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-slate-300">
                    ${pos.cost?.toFixed(2) ?? '—'}
                  </td>
                  <td className="py-2.5 px-2 text-xs text-slate-600 last:pr-0">
                    {pos.timestamp ? formatAge(Date.now() - pos.timestamp) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
