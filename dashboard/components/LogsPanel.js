'use client'

import { useState, useEffect, useRef, useCallback } from 'react'

const MAX_LOGS = 120

function buildLogEntry(level, msg) {
  return {
    level,
    msg,
    time: new Date().toLocaleTimeString('en-US', { hour12: false }),
  }
}

const LEVEL_STYLE = {
  success: 'text-emerald-400',
  warn: 'text-amber-400',
  error: 'text-rose-400',
  info: 'text-slate-300',
  dim: 'text-slate-600',
}

export default function LogsPanel({ status, trades, backendOnline }) {
  const [logs, setLogs] = useState([buildLogEntry('dim', 'Dashboard initializing…')])
  const prevRef = useRef(null)
  const endRef = useRef(null)
  const prevOnline = useRef(null)

  const addLogs = useCallback((entries) => {
    setLogs((prev) => [...prev, ...entries].slice(-MAX_LOGS))
  }, [])

  // Backend connectivity changes
  useEffect(() => {
    if (prevOnline.current === null) {
      prevOnline.current = backendOnline
      if (backendOnline) {
        addLogs([buildLogEntry('success', 'Connected to bot-engine backend')])
      } else {
        addLogs([buildLogEntry('error', 'Backend unreachable — retrying…')])
      }
      return
    }
    if (prevOnline.current !== backendOnline) {
      prevOnline.current = backendOnline
      addLogs([
        backendOnline
          ? buildLogEntry('success', 'Backend reconnected')
          : buildLogEntry('error', 'Lost connection to backend'),
      ])
    }
  }, [backendOnline, addLogs])

  // Status-driven log events
  useEffect(() => {
    if (!status) return
    const prev = prevRef.current
    const newEntries = []

    if (!prev) {
      newEntries.push(buildLogEntry('info', `Bot status: ${status.running ? 'running' : 'stopped'}`))
      if (status.marketsTracked > 0) {
        newEntries.push(buildLogEntry('dim', `Tracking ${status.marketsTracked} markets`))
      }
    } else {
      // Start / stop transitions
      if (!prev.running && status.running) {
        newEntries.push(buildLogEntry('success', 'Bot started — trading loop is active'))
        if (status.activeStrategies?.length) {
          newEntries.push(buildLogEntry('dim', `Strategies: ${status.activeStrategies.join(', ')}`))
        }
      }
      if (prev.running && !status.running) {
        newEntries.push(buildLogEntry('warn', 'Bot stopped'))
      }

      // Position changes
      const prevLen = prev.openPositions?.length ?? 0
      const currLen = status.openPositions?.length ?? 0
      if (currLen > prevLen) {
        const newest = status.openPositions[status.openPositions.length - 1]
        if (newest) {
          newEntries.push(
            buildLogEntry(
              'info',
              `New ${newest.side} position — ${newest.strategy} @ $${newest.price?.toFixed(4)} (cost $${newest.cost?.toFixed(2)})`
            )
          )
        }
      }
      if (currLen < prevLen && prev.running) {
        const delta = prevLen - currLen
        newEntries.push(buildLogEntry('info', `${delta} position(s) closed`))
      }

      // Cooldown
      if (status.riskMetrics?.inCooldown && !prev.riskMetrics?.inCooldown) {
        newEntries.push(buildLogEntry('warn', 'Cooldown activated after losing streak'))
      }
      if (!status.riskMetrics?.inCooldown && prev.riskMetrics?.inCooldown) {
        newEntries.push(buildLogEntry('success', 'Cooldown cleared — trading resumed'))
      }

      // Market refresh
      if (status.marketsTracked !== prev.marketsTracked && status.marketsTracked > 0) {
        newEntries.push(buildLogEntry('dim', `Markets refreshed: ${status.marketsTracked} active`))
      }
    }

    if (newEntries.length > 0) addLogs(newEntries)
    prevRef.current = status
  }, [status, addLogs])

  // Auto-scroll
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  const clearLogs = useCallback(() => {
    setLogs([buildLogEntry('dim', 'Log cleared')])
  }, [])

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-600">
            Activity Log
          </h3>
          <span className="text-[10px] text-slate-700 font-mono">({logs.length})</span>
        </div>
        <button
          onClick={clearLogs}
          className="text-[10px] text-slate-700 hover:text-slate-500 transition-colors px-2 py-0.5 rounded hover:bg-slate-800"
        >
          Clear
        </button>
      </div>

      <div className="h-52 overflow-y-auto font-mono text-xs space-y-0.5 bg-[#070d1a]/60 rounded-lg p-3">
        {logs.map((log, i) => (
          <div key={i} className="flex gap-3 leading-relaxed">
            <span className="text-slate-700 shrink-0 select-none">{log.time}</span>
            <span className={LEVEL_STYLE[log.level] ?? 'text-slate-400'}>{log.msg}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  )
}
