'use client'

import { useState, useEffect } from 'react'

export default function Header({ status, backendOnline }) {
  const [today, setToday] = useState('')

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    )
  }, [])

  const isRunning = status?.running

  const connectionLabel = !backendOnline
    ? 'Offline'
    : isRunning
    ? 'Running'
    : 'Stopped'

  const connectionStyle = !backendOnline
    ? 'border-slate-700 text-slate-500 bg-slate-900/60'
    : isRunning
    ? 'border-emerald-800/60 text-emerald-400 bg-emerald-950/60'
    : 'border-slate-700/60 text-slate-400 bg-slate-900/60'

  const dotStyle = !backendOnline
    ? 'bg-slate-600'
    : isRunning
    ? 'bg-emerald-400 animate-pulse'
    : 'bg-slate-500'

  return (
    <header className="sticky top-0 z-50 border-b border-[#1a2744]/80 bg-[#070d1a]/90 backdrop-blur-md">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">

        {/* Logo + title */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-900/40">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white leading-none">Bot Engine</h1>
            <p className="text-xs text-slate-500 mt-0.5">Polymarket Dashboard</p>
          </div>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-3">
          {/* Cycle counter */}
          {status?.cycleCount > 0 && (
            <span className="hidden sm:block text-xs text-slate-600 font-mono">
              cycle #{status.cycleCount.toLocaleString()}
            </span>
          )}

          {/* Connection badge */}
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-300 ${connectionStyle}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${dotStyle}`} />
            {connectionLabel}
          </div>

          {/* Date */}
          <span className="hidden md:block text-xs text-slate-600">
            {today}
          </span>
        </div>
      </div>
    </header>
  )
}
