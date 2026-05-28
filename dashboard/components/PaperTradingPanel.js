'use client'

import { useState, useCallback } from 'react'
import useSWR from 'swr'

const fetcher = (url) => fetch(url).then((r) => r.json()).catch(() => null)

function StatCell({ label, value, valueClass = 'text-slate-200' }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-600">
        {label}
      </span>
      <span className={`text-sm font-semibold tabular-nums ${valueClass}`}>{value ?? '—'}</span>
    </div>
  )
}

function StrategyRow({ name, data }) {
  const total = data.wins + data.losses
  const wr    = total > 0 ? Math.round((data.wins / total) * 100) : null
  const pnl   = data.pnl ?? 0
  return (
    <div className="flex items-center justify-between text-xs py-1 border-b border-slate-800/50 last:border-0">
      <span className="text-slate-400 w-28 truncate capitalize">{name}</span>
      <span className="text-slate-500 w-14 text-center">
        {data.wins}W / {data.losses}L
      </span>
      <span className={`w-10 text-center ${wr == null ? 'text-slate-600' : wr >= 55 ? 'text-emerald-400' : wr >= 45 ? 'text-amber-400' : 'text-rose-400'}`}>
        {wr != null ? `${wr}%` : '—'}
      </span>
      <span className={`w-20 text-right font-mono ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
        {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
      </span>
    </div>
  )
}

export default function PaperTradingPanel() {
  const [isToggling, setIsToggling] = useState(false)

  const { data: paper, mutate } = useSWR('/api/paper/status', fetcher, {
    refreshInterval: 3000,
    revalidateOnFocus: false,
    shouldRetryOnError: true,
  })

  const handleToggle = useCallback(async () => {
    setIsToggling(true)
    try {
      const endpoint = paper?.running ? '/api/paper/stop' : '/api/paper/start'
      await fetch(endpoint, { method: 'POST' })
      await mutate()
      setTimeout(() => mutate(), 1000)
    } catch (err) {
      console.error('Paper toggle failed:', err)
    } finally {
      setIsToggling(false)
    }
  }, [paper?.running, mutate])

  const isRunning  = paper?.running ?? false
  const totalPnL   = paper?.totalPnL ?? 0
  const roi        = paper?.roi ?? 0
  const roiSign    = roi >= 0 ? '+' : ''
  const pnlSign    = totalPnL >= 0 ? '+' : ''
  const pnlColor   = totalPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
  const roiColor   = roi >= 0 ? 'text-emerald-400' : 'text-rose-400'
  const bankroll   = paper?.bankroll ?? 1000
  const progress   = Math.max(0, Math.min(200, (bankroll / 1000) * 100))  // 0–200% range
  const progressColor = bankroll >= 1000 ? 'bg-emerald-500' : 'bg-rose-500'

  const byStrategy = paper?.byStrategy ?? {}
  const hasStrategyData = Object.keys(byStrategy).length > 0

  return (
    <div className="card p-4 space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center flex-shrink-0">
            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Paper Trading</h3>
            <p className="text-[10px] text-slate-600">Simulated · $1,000 bankroll · no real orders</p>
          </div>
        </div>

        {/* Status badge */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
          isRunning
            ? 'border-violet-800/60 text-violet-400 bg-violet-950/50'
            : 'border-slate-700/60 text-slate-500 bg-slate-800/40'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-violet-400 animate-pulse' : 'bg-slate-600'}`} />
          {isRunning ? 'Simulating' : 'Idle'}
        </div>
      </div>

      {/* Bankroll progress bar */}
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-slate-600">Bankroll</span>
          <span className={`font-mono font-semibold ${bankroll >= 1000 ? 'text-slate-200' : 'text-rose-400'}`}>
            ${bankroll.toFixed(2)}
            <span className="text-slate-600 font-normal ml-1">/ $1,000 start</span>
          </span>
        </div>
        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      </div>

      {/* Key stats grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
        <StatCell
          label="Total P&L"
          value={`${pnlSign}$${Math.abs(totalPnL).toFixed(2)}`}
          valueClass={pnlColor}
        />
        <StatCell
          label="ROI"
          value={`${roiSign}${roi.toFixed(2)}%`}
          valueClass={roiColor}
        />
        <StatCell
          label="Win Rate"
          value={paper?.winRate != null && paper.tradesTotal > 0 ? `${paper.winRate}%` : '—'}
          valueClass={
            paper?.winRate >= 60 ? 'text-emerald-400' :
            paper?.winRate >= 45 ? 'text-amber-400'   :
            paper?.tradesTotal > 0 ? 'text-rose-400'  : 'text-slate-500'
          }
        />
        <StatCell
          label="Trades"
          value={paper?.tradesTotal != null ? `${paper.tradesWon ?? 0}W / ${paper.tradesLost ?? 0}L` : '—'}
        />
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-3 gap-3 border-t border-slate-800/60 pt-3">
        <StatCell label="Open Pos." value={paper?.openPositions?.length ?? 0} />
        <StatCell label="Max DD" value={paper?.maxDrawdown != null ? `${paper.maxDrawdown.toFixed(1)}%` : '—'} valueClass="text-slate-400" />
        <StatCell label="Cycles" value={paper?.cycleCount?.toLocaleString() ?? '0'} />
      </div>

      {/* Strategy breakdown */}
      {hasStrategyData && (
        <div className="border-t border-slate-800/60 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-2">
            Strategy Breakdown
          </p>
          <div className="flex items-center justify-between text-[10px] text-slate-700 mb-1 px-0">
            <span className="w-28">Strategy</span>
            <span className="w-14 text-center">Record</span>
            <span className="w-10 text-center">WR</span>
            <span className="w-20 text-right">P&L</span>
          </div>
          {Object.entries(byStrategy).map(([name, data]) => (
            <StrategyRow key={name} name={name} data={data} />
          ))}
        </div>
      )}

      {/* Start / Stop button */}
      <button
        onClick={handleToggle}
        disabled={isToggling}
        className={`
          w-full flex items-center justify-center gap-2 py-2.5 rounded-lg
          text-sm font-semibold transition-all duration-200
          disabled:opacity-50 disabled:cursor-not-allowed
          ${isRunning
            ? 'bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200'
            : 'bg-violet-700 hover:bg-violet-600 border border-violet-600 text-white shadow-md shadow-violet-900/30'
          }
        `}
      >
        {isToggling ? (
          <>
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {isRunning ? 'Stopping…' : 'Starting…'}
          </>
        ) : isRunning ? (
          <>
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <rect x="5" y="4" width="4" height="16" rx="1" />
              <rect x="15" y="4" width="4" height="16" rx="1" />
            </svg>
            Stop Paper Trading
          </>
        ) : (
          <>
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <polygon points="5,3 20,12 5,21" />
            </svg>
            Start Paper Trading
          </>
        )}
      </button>

      {paper?.inCooldown && (
        <p className="text-[10px] text-amber-500 text-center -mt-2">
          Cooldown active — trading paused after losing streak
        </p>
      )}
    </div>
  )
}
