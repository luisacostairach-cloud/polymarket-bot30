'use client'

import { formatUptime } from '../lib/formatters'

function Stat({ label, value, highlight }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-widest text-slate-600">{label}</span>
      <span className={`text-sm font-semibold ${highlight ? 'text-emerald-400' : 'text-slate-200'}`}>
        {value ?? '—'}
      </span>
    </div>
  )
}

export default function StatusPanel({ status, backendOnline }) {
  const isRunning = status?.running

  return (
    <div className="card p-4 h-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          System Status
        </h2>
        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${
          !backendOnline
            ? 'bg-slate-800/60 text-slate-500'
            : isRunning
            ? 'bg-emerald-950/70 text-emerald-400 border border-emerald-900/50'
            : 'bg-slate-800/60 text-slate-400'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${
            !backendOnline ? 'bg-slate-600' : isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
          }`} />
          {!backendOnline ? 'Backend Offline' : isRunning ? 'Trading Active' : 'Idle'}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Stat label="Uptime" value={formatUptime(status?.uptimeSeconds)} />
        <Stat label="Cycles" value={status?.cycleCount?.toLocaleString() ?? '0'} />
        <Stat label="Markets Tracked" value={status?.marketsTracked ?? '0'} />
        <Stat
          label="Open Positions"
          value={status?.openPositions?.length ?? '0'}
          highlight={(status?.openPositions?.length ?? 0) > 0}
        />
      </div>
    </div>
  )
}
